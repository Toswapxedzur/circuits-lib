import { Vector3 } from 'three'
import { motionAt, carrier, properties } from './bodyLoads'
import type { sampleFields } from './fields'
import { LightGeometry } from './lightGeometry'
import { motorEmf, motorResistance } from './mechanics'
import kit from './motionKit.json'
import { diffuseResponse } from './opticalMaterials'
import type { Board, Device, Kind, Part, Readings } from './types'
import { massOf, poseOf } from './worldModel'
import { axleOver, axlePulse } from './vehicleKit'

type State = Record<string, number>
type Branch = (kind: Kind, params: number[], a: number, b: number, suffix?: string) => Device

const clamp = (x: number, min = 0, max = 1) => Math.max(min, Math.min(x, max))
const signed = (x: number) => clamp(x, -1, 1)
const channels = ['ax', 'ay', 'az', 'wx', 'wy', 'wz'] as const
const pins = new Map<string, string[]>()
for (const [model, row] of Object.entries(kit)) {
  if (!row.contacts.length) continue
  pins.set(
    model,
    row.contacts.map((c) => c.signal),
  )
}
export const motionPins = (model: string) => pins.get(model)

// The meter branches are real loads. The driver routes its own supply
// through a reversible pair of switches. CMD only feeds a high impedance
// input. Shorting M1 to M2 loads the driver’s power rail.
export function motionBranches(board: Board, p: Part, branch: Branch): Device[] {
  const state = board.runtime?.instruments?.[p.id]
  const resistor = (r: number, a: number, b: number, suffix = '') => branch('RESISTOR', [r], a, b, suffix)
  const sense = (a: number, b: number, suffix: string) => resistor(1e6, a, b, suffix)
  const signal = (v: number, a: number, b: number, suffix: string) =>
    state?.active ? branch('BATTERY', [clamp(v, -12, 12), 1000], a, b, suffix) : sense(a, b, suffix)
  switch (p.model) {
    case 'motion_16':
    case 'motion_48': {
      const r = motorResistance(board, p)
      return [r === undefined ? resistor(100, 0, 1) : branch('BATTERY', [motorEmf(board, p)!, r], 0, 1)]
    }
    case 'motion_5':
    case 'motion_shaft2':
    case 'motion_27':
      return [resistor(50, 0, 1)]
    case 'motion_34':
      return [branch(state?.pose || (p.control ?? 0) > 0.5 ? 'CONDUCTOR' : 'NONE', [], 0, 1)]
    case 'motion_39':
      return [resistor(40, 0, 1)]
    case 'motion_31': {
      const cmd = state?.active ? signed(state.command ?? 0) : 0
      const drive = [resistor(1000, 0, 2), sense(1, 2, 'cmd')]
      if (Math.abs(cmd) > 0.01) {
        // Equivalent series loss at the nominal 25 ohm motor load.
        const r = 1 + 12.5 * (1 / Math.abs(cmd) - 1)
        drive.push(resistor(r, 0, cmd > 0 ? 3 : 4, 'high'), resistor(r, cmd > 0 ? 4 : 3, 2, 'low'))
      }
      return drive
    }
    case 'motion_73': {
      const v = state?.supply ?? 0
      return [
        resistor(500, 0, 4),
        sense(1, 4, 'in1'),
        sense(2, 4, 'in2'),
        sense(3, 4, 'in3'),
        signal(v * signed(state?.out1 ?? 0), 5, 4, 'out1'),
        resistor(1000, 6, state?.clock ? 0 : 4, 'clock'),
        sense(7, 4, 'bus'),
        signal(v * signed(state?.out2 ?? 0), 8, 4, 'out2'),
      ]
    }
    case 'motion_28':
    case 'motion_36':
      return [resistor(1000, 0, 2), signal((state?.supply ?? 0) * signed(state?.output ?? 0), 1, 2, 'output')]
    case 'motion_35':
      return [
        resistor(1000, 0, 1),
        sense(2, 1, 'clock'),
        signal((state?.supply ?? 0) * clamp(state?.data ?? 0), 3, 1, 'data'),
      ]
  }
  // Loaded voltage dividers share the actual supply and go high impedance
  // when disconnected. Encoder and line sensor use the two-row pinout.
  const keys =
    p.model === 'motion_32' ? ['a', 'b'] : p.model === 'motion_33' ? ['left', 'center', 'right'] : ['output']
  const ground = keys.length > 1 ? 1 : 2
  const branches = [resistor(1000, 0, ground)]
  for (const [i, key] of keys.entries()) {
    const out = keys.length > 1 ? 2 + i : 1
    const value = clamp(state?.[key] ?? 0)
    if (state?.active)
      branches.push(
        resistor(1 + 1000 * (1 - value), 0, out, key + '_in'),
        resistor(1 + 1000 * value, out, ground, key),
      )
    else branches.push(sense(out, ground, key))
  }
  return branches
}

function driveProgram(p: Part, left: number, center: number, right: number): [number, number] {
  switch (p.program) {
    case 'inputs':
      return right > 0.5 ? [0, 0] : [signed(left), signed(center)]
    case 'line': {
      // A darker return means the line is under that receiver. Leave a
      // stationary vehicle stopped when all three inputs are disconnected.
      if (Math.max(left, center, right) < 0.01 || Math.min(left, center, right) > 0.65) return [0, 0]
      const forward = 0.3 + 0.45 * (1 - clamp(center))
      const steer = 1.2 * (left - right)
      return [signed(forward + steer), signed(forward - steer)]
    }
    case 'avoid':
      if (center > 0.5 && right > 0.5) return [-0.6, -0.6]
      if (right > 0.5) return [-0.45, 0.6]
      if (center > 0.5 || left < 0.25) return [0.6, -0.45]
      return [0.65, 0.65]
    default:
      return [signed(p.out1 ?? 0), signed(p.out2 ?? 0)]
  }
}

// The clock carries six rising edges then an extra low interval, allowing
// the receiver to resynchronize after reconnecting either lead. DATA
// presents one analogue channel per edge, centred at half the supply.
function program(p: Part, old: State, v: number, input: (key: string) => number): State {
  if (v < 1.5) return { active: 0, out1: 0, out2: 0, clock: 0 }
  const in1 = input('in1'),
    in2 = input('in2'),
    in3 = input('in3')
  const [out1, out2] = driveProgram(p, in1 / v, in2 / v, in3 / v)
  const phase = ((old.phase ?? 12) + 1) % 13
  const clock = Number(phase < 12 && phase % 2 === 0)
  const bus = input('bus')
  const state: State = { active: 1, in1, in2, in3, out1, out2, bus, phase, clock, supply: clamp(v, 0, 12) }
  for (const key of channels) if (old[key] !== undefined) state[key] = old[key]
  // Sample after the sensor has observed the rising edge, one solve later.
  if (old.active && old.phase % 2 === 1 && old.phase >= 1 && old.phase <= 11) {
    const channel = Math.floor(old.phase / 2)
    if (bus > 0.03 * v) state[channels[channel]] = signed((bus / v - 0.5) / 0.45) * (channel < 3 ? 120 : 20)
    else delete state[channels[channel]]
  }
  return state
}

function inertial(board: Board, p: Part, old: State, v: number, clockV: number, dt: number): State {
  if (v < 1.5) return { active: 0 }
  const pose = poseOf(board, p)
  const { velocity, angular } = motionAt(board, p, new Vector3(0, 8, -4).applyMatrix4(pose))
  const prev = old.active
    ? new Vector3(old.vx ?? velocity.x, old.vy ?? velocity.y, old.vz ?? velocity.z)
    : velocity
  const inverse = pose.clone().invert()
  const a = velocity
    .clone()
    .sub(prev)
    .multiplyScalar(1 / Math.max(1e-6, dt))
  // An accelerometer at rest reports its support force. Free fall reads zero.
  a.y += 30 * (board.gravity ?? 1)
  const rotate = (w: Vector3) => w.clone().transformDirection(inverse).multiplyScalar(w.length())
  const [ax, ay, az] = rotate(a).toArray()
  const [wx, wy, wz] = rotate(angular).toArray()
  const clock = Number(clockV > 0.5 * v)
  const rising = clock && !old.clock
  let channel = Math.floor(clamp(old.channel ?? -1, -1, 5))
  if (rising) channel = !old.active || old.low >= 2 ? 0 : (channel + 1) % channels.length
  const state: State = {
    active: 1,
    supply: clamp(v, 0, 12),
    vx: velocity.x,
    vy: velocity.y,
    vz: velocity.z,
    ax,
    ay,
    az,
    wx,
    wy,
    wz,
    channel,
    clock,
    low: clock ? 0 : Math.min(2, (old.low ?? 0) + 1),
  }
  // A missing clock must not leave a stale acceleration on the data line.
  if (rising) state.data = 0.5 + 0.45 * signed(state[channels[channel]] / (channel < 3 ? 120 : 20))
  else state.data = state.low >= 2 ? 0 : (old.data ?? 0)
  return state
}

// The local probe positions are on the baked sensing faces. Share the
// scene acceleration structure across all active probes in one solve.
export function motionSensors(
  board: Board,
  readings: Readings,
  dt: number,
  fields: () => ReturnType<typeof sampleFields>,
) {
  let geometry: LightGeometry | undefined
  const scene = () => (geometry ??= new LightGeometry(board))
  return (p: Part): State | undefined => {
    const { id, model } = p
    const old = board.runtime?.instruments?.[id] ?? {}
    const v = readings[id]?.voltage ?? 0
    const active = Number(v >= 1.5)
    const input = (key: string) => readings[id + '~' + key]?.voltage ?? 0
    switch (model) {
      case 'motion_29':
      case 'motion_42':
        // Vehicle kinematics writes these passive linkage states.
        return board.runtime?.instruments?.[id]
      case 'motion_5':
      case 'motion_shaft2':
      case 'motion_27': {
        const amps = Math.abs(readings[id]?.current ?? 0)
        const pose = Number(amps >= (old.pose ? 0.0125 : 0.025))
        return { active: pose, pose }
      }
      case 'motion_39':
        return { active: Number(Math.abs(v) > 0.01), pose: clamp((old.pose ?? 0) - signed(v / 5) * dt) }
      case 'motion_31':
        return { active, command: active ? signed(input('cmd') / v) : 0 }
      case 'motion_73':
        return program(p, old, v, input)
      case 'motion_35':
        return inertial(board, p, old, v, input('clock'), dt)
      case 'motion_32': {
        // Eight quadrature cycles per revolution, also for reverse travel.
        const phase = ((Math.floor(((board.runtime?.rotors[id]?.angle ?? 0) * 16) / Math.PI) % 4) + 4) % 4
        return { active, a: active * Number(phase === 1 || phase === 2), b: active * Number(phase >= 2) }
      }
      case 'motion_28': {
        if (!active) return { active, pulse: 0, count: 0 }
        // One signed pulse per crossing. Halting on the detector and
        // restarting in the same direction is still one passage.
        const direction = axlePulse(board, p) || (old.direction && axleOver(board, p) ? old.direction : 0)
        const pulse = direction === old.direction ? 0 : direction
        const count = ((old.count ?? 0) + pulse) % 1e6
        return { active, pulse, direction, count, output: pulse, supply: clamp(v, 0, 12) }
      }
      case 'motion_78': {
        const heading = (((((board.runtime?.rotors[id]?.angle ?? 0) * 180) / Math.PI) % 360) + 360) % 360
        return { active, heading, output: (active * heading) / 360 }
      }
      case 'motion_36': {
        if (!active) return { active }
        const pose = poseOf(board, p)
        const at = new Vector3(0, 11, -4).applyMatrix4(pose)
        const field = new Vector3(...fields().magnetic(at.toArray(), id)).dot(
          new Vector3().setFromMatrixColumn(pose, 2),
        )
        return { active, field, output: signed(field), supply: clamp(v, 0, 12) }
      }
      case 'motion_34': {
        if ((p.control ?? 0) > 0.5) return { pose: 1 }
        const pose = poseOf(board, p)
        const forward = new Vector3(0, 0, 1).transformDirection(pose)
        for (let x = -10; x <= 10; x += 2) {
          const at = new Vector3(x, 6, 9).applyMatrix4(pose)
          if (scene().trace(at, forward, 4.1, p).surface) return { pose: 1 }
        }
        return { pose: 0 }
      }
      case 'motion_33': {
        if (!active) return { active }
        const pose = poseOf(board, p)
        const normal = new Vector3(0, 1, 0).transformDirection(pose)
        function reflectance(x: number) {
          const at = new Vector3(x, 9, -4).applyMatrix4(pose)
          const hit = scene().trace(at, normal, 24, p)
          const { efficiency } = diffuseResponse(scene(), hit, [1, 1, 1])
          return clamp((5 * efficiency) / (1 + (hit.distance / 18) ** 2))
        }
        return { active, left: reflectance(-5), center: reflectance(0), right: reflectance(5) }
      }
      case 'motion_77': {
        if (!active) return { active }
        const pose = poseOf(board, p)
        const normal = new Vector3(0, 1, 0).transformDirection(pose)
        // Estimate static load once per supported body, even if several
        // spots on the plate touch the same compound assembly.
        const support = carrier(board, p)
        const touched = new Set<string>()
        let mass = 0
        for (const x of [5, 8.5, 12])
          for (const z of [-7.5, -4, -0.5]) {
            const at = new Vector3(x, 14.7, z).applyMatrix4(pose)
            const hit = scene().trace(at, normal, 0.55, p)
            if (!hit.part) continue
            const root = hit.cell ? hit.part : carrier(board, hit.part)
            if (root.panel?.fixed || root === support || touched.has(root.id)) continue
            touched.add(root.id)
            mass += hit.cell ? 1.2 : root.panel ? properties(board, root).mass : massOf(root)
          }
        const load = mass * 30 * (board.gravity ?? 1) * Math.max(0, normal.y)
        return { active, load, output: clamp(load / 300) }
      }
      case 'motion_79': {
        const intensity = active * clamp(p.control ?? 0)
        if (!intensity) return { active, rain: 0, output: 0 }
        const pose = poseOf(board, p)
        const at = new Vector3(0, 13, -4).applyMatrix4(pose)
        const covered = scene().trace(at, new Vector3(0, 1, 0), 1200, p).surface
        const output = covered ? 0 : intensity * clamp(pose.elements[5])
        return { active, rain: output * 100, output }
      }
    }
  }
}

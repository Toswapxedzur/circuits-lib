import { Vector3 } from 'three'
import { massProp } from './geometry/colliders'
import { paths } from './lightPaths'
import { airDensityRatio, sampleFields } from './fields'
import { motorEmf, motorResistance } from './mechanics'
import { motionPins, motionBranches, motionSensors } from './motionCircuit'
import { latched } from './partState'
import { functionalDevices, functionalPins, isFunctional, soundModel, stepFunctional } from './functional'
import { sensorInputs } from './sensors'
import { standSpec } from './stands'
import type { Board, Device, Kind, Part, Readings, PhysicalState } from './types'
import { poseOf } from './worldModel'

type State = Record<string, number>
const clamp = (x: number, min = 0, max = 1) => Math.max(min, Math.min(max, x))
export const controlValue = (p: Part) =>
  clamp(p.control ?? (p.model === 'range' ? 1 : p.model === 'electromagnet' ? 25 / 65 : 0))
export const waveFrequency = (p: Part) => 0.25 + 3.75 * controlValue(p)
export const trimCapacitance = (p: Part) => 100 + 900 * controlValue(p) // µF
export const rangeDistance = (p: Part) => 10 * controlValue(p) // posts
export const tripLimit = (p: Part) => p.tripCurrent ?? 0.25

// Labels and circuits follow connector indices in the baked models, including
// the reversed supply order on the F servo and square stands.
const pins: Record<string, string[]> = {
  relay: ['NC', 'COM', 'NO', 'Coil+', 'Coil−'],
  transformer: ['P+', 'S+', 'P−', 'S−'],
  signal: ['Red', 'Amber', 'Green', 'GND'],
  selector: ['A1', 'B1', 'A2', 'B2'],
  bridge: ['AC1', '−', '+', 'AC2'],
  fork: ['+', 'GND', 'IN', 'OUT'],
  range: ['+', 'GND', 'IN', 'OUT'],
  motion: ['+', 'OUT', 'GND'],
  color_sensor: ['R', 'G', 'B', '+', 'GND'],
  rangefinder: ['+', 'OUT', 'GND'],
  anemometer: ['+', 'OUT', 'GND'],
  barometer: ['+', 'OUT', 'GND'],
  servo_compact: ['+', 'SIG', 'GND'],
  servo_heavy: ['+', 'SIG', 'GND'],
  servo_b: ['+', 'SIG', 'GND'],
  servo_f: ['GND', '+', 'SIG'],
  scope: ['A+', 'A−', 'B+', 'B−'],
  counter: ['+', 'IN', 'GND'],
}
for (const model of ['electromagnet', 'solenoid', 'bell', 'gate', 'coin', 'jack', 'pump', 'winch', 'wave'])
  pins[model] = ['+', '−']
for (const model of ['fuse', 'breaker', 'knife', 'rocker', 'limit', 'inductor', 'trim', 'crystal', 'wet'])
  pins[model] = ['1', '2']
pins.compass = ['NC', 'NC']

export function pinLabels(model: string): readonly string[] | undefined {
  const motion = motionPins(model)
  if (motion) return motion
  const stand = standSpec(model)
  if (stand) return ['GND', '+', ...(stand.pan ? ['H'] : []), ...(stand.tilt ? ['V'] : [])]
  return Object.hasOwn(pins, model) ? pins[model] : functionalPins(model)
}

// Each branch is made from two real snaps. Its primary reading uses the part
// id. Auxiliary readings are namespaced so they survive a worker restart.
export function expanded(board: Board, p: Part, xz: number[]): Device[] | undefined {
  const { id, model } = p
  if (board.mode === '3d' && isFunctional(model)) return functionalDevices(board, p, xz)
  const stand = standSpec(model)
  if (!stand && !Object.hasOwn(pins, model) && !motionPins(model)) return
  const previous = board.runtime?.instruments?.[id]
  const on = controlValue(p) > 0.5
  function branch(kind: Kind, params: number[], a = 0, b = 1, suffix = ''): Device {
    return {
      kind,
      params,
      id: suffix ? id + '~' + suffix : id,
      xz: [xz[2 * a], xz[2 * a + 1], xz[2 * b], xz[2 * b + 1]],
    }
  }
  if (motionPins(model)) return motionBranches(board, p, branch)
  const resistor = (r: number, a = 0, b = 1, suffix = '') => branch('RESISTOR', [r], a, b, suffix)
  const meter = (a: number, b: number, suffix: string) => resistor(1e6, a, b, suffix)
  const contact = (closed: boolean, a = 0, b = 1, suffix = '') =>
    branch(closed ? 'CONDUCTOR' : 'NONE', [], a, b, suffix)
  if (stand) {
    const branches = [resistor(100, 1, 0)]
    if (stand.pan) branches.push(meter(2, 0, 'pan'))
    if (stand.tilt) branches.push(meter(stand.pan ? 3 : 2, 0, 'tilt'))
    return branches
  }
  switch (model) {
    case 'knife':
    case 'rocker':
    case 'limit':
      return [contact(on || (model === 'limit' && !!previous?.pose))]
    case 'selector':
      return [on ? contact(true, 1, 3) : contact(true, 0, 2)]
    case 'relay':
      return [resistor(100, 3, 4), contact(true, 1, previous?.pose ? 2 : 0, 'contact')]
    case 'fuse':
    case 'breaker':
      // A finite shunt permits the solver to measure the fault before opening.
      return [latched(p, previous) ? contact(false) : resistor(0.05)]
    case 'coin':
      return [branch('BATTERY', [3, 12])]
    case 'jack':
      return [branch('BATTERY', [5, 0.1])]
    case 'wave':
      return [branch('BATTERY', [(previous?.phase ?? 0) < 0.5 ? 5 : -5, 10])]
    case 'electromagnet':
    case 'solenoid':
    case 'bell':
    case 'gate':
    case 'pump':
      return [resistor(50)]
    case 'winch': {
      const r = motorResistance(board, p)
      return [r === undefined ? resistor(100) : branch('BATTERY', [motorEmf(board, p)!, r])]
    }
    case 'inductor':
      // Backward Euler for a 5 H winding with 25 Ω copper loss at 20 Hz.
      // V = (R + L/Δt) I - (L/Δt) Iprev.
      return [branch('BATTERY', [-100 * clamp(previous?.current ?? 0, -1e4, 1e4), 125])]
    case 'transformer':
      return [
        resistor(clamp(previous?.resistance ?? 1000, 2.5, 1000), 0, 2),
        branch('BATTERY', [clamp(previous?.secondary ?? 0, -1e6, 1e6), 10], 1, 3, 'secondary'),
      ]
    case 'trim':
      return [branch('CAPACITOR', [trimCapacitance(p) / 1e6, 1])]
    case 'crystal':
      // Static shunt capacitance and loss at the board's low sampling rate.
      return [branch('CAPACITOR', [1e-6, 100])]
    case 'bridge':
      return [
        branch('DIODE', [1, 1e6], 0, 2),
        branch('DIODE', [1, 1e6], 3, 2, 'b'),
        branch('DIODE', [1, 1e6], 1, 0, 'c'),
        branch('DIODE', [1, 1e6], 1, 3, 'd'),
      ]
    case 'signal':
      return [
        branch('DIODE', [220, 1e6], 0, 3),
        branch('DIODE', [220, 1e6], 1, 3, 'amber'),
        branch('DIODE', [220, 1e6], 2, 3, 'green'),
      ]
    case 'scope':
      return [meter(0, 1, ''), meter(2, 3, 'b')]
    case 'compass':
      return [contact(false)]
    case 'counter':
      return [resistor(1000, 0, 2), meter(1, 2, 'input')]
    case 'color_sensor':
    case 'rangefinder':
    case 'anemometer':
    case 'barometer': {
      // Each output is a loaded divider across the actual supply, so a
      // short draws real current and an unpowered sensor cannot source it.
      const rgb = model === 'color_sensor'
      const supply = rgb ? 3 : 0,
        ground = rgb ? 4 : 2
      const result = [resistor(1000, supply, ground)]
      for (const [i, key] of (rgb ? ['red', 'green', 'blue'] : ['output']).entries()) {
        const out = rgb ? i : 1
        const ratio = clamp(previous?.[key] ?? 0)
        result.push(
          previous?.active
            ? resistor(1 + 1000 * (1 - ratio), supply, out, key + '_in')
            : contact(false, supply, out, key + '_in'),
          resistor(previous?.active ? 1 + 1000 * ratio : 1e6, out, ground, key),
        )
      }
      return result
    }
    case 'servo_heavy':
      return [resistor(50, 0, 2), meter(1, 2, 'input')]
    case 'servo_compact':
    case 'servo_b':
      return [resistor(100, 0, 2), meter(1, 2, 'input')]
    case 'servo_f':
      return [resistor(50, 1, 0), meter(2, 0, 'input')]
    case 'motion':
      return [resistor(1000, 0, 2), contact(!!previous?.active, 0, 1, 'output')]
    case 'fork':
      return [resistor(1000), contact(!!previous?.active, 2, 3, 'output')]
    case 'range': {
      const ratio = clamp(previous?.distance ?? 1)
      return [
        resistor(1000),
        previous?.active ? resistor(1 + 1000 * (1 - ratio), 2, 3, 'input') : contact(false, 2, 3, 'input'),
        resistor(1 + 1000 * ratio, 3, 1, 'output'),
      ]
    }
    case 'wet':
      return [resistor(on || (board.waterLevel ?? -Infinity) >= p.y + 5 ? 100 : 1e6)]
  }
}

const approach = (x: number, target: number, travel: number) => x + clamp(target - x, -travel, travel)

// Sample the solved circuit once per electrical tick. Keep every memory term
// on the board so replay, undo and worker restarts all start at the same phase.
export function stepInstruments(
  board: Board,
  readings: Readings,
  dt: number,
  predict = false,
): Record<string, State> {
  const next: Record<string, State> = {}
  const sensors = sensorInputs(board)
  let fields: ReturnType<typeof sampleFields> | undefined
  const motion = motionSensors(board, readings, dt, () => (fields ??= sampleFields(board, readings)))
  for (const p of board.parts) {
    const { id, model } = p
    if (motionPins(model) || model === 'motion_29' || model === 'motion_42') {
      const state = motion(p)
      if (state) next[id] = state
      continue
    }
    if (model === 'ic' || soundModel(model)) {
      next[id] = stepFunctional(board, p, readings)
      continue
    }
    const stand = standSpec(model)
    if (!stand && !Object.hasOwn(pins, model)) continue
    const old = board.runtime?.instruments?.[id]
    const current = readings[id]?.current ?? 0
    const voltage = readings[id]?.voltage ?? 0
    const powered = voltage >= 1.5
    const reset = Number(!!p.reset)
    const input = (name: string) => readings[id + '~' + name]?.voltage ?? 0
    const fraction = (name: string) => (powered ? clamp(input(name) / voltage) : 0)
    const triggered = !!sensors[id]?.active || controlValue(p) > 0.5

    if (stand) {
      if (powered) {
        const axis = (key: 'pan' | 'tilt', limit: number) =>
          approach(old?.[key] ?? p[key] ?? 0, (2 * fraction(key) - 1) * limit, 180 * dt)
        next[id] = { pan: stand.pan ? axis('pan', 90) : 0, tilt: stand.tilt ? axis('tilt', 60) : 0 }
      }
      continue
    }
    switch (model) {
      case 'fuse':
      case 'breaker':
        next[id] = { reset, tripped: Number(latched(p, old) || Math.abs(current) > tripLimit(p)) }
        break
      case 'relay':
      case 'solenoid': {
        const pull = model === 'relay' ? 0.025 : 0.05
        next[id] = { pose: Number(Math.abs(current) >= (old?.pose ? pull / 2 : pull)) }
        break
      }
      case 'gate':
        next[id] = { pose: approach(old?.pose ?? 0, current > 0.02 ? 1 : 0, dt * 1.25) }
        break
      case 'bell': {
        const ringing = Math.abs(current) >= 0.025
        const phase = old?.phase ?? 0
        next[id] = { phase: ringing ? (phase + 4 * dt) % 1 : 0, pose: Number(ringing && phase < 0.5) }
        break
      }
      case 'inductor':
        // Hold the previous companion current across any correction solve.
        next[id] = { current: predict ? (old?.current ?? 0) : clamp(current, -1e4, 1e4) }
        break
      case 'transformer': {
        // A 1:2 step-up winding. Remove the DC component before inducing
        // voltage. Reflect the measured secondary load onto the primary.
        const dc = voltage + ((old?.dc ?? 0) - voltage) * Math.exp(-dt / 0.25)
        const secondary = clamp(2 * (voltage - dc), -1e6, 1e6)
        const load = Math.abs(readings[id + '~secondary']?.current ?? 0)
        const reflected = load > 1e-8 ? (Math.abs(input('secondary')) / load + 10) / 4 : 1000
        next[id] = { dc, secondary, resistance: clamp(reflected, 2.5, 1000) }
        break
      }
      case 'wave':
        next[id] = { phase: ((old?.phase ?? 0) + dt * waveFrequency(p)) % 1 }
        break
      case 'limit':
        next[id] = { pose: Number(!!sensors[id]?.active) }
        break
      case 'motion':
      case 'fork':
        next[id] = { active: Number(powered && triggered) }
        break
      case 'range':
        next[id] = {
          active: Number(powered),
          distance: Math.min(controlValue(p), sensors[id]?.distance ?? 1),
        }
        break
      case 'counter': {
        const high = Number(powered && input('input') >= (old?.high ? 0.75 : 1.5))
        const clear = old !== undefined && reset !== old.reset
        const rising = high && !old?.high
        next[id] = { reset, high, count: clear ? 0 : ((old?.count ?? 0) + Number(rising)) % 1e6 }
        break
      }
      case 'color_sensor': {
        const [red, green, blue] = powered ? paths(board).colorChannels(p, readings) : [0, 0, 0]
        next[id] = { active: Number(powered), red, green, blue }
        break
      }
      case 'rangefinder': {
        const distance = powered ? paths(board).rangefinder(p) : Infinity
        const detected = Number.isFinite(distance)
        next[id] = {
          active: Number(powered),
          detected: Number(detected),
          output: detected ? distance / 120 : Number(powered),
        }
        break
      }
      case 'barometer':
      case 'anemometer': {
        fields ??= sampleFields(board, readings)
        const pose = poseOf(board, p)
        const wind = model === 'anemometer'
        const at = (wind ? new Vector3(0, 16.5, -1) : new Vector3(0, 9, -4)).applyMatrix4(pose)
        const wet = at.y < (board.waterLevel ?? -Infinity)
        const active = Number(powered && !wet)
        const flow = new Vector3(...fields.flow(at.toArray(), id))
        const body = board.runtime?.bodies[id]
        if (body) {
          const arm = at.clone().sub(new Vector3(...massProp(p.model).center).applyMatrix4(pose))
          flow.sub(new Vector3(...body.velocity)).sub(new Vector3(...body.angular).cross(arm))
        }
        const density = airDensityRatio(board)
        if (wind) {
          // Broad blades turn about local Z. Integrate finite spin-up and
          // coasting even when the readout is disconnected. Radius 9.5 px.
          const axial = wet ? 0 : flow.dot(new Vector3().setFromMatrixColumn(pose, 2))
          const rate = old?.rate ?? 0
          const target = axial / 9.5
          const nextRate = target + (rate - target) * Math.exp(-dt * (wet ? 18 : 6 * density))
          const angle = ((old?.angle ?? 0) + ((rate + nextRate) * dt * 90) / Math.PI) % 360
          const speed = Math.abs(nextRate) * 9.5
          next[id] = {
            active,
            wet: Number(wet),
            rate: nextRate,
            angle,
            speed,
            output: active * clamp(speed / 100),
          }
        } else {
          // Static pressure at the vent plus stagnation pressure from
          // incident flow. One board unit maps to one millimetre.
          const inlet = Math.max(0, -flow.dot(new Vector3().setFromMatrixColumn(pose, 1)))
          const rho = 1.176 * density
          const pressure =
            (board.pressure ?? 101.3) +
            (rho * (0.5 * (inlet / 1000) ** 2 - (9.81 * (board.gravity ?? 1) * at.y) / 1000)) / 1000
          next[id] = { active, wet: Number(wet), pressure, output: active * clamp((pressure - 30) / 90) }
        }
        break
      }
      case 'servo_compact':
      case 'servo_heavy':
      case 'servo_b':
      case 'servo_f':
        next[id] = {
          target: (fraction('input') * Math.PI) / 2,
          power: powered ? clamp(voltage / 5) : 0,
          pose: clamp(((board.runtime?.rotors[id]?.angle ?? 0) * 2) / Math.PI),
        }
        break
      case 'compass': {
        fields ??= sampleFields(board, readings)
        const pose = poseOf(board, p)
        const center = new Vector3(0, 9, 0).applyMatrix4(pose)
        const field = new Vector3(...fields.magnetic(center.toArray(), id))
        // Background north is -Z. Express it in the dial's own frame, even
        // when the case is on a rotating shaft or floating off the board.
        field.z -= 0.04
        field.transformDirection(pose.invert())
        next[id] = { heading: (Math.atan2(field.x, -field.z) * 180) / Math.PI }
        break
      }
    }
  }
  sampleMeters(board, readings, next)
  return next
}

// Refresh instantaneous measurements after a corrected solve. Integrators,
// latches and edge detectors have already advanced once in this interval.
export function sampleMeters(board: Board, readings: Readings, next: Record<string, State>) {
  const brightness = (amps: number) => (amps > 1e-4 ? clamp(amps / 0.02) : 0)
  for (const { id, model } of board.parts) {
    if (model === 'scope') next[id] = { a: readings[id]?.voltage ?? 0, b: readings[id + '~b']?.voltage ?? 0 }
    if (model === 'signal')
      next[id] = {
        red: brightness(readings[id]?.current ?? 0),
        amber: brightness(readings[id + '~amber']?.current ?? 0),
        green: brightness(readings[id + '~green']?.current ?? 0),
      }
  }
}

// Only use the final measured winding current as history for the next tick.
// No second clock edge is delivered to the counter or other stateful parts.
export function finishSample(board: Board, runtime: PhysicalState, readings: Readings) {
  const instruments = { ...runtime.instruments }
  sampleMeters(board, readings, instruments)
  for (const { model, id } of board.parts)
    if (model === 'inductor') instruments[id] = { current: clamp(readings[id]?.current ?? 0, -1e4, 1e4) }
  return { ...runtime, instruments }
}

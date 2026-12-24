import { Matrix4, Vector3 } from 'three'
import type { Board, Part, V3, RotorState } from './types'
import { supportRoot } from './motionMount'
import { poseOf } from './worldModel'
import { interfaces, type Rig } from './interfaces'

const rotors = new Set(
  '5 shaft2 48 16 32 78 frame4 12 13 14 axle hub shaft0 6 18 gear 2 pulley shaft1 crank road 29 rail 21 22 3 slide'
    .split(' ')
    .map((k) => 'motion_' + k),
)
export const kitRotor = (model: string) => rotors.has(model)
export const kitMotor = (model: string) => model === 'motion_16' || model === 'motion_48'
export const linear = (p: Part) => p.model === 'motion_3' || p.model === 'motion_slide'
export const kitAxis = (p: Part): V3 =>
  ['motion_14', 'motion_48', 'motion_78', 'motion_frame4', 'motion_22'].includes(p.model)
    ? [0, 1, 0]
    : [0, 0, 1]

// The crank pin describes a circle of radius 8. The other end must remain
// on the slider axis at all times. Orient the rod about its first eye.
const radius = 8,
  length = 36
export const sliderTravel = (angle: number) =>
  radius * Math.cos(angle) + Math.sqrt(length ** 2 - (radius * Math.sin(angle)) ** 2) - length
export function rodPose(board: Board, p: Part, pose: Matrix4) {
  const angle = board.runtime?.rotors[p.mount!.host]?.angle ?? 0
  const y = radius * Math.sin(angle)
  return pose
    .multiply(new Matrix4().makeTranslation(radius * (Math.cos(angle) - 1), y + 20, 0))
    .multiply(new Matrix4().makeRotationZ(-Math.asin(y / length)))
    .multiply(new Matrix4().makeTranslation(0, -20, 0))
}

// Only the outgoing moving mouth follows the rotor. The input pillar and
// the bearing of a T swivel remain fixed even during a complete turn.
export function swivelPose(board: Board, p: Part, pose: Matrix4, port: string) {
  const angle = board.runtime?.rotors[p.id]?.angle
  if (!angle) return pose
  if (p.model === 'motion_frame4' && port === 'post2')
    return pose.clone().multiply(new Matrix4().makeRotationY(angle))
  if ((p.model === 'motion_12' && port === 'post1') || (p.model === 'motion_13' && port === 'post0')) {
    const y = p.model === 'motion_13' ? 19 : 16
    return pose
      .clone()
      .multiply(new Matrix4().makeTranslation(0, y, 0))
      .multiply(new Matrix4().makeRotationZ(angle))
      .multiply(new Matrix4().makeTranslation(0, -y, 0))
  }
  return pose
}

type Clutch = { input: Part; output: Part; sign: number }
type Slide = { crank: Part; slide: Part; sign: number }
export const sliderRatio = (angle: number) => {
  const s = radius * Math.sin(angle),
    c = radius * Math.cos(angle)
  return -s * (1 + c / Math.sqrt(length ** 2 - s ** 2))
}
export function alignSlides(rig: Rig, rotors: Record<string, RotorState>) {
  for (const { crank, slide, sign } of rig.kit?.slides ?? []) {
    const input = rotors[crank.id],
      output = rotors[slide.id]
    if (!input || !output) continue
    rotors[slide.id] = {
      ...output,
      angle: sign * sliderTravel(input.angle),
      speed: sign * sliderRatio(input.angle) * input.speed,
    }
  }
}

export type KitDrive = {
  clutches: Clutch[]
  slides: Slide[]
  phases: Map<Part, Map<Part, number>>
  contacts: Map<string, Set<string>>
}
export function clutchOutput(board: Board, p: Part) {
  if (!board.runtime) return 0
  const pair = interfaces(board.parts).kit?.clutches.find((c) => c.input.id === p.id)
  if (pair) return pair.sign * (board.runtime.rotors[pair.output.id]?.angle ?? 0)
  return board.runtime.instruments?.[p.id]?.pose ? (board.runtime.rotors[p.id]?.angle ?? 0) : 0
}
export const kitContact = (a: Part, b: Part, rig: Rig) => !!rig.kit?.contacts.get(a.id)?.has(b.id)

// Static fitting frames from the registered control/support drawings.
// A spindle receives torque from a square rod, but never its support.
type Station = { root?: string; part: Part; axis: Vector3; point: Vector3; frame: Matrix4 }
const keyed = new Set(
  '2 6 18 gear pulley shaft0 shaft1 crank 32 14 shaft2 5 hub'.split(' ').map((k) => 'motion_' + k),
)
const opposed = (a: Station, b: Station) => Math.sign(a.axis.dot(b.axis))
const flat = (a: Station, b: Station) => Math.abs(a.axis.dot(b.axis)) > 0.99999
const close = (x: number, y = 0) => Math.abs(x - y) < 0.01
const gearRadius = 36,
  teeth = 24
function station(board: Board, part: Part): Station {
  const frame = poseOf(board, part)
  const point = new Vector3(0, 20, 11)
  const axis = new Vector3(...kitAxis(part)).transformDirection(frame)
  switch (part.model) {
    case 'motion_axle':
    case 'motion_5':
    case 'motion_shaft2':
    case 'motion_bearing':
    case 'motion_slide':
      point.set(0, 16, 0)
      break
    case 'motion_16':
      point.set(0, 16, 9)
      break
    case 'motion_18':
      point.z = 18
      break
    case 'motion_6':
    case 'motion_2':
      point.z = 24
      break
    case 'motion_shaft0':
      point.z = 18.5
      break
    case 'motion_32':
      point.set(0, 21, 4)
      break
    case 'motion_14':
    case 'motion_3':
    case 'motion_hub':
    case 'motion_belt':
      if (part.model !== 'motion_hub' || !part.mount?.port.startsWith('cap')) point.z = 0
      break
    case 'motion_crank':
      if (part.mount?.port === 'arm') point.set(0, 16, 0)
      break
    case 'servo_compact':
    case 'servo_heavy':
      point.set(0, part.model === 'servo_compact' ? 20 : 22, -6)
      axis.set(0, 1, 0).transformDirection(frame)
      break
  }
  return { part, axis, point: point.applyMatrix4(frame), frame }
}

// Put each arriving tooth in a gap. Choose the closest equivalent pitch
// so reconnecting the train doesn't rewind a wheel or turn the motor.
export function seatKitPhases(rig: Rig, rotors: Record<string, RotorState>) {
  const phases = rig.kit?.phases
  if (!phases?.size) return alignSlides(rig, rotors)
  const pitch = (2 * Math.PI) / teeth
  for (const train of new Set(rig.members.values())) {
    for (const { part, parent, factor } of train.members) {
      if (!parent) continue
      const phase = phases.get(parent)?.get(part)
      if (phase === undefined) continue
      const period = phase === 0 ? Math.PI / 2 : pitch
      const angle = rotors[parent.id].angle * factor + phase
      const current = rotors[part.id]
      rotors[part.id] = { ...current, angle: angle + Math.round((current.angle - angle) / period) * period }
    }
  }
  alignSlides(rig, rotors)
}

export function compileKit(
  parts: Part[],
  link: (a: Part, b: Part, ratio: number, kind: 'gear' | 'shaft') => void,
  belts: Rig['belts'],
): KitDrive | undefined {
  if (!parts.some((p) => p.model.startsWith('motion_'))) return
  const board: Board = { mode: '3d', cols: 0, rows: 0, title: '', parts }
  const kit: KitDrive = { phases: new Map(), contacts: new Map(), slides: [], clutches: [] }
  const sites = new Map<string, Station>()
  // Never weld two independently moving bodies on the basis of their
  // design-space coordinates. A fixed panel shares the stationary world.
  const connect = (a: Part, b: Part) => {
    for (const [from, to] of [
      [a, b],
      [b, a],
    ]) {
      let linked = kit.contacts.get(from.id)
      if (!linked) kit.contacts.set(from.id, (linked = new Set()))
      linked.add(to.id)
    }
  }
  for (const p of parts) {
    if (
      p.loose ||
      p.ejected ||
      !(p.model.startsWith('motion_') || p.model === 'servo_compact' || p.model === 'servo_heavy')
    )
      continue
    sites.set(p.id, { ...station(board, p), root: supportRoot(board, p) })
  }
  const all = Array.from(sites.values())
  const join = (a: Station, b: Station, ratio = opposed(a, b), kind: 'shaft' | 'gear' = 'shaft') => {
    connect(a.part, b.part)
    link(a.part, b.part, ratio, kind)
    if (a.part.model === 'motion_gear' && b.part.model === 'motion_gear') {
      const bearing = (u: Station, v: Station) => {
        const local = v.point.clone().applyMatrix4(u.frame.clone().invert())
        return Math.atan2(local.y - 20, local.x)
      }
      const put = (u: Station, v: Station) => {
        let offsets = kit.phases.get(u.part)
        if (!offsets) kit.phases.set(u.part, (offsets = new Map()))
        offsets.set(v.part, bearing(v, u) - ratio * bearing(u, v) + Math.PI / teeth)
      }
      put(a, b)
      put(b, a)
    } else if (kind === 'shaft') {
      for (const [from, to] of [
        [a, b],
        [b, a],
      ]) {
        let offsets = kit.phases.get(from.part)
        if (!offsets) kit.phases.set(from.part, (offsets = new Map()))
        offsets.set(to.part, 0)
      }
    }
  }
  for (const a of all) {
    const p = a.part,
      host = p.mount && sites.get(p.mount.host)
    if ((p.model === 'motion_road' || p.model === 'motion_rail') && host?.part.model === 'motion_hub')
      join(host, a)
    if (p.model === 'motion_hub' && host?.part.model === 'motion_21') {
      connect(host.part, p)
      // Independent front and rear axles, with one journal phase displayed by the bogie.
      if (p.mount?.port === 'hub0' || p.mount?.port === 'hub1') join(host, a)
      else if (p.mount?.port === 'hub2') {
        const other = all.find((s) => s.part.mount?.host === host.part.id && s.part.mount.port === 'hub3')
        if (other) join(a, other)
      }
    }
    if (p.model === 'motion_rod' && host?.part.model === 'motion_crank') {
      const pin = new Vector3(28, 20, 0).applyMatrix4(a.frame)
      const slide = all.find(
        (s) =>
          a.root === s.root &&
          s.part.model === 'motion_slide' &&
          pin.distanceTo(new Vector3(0, 16, 6).applyMatrix4(s.frame)) < 0.01,
      )
      if (slide) {
        const x = new Vector3(1, 0, 0)
        const sign = Math.sign(x.clone().transformDirection(a.frame).dot(x.transformDirection(slide.frame)))
        kit.slides.push({ crank: host.part, slide: slide.part, sign })
        connect(host.part, p)
        connect(slide.part, p)
      }
    }
    if (p.model === 'motion_belt' && host?.part.model === 'motion_pulley') {
      const end = new Vector3(30, 20, 0).applyMatrix4(a.frame)
      const other = all.find(
        (s) =>
          a.root === s.root &&
          s.part !== host.part &&
          s.part.model === 'motion_pulley' &&
          flat(a, s) &&
          end.distanceTo(s.point) < 0.01,
      )
      if (other) {
        // The two straight runs and eight drum flats stretch the 238 px loop.
        const extension = 120 + 8 * 36 * (Math.SQRT2 - 1) - 238
        belts.push({
          a: host.part,
          b: other.part,
          ra: 18,
          rb: 18 * opposed(host, other),
          traction: 2 * extension * Math.tanh((0.7 * Math.PI) / 2),
        })
        connect(host.part, p)
        connect(other.part, p)
      }
    }
    if (!['motion_gear', 'motion_16', 'motion_axle'].includes(p.model)) continue
    for (const b of all) {
      const q = b.part
      if (p === q || a.root !== b.root) continue
      const delta = b.point.clone().sub(a.point)
      if (p.model === 'motion_gear') {
        const distance = delta.length(),
          along = delta.dot(a.axis)
        if (q.model === 'motion_gear' && p.id < q.id) {
          if (
            flat(a, b) &&
            Math.abs(along) < 7 &&
            close(delta.addScaledVector(a.axis, -along).length(), 2 * gearRadius)
          )
            join(a, b, -opposed(a, b), 'gear')
          else if (
            close(a.axis.dot(b.axis)) &&
            close(Math.abs(along), gearRadius) &&
            close(Math.abs(delta.dot(b.axis)), gearRadius) &&
            close(distance, Math.SQRT2 * gearRadius)
          )
            join(a, b, -Math.sign(along * delta.dot(b.axis)), 'gear')
        } else if (q.model === 'motion_2' && close(a.axis.dot(b.axis))) {
          const offset = delta.dot(a.axis.clone().cross(b.axis))
          if (Math.abs(along) < 16 && Math.abs(delta.dot(b.axis)) < 4 && Math.abs(Math.abs(offset) - 44) <= 1)
            join(b, a, Math.sign(offset) / teeth, 'gear')
        } else if (q.model === 'motion_3' && flat(a, b) && Math.abs(along) < 7) {
          const up = new Vector3(0, 1, 0).transformDirection(b.frame),
            x = new Vector3(1, 0, 0).transformDirection(b.frame)
          if (close(-delta.dot(up), gearRadius) && Math.abs(delta.dot(x)) <= 18)
            join(a, b, gearRadius * Math.sign(x.dot(up.cross(a.axis))), 'gear')
        }
      } else if (flat(a, b)) {
        const t = delta.dot(b.axis)
        if (delta.addScaledVector(b.axis, -t).length() > 0.01) continue
        if (p.model === 'motion_16') {
          if (q.model === 'motion_18' && Math.abs(t) < 5.5) join(a, b)
          continue
        }
        if (q.model === 'motion_bearing' && Math.abs(t) < 28) {
          connect(p, q)
          continue
        }
        if (!keyed.has(q.model) && q.model !== 'servo_compact' && q.model !== 'servo_heavy') continue
        if (q.model === 'motion_5') {
          if (Math.abs(t) < 29.99 || Math.abs(t) > 51) continue
          if (t < 0) {
            connect(p, q)
            kit.clutches.push({ input: q, output: p, sign: opposed(a, b) })
            continue
          }
        } else {
          const half =
            q.model === 'motion_shaft0'
              ? 10
              : q.model === 'motion_6' || q.model === 'motion_2'
                ? 24
                : q.model === 'motion_32'
                  ? 1
                  : 4
          if (q.model === 'motion_18' ? t < 26.49 || t > 33.49 : Math.abs(t) >= 24 + half - 0.01) continue
        }
        join(b, a)
      }
    }
  }
  return kit
}

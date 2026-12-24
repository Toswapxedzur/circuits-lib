import { applyLoad, carrier, center, motionAt, properties } from './bodyLoads'
import { interfaces, type Train } from './interfaces'
import { Vector3 } from 'three'
import { kitRotor, kitMotor, kitAxis, linear } from './driveKit'
import { colliders, massProp } from './geometry/colliders'
import { builtIn, massOf, poseOf } from './worldModel'
import type { Board, Part, Readings, RotorState, V3, Wrench } from './types'

const bounded = (x: number, limit = 1e6) => Math.max(-limit, Math.min(limit, x))
const rotary = (p: Part) => p.joint === 'shaft' || p.joint === 'gear' || p.joint === 'hinge'
const compact = (p: Part) => p.model === 'servo_b' || p.model === 'servo_compact'
export const servo = (p: Part) => compact(p) || p.model === 'servo_f' || p.model === 'servo_heavy'

// The winch drum lies across the strip. The two horns have opposite
// positive quarter turns in their baked drawings.
export function driveAxis(p: Part): V3 {
  if (kitRotor(p.model)) return kitAxis(p)
  return p.model === 'winch' ? [1, 0, 0] : [0, p.model === 'servo_f' ? -1 : 1, 0]
}

// The legacy two-terminal motor draws 50 mA at 5 V. Calibrate the shaft at
// this operating point, reserving 1/4 of its rated resistance for the winding.
// In SI, the signed torque constant (N m/A) equals the back EMF constant (V s/rad).
function constant(p: Part) {
  if (p.model === 'generator') return (p.params?.[0] ?? 6) / (4 * Math.PI)
  if (kitMotor(p.model)) return 3.75 / (p.model === 'motion_48' ? 1.2 : 2 * Math.PI)
  return 3.75 / (p.model === 'slowmotor' || p.model === 'winch' ? 2 * Math.PI : 28)
}
function winding(p: Part) {
  return Math.max(0.1, p.model === 'generator' ? (p.params?.[1] ?? 1) : (p.params?.[0] ?? 100) / 4)
}
export function enabled(board: Board, p: Part) {
  return (
    board.mode === '3d' &&
    builtIn(p) &&
    (kitRotor(p.model) ||
      p.model === 'winch' ||
      servo(p) ||
      p.motor ||
      rotary(p) ||
      interfaces(board.parts).members.has(p.id))
  )
}

const powered = (p: Part) => builtIn(p) && (!kitRotor(p.model) || kitMotor(p.model))
export function motorResistance(board: Board, p: Part) {
  return !servo(p) && powered(p) && enabled(board, p) ? winding(p) : undefined
}

export function motorEmf(board: Board, p: Part) {
  return !servo(p) && powered(p) && enabled(board, p)
    ? bounded(constant(p) * (board.runtime?.rotors[p.id]?.speed ?? 0))
    : undefined
}

function axisIndex(p: Part) {
  return p.axis === 'x' ? 0 : p.axis === 'z' ? 2 : 1
}

// Board units for the rigid bodies, SI on shafts.
export const inertiaScale = 1e-6
// Only spinning surfaces contribute to the rotor. Static journals and housings
// contribute to the carrier mass. The baked pivot is local to each moving mesh.
const rotorMoments = new Map<string, number>()
function rotorMoment(p: Part) {
  let moment = rotorMoments.get(p.model)
  if (moment === undefined) {
    moment = 0
    const axis = kitAxis(p).indexOf(1)
    for (const { binding, center, half, volume } of colliders(p.model)) {
      if (binding?.channel !== 'spin' || !binding.pivot) continue
      for (let i = 0; i < 3; i++)
        if (i !== axis)
          moment +=
            volume * ((center.getComponent(i) - binding.pivot[i]) ** 2 + half.getComponent(i) ** 2 / 3)
    }
    moment /= massProp(p.model).volume
    rotorMoments.set(p.model, moment)
  }
  return Math.max(1e-7, moment * massOf(p) * inertiaScale)
}
export function travelLimits(p: Part): [number, number] | undefined {
  if (servo(p)) return [0, Math.PI / 2]
  if (p.model === 'motion_3') return [-18, 18]
  if (p.model === 'motion_slide') return [-8, 8]
}
export function inertia(p: Part) {
  if (p.inertia !== undefined) return p.inertia
  // The low-speed motor includes a reduction box with reflected armature inertia.
  if (p.model === 'slowmotor' || p.model === 'winch' || kitMotor(p.model)) return 0.0015
  if (linear(p)) return massOf(p) * inertiaScale
  if (kitRotor(p.model)) return rotorMoment(p)
  if (servo(p)) return compact(p) ? 0.00012 : 0.00035
  if (p.model === 'generator') return 0.001
  if (p.model === 'motor' || p.model === 'fan')
    return 0.00008 + massProp(p.model === 'fan' ? '$fan' : 'motor_rotor').inertia[1] * inertiaScale
  const { center, inertia, mass } = massProp(p.model, p.empty)
  const axis = axisIndex(p)
  // The socket axis needn't pass through the center of mass.
  const d2 = center[(axis + 1) % 3] ** 2 + center[(axis + 2) % 3] ** 2
  return (inertia[axis] / mass + d2) * massOf(p) * inertiaScale
}

// A horizontal hinge or shaft can have an off-axis center of mass. Jolt
// handles gravity on loose bodies. Fixed pivots see only its axial moment.
function weightTorque(board: Board, p: Part) {
  const axis = axisIndex(p)
  if (axis === 1 || builtIn(p) || p.loose) return 0
  const pose = poseOf(board, p)
  const arm = new Vector3(...massProp(p.model, p.empty).center)
    .applyMatrix4(pose)
    .sub(new Vector3().setFromMatrixPosition(pose))
  const weight = new Vector3(0, -30 * (board.gravity ?? 1) * massOf(p), 0)
  return arm.cross(weight).dot(new Vector3().setFromMatrixColumn(pose, axis)) * inertiaScale
}

function bearing(p: Part) {
  if (kitMotor(p.model)) return (constant(p) ** 2 * 0.05) / 3.75
  switch (p.model) {
    case 'fan':
      return 0.00006 // blade drag is supplied by the surrounding medium
    case 'slowmotor':
    case 'winch':
      return (constant(p) * 0.05) / (2 * Math.PI)
    case 'servo_compact':
    case 'servo_heavy':
    case 'servo_b':
    case 'servo_f':
      return 0.002
    case 'motor':
      return (constant(p) * 0.05) / 28
    case 'generator':
      return 0.0003
    default:
      return 0.000005
  }
}

interface Shaft {
  part: Part
  ratio: number
  angle: number
  speed: number
  moment: number
  motor: number
  feedbackDrag: number
  external: number
  spring: number
  drag: number
  brake: number
}

function shaftAt(
  board: Board,
  part: Part,
  ratio: number,
  readings: Readings,
  loads: Record<string, number>,
): Shaft {
  const { id } = part
  const { speed = 0, angle = 0 } = board.runtime?.rotors[id] ?? {}
  const spring = part.joint === 'hinge' ? (part.stiffness ?? 0.01) : 0
  let feedbackDrag = part.model === 'generator' && part.control ? 0.015 : 0
  const k = powered(part) && !servo(part) ? constant(part) : 0
  const current = readings[id]?.current ?? 0
  let motor = k * current + feedbackDrag * (part.control ?? 0) * 4 * Math.PI
  if (servo(part)) {
    // Closed-loop servo. The larger reduction trades speed for torque.
    // Include the speed term implicitly so gear loads can stall the arm.
    const input = board.runtime?.instruments?.[id]
    const power = Math.max(0, Math.min(1, input?.power ?? 0))
    const speedLimit = compact(part) ? 9 : 5
    feedbackDrag = (power * (compact(part) ? 0.055 : 0.14)) / speedLimit
    motor = feedbackDrag * bounded(18 * ((input?.target ?? angle) - angle), speedLimit)
  }
  // The circuit holds current for 50 ms. Treat the change in back EMF
  // implicitly over that interval to avoid overshoot with light rotors.
  const feedback = Math.abs(current) > 1e-10 ? (0.05 * k * k) / winding(part) : 0
  let external = (loads[id] ?? 0) + weightTorque(board, part)
  const moment = inertia(part) + feedback
  if (part.model === 'motion_78' && board.wind) {
    // Positive yaw turns the nose from -X toward +Z. Align against the flow.
    const wind = new Vector3(...board.wind)
    const w = wind.clone().transformDirection(poseOf(board, part).invert()).multiplyScalar(wind.length())
    const stiffness = Math.min(80, Math.hypot(w.x, w.z) * 10)
    external += Math.sin(Math.atan2(-w.z, w.x) - angle) * moment * stiffness
    feedbackDrag = 2 * Math.sqrt(stiffness) * moment
  }
  const drag = bearing(part) + feedbackDrag + 0.35 * Math.sqrt(spring * moment)
  const brake =
    (part.load ?? 0) +
    (part.model === 'motion_shaft2' ? 0.25 * (board.runtime?.instruments?.[id]?.pose ?? 0) : 0)
  return {
    part,
    ratio,
    speed,
    angle,
    moment,
    motor,
    feedbackDrag,
    external,
    spring,
    drag,
    brake,
  }
}

export function stepRotors(
  board: Board,
  readings: Readings,
  dt: number,
  loads: Record<string, number>,
  rig = interfaces(board.parts),
): Record<string, RotorState> {
  const result: Record<string, RotorState> = {}
  if (board.mode !== '3d') return result
  if (dt <= 0) return board.runtime?.rotors ?? result
  const stepped = new Set<string>()

  // A rigid tree has one degree of freedom. Reflect inertia by r² and torques
  // by r so every branch loads its driver and every mesh conserves power.
  for (const candidate of board.parts) {
    if (stepped.has(candidate.id)) continue
    const train = rig.members.get(candidate.id)
    const root = train?.members[0].part ?? candidate
    if (!(train || enabled(board, root))) {
      // Preserve legacy electrical ratings while making even an unloaded,
      // unlinked drive cast shadows and collide at its displayed phase.
      if (builtIn(root)) {
        const turns =
          root.model === 'generator'
            ? (root.control ?? 0) * 2
            : (readings[root.id]?.current ?? 0) * (root.model === 'slowmotor' ? 20 : 90)
        const speed = bounded(turns * 2 * Math.PI, 120)
        const angle = ((board.runtime?.rotors[root.id]?.angle ?? 0) + speed * dt) % (4 * Math.PI)
        result[root.id] = { angle, speed, torque: 0 }
      }
      continue
    }
    const shafts: Shaft[] = []
    let momentum = 0,
      moment = 0,
      effort = 0,
      drag = 0,
      brake = 0,
      maxRatio = 1,
      minSpeed = -Infinity,
      maxSpeed = Infinity
    const append = (part: Part, ratio: number) => {
      const shaft = shaftAt(board, part, ratio, readings, loads)
      shafts.push(shaft)
      maxRatio = Math.max(maxRatio, Math.abs(ratio))
      moment += ratio ** 2 * shaft.moment
      momentum += ratio * shaft.moment * shaft.speed
      effort += ratio * (shaft.motor + shaft.external - shaft.spring * shaft.angle)
      drag += ratio ** 2 * (shaft.drag + dt * shaft.spring)
      brake += Math.abs(ratio) * shaft.brake
      // The horn's mechanical stops constrain the entire transmission,
      // including a servo back-driven through a reversing gear.
      const limits = travelLimits(part)
      if (limits && dt * ratio) {
        const a = (limits[0] - shaft.angle) / (dt * ratio)
        const b = (limits[1] - shaft.angle) / (dt * ratio)
        minSpeed = Math.max(minSpeed, Math.min(a, b, 0))
        maxSpeed = Math.min(maxSpeed, Math.max(a, b, 0))
      }
    }
    if (train)
      for (const { part, ratio } of train.members) {
        stepped.add(part.id)
        append(part, ratio)
      }
    else append(root, 1)

    // Backward Euler for bearing drag and torsion. Apply a dry brake as a
    // bounded impulse so opposing loads can stall a shaft without reversing it.
    const impulse = momentum + effort * dt
    const friction = Math.sign(impulse) * Math.min(Math.abs(impulse), brake * dt)
    // Apply the speed limit once at the fastest shaft to preserve ratios.
    const free = train?.jammed ? 0 : bounded((impulse - friction) / (moment + drag * dt), 500 / maxRatio)
    const speed = Math.max(minSpeed, Math.min(maxSpeed, free))
    const fraction = brake > 0 ? friction / (brake * dt) : 0
    const reactions = new Map<string, number>()
    for (let i = shafts.length - 1; i >= 0; i--) {
      const s = shafts[i]
      const { part, ratio } = s
      const w = speed * ratio
      const next = s.angle + w * dt
      // The generator's pinion meshes again after two crank revolutions.
      const angle = !s.spring && Math.abs(next) >= 1e6 ? next % (4 * Math.PI) : bounded(next)
      const torque =
        (s.moment * (w - s.speed)) / dt +
        s.drag * w +
        s.spring * angle +
        s.brake * fraction * Math.sign(ratio) -
        s.external +
        (reactions.get(part.id) ?? 0)
      const member = train?.members[i]
      if (member?.parent) {
        const reaction = (torque - s.motor) * member.factor
        const parent = member.parent.id
        reactions.set(parent, bounded((reactions.get(parent) ?? 0) + reaction, 1e50))
      }
      // At the drive, report applied motor + hand torque. A follower
      // reports torque transmitted across the joint in its own direction.
      const applied = powered(part)
        ? s.motor - s.feedbackDrag * w
        : i
          ? torque
          : (s.moment * (w - s.speed)) / dt
      result[part.id] = { angle, speed: w, torque: bounded(applied) }
    }
  }
  return result
}

// A mounted stop removes the remaining degree of freedom. Recompute
// the load across each joint, including the reaction at the blocked part.
// With multiple contacts the earliest hit takes the stopping impulse.
export function stoppedTorques(
  board: Board,
  train: Train,
  stop: Part,
  readings: Readings,
  loads: Record<string, number>,
  dt: number,
  next: Record<string, RotorState>,
) {
  const required = train.members.map(({ part, ratio }) => {
    const s = shaftAt(board, part, ratio, readings, loads)
    // The trial motion overcame dry friction before reaching the stop.
    // Account for that load before assigning the remaining reaction.
    const r = next[part.id]
    const brake = s.brake * Math.sign(r.speed)
    r.speed = 0
    if (powered(part)) r.torque = bounded(s.motor)
    return (-s.moment * s.speed) / dt + s.spring * r.angle + brake - s.external - s.motor
  })
  const index = train.members.findIndex((m) => m.part === stop)
  const total = required.reduce((sum, t, i) => sum + t * train.members[i].ratio, 0)
  required[index] -= total / train.members[index].ratio
  const reactions = new Map<Part, number>()
  for (let i = train.members.length - 1; i > 0; i--) {
    const { part, parent, factor } = train.members[i]
    const torque = required[i] + (reactions.get(part) ?? 0)
    if (!powered(part)) next[part.id].torque = bounded(torque)
    if (parent) reactions.set(parent, bounded((reactions.get(parent) ?? 0) + torque * factor, 1e50))
  }
}

export function mechanicalForces(board: Board, forces: Record<string, Wrench>) {
  let parts: Map<string, Part> | undefined
  const design = { ...board, runtime: undefined }
  const displacement = (p: Part) => center(board, p).sub(center(design, p))
  const velocity = (p: Part) => motionAt(board, p, center(board, p)).velocity
  function inverse(p: Part) {
    const root = carrier(board, p)
    if (!board.runtime?.bodies[root.id]) return 0
    return 1 / (root.panel || root.studs ? properties(board, root).mass : massOf(root))
  }
  for (const p of board.parts) {
    const spin = board.runtime?.rotors[p.id]
    if (spin && powered(p) && enabled(board, p) && !p.ejected) {
      const axis = new Vector3(...driveAxis(p)).transformDirection(poseOf(board, p))
      // Equal and opposite motor torque on the housing. Bearing friction
      // acts between rotor and casing and returns a portion of it.
      const reaction = (bearing(p) * spin.speed - spin.torque) / inertiaScale
      applyLoad(board, forces, p, new Vector3(), axis.multiplyScalar(reaction))
    }
    if (p.joint !== 'spring') continue
    if (p.driver) parts ??= new Map(board.parts.map((q) => [q.id, q]))
    const anchor = p.driver && parts?.get(p.driver)
    const k = p.stiffness ?? 12
    const offset = displacement(p)
    const relative = velocity(p)
    if (anchor) {
      offset.sub(displacement(anchor))
      relative.sub(velocity(anchor))
    }
    const invMass = inverse(p) + (anchor ? inverse(anchor) : 0)
    if (!invMass) continue
    const spring = offset.multiplyScalar(-k).addScaledVector(relative, -0.65 * Math.sqrt(k / invMass))
    applyLoad(board, forces, p, spring, new Vector3())
    if (anchor) applyLoad(board, forces, anchor, spring.negate(), new Vector3())
  }
}

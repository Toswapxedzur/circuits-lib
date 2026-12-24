import { Matrix4, Quaternion, Vector3 as V } from 'three'
import { applyLoad, carrier, center, motionAt, properties } from './bodyLoads'
import { casterAngle } from './partState'
import { poseOf } from './worldModel'
import type { Board, Part, PhysicalState, Wrench, Readings } from './types'
import { supportHeight } from './scenery'
import { drive } from './constraints'
import { inertia, inertiaScale } from './mechanics'
import type { Rig } from './interfaces'

const up = new V(0, 1, 0)
const X = new V(1, 0, 0)
const Z = new V(0, 0, 1)
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))
const radius = 12
const gauge = 39
const deckHeight = 54
const counterCenter = new V(6, deckHeight, 12)
function tire(board: Board, part: Part) {
  const frame = poseOf(board, part)
  const caster = part.model === 'motion_29'
  if (caster) frame.multiply(new Matrix4().makeRotationY(casterAngle(board, part)))
  const hub = (caster ? new V(5, -14, 0) : new V(0, 20, 0)).applyMatrix4(frame)
  const axis = Z.clone().transformDirection(frame)
  return { hub, axis, part, root: carrier(board, part), caster }
}
type Wheel = ReturnType<typeof tire>
// A flange alone is not a guide. Both treads must be on the same
// vehicle and the axle must actually match the track gauge.
function axles(board: Board) {
  const wheels = board.parts.filter((p) => p.model === 'motion_rail').map((p) => tire(board, p))
  const pairs = []
  while (wheels.length) {
    const a = wheels.pop()!
    const i = wheels.findIndex(
      (b) =>
        b.root === a.root &&
        b.axis.dot(a.axis) < -0.995 &&
        b.hub.clone().addScaledVector(a.axis, gauge).distanceTo(a.hub) < 0.5,
    )
    if (i < 0) continue
    const b = wheels.splice(i, 1)[0]
    pairs.push({ a, b, hub: a.hub.clone().lerp(b.hub, 0.5), axis: a.axis, root: a.root })
  }
  return pairs
}
type Axle = ReturnType<typeof axles>[number]

function detector(board: Board, counter: Part) {
  const frame = poseOf(board, counter)
  const inverse = frame.clone().invert()
  for (const { hub, root, axis } of axles(board)) {
    const local = hub.clone().applyMatrix4(inverse).sub(counterCenter)
    if (
      Math.abs(local.z) > 3 ||
      Math.abs(local.y - radius) > 3 ||
      Math.abs(axis.clone().transformDirection(inverse).z) < 0.95
    )
      continue
    const relative = motionAt(board, root, hub).velocity.sub(motionAt(board, counter, hub).velocity)
    const speed = relative.dot(X.clone().transformDirection(frame))
    // Include fast crossings between the 50 ms electrical samples.
    if (
      Math.abs(local.x) <= 2 ||
      (Math.sign(local.x) === Math.sign(speed) && Math.abs(local.x) <= Math.min(18, Math.abs(speed) * 0.05))
    )
      return Math.abs(speed) > 0.01 ? Math.sign(speed) : 0
  }
}
export function axlePulse(board: Board, counter: Part) {
  return detector(board, counter) ?? 0
}
export function axleOver(board: Board, counter: Part) {
  return detector(board, counter) !== undefined
}

interface Guide {
  axle: Axle
  track: Part
  normal: V
  tangent: V
  lateral: V
  delta: V
}
const tracks = new Set([
  'motion_railway0',
  'motion_28',
  'motion_41',
  'motion_42',
  'motion_43',
  'motion_44',
  'motion_48',
])
function trackFrame(board: Board, p: Part) {
  const frame = poseOf(board, p)
  if (p.model === 'motion_48')
    frame.multiply(new Matrix4().makeRotationY(board.runtime?.rotors[p.id]?.angle ?? 0))
  return frame
}

// All dimensions refer to rail heads. Project the wheel centre onto
// bounded straight / circular segments, never their infinite extensions.
function guide(board: Board, axle: Axle, track: Part, bothRoutes = false) {
  const frame = trackFrame(board, track)
  const local = axle.hub.clone().applyMatrix4(frame.clone().invert())
  let best: Guide | undefined
  function candidate(point: V, along: V, normal = up) {
    const tangent = along.clone().transformDirection(frame)
    const n = normal.clone().transformDirection(frame)
    const lateral = tangent.clone().cross(n)
    if (Math.abs(lateral.dot(axle.axis)) < 0.88) return
    const delta = point.applyMatrix4(frame).addScaledVector(n, radius).sub(axle.hub)
    if (Math.abs(delta.dot(n)) > 3 || Math.abs(delta.dot(lateral)) > 4 || Math.abs(delta.dot(tangent)) > 1.5)
      return
    if (!best || best.delta.lengthSq() > delta.lengthSq())
      best = { axle, track, normal: n, tangent, lateral, delta }
  }
  function straight(start: V, length: number, tangent = X, normal = up) {
    candidate(
      start.clone().addScaledVector(tangent, clamp(local.clone().sub(start).dot(tangent), 0, length)),
      tangent,
      normal,
    )
  }
  function arc(r: number, a: number, b: number, z: number) {
    const angle = clamp(Math.atan2(local.x, z - local.z), a, b)
    const c = Math.cos(angle),
      s = Math.sin(angle)
    candidate(new V(r * s, 14, z - r * c), new V(c, 0, s))
  }
  switch (track.model) {
    case 'motion_railway0':
      straight(new V(-36, 14, 0), 72)
      break
    case 'motion_28':
      straight(counterCenter.clone().addScaledVector(X, -18), 36)
      break
    case 'motion_48':
      straight(new V(-84, deckHeight, 0), 168)
      break
    case 'motion_43':
      straight(new V(-48, 14, 0), 96)
      straight(new V(0, 14, -48), 96, Z)
      break
    case 'motion_41': {
      const r = 84 / (Math.PI / 4)
      arc(r, -Math.PI / 8, Math.PI / 8, r * Math.cos(Math.PI / 8))
      break
    }
    case 'motion_44': {
      const s = 24 / 108,
        c = Math.sqrt(1 - s * s),
        t = new V(c, s, 0)
      straight(new V(0, 17 + 10 / c, 0).addScaledVector(t, -54), 108, t, new V(-s, c, 0))
      break
    }
    case 'motion_42': {
      const direct = (board.runtime?.instruments?.[track.id]?.pose ?? track.control ?? 0) >= 0.5
      straight(new V(-24, 14, 0), 24)
      if (bothRoutes || direct) straight(new V(0, 14, 0), 180)
      if (bothRoutes || !direct) {
        const c = Math.cos(Math.PI / 6),
          s = 0.5
        arc(168, 0, Math.PI / 6, 168)
        straight(
          new V(168 * s, 14, 168 * (1 - c)),
          (19.5 * (1 + c)) / s + 66 - 168 * Math.tan(Math.PI / 12),
          new V(c, 0, s),
        )
      }
    }
  }
  return best
}

export function lockPoints(board: Board, state: PhysicalState) {
  const points = board.parts.filter((p) => p.model === 'motion_42')
  if (!points.length) return state
  const instruments = { ...state.instruments }
  const pairs = axles(board)
  for (const p of points) {
    const motor = board.parts.find((q) => q.model === 'motion_27' && q.mount?.host === p.id)
    const prior = board.runtime?.instruments?.[p.id]?.pose
    const occupied = pairs.some((axle) => guide(board, axle, p, true))
    const pose = occupied
      ? (prior ?? p.control ?? 0)
      : motor
        ? (instruments[motor.id]?.pose ?? 0)
        : (p.control ?? 0)
    instruments[p.id] = { pose }
    if (motor && occupied) instruments[motor.id] = { ...instruments[motor.id], pose }
  }
  return { ...state, instruments }
}

export function coupleVehicles(
  board: Board,
  forces: Record<string, Wrench>,
  loads: Record<string, number> = {},
) {
  const faces = board.parts
    .filter((p) => p.model === 'motion_22')
    .map((p) => {
      const rotor = board.runtime?.rotors[p.id]
      const frame = poseOf(board, p).multiply(new Matrix4().makeRotationY(rotor?.angle ?? 0))
      const tip = new V(23, 20, 0).applyMatrix4(frame)
      const normal = X.clone().transformDirection(frame),
        axis = up.clone().transformDirection(frame)
      const velocity = motionAt(board, p, tip).velocity.addScaledVector(
        axis.clone().cross(normal),
        23 * (rotor?.speed ?? 0),
      )
      if (rotor) loads[p.id] = (loads[p.id] ?? 0) - inertia(p) * (12 * rotor.angle + 6 * rotor.speed)
      function pull(force: V) {
        const twist = normal.clone().cross(force).dot(axis) * 23
        loads[p.id] = (loads[p.id] ?? 0) + twist * inertiaScale
        applyLoad(board, forces, p, force, axis.clone().multiplyScalar(-twist), tip)
      }
      return { p, tip, normal, velocity, pull }
    })
  // Passive spring and damper across the faces. The finite capture
  // distance naturally releases the pair under a sufficiently hard pull.
  while (faces.length) {
    const a = faces.pop()!
    const idx = faces.findIndex(
      (b) =>
        carrier(board, a.p) !== carrier(board, b.p) &&
        a.normal.dot(b.normal) < -0.7 &&
        b.tip.distanceTo(a.tip) < 8 &&
        b.tip.clone().sub(a.tip).dot(a.normal) > -1,
    )
    if (idx < 0) continue
    const b = faces.splice(idx, 1)[0]
    const f = b.tip
      .clone()
      .sub(a.tip)
      .multiplyScalar(75)
      .addScaledVector(b.velocity.sub(a.velocity), 12)
      .clampLength(0, 300)
    a.pull(f)
    b.pull(f.negate())
  }
}

function roll(board: Board, rig: Rig, wheel: Wheel, normal: V, dt: number, count: number) {
  const { root, part, axis, hub, caster } = wheel
  const { bodies, rotors } = board.runtime!
  const body = bodies[root.id],
    rotor = rotors[part.id]
  if (!body || !rotor || Math.abs(axis.dot(normal)) > 0.25) return
  const r = caster ? 9 : radius
  const contact = hub.clone().addScaledVector(normal, -r)
  const forward = axis.clone().cross(normal).normalize()
  if (caster) {
    // The wheel trails its pivot by five pixels. Steer toward the
    // trailing direction at a rate set by travel, keeping the heading
    // continuous through reversals and stationary while parked.
    const frame = poseOf(board, part)
    const pivot = new V().setFromMatrixPosition(frame)
    const local = motionAt(board, root, pivot).velocity.applyQuaternion(
      new Quaternion().setFromRotationMatrix(frame).invert(),
    )
    const distance = Math.hypot(local.x, local.z) * dt
    const previous = casterAngle(board, part)
    const error = Math.atan2(local.z, -local.x) - previous
    const turn = Math.atan2(Math.sin(error), Math.cos(error))
    const swivel =
      distance < 0.001 ? previous : previous + clamp(turn * (1 - Math.exp(-distance / 5)), -dt * 10, dt * 10)
    if (swivel !== previous) {
      const prior = board.runtime!.instruments
      board.runtime!.instruments = { ...prior, [part.id]: { ...prior?.[part.id], swivel } }
    }
    const speed = clamp((-local.x * Math.cos(swivel) + local.z * Math.sin(swivel)) / r, -500, 500)
    rotors[part.id] = { ...rotor, speed, angle: clamp(rotor.angle + (speed - rotor.speed) * dt, -1e6, 1e6) }
    return
  }
  const arm = contact.clone().sub(center(board, root))
  const { mass, inertia } = properties(board, root)
  const q = new Quaternion(...body.rotation)
  const v = new V(...body.velocity),
    w = new V(...body.angular)
  const shaft = drive(rig, part, rotors)
  const limit = ((part.friction ?? 1) * mass * 30 * (board.gravity ?? 1) * dt) / count
  function impulse(dir: V, desired: number, inverse: number) {
    const torque = arm.clone().cross(dir)
    const dw = torque
      .clone()
      .applyQuaternion(q.clone().invert())
      .divide(new V(...inertia))
      .applyQuaternion(q)
    const slip = desired - v.dot(dir) - w.dot(torque)
    const j = clamp(slip / (1 / mass + dw.dot(torque) + inverse), -limit, limit)
    v.addScaledVector(dir, j / mass)
    w.addScaledVector(dw, j)
    return j
  }
  const j = impulse(forward, rotor.speed * r, r * r * shaft.inverse * inertiaScale)
  shaft.apply(-j * r * inertiaScale)
  impulse(normal.clone().cross(forward), 0, 0)
  bodies[root.id] = { ...body, velocity: v.toArray(), angular: w.toArray() }
}

// An exit can have any orientation. Use the actual track at either rim,
// falling back to the deck's home position on a stand-alone exhibit.
function detent(board: Board, deck: Part) {
  const frame = poseOf(board, deck).invert()
  const angle = board.runtime?.rotors[deck.id]?.angle ?? 0
  const wrap = (n: number) => n - Math.round(n / Math.PI) * Math.PI
  let offset: number | undefined
  for (const p of board.parts) {
    if (p === deck || !tracks.has(p.model)) continue
    const m = frame.clone().multiply(trackFrame(board, p))
    const local = new V().applyMatrix4(m.clone().invert())
    const at = (p.model === 'motion_28' ? counterCenter.clone() : new V(0, 14, 0)).applyMatrix4(m)
    if (Math.abs(at.y - deckHeight) > 3) continue
    const tangent = X.clone().transformDirection(m)
    if (p.model === 'motion_43' && Math.abs(local.z) > Math.abs(local.x)) {
      tangent.copy(Z).transformDirection(m)
    }
    const length =
      p.model === 'motion_28' ? 18 : p.model === 'motion_43' ? 48 : p.model === 'motion_42' ? 180 : 36
    const end = at
      .clone()
      .addScaledVector(tangent, clamp(-at.dot(tangent), p.model === 'motion_42' ? -24 : -length, length))
    if (Math.abs(Math.hypot(end.x, end.z) - 84) > 5 || Math.abs(end.x * tangent.z - end.z * tangent.x) > 4)
      continue
    const delta = wrap(Math.atan2(-tangent.z, tangent.x) - angle)
    if (offset === undefined || Math.abs(delta) < Math.abs(offset)) offset = delta
  }
  return offset ?? wrap(-angle)
}

export function interlockDecks(
  board: Board,
  rotors: PhysicalState['rotors'],
  dt: number,
  readings?: Readings,
) {
  for (const deck of board.parts) {
    if (deck.model !== 'motion_48') continue
    const r = rotors[deck.id],
      old = board.runtime?.rotors[deck.id]
    if (!old || !r) continue
    const speed = clamp(r.speed, -0.75, 0.75)
    const pairs = axles(board)
    const riding = pairs.filter((a) => guide(board, a, deck))
    const partial = riding.some((a) => pairs.some((b) => a.root === b.root && !riding.includes(b)))
    const forward = X.clone().transformDirection(trackFrame(board, deck))
    const braking = riding.some((a) => Math.abs(motionAt(board, a.root, a.hub).velocity.dot(forward)) > 0.5)
    const gap = detent(board, deck)
    const align = readings ? Math.abs(readings[deck.id]?.voltage ?? 0) < 0.05 : Math.abs(speed) < 0.025
    const step = braking || partial ? 0 : align ? clamp(gap, -dt * 0.4, dt * 0.4) : speed * dt
    rotors[deck.id] = { ...r, angle: clamp(old.angle + step, -1e6, 1e6), speed: align ? 0 : step / dt }
  }
}

function constrainTrain(board: Board, guides: Guide[], rig: Rig, dt: number, previous: PhysicalState) {
  const { bodies, rotors } = board.runtime!
  const n = guides.length
  const root = guides[0].axle.root
  const body = bodies[root.id]
  if (!body) return
  const deck = guides.find((g) => g.track.model === 'motion_48')?.track
  const moving = deck && rotors[deck.id]
  const change = moving && deck ? moving.angle - (previous.rotors[deck.id]?.angle ?? moving.angle) : 0
  const stopped =
    deck &&
    moving &&
    guides.every((g) => g.track === deck) &&
    (Math.abs(change) > 1e-7 || Math.abs(detent(board, deck)) > 0.001 || Math.abs(moving.torque) > 1e-6)
  if (!stopped)
    for (const g of guides) {
      roll(board, rig, g.axle.a, g.normal, dt, n * 2)
      roll(board, rig, g.axle.b, g.normal, dt, n * 2)
    }
  const { velocity } = bodies[root.id]
  const position = new V(...body.position)
  const rotation = new Quaternion(...body.rotation)
  const hub = new V(),
    target = new V(),
    axis = new V(),
    tangent = new V()
  for (const g of guides) {
    const sign = Math.sign(g.tangent.dot(guides[0].tangent))
    const dir = Math.sign(g.lateral.dot(g.axle.axis)) * sign
    hub.addScaledVector(g.axle.hub, 1 / n)
    // Never pull a departing axle back along the end of a segment.
    target
      .addScaledVector(g.axle.hub, 1 / n)
      .addScaledVector(g.delta, 1 / n)
      .addScaledVector(g.tangent, -g.delta.dot(g.tangent) / n)
    axis.addScaledVector(g.axle.axis, dir)
    tangent.addScaledVector(g.tangent, sign)
  }
  axis.normalize()
  tangent.normalize()
  const normal = guides[0].normal
  const lateral = tangent.clone().cross(normal).normalize()
  const correction = new Quaternion().setFromUnitVectors(axis, lateral)
  // On a grade, pitch a multi-axle frame to the chord between its
  // supports. One wheelset alone cannot prescribe a pitch angle.
  if (n > 1) {
    const a = guides[0],
      b = guides[n - 1]
    const chord = b.axle.hub.clone().sub(a.axle.hub)
    if (chord.lengthSq() > 1) {
      const targetChord = chord.clone().add(b.delta).sub(a.delta)
      chord.applyQuaternion(correction)
      const tilt = Math.atan2(lateral.dot(chord.clone().cross(targetChord)), chord.dot(targetChord))
      correction.premultiply(new Quaternion().setFromAxisAngle(lateral, tilt))
    }
  }
  // Rotate around the axle centres rather than the board origin.
  position.sub(hub).applyQuaternion(correction).add(target)
  rotation.premultiply(correction)
  const base = motionAt(board, guides[0].track, target)
  const v = new V(...velocity).sub(base.velocity)
  if (stopped) v.set(0, 0, 0)
  else v.projectOnVector(tangent)
  bodies[root.id] = {
    ...body,
    position: position.toArray(),
    rotation: rotation.normalize().toArray(),
    velocity: v.add(base.velocity).toArray(),
    angular: base.angular.toArray(),
  }
}

export function constrainVehicles(board: Board, rig: Rig, dt: number, previous: PhysicalState) {
  if (!board.runtime) return
  const road = board.parts
    .filter((p) => p.model === 'motion_road' || p.model === 'motion_29')
    .map((p) => tire(board, p))
  const contacts = road.filter(
    (w) => Math.abs(w.hub.y - supportHeight(board, w.hub.x, w.hub.z) - (w.caster ? 9 : radius)) < 0.35,
  )
  for (const wheel of contacts)
    roll(board, rig, wheel, up, dt, contacts.filter((w) => w.root === wheel.root).length)
  const paths = board.parts.filter((p) => tracks.has(p.model))
  if (!paths.length) return
  const trains = new Map<Part, Guide[]>()
  for (const axle of axles(board)) {
    let nearest: Guide | undefined
    for (const track of paths) {
      if (carrier(board, track) === axle.root) continue
      const hit = guide(board, axle, track)
      if (hit && (!nearest || hit.delta.lengthSq() < nearest.delta.lengthSq())) nearest = hit
    }
    if (!nearest) continue
    const guides = trains.get(axle.root) ?? []
    guides.push(nearest)
    trains.set(axle.root, guides)
  }
  for (const train of trains.values()) constrainTrain(board, train, rig, dt, previous)
}

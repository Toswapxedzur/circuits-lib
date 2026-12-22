import { Quaternion, Vector3 } from 'three'
import { supportHeight, type Slab } from './scenery'
import type { Rig } from './interfaces'
import { inertia, inertiaScale, servo } from './mechanics'
import type { BodyState, Part, RotorState } from './types'
import { frictionOf, massOf } from './worldModel'

type Spins = Record<string, RotorState>
const up = new Vector3(0, 1, 0)
const clamp = (n: number, limit: number) => Math.max(-limit, Math.min(limit, n))

// Impulses applied at any shaft act on the whole train. Work in that
// shaft's coordinates, with inertia reflected through every gear ratio.
function drive(rig: Rig, p: Part, spins: Spins) {
  const train = rig.members.get(p.id)
  const members = train?.members ?? [{ part: p, ratio: 1 }]
  const scale = members.find((m) => m.part === p)!.ratio
  const moment = members.reduce((sum, m) => sum + inertia(m.part) * (m.ratio / scale) ** 2, 0)
  const inverse = train?.jammed ? 0 : 1 / moment
  function apply(impulse: number, dt = 0) {
    if (!inverse || !impulse) return
    let fraction = 1
    for (const { part, ratio } of members) {
      const r = spins[part.id],
        dv = impulse * inverse * (ratio / scale)
      if (!dv) continue
      fraction = Math.min(fraction, (Math.sign(dv) * 500 - r.speed) / dv)
      if (servo(part)) {
        const gap = (dv > 0 ? Math.PI / 2 : 0) - r.angle
        if (dt) fraction = Math.min(fraction, gap / (dv * dt))
        else if (gap === 0) fraction = Math.min(fraction, -r.speed / dv)
      }
    }
    for (const { part, ratio } of members) {
      const r = spins[part.id],
        dv = impulse * inverse * (ratio / scale) * Math.max(0, fraction)
      spins[part.id] = { ...r, speed: r.speed + dv, angle: clamp(r.angle + dv * dt, 1e6) }
    }
  }
  return { inverse, apply }
}

export function solveBelts(rig: Rig, spins: Spins, dt: number) {
  for (const belt of rig.belts) {
    const { a, b, traction } = belt
    if (!spins[a.id] || !spins[b.id]) continue
    const ra = belt.ra * 0.001,
      rb = belt.rb * 0.001
    const left = drive(rig, a, spins),
      right = drive(rig, b, spins)
    const slip = spins[a.id].speed * ra - spins[b.id].speed * rb
    const train = rig.members.get(a.id)
    // A belt closing a gear loop can brake the single remaining shaft.
    if (train && train === rig.members.get(b.id)) {
      const ratio = (p: Part) => train.members.find((m) => m.part === p)!.ratio
      const arm = ra - (rb * ratio(b)) / ratio(a)
      if (arm && left.inverse) left.apply(arm * clamp(-slip / (arm * arm * left.inverse), traction * dt), dt)
      continue
    }
    const inverse = ra * ra * left.inverse + rb * rb * right.inverse
    if (!inverse) continue
    const impulse = clamp(-slip / inverse, traction * dt)
    left.apply(ra * impulse, dt)
    right.apply(-rb * impulse, dt)
  }
}

export function reactToContacts(rig: Rig, spins: Spins, impulses: Map<Part, number>) {
  for (const [part, impulse] of impulses) drive(rig, part, spins).apply(impulse)
}

// Bullet supplies the free step, including gravity and collisions. Remove
// forbidden motion before committing the checkpoint. A guide never drives
// the body along the rail. End stops only cancel outward velocity.
export function constrainBodies(
  rig: Rig,
  bodies: Record<string, BodyState>,
  spins: Spins,
  gravity: number,
  dt: number,
  slab?: Slab,
) {
  for (const { part, port } of rig.wheels) {
    const body = bodies[part.id],
      r = spins[part.id]
    if (!body || !r || port.kind !== 'wheel' || !dt) continue
    const orientation = new Quaternion(...body.rotation)
    const center = new Vector3(...port.at).applyQuaternion(orientation).add(new Vector3(...body.position))
    const dir = new Vector3(...port.axis).applyQuaternion(orientation).cross(up)
    if (
      center.y - supportHeight(slab, center.x, center.z) > port.radius * dir.length() + 0.05 ||
      dir.lengthSq() < 1e-8
    )
      continue
    dir.normalize()
    const mass = massOf(part),
      hub = drive(rig, part, spins)
    const v = new Vector3(...body.velocity)
    const slip = v.dot(dir) - r.speed * port.radius
    const inverse = 1 / mass + port.radius ** 2 * inertiaScale * hub.inverse
    const impulse = clamp(-slip / inverse, frictionOf(part) * mass * 30 * gravity * dt)
    bodies[part.id] = { ...body, velocity: v.addScaledVector(dir, impulse / mass).toArray() }
    hub.apply(-impulse * port.radius * inertiaScale)
  }
  for (const { part, axis, center, halfLength, spin } of rig.guides) {
    const body = bodies[part.id]
    if (!body) continue
    const t = clamp(new Vector3(...body.position).sub(center).dot(axis), halfLength)
    const v = new Vector3(...body.velocity).dot(axis)
    const speed = (v > 0 ? t >= halfLength : t <= -halfLength) ? 0 : v
    const mount = new Quaternion().setFromAxisAngle(up, (part.turn * Math.PI) / 2)
    const angular = new Vector3()
    if (spin) {
      const delta = new Quaternion(...body.rotation).multiply(mount.clone().invert())
      const twist = new Vector3(delta.x, delta.y, delta.z).projectOnVector(axis)
      mount.premultiply(new Quaternion(twist.x, twist.y, twist.z, delta.w).normalize())
      angular.fromArray(body.angular).projectOnVector(axis)
    }
    bodies[part.id] = {
      position: center.clone().addScaledVector(axis, t).toArray(),
      velocity: axis.clone().multiplyScalar(speed).toArray(),
      rotation: mount.toArray(),
      angular: angular.toArray(),
    }
  }
}

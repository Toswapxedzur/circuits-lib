import { isPivotBody } from './studTypes'
import { Matrix3, Quaternion, Ray, Vector3 } from 'three'
import { massProp } from './geometry/colliders'
import { panelMass } from './panelPayload'
import { modelOf } from './partState'
import type { Board, Part, Wrench } from './types'
import { cellPose, massOf, poseOf } from './worldModel'

type Hand = { grab: NonNullable<Part['grab']>; depth: number }
const up = new Vector3(0, 1, 0)

// The picked surface can be anywhere on a tumbling part. Keep its local
// coordinates fixed even while the body lags behind the cursor or collides.
export function beginGrab(board: Board, p: Part, hit: Vector3, ray: Ray, picked?: Vector3): Hand {
  const local = (
    picked ?? hit.clone().applyMatrix4((cellPose(board, p) ?? poseOf(board, p)).invert())
  ).toArray()
  return {
    grab: { local, target: hit.toArray(), turn: p.turn },
    depth: hit.clone().sub(ray.origin).dot(ray.direction),
  }
}

export function aimGrab(hand: Hand, ray: Ray, wheelPixels = 0, quarterTurns = 0): Hand {
  const depth = Math.max(0.25, Math.min(200000, hand.depth + wheelPixels * 0.12))
  const target = ray.at(depth, new Vector3()).toArray()
  const turn = (hand.grab.turn + quarterTurns + 4) % 4
  return { grab: { local: hand.grab.local, target, turn }, depth }
}

// A spring at a point can accelerate the same point both by translation and
// rotation. Solve for its effective mass in the principal frame to prevent
// unstable oscillation when pulling on the end of a long, light part.
export function grabForces(board: Board, forces: Record<string, Wrench>) {
  for (const p of board.parts) {
    const grab = p.grab
    const body = board.runtime?.bodies[p.id]
    if (!grab || !body) continue
    const pose = cellPose(board, p) ?? poseOf(board, p)
    const model = p.ejected ? 'battery_cell' : modelOf(board, p)
    const props = p.panel ? panelMass(board, p) : massProp(model, p.empty)
    const mass = p.panel ? props.mass : massOf(p.ejected ? { ...p, model, mass: undefined } : p)
    const inertia = new Vector3(...props.inertia).multiplyScalar(mass / props.mass)
    const q = new Quaternion().setFromRotationMatrix(pose)
    const inv = q.clone().invert()
    const arm = new Vector3(...grab.local).sub(new Vector3(...props.center))
    const spin = new Vector3(...body.angular).applyQuaternion(inv)
    const velocity = new Vector3(...body.velocity).applyQuaternion(inv).add(spin.clone().cross(arm))
    const point = new Vector3(...grab.local).applyMatrix4(pose)
    const acceleration = new Vector3(...grab.target)
      .sub(point)
      .applyQuaternion(inv)
      .multiplyScalar(18)
      .clampLength(0, 120)
      .sub(velocity)
      .multiplyScalar(28)
    const { x, y, z } = arm
    const cross = new Matrix3().set(0, -z, y, z, 0, -x, -y, x, 0)
    const inverseMass = cross
      .clone()
      .transpose()
      .multiply(new Matrix3().set(1 / inertia.x, 0, 0, 0, 1 / inertia.y, 0, 0, 0, 1 / inertia.z))
      .multiply(cross)
    for (const i of [0, 4, 8]) inverseMass.elements[i] += 1 / mass
    const force = acceleration.applyMatrix3(inverseMass.invert())

    // A second, angular spring gently rights the object and turns it around
    // the held point. Choose the shorter arc across the 3 -> 0 quarter turn.
    const error = new Quaternion()
      .setFromAxisAngle(up, (grab.turn * Math.PI) / 2 + (p.yaw ?? 0))
      .premultiply(inv)
    if (isPivotBody(p)) error.identity()
    const torque = new Vector3(error.x, error.y, error.z)
      .multiplyScalar(error.w < 0 ? -540 : 540)
      .addScaledVector(spin, -23)
      .multiply(inertia)
      .add(arm.cross(force))
    const wrench = (forces[p.id] ??= { force: [0, 0, 0], torque: [0, 0, 0] })
    force
      .applyQuaternion(q)
      .add(new Vector3(...wrench.force))
      .toArray(wrench.force)
    torque
      .applyQuaternion(q)
      .add(new Vector3(...wrench.torque))
      .toArray(wrench.torque)
  }
}

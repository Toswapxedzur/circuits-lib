import { Quaternion, Vector3 as V } from 'three'
import { seatKey, topSeat } from './contactPlane'
import { anchorPoints, contacts, invalidPlacementIndex } from './board'
import { carrier, center, motionAt, properties } from './bodyLoads'
import { flexible } from './cables'
import { trialStuds } from './studTrial'
import { isPivotBody, wrapYaw } from './studTypes'
import { terminalSeats } from './terminalEdit'
import type { Board, Part, PhysicalState, Wrench, StudJoint } from './types'
import { massOf, poseOf, reconcile, validateDynamics } from './worldModel'

// Per socket, in board mass × scene units / s². Use the mean over the
// entire electrical tick so a single solver correction doesn't eject a pin.
export const retentionForce = 6000
type Load = { part: Part; pin: number; value: number }
export class StudLoads {
  private sums = new Map<Part, V[]>()
  sample(board: Board, after: PhysicalState['bodies'], forces: Record<string, Wrench>, dt: number) {
    for (const p of board.parts) {
      if (p.locked || p.loose || p.panel || p.mount || p.ejected || flexible(p)) continue
      const w = forces[p.id]
      const hinged = isPivotBody(p)
      const root = carrier(board, p)
      if (!hinged && !w && !after[root.id]) continue
      const props = properties(board, p)
      const mass = hinged ? props.mass : massOf(p)
      const force = new V(...(w?.force ?? []))
      const torque = new V(...(w?.torque ?? []))
      const c = center(board, p)
      const pose = poseOf(board, p)
      const before = board.runtime?.bodies[root.id],
        next = after[root.id]
      if (before && next) {
        // Subtract free acceleration. A hand moving an unconstrained
        // assembly loads a stud only by the mass it actually has to pull.
        const end = { ...board, runtime: { ...board.runtime!, bodies: after } }
        const dv = motionAt(end, p, center(end, p)).velocity.sub(motionAt(board, p, c).velocity)
        force.addScaledVector(dv, -mass / dt)
        force.y -= mass * 30 * (board.gravity ?? 1)
        const q = new Quaternion().setFromRotationMatrix(pose)
        const angular = new V(...next.angular)
          .sub(new V(...before.angular))
          .applyQuaternion(q.clone().invert())
        torque.addScaledVector(
          angular.multiply(new V(...props.inertia)).applyQuaternion(q),
          -mass / (props.mass * dt),
        )
      }
      if (force.length() + torque.length() / 12 < 0.01) continue
      const seats = terminalSeats(board, p)
      if (!seats.length) continue
      const pins = anchorPoints({ ...p, x: 0, z: 0, yaw: 0, turn: 0 })
      const arms = seats.map(({ pin }) => new V(pins[pin * 2], 0, pins[pin * 2 + 1]).applyMatrix4(pose))
      const mean = arms.reduce((a, b) => a.add(b), new V()).divideScalar(arms.length)
      const moment = torque.add(c.sub(mean).cross(force))
      const radius = arms.reduce((r, v) => r + v.sub(mean).lengthSq(), 0)
      const sums = this.sums.get(p) ?? []
      this.sums.set(p, sums)
      for (const [i, s] of seats.entries()) {
        const load = force.clone().divideScalar(arms.length)
        if (radius) load.addScaledVector(moment.clone().cross(arms[i]), 1 / radius)
        ;(sums[s.pin] ??= new V()).addScaledVector(load, dt)
      }
    }
  }
  release(board: Board, runtime: PhysicalState, duration: number) {
    const loads: Load[] = []
    for (const [part, sums] of this.sums)
      sums.forEach((sum, pin) => {
        const value = sum.length() / duration
        if (value > retentionForce) loads.push({ part, pin, value })
      })
    // Release the most loaded socket, then solve the changed mechanism
    // before deciding whether any of the remaining sockets must let go.
    for (const { part, pin } of loads.sort((a, b) => b.value - a.value)) {
      const result = releaseSeat(board, runtime, part, pin)
      if (result) return result
    }
    return { board, runtime }
  }
}

export function releaseSeat(board: Board, runtime: PhysicalState, p: Part, pin: number) {
  const live = { ...board, runtime }
  const seats = terminalSeats(board, p)
  const keep = seats.filter((s) => s.pin !== pin)
  if (p.locked || keep.length === seats.length) return
  const pose = poseOf(live, p)
  const rotation = new Quaternion().setFromRotationMatrix(pose).normalize().toArray()
  const [x, y, z] = new V().setFromMatrixPosition(pose).toArray()
  let part: Part
  if (keep.length) {
    const fit = trialStuds({ ...board, runtime: undefined }, p, keep, true)
    if (!fit || fit.shifts.length) return
    part = { ...fit.part, grab: p.grab }
  } else {
    // Preserve the assembly's authored frame for hard mounts and cables.
    // An empty seat list means its root no longer touches the board.
    part = { ...p, studs: [], releaseRotation: rotation }
  }
  const parts = board.parts.map((q) => (q.id === p.id ? part : q))
  const next = { ...board, parts }
  // A stacked part may have been saved with implicit grid sockets. Before
  // a post loses its grid address, bind its occupant directly to the post.
  // Propagate up the stack when intermediate posts have moved as well.
  const changed = new Set([p.id])
  const posts = new Map<string, StudJoint>()
  const order = board.parts.map((q, i) => ({ q, i })).sort((a, b) => a.q.y - b.q.y)
  for (const { q, i } of order) {
    if (q.id !== p.id && q.y > 0 && posts.size) {
      let converted = false
      const studs = terminalSeats(board, q).map((s) => {
        const joint = posts.get(seatKey(s))
        if (!joint) return s
        converted = true
        return { ...joint, pin: s.pin }
      })
      if (converted) {
        parts[i] = { ...q, studs }
        changed.add(q.id)
      }
    }
    if (!changed.has(q.id)) continue
    const top = contacts(q, true)
    for (let k = 0; k < top.length / 2; k++) {
      const old = topSeat(board, q, k, 0)
      if (!old || old.support) continue
      const replacement = topSeat(next, parts[i], k, 0)
      if (replacement?.support) posts.set(seatKey(old), replacement)
    }
  }
  if (
    !keep.length &&
    !parts.some(
      (q) =>
        q.mount?.host === p.id ||
        q.lead?.ends.some((e) => e.target === p.id) ||
        q.studs?.some((s) => s.support === p.id),
    )
  ) {
    part = {
      ...p,
      loose: true,
      free: true,
      releaseRotation: rotation,
      x,
      y,
      z,
      yaw: wrapYaw(Math.atan2(-pose.elements[2], pose.elements[0]) - (p.turn * Math.PI) / 2),
    }
    delete part.studs
    delete part.boardId
    delete part.under
    parts[parts.findIndex((q) => q.id === p.id)] = part
  }
  // Do not orphan a fitted accessory, invalidate a clip, or drop a
  // dependent joint. Hard fittings are separate from breakable studs.
  try {
    validateDynamics(next)
    if (invalidPlacementIndex(next, 'restore') >= 0) return
  } catch {
    return
  }
  const state = reconcile(next, runtime, board)
  for (const q of board.parts) {
    if (!changed.has(q.id)) continue
    const current = parts.find((v) => v.id === q.id)!
    if (state.bodies[q.id]) {
      const m = poseOf(live, q)
      const { velocity, angular } = motionAt(
        live,
        q,
        new V(...properties(next, current).center).applyMatrix4(m),
      )
      state.bodies[q.id] = {
        position: new V().setFromMatrixPosition(m).toArray(),
        rotation: new Quaternion().setFromRotationMatrix(m).normalize().toArray(),
        velocity: velocity.toArray(),
        angular: angular.toArray(),
      }
    }
    if (runtime.rotors[q.id]) state.rotors[q.id] = runtime.rotors[q.id]
  }
  return { board: next, runtime: state }
}

import { Quaternion, Vector3 as V } from 'three'
import { cableRuns, crossLead, flexible, leadOf, worldNodes, worldBend } from './cables'
import { projectStuds, studPivots } from './studPhysics'
import { panelMass } from './panelPayload'
import { mountIndex } from './mounts'
import type { Board, Part, PhysicalState } from './types'

type Pair = { body?: string; at: V }

// Distance-only limits: a slack cable neither aligns the two normals nor
// transfers impulses. Keep a user's pinned bend in the cable's own face.
export function constrainCables(board: Board, bodies: PhysicalState['bodies']) {
  if (!board.parts.some((p) => p.lead && flexible(p) && crossLead(board, p))) return
  const live = {
    ...board,
    runtime: {
      ...board.runtime,
      rotors: board.runtime?.rotors ?? {},
      reeds: board.runtime?.reeds ?? {},
      bodies,
    },
  }
  const parts = mountIndex(board).byId
  const inverse = new Map<string, number>()
  const weight = (id?: string) => {
    if (!id || !bodies[id]) return 0
    if (!inverse.has(id)) inverse.set(id, 1 / panelMass(board, parts.get(id)!).mass)
    return inverse.get(id)!
  }
  const velocity = (id?: string) => (id && bodies[id] ? new V(...bodies[id].velocity) : new V())
  const shift = (id: string | undefined, force: V, error: number, outward: number) => {
    if (!id || !bodies[id]) return
    const body = bodies[id]
    bodies[id] = {
      ...body,
      position: new V(...body.position).addScaledVector(force, error).toArray(),
      velocity: velocity(id).addScaledVector(force, outward).toArray(),
    }
  }
  const driver = (p: Part, i: number) => {
    const e = leadOf(p).ends[i]
    if (e.face) return e.face.boardId
    const target = e.target && parts.get(e.target)
    if (!target) return p.boardId
    if (target.studs && bodies[target.id]) return target.id
    return target.boardId
  }
  const cables = board.parts.filter((p) => flexible(p) && crossLead(board, p))
  const hinges = new Map(
    studPivots(board)
      .filter((h) => h.part.studs?.length === 1)
      .map((h) => [h.part.id, h]),
  )
  for (let pass = 0; pass < 16; pass++) {
    let corrected = false
    for (const p of cables) {
      for (const [i, [a, b, len]] of cableRuns(p).entries()) {
        const points = worldNodes(live, p)
        const route: Pair[] = [{ body: driver(p, a), at: points[a] }]
        const via = worldBend(live, p, i)
        if (via) route.push({ body: p.boardId, at: via })
        route.push({ body: driver(p, b), at: points[b] })
        // Gradient of the *sum* of segment lengths, accumulated once per
        // body. Anchors on the same body contribute no relative extension.
        const gradients = new Map<string | undefined, V>()
        // A single stud removes translation relative to its host. Split
        // tension into a force on that host and a torque on the free arm.
        const moments = new Map<string, V>()
        const torques = new Map<string, { axis: V; pivot: V; slope: number; inertia: number }>()
        function add(point: Pair, axis: V) {
          let id = point.body
          const h = id && hinges.get(id)
          if (id && h && bodies[id]) {
            const state = bodies[id],
              rotation = new Quaternion(...state.rotation)
            const pivot = h.socket
              .clone()
              .applyQuaternion(rotation)
              .add(new V(...state.position))
            const arm = point.at.clone().sub(pivot)
            const torque = torques.get(id) ?? {
              pivot,
              axis: new V(0, 1, 0).applyQuaternion(rotation),
              slope: 0,
              inertia: 0,
            }
            torque.slope += torque.axis.dot(arm.clone().cross(axis))
            torque.inertia = Math.max(torque.inertia, arm.lengthSq(), 1)
            torques.set(id, torque)
            id = h.panel?.id
          }
          if (id && bodies[id] && parts.get(id)?.panel) {
            // A taut line acts at the clip, not at the center of the panel.
            const state = bodies[id]
            const center = new V(...panelMass(board, parts.get(id)!).center)
              .applyQuaternion(new Quaternion(...state.rotation))
              .add(new V(...state.position))
            const arm = point.at.clone().sub(center)
            moments.set(id, (moments.get(id) ?? new V()).add(arm.cross(axis)))
          }
          gradients.set(id, (gradients.get(id) ?? new V()).add(axis))
        }
        let excess = -len
        for (let j = 1; j < route.length; j++) {
          const from = route[j - 1],
            to = route[j]
          const along = to.at.clone().sub(from.at)
          excess += along.length()
          add(to, along.normalize())
          add(from, along.negate())
        }
        if (excess < 1e-7) continue
        let total = 0,
          speed = 0
        for (const [id, g] of gradients) {
          total += weight(id) * g.lengthSq()
          speed += g.dot(velocity(id))
        }
        for (const [id, t] of torques) {
          total += (weight(id) * t.slope * t.slope) / t.inertia
          speed += t.slope * t.axis.dot(new V(...bodies[id].angular))
        }
        if (total < 1e-9) {
          // At maximum span the first derivative vanishes. Nudge off
          // dead centre so the next solve has a direction to work in.
          const first = torques.entries().next().value
          if (!first) continue
          const [id, t] = first
          t.slope = 1
          total = weight(id) / t.inertia
        }
        // Position projection removes accumulated stretch. For the impulse,
        // include the clips' angular velocity and world inverse inertia.
        let response = total
        for (const [id, moment] of moments) {
          const state = bodies[id]
          const q = new Quaternion(...state.rotation)
          const inv = moment
            .clone()
            .applyQuaternion(q.clone().invert())
            .divide(new V(...panelMass(board, parts.get(id)!).inertia).max(new V(1e-8, 1e-8, 1e-8)))
            .applyQuaternion(q)
          response += inv.dot(moment)
          speed += moment.dot(new V(...state.angular))
          moments.set(id, inv)
        }
        const impulse = Math.max(0, speed) / response
        for (const [id, inv] of moments) {
          const state = bodies[id]
          bodies[id] = { ...state, angular: new V(...state.angular).addScaledVector(inv, -impulse).toArray() }
        }
        for (const [id, t] of torques) {
          const state = bodies[id]
          const factor = (-weight(id) * t.slope) / (t.inertia * total)
          const turn = new Quaternion().setFromAxisAngle(
            t.axis,
            Math.max(-0.25, Math.min(0.25, excess * factor)),
          )
          const lever = new V(...state.position).sub(t.pivot).applyQuaternion(turn)
          const spin = t.axis.clone().multiplyScalar(impulse * total * factor)
          bodies[id] = {
            ...state,
            position: lever.clone().add(t.pivot).toArray(),
            rotation: turn
              .multiply(new Quaternion(...state.rotation))
              .normalize()
              .toArray(),
            angular: new V(...state.angular).add(spin).toArray(),
            velocity: velocity(id).add(spin.cross(lever)).toArray(),
          }
        }
        for (const [id, g] of gradients)
          shift(id, g.multiplyScalar(-weight(id) / total), excess, impulse * total)
        corrected = true
      }
    }
    if (!corrected) break
    if (studPivots(board).length) projectStuds(live, bodies)
  }
}

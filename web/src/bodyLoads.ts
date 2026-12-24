import { Vector3 as V } from 'three'
import { massProp } from './geometry/colliders'
import { carriedParts, panelMass } from './panelPayload'
import { isPivotBody } from './studTypes'
import type { Board, Part, Wrench } from './types'
import { cellPose, poseOf } from './worldModel'

export function carrier(board: Board, p: Part) {
  return (!p.ejected && carriedParts(board).host.get(p.id)) || p
}

export function properties(board: Board, p: Part) {
  return p.panel || isPivotBody(p)
    ? panelMass(board, p)
    : massProp(p.ejected ? 'battery_cell' : p.model, p.empty)
}
export function center(board: Board, p: Part) {
  return new V(...properties(board, p).center).applyMatrix4(cellPose(board, p) ?? poseOf(board, p))
}
export function motionAt(board: Board, p: Part, point: V) {
  const root = carrier(board, p)
  const state = board.runtime?.bodies[root.id]
  const angular = new V(...(state?.angular ?? []))
  const velocity = new V(...(state?.velocity ?? []))
  if (state) velocity.add(angular.clone().cross(point.clone().sub(center(board, root))))
  return { velocity, angular }
}

// Retain each contributor's own wrench for load testing. Bullet consumes
// only the resultant on its body, expressed about the compound's mass center.
export function applyLoad(board: Board, forces: Record<string, Wrench>, p: Part, f: V, t: V, point?: V) {
  const root = carrier(board, p)
  function add(q: Part) {
    const w = (forces[q.id] ??= { force: [0, 0, 0], torque: [0, 0, 0] })
    new V(...w.force).add(f).toArray(w.force)
    const torque = new V(...w.torque).add(t)
    if (point || q !== p) torque.add((point?.clone() ?? center(board, p)).sub(center(board, q)).cross(f))
    torque.toArray(w.torque)
  }
  add(p)
  if (root !== p) add(root)
}

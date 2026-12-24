import { Matrix4 } from 'three'
import { heading } from './studTypes'
import { panelOf } from './panels'
import type { Board, Part } from './types'
import { poseOf } from './worldModel'

// Parts on either face keep their design lattice for wiring and undo. The
// underside reverses rows about the plate's middle and carries its own nets.
export function faceMatrix(board: Board, host: Part, under = false) {
  const frame = poseOf(board, host)
  if (under)
    frame
      .multiply(new Matrix4().makeTranslation(0, -2, (panelOf(host).rows - 1) * 12))
      .multiply(new Matrix4().makeRotationX(Math.PI))
  return frame
    .multiply(new Matrix4().makeRotationY((-host.turn * Math.PI) / 2))
    .multiply(new Matrix4().makeTranslation(-host.x, 0, -host.z))
}

// Map a plate-space point on a component to its live, independently turning body.
export function componentFrame(board: Board, host: Part) {
  const rest = new Matrix4().makeRotationY(heading(host)).setPosition(host.x, host.y, host.z)
  return poseOf(board, host).multiply(rest.invert())
}

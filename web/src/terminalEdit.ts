import { Quaternion, Vector3 } from 'three'
import { contacts } from './board'
import { flexible, validLeads } from './cables'
import { obstruction } from './clearance'
import { drop, groupPlacement, type Placement } from './construction'
import { previewScene } from './pivotDrag'
import { hasAnchor } from './studFit'
import { studFrame, trialStuds, stackedEdits, type Fit } from './studTrial'
import { placementEpsilon, wrapYaw } from './studTypes'
import type { Board, Part, StudJoint } from './types'
import { poseOf } from './worldModel'

export function terminalSeats(board: Board, p: Part): StudJoint[] {
  if (p.panel || p.mount || p.loose || p.free || p.ejected || flexible(p)) return []
  if (p.studs) return p.studs
  const points = contacts(p, false),
    seats: StudJoint[] = []
  for (let i = 0; i < points.length; i += 2) {
    const x = Math.round(points[i] / 12) * 12,
      z = Math.round(points[i + 1] / 12) * 12
    if (hasAnchor(board, p, x, z))
      seats.push({
        pin: i / 2,
        x,
        y: p.y,
        z,
        ...(p.boardId && { boardId: p.boardId }),
        ...(p.under && { under: p.under }),
      })
  }
  return seats
}

function check(board: Board, p: Part, fit?: Fit): Placement {
  if (!fit) return { part: p, valid: false, reason: 'Cannot align without breaking a connection' }
  const edits = stackedEdits(board, [fit.part, ...fit.shifts])
  if (!edits) return { part: p, valid: false, reason: 'Cannot align without breaking a connection' }
  const scene = previewScene(board, edits)
  const result = groupPlacement(scene, edits)
  result.adjusted = fit.shifts.length > 0
  if (!result.valid) {
    const next = drop(scene, edits)
    if (validLeads(next) >= 0) result.reason = 'Beyond cable length'
    for (const item of edits) {
      const hit = obstruction(next, item)
      if (hit) {
        result.conflict = hit.id
        break
      }
    }
  }
  return result
}

export function connectTerminal(board: Board, p: Part, pin: number, target: StudJoint): Placement {
  const points = contacts({ ...p, x: 0, z: 0, yaw: 0, turn: 0 }, false)
  if (
    p.locked ||
    p.mount ||
    p.ejected ||
    p.panel ||
    flexible(p) ||
    !Number.isInteger(pin) ||
    pin < 0 ||
    2 * pin >= points.length ||
    pin !== target.pin ||
    !hasAnchor(board, target, target.x, target.z)
  )
    return { part: p, valid: false, reason: 'Align all terminals with board posts' }
  const at = new Vector3(points[2 * pin], 0, points[2 * pin + 1]).applyMatrix4(poseOf(board, p))
  const dest = new Vector3(target.x, target.y, target.z).applyMatrix4(studFrame(board, target))
  if (at.distanceTo(dest) > 12 + placementEpsilon)
    return { part: p, valid: false, reason: 'Stud out of reach' }
  const keep = terminalSeats(board, p).filter((s) => s.pin !== pin)
  return check(board, p, trialStuds(board, p, [...keep, target], true))
}

export function disconnectTerminal(board: Board, p: Part, pin: number): Placement {
  const seats = terminalSeats(board, p)
  const keep = seats.filter((s) => s.pin !== pin)
  if (p.locked || seats.length === keep.length) return { part: p, valid: false, reason: 'No connection here' }
  if (keep.length) return check(board, p, trialStuds(board, p, keep, true))
  // A final release becomes an electrically isolated rigid body at its
  // current world location, even if its former panel has moved.
  const m = poseOf(board, p),
    at = new Vector3().setFromMatrixPosition(m)
  const part: Part = {
    ...p,
    releaseRotation: new Quaternion().setFromRotationMatrix(m).normalize().toArray(),
    loose: true,
    free: true,
    x: at.x,
    y: at.y,
    z: at.z,
    yaw: wrapYaw(Math.atan2(-m.elements[2], m.elements[0]) - (p.turn * Math.PI) / 2),
  }
  delete part.boardId
  delete part.under
  delete part.studs
  return check(board, p, { part, shifts: [] })
}

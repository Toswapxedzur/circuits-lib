import { Matrix4, Vector3 } from 'three'
import { cablePieces, cableRuns, crossLead, endPoint, linkOverlap, linkPose } from '../cables'
import { endOf, fibreRoute, type FibreRoute } from '../fibre'
import { mountIndex } from '../mounts'
import { faceMatrix } from '../panelPose'
import { poseOf } from '../worldModel'
import type { Board, Part } from '../types'

type Pieces = ReturnType<typeof cablePieces>
type Cable = { part: Part; current: Pieces; previous?: Pieces }
type Jacket = { current?: FibreRoute; previous?: FibreRoute }

// A worker pose encodes the midpoint and the full padded Z axis. Remove
// the overlap before blending joints, then restore it along the new axis.
function joint(pose: Matrix4, sign: number) {
  const axis = new Vector3().setFromMatrixColumn(pose, 2)
  const half = (1 - linkOverlap / axis.length()) * 0.5
  return new Vector3().setFromMatrixPosition(pose).addScaledVector(axis, sign * half)
}

function blend({ part, current, previous }: Cable, alpha: number, offsets?: Vector3[]) {
  if (!previous && !offsets) return current
  return current.map((piece, i) => {
    const { channel, pose } = piece
    if (channel.startsWith('end:')) {
      if (!offsets) return piece
      const at = new Vector3().setFromMatrixPosition(pose).add(offsets[i])
      return { ...piece, pose: pose.clone().setPosition(at) }
    }
    const start = joint(pose, -1)
    const finish = joint(pose, 1)
    if (previous) {
      start.lerp(joint(previous[i].pose, -1), 1 - alpha)
      finish.lerp(joint(previous[i].pose, 1), 1 - alpha)
    }
    if (offsets) {
      const [a, b] = cableRuns(part)[Number(channel.slice(5))]
      if (current[i - 1]?.channel !== channel) start.add(offsets[a])
      if (current[i + 1]?.channel !== channel) finish.add(offsets[b])
    }
    return { ...piece, pose: linkPose(start, finish) }
  })
}

// Retain the two authoritative poses. Sampling never asks the solver for
// a fractional clock, or for an old pose displaced by a worker transfer.
export class LinkMotion {
  private board?: Board
  private alpha = 1
  private cables = new Map<string, Cable>()
  private jackets = new Map<Part, Jacket>()
  private dirty = new Set<string>()
  private moving = new Set<string>()
  private attached = new Set<string>()
  private poses?: ReadonlyMap<string, Matrix4>
  get changed(): ReadonlySet<string> {
    return this.dirty
  }

  private follows(part: Part) {
    const poses = this.poses
    return poses?.size && !poses.has(part.id) && part.lead?.ends.some((e) => e.target && poses.has(e.target))
  }

  sample(board: Board, alpha: number, reset = false, poses?: ReadonlyMap<string, Matrix4>) {
    this.poses = poses
    const old = this.board
    this.board = board
    this.dirty.clear()
    if (
      old?.parts !== board.parts ||
      old.gravity !== board.gravity ||
      old.cols !== board.cols ||
      old.rows !== board.rows
    ) {
      this.cables.clear()
      this.moving.clear()
      this.attached.clear()
      this.jackets.clear()
      this.alpha = 1
      return
    }
    const next = old.runtime !== board.runtime
    const t = reset ? 1 : alpha
    for (const id of this.attached) this.dirty.add(id)
    this.attached.clear()
    if (poses?.size) {
      for (const [id, cable] of this.cables)
        if (this.follows(cable.part)) {
          this.dirty.add(id)
          this.attached.add(id)
        }
    }
    if (!next && t === this.alpha) return
    for (const id of this.moving) {
      this.dirty.add(id)
      if (next || t === 1) this.cables.get(id)!.previous = undefined
    }
    if (next || t === 1) this.moving.clear()
    if (old.runtime?.cords !== board.runtime?.cords)
      for (const [id, cable] of this.cables) {
        const before = old.runtime?.cords?.[id]
        const after = board.runtime?.cords?.[id]
        if (before === after) continue
        const current = cablePieces(board, cable.part)
        if (
          t < 1 &&
          before !== undefined &&
          after !== undefined &&
          after > before &&
          current.length === cable.current.length &&
          current.every((p, i) => p.channel === cable.current[i].channel)
        ) {
          cable.previous = cable.current
          this.moving.add(id)
        }
        cable.current = current
        this.dirty.add(id)
      }
    for (const [part, jacket] of this.jackets) {
      if (next || t === 1) jacket.previous = undefined
      const route = jacket.current
      if (!next || !route) continue
      if (
        endOf(board, part).pose.equals(route.ends[0].pose) &&
        endOf(board, route.target).pose.equals(route.ends[1].pose)
      )
        continue
      jacket.current = fibreRoute(board, part)
      if (t < 1 && route.status === 'connected' && jacket.current?.status === 'connected')
        jacket.previous = route
    }
    this.alpha = t
  }

  private correction(board: Board, part: Part) {
    return this.poses?.get(part.id)?.clone().multiply(poseOf(board, part).invert())
  }

  pieces(visible: Board, part: Part) {
    // Blending a single-face rope cannot align its endpoints with two
    // independently interpolated bodies. Sample both current poses instead.
    if (crossLead(visible, part)) return cablePieces(visible, part)
    const board = this.board ?? visible
    let cable = this.cables.get(part.id)
    if (!cable) {
      cable = { part, current: cablePieces(board, part) }
      this.cables.set(part.id, cable)
    }
    // During an edit only the host moves. Follow its sockets without
    // replaying a rope against a transient board for every display frame.
    if (!this.follows(part)) return blend(cable, this.alpha)
    this.attached.add(part.id)
    const plate = part.boardId && mountIndex(board).byId.get(part.boardId)
    const frame = plate ? faceMatrix(board, plate, part.under) : undefined
    const offsets = part.lead!.ends.map(({ target }, i) => {
      if (!target || !this.poses?.has(target)) return new Vector3()
      const host = mountIndex(board).byId.get(target)!
      const at = endPoint(part, i, board.parts, board)
      const correction = this.correction(visible, host)!
      if (frame) correction.premultiply(frame.clone().invert()).multiply(frame)
      return at.clone().applyMatrix4(correction).sub(at)
    })
    return blend(cable, this.alpha, offsets)
  }

  route(visible: Board, part: Part) {
    const board = this.board ?? visible
    let jacket = this.jackets.get(part)
    if (!jacket) {
      jacket = { current: fibreRoute(board, part) }
      this.jackets.set(part, jacket)
    }
    const { current, previous } = jacket
    if (current?.status !== 'connected') return current
    const a = this.correction(visible, part)
    const b = this.correction(visible, current.target)
    if (!previous && !a && !b) return current
    const ends: FibreRoute['ends'] = [endOf(visible, part), endOf(visible, current.target)]
    const points = current.points.map((p, i) => {
      const v = previous ? p.clone().lerp(previous.points[i], 1 - this.alpha) : p.clone()
      if (!a && !b) return v
      const start = a ? v.clone().applyMatrix4(a) : v.clone()
      return start.lerp(b ? v.applyMatrix4(b) : v, i / (current.points.length - 1))
    })
    // The tips move in arcs as the stand pans. Seat the first and last
    // links along the displayed plug axes, not the chord between samples.
    const last = points.length - 1
    for (const [i, end] of ends.entries()) {
      const correction = i ? b : a
      if (correction) {
        end.pose.premultiply(correction)
        end.at.setFromMatrixPosition(end.pose)
        end.axis.setFromMatrixColumn(end.pose, 2).normalize()
      }
      points[i ? last : 0].copy(end.at).addScaledVector(end.axis, 12)
      points[i ? last - 1 : 1].copy(end.at).addScaledVector(end.axis, 16)
    }
    return { ...current, ends, points }
  }
}

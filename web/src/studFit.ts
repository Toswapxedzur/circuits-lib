import { studFrame, trialStuds, type Fit } from './studTrial'
import { Matrix4, Vector3 as V } from 'three'
import { topSeat, planeOf } from './contactPlane'
import { anchorPoints, contacts, mountHeight } from './board'
import { faceMatrix } from './panelPose'
import { mountIndex } from './mounts'
import { hasPost } from './panels'
import { isPivotBody, captureRadius, placementEpsilon as epsilon } from './studTypes'
import type { Board, Part, StudJoint } from './types'

export type Aim = {
  yaw?: number
  pivotStud?: StudJoint
  suppress?: boolean
  pointer?: V
}
type Address = Pick<StudJoint, 'boardId' | 'under'>
const pitch = 12
const up = new V(0, 1, 0)
const plane = (a: Address, b: Address) => a.boardId === b.boardId && a.under === b.under
const nearest = (n: number) => Math.round(n / pitch) * pitch
export function hasAnchor(board: Board, a: Address & Partial<StudJoint>, x: number, z: number) {
  if (a.support !== undefined || a.post !== undefined) {
    const parent = a.support && mountIndex(board).byId.get(a.support)
    if (
      !parent ||
      !isPivotBody(parent) ||
      parent.loose ||
      !Number.isInteger(a.post) ||
      a.post! < 0 ||
      a.post! * 2 >= contacts(parent, true).length ||
      !plane(a, parent)
    )
      return false
    const pts = contacts(parent, true)
    return (
      parent.y < a.y! &&
      Math.hypot(x - pts[a.post! * 2], z - pts[a.post! * 2 + 1], a.y! - parent.y - mountHeight(parent)) <=
        epsilon
    )
  }
  if (x % pitch || z % pitch || !Number.isFinite(x + z)) return false
  if (!a.boardId)
    return !a.under && !board.noBase && x >= 0 && z >= 0 && x < board.cols * pitch && z < board.rows * pitch
  const host = mountIndex(board).byId.get(a.boardId)
  return !!host?.panel && hasPost(host, x, z, a.under)
}
function frame(board: Board, a: Address) {
  const host = a.boardId && mountIndex(board).byId.get(a.boardId)
  return host ? faceMatrix(board, host, a.under) : new Matrix4()
}

// A joint is a socket on the part and a permanent address on a real board.
// Validate in design space. A free panel may have moved since construction.
export function validJoints(b: Board, p: Part) {
  const joints = p.studs
  if (
    !Array.isArray(joints) ||
    (!joints.length && !p.releaseRotation) ||
    p.loose ||
    p.free ||
    p.mount ||
    p.panel ||
    p.lead
  )
    return false
  const pins = anchorPoints(p),
    seen = new Set<number>()
  if (joints.length > pins.length / 2) return false
  const board = { ...b, runtime: undefined }
  const base = frame(board, p)
  for (const s of joints) {
    if (
      !s ||
      Object.keys(s).some(
        (k) => !['pin', 'x', 'y', 'z', 'boardId', 'under', 'support', 'post'].includes(k),
      ) ||
      !Number.isInteger(s.pin) ||
      s.pin < 0 ||
      s.pin * 2 >= pins.length ||
      seen.has(s.pin) ||
      !(s.boardId === undefined || (typeof s.boardId === 'string' && s.boardId.length > 0)) ||
      !(s.under === undefined || s.under === true) ||
      !Number.isFinite(s.y) ||
      s.y < 0 ||
      s.y > 100000 ||
      (s.support !== undefined && (typeof s.support !== 'string' || s.support === p.id)) ||
      !hasAnchor(b, s, s.x, s.z)
    )
      return false
    seen.add(s.pin)
    const socket = new V(pins[2 * s.pin], p.y, pins[2 * s.pin + 1])
    if (plane(p, s)) {
      if (socket.distanceTo(new V(s.x, s.y, s.z)) > epsilon) return false
    } else {
      if (s === joints[0] || p.boardId === s.boardId) return false
      const other = frame(board, s)
      if (
        socket.applyMatrix4(base).distanceTo(new V(s.x, s.y, s.z).applyMatrix4(other)) > epsilon ||
        up.clone().transformDirection(base).dot(up.clone().transformDirection(other)) < 1 - epsilon
      )
        return false
    }
  }
  return true
}

// Real stacked posts may have different local heights at the two ends.
const stackCache = new WeakMap<Part[], Map<string, Set<number>>>()
function stackLevels(board: Board, face: Address, x: number, z: number) {
  let levels = stackCache.get(board.parts)
  if (!levels) {
    levels = new Map()
    for (const q of board.parts) {
      if (q.loose || q.mount || q.panel || q.lead) continue
      const pts = contacts(q, true)
      for (let i = 0; i < pts.length; i += 2) {
        const s = topSeat(board, q, i / 2, 0)
        if (!s || s.support) continue
        const key = planeOf(s) + '|' + s.x + ',' + s.z
        if (!levels.has(key)) levels.set(key, new Set())
        levels.get(key)!.add(s.y)
      }
    }
    stackCache.set(board.parts, levels)
  }
  return levels.get(planeOf(face) + '|' + x + ',' + z) ?? []
}
type Seat = { joint: StudJoint; distance: number; pointerGap: number }

// Discover candidates in live 3D space before any rotation or correction.
// Only a real post within reach can start a solve.
export function* studFits(board: Board, part: Part, first: StudJoint, aim: Aim): Generator<Fit, void> {
  const points = anchorPoints(part),
    candidates: Seat[] = []
  const inverse = studFrame(board, first).invert()
  const origin = new V(first.x, first.y, first.z)
  const reach = captureRadius + epsilon
  function visit(host?: Part, under?: true) {
    const a = { boardId: host?.id, under }
    if (first.support) return
    const same = plane(first, a)
    if (!same && a.boardId === first.boardId) return
    const local = same ? new Matrix4() : inverse.clone().multiply(frame(board, a))
    const toFace = local.clone().invert()
    for (let i = 0; i < points.length; i += 2) {
      if (i === first.pin * 2) continue
      const at = new V(points[i], first.y, points[i + 1])
      const target = at.clone().applyMatrix4(toFace)
      for (let x = nearest(target.x - reach); x <= target.x + reach; x += pitch)
        for (let z = nearest(target.z - reach); z <= target.z + reach; z += pitch) {
          if (!hasAnchor(board, a, x, z)) continue
          for (const y of new Set([0, ...stackLevels(board, a, x, z)])) {
            const post = new V(x, y, z).applyMatrix4(local)
            const distance = post.distanceTo(at)
            if (distance > reach || (aim.suppress && distance > epsilon)) continue
            const pointerGap = aim.pointer ? post.sub(origin).distanceTo(aim.pointer) : distance
            const joint: StudJoint = {
              pin: i / 2,
              x,
              y,
              z,
              ...(host && { boardId: host.id }),
              ...(under && { under }),
            }
            candidates.push({ joint, distance, pointerGap })
          }
        }
    }
  }
  if (!board.noBase) visit()
  for (const h of board.parts)
    if (h.panel) {
      visit(h)
      if (h.panel.faces === 2) visit(h, true)
    }
  for (const parent of board.parts) {
    if (parent.id === part.id || !isPivotBody(parent)) continue
    const pins = contacts(parent, true)
    for (let k = 0; k < pins.length; k += 2) {
      const seat = topSeat(board, parent, k / 2, 0)
      if (!seat?.support) continue
      const pos = new V(seat.x, seat.y, seat.z).applyMatrix4(studFrame(board, seat)).applyMatrix4(inverse)
      for (let i = 0; i < points.length; i += 2) {
        if (i === first.pin * 2) continue
        const distance = pos.distanceTo(new V(points[i], first.y, points[i + 1]))
        if (distance > reach || (aim.suppress && distance > epsilon)) continue
        candidates.push({
          joint: { ...seat, pin: i / 2 },
          distance,
          pointerGap: aim.pointer ? pos.clone().sub(origin).distanceTo(aim.pointer) : distance,
        })
      }
    }
  }
  candidates.sort(
    (a, b) =>
      a.distance - b.distance ||
      a.pointerGap - b.pointerGap ||
      a.joint.pin - b.joint.pin ||
      (a.joint.boardId ?? '').localeCompare(b.joint.boardId ?? ''),
  )
  for (const chosen of candidates) {
    const fit = trialStuds(board, part, [first, chosen.joint])
    if (!fit) continue
    const next = fit.part,
      joints = next.studs!
    // Other coincident pins can close too, without moving either fitted post.
    if (points.length > 4) {
      const edits = new Map(fit.shifts.map((p) => [p.id, p]))
      const scene = edits.size ? { ...board, parts: board.parts.map((q) => edits.get(q.id) ?? q) } : board
      for (const { joint } of candidates) {
        if (joints.some((s) => s.pin === joint.pin)) continue
        if (validJoints(scene, { ...next, studs: [...joints, joint] })) joints.push(joint)
      }
    }
    if (
      !joints.some((s) => s.support) &&
      !next.yaw &&
      joints.length * 2 === points.length &&
      joints.every((s) => plane(s, first))
    )
      delete next.studs
    yield fit
  }
  // A failed additional constraint never changes the held pivot.
  const next = { ...part, studs: [first] }
  if (!first.support && points.length === 2 && !part.yaw) yield { part, shifts: [] }
  else yield { part: next, shifts: [] }
}

export function fitStuds(board: Board, part: Part, first: StudJoint, aim: Aim) {
  return studFits(board, part, first, aim).next().value!
}

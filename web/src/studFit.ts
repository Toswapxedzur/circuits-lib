import { Matrix4, Vector3 as V } from 'three'
import { anchorPoints } from './board'
import { faceMatrix } from './panelPose'
import { mountIndex } from './mounts'
import { hasPost } from './panels'
import { wrapYaw, captureRadius, placementEpsilon as epsilon } from './studTypes'
import type { Board, Part, StudJoint } from './types'

export type Aim = {
  yaw?: number
  pivotStud?: StudJoint
  suppress?: boolean
  pointer?: V
  outsideGrip?: boolean
}
type Address = Pick<StudJoint, 'boardId' | 'under'>
const pitch = 12,
  vertical = (4 * Math.PI) / 180,
  horizontal = (8 * Math.PI) / 180
const up = new V(0, 1, 0)
const plane = (a: Address, b: Address) => a.boardId === b.boardId && a.under === b.under
const nearest = (n: number) => Math.round(n / pitch) * pitch
export function hasAnchor(board: Board, a: Address, x: number, z: number) {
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
  if (!Array.isArray(joints) || !joints.length || p.loose || p.free || p.mount || p.panel || p.lead)
    return false
  const pins = anchorPoints(p),
    seen = new Set<number>()
  if (joints.length > pins.length / 2) return false
  const board = { ...b, runtime: undefined }
  const base = frame(board, p)
  for (const s of joints) {
    if (
      !s ||
      Object.keys(s).some((k) => !['pin', 'x', 'y', 'z', 'boardId', 'under'].includes(k)) ||
      !Number.isInteger(s.pin) ||
      s.pin < 0 ||
      s.pin * 2 >= pins.length ||
      seen.has(s.pin) ||
      !(s.boardId === undefined || (typeof s.boardId === 'string' && s.boardId.length > 0)) ||
      !(s.under === undefined || s.under === true) ||
      !Number.isFinite(s.y) ||
      s.y < 0 ||
      s.y > 100000 ||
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

type Seat = { joint: StudJoint; delta: number; shifts: Part[]; cost: number; pointerGap: number }
function seat(
  host: Part | undefined,
  under: true | undefined,
  pin: number,
  x: number,
  y: number,
  z: number,
): StudJoint {
  return { pin, x, y, z, ...(host && { boardId: host.id }), ...(under && { under }) }
}

// A secondary socket sweeps a circle around the held socket. Only inspect
// the small neighborhood of its requested position. Compute an exact yaw, never stretch or round a component.
export function* studFits(
  board: Board,
  part: Part,
  first: StudJoint,
  aim: Aim,
): Generator<{ part: Part; shifts: Part[] }, void> {
  const origin = new V(first.x, first.y, first.z)
  const points = anchorPoints(part)
  const primary = frame(board, first),
    inverse = primary.clone().invert()
  const candidates: Seat[] = []
  const hosts = board.parts.filter((p) => p.panel)
  const locked = (host: Part) =>
    host.locked ||
    board.parts.some(
      (q) =>
        q.id !== part.id &&
        ((q.locked && q.boardId === host.id) ||
          (q.studs?.some((s) => s.boardId === host.id) && q.studs.some((s) => s.boardId !== host.id))),
    )
  const design = { ...board, runtime: undefined }
  const designPrimary = frame(design, first)
  const home = origin.clone().applyMatrix4(designPrimary)
  const liveOrigin = origin.clone().applyMatrix4(primary)
  const firstHost = hosts.find((h) => h.id === first.boardId)
  const canMove = (host?: Part) => !!host?.loose && !locked(host)
  // Keep logical addresses stable while recording the actual alignment at
  // the instant of attachment. Limits apply to live motion, not distance
  // travelled since reset. A pre-existing linkage must stay closed too.
  function align(second: StudJoint, v: V, r: number, host?: Part) {
    const end = new V(second.x, second.y, second.z)
    const radial = v.clone().setY(0).setLength(r)
    const restEnd = end.clone().applyMatrix4(frame(design, second))
    if (
      home
        .clone()
        .add(radial.clone().transformDirection(designPrimary).multiplyScalar(r))
        .distanceTo(restEnd) < epsilon &&
      up
        .clone()
        .transformDirection(designPrimary)
        .distanceTo(up.clone().transformDirection(frame(design, second))) < epsilon
    )
      return []
    if (first.under || second.under) return
    const shifts: Part[] = []
    function record(h: Part, point: V, dest: V, yaw: number) {
      const base = dest.clone().sub(
        point
          .clone()
          .sub(new V(h.x, 0, h.z))
          .applyAxisAngle(up, yaw),
      )
      const offset: [number, number] = [base.x - h.x, base.z - h.z]
      const floor = h.panel?.faces === 2 ? 1 : 0
      if (base.y < floor - 0.005 || offset.some((d) => Math.abs(d) > 100000)) return false
      shifts.push({ ...h, y: Math.max(floor, base.y), panelOffset: offset, yaw })
      return true
    }
    function yawOf(a: Address) {
      const axis = new V(1, 0, 0).transformDirection(frame(board, a))
      return Math.atan2(-axis.z, axis.x) || 0
    }
    const moveFirst = canMove(firstHost),
      moveSecond = canMove(host)
    const yaw = moveFirst ? yawOf(first) : (firstHost?.yaw ?? 0)
    const span = radial.applyAxisAngle(up, yaw)
    let start = moveFirst ? liveOrigin.clone() : home.clone()
    if (!moveSecond) start = restEnd.clone().sub(span)
    if (moveFirst && firstHost) {
      start.y = Math.max(start.y, (firstHost.panel?.faces === 2 ? 1 : 0) + first.y)
      if (start.distanceTo(liveOrigin) > captureRadius + epsilon || !record(firstHost, origin, start, yaw))
        return
    } else if (start.distanceTo(home) > epsilon) return
    const target = start.add(span)
    if (moveSecond && host) {
      if (
        target.distanceTo(end.clone().applyMatrix4(frame(board, second))) > captureRadius + 0.005 ||
        !record(host, end, target, yawOf(second))
      )
        return
    } else if (target.distanceTo(restEnd) > epsilon) return
    return shifts
  }
  function visit(host?: Part, under?: true) {
    const a = { boardId: host?.id, under }
    const same = plane(first, a)
    if (!same && host?.id === first.boardId) return
    const local = same ? new Matrix4() : inverse.clone().multiply(frame(board, a))
    // Sleeping Bullet bodies can retain a few ten-thousandths of a pixel
    // of contact error. Resolve those to the authored mating frames, so a
    // second link never tries to move an already constrained assembly.
    if (!same && board.runtime) {
      const rest = frame(design, first).invert().multiply(frame(design, a))
      const displacement = new V()
        .setFromMatrixPosition(local)
        .distanceTo(new V().setFromMatrixPosition(rest))
      if (
        displacement < 0.005 &&
        [0, 1, 2, 4, 5, 6, 8, 9, 10].every((i) => Math.abs(local.elements[i] - rest.elements[i]) < 0.00001)
      )
        local.copy(rest)
    }
    const normal = up.clone().transformDirection(local)
    const tilt = normal.angleTo(up)
    if (tilt > vertical + epsilon) return
    const toFace = local.clone().invert()
    for (let i = 0; i < points.length; i += 2) {
      if (i / 2 === first.pin) continue
      const dx = points[i] - first.x,
        dz = points[i + 1] - first.z
      const r = Math.hypot(dx, dz)
      if (r < epsilon) continue
      const target = new V(points[i], part.y, points[i + 1]).applyMatrix4(toFace)
      const center = target
      const reach = captureRadius + epsilon
      const y = Math.max(0, Math.round(target.y / 5) * 5)
      const level = same ? first.y : Math.abs(target.y - first.y) <= 2 ? first.y : y
      for (let x = nearest(center.x - reach); x <= center.x + reach + epsilon; x += pitch)
        for (let z = nearest(center.z - reach); z <= center.z + reach + epsilon; z += pitch) {
          if (!hasAnchor(board, a, x, z)) continue
          const v = new V(x, level, z).applyMatrix4(local).sub(origin)
          const length = Math.hypot(v.x, v.z)
          if (
            !length ||
            Math.abs(length - r) > captureRadius + epsilon ||
            Math.abs(v.y) > 2 + epsilon ||
            Math.abs(Math.atan2(v.y, length)) > vertical + epsilon
          )
            continue
          const delta = wrapYaw(Math.atan2(dz, dx) - Math.atan2(v.z, v.x))
          if (Math.abs(delta) > horizontal + epsilon) continue
          // Test before correcting yaw or moving either host. On long parts
          // even a small angular error can miss the intended stud entirely.
          const error = Math.hypot(v.x - dx, v.y, v.z - dz)
          if (error > reach) continue
          // The pointer chooses the driving socket. Other sockets that
          // coincide in the same fitted pose may still connect.
          const pointerGap = aim.pointer ? v.distanceTo(aim.pointer) : error
          const cost = Math.hypot(r - length, v.y)
          if (
            cost > captureRadius + epsilon ||
            (aim.suppress && (cost > epsilon || tilt > epsilon || Math.abs(delta) > epsilon))
          )
            continue
          const joint = seat(host, under, i / 2, x, level, z)
          if (same && cost > epsilon) continue
          const shifts = same ? [] : align(joint, v, r, host)
          if (shifts) candidates.push({ joint, delta, shifts, pointerGap, cost: error })
        }
    }
  }
  if (!aim.outsideGrip) {
    if (!board.noBase) visit()
    for (const h of hosts) {
      visit(h)
      if (h.panel!.faces === 2) visit(h, true)
    }
  }
  candidates.sort(
    (a, b) =>
      a.pointerGap - b.pointerGap ||
      a.cost - b.cost ||
      Math.abs(a.delta) - Math.abs(b.delta) ||
      a.shifts.length - b.shifts.length ||
      a.joint.pin - b.joint.pin ||
      (a.joint.boardId ?? '').localeCompare(b.joint.boardId ?? ''),
  )
  // Try each eligible fit in order, then the actual free hand position.
  // The placement caller performs the complete collision check for each.
  for (const chosen of [...candidates, undefined]) {
    if (chosen && chosen.pointerGap > captureRadius + epsilon) continue
    const delta = chosen?.delta ?? 0
    const joints = [first]
    const shifts: Part[] = []
    for (const c of chosen ? [chosen, ...candidates] : []) {
      if (c.pointerGap > captureRadius + epsilon && c.shifts.length) continue
      if (Math.abs(wrapYaw(c.delta - delta)) > epsilon || joints.some((j) => j.pin === c.joint.pin)) continue
      if (
        c.shifts.some((h) =>
          shifts.some(
            (q) =>
              q.id === h.id &&
              (Math.abs(q.y - h.y) > epsilon ||
                q.panelOffset!.some((d, i) => Math.abs(d - h.panelOffset![i]) > epsilon)),
          ),
        )
      )
        continue
      for (const h of c.shifts) if (!shifts.some((q) => q.id === h.id)) shifts.push(h)
      joints.push(c.joint)
    }
    const yaw = wrapYaw((part.yaw ?? 0) + delta)
    const v = new V(part.x - first.x, 0, part.z - first.z).applyAxisAngle(up, delta)
    const next = { ...part, x: first.x + v.x, z: first.z + v.z }
    if (Math.abs(yaw) < 1e-11) delete next.yaw
    else next.yaw = yaw
    if (!next.yaw && joints.length * 2 === points.length && joints.every((s) => plane(s, first)))
      delete next.studs
    else next.studs = joints
    yield { part: next, shifts }
    // An exact seat with no corrections has the same solid geometry as
    // the raw single-pivot pose.
    if (chosen && Math.abs(delta) < 1e-11 && !shifts.length) break
  }
}

export function fitStuds(board: Board, part: Part, first: StudJoint, aim: Aim) {
  return studFits(board, part, first, aim).next().value!
}

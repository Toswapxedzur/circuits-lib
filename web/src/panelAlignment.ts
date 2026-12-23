import { Vector3 } from 'three'
import { anchorPoints } from './board'
import { groupPlacement, transform, type Placement } from './construction'
import { initialPlate, hasPost, panelOf, panelOrigin, quarter, spin } from './panels'
import { faceMatrix } from './panelPose'
import { previewScene } from './pivotDrag'
import {
  heading,
  wrapYaw,
  type StudJoint,
  captureRadius as reach,
  placementEpsilon as eps,
} from './studTypes'
import type { Board, Part } from './types'
import { poseOf } from './worldModel'

const pitch = 12,
  tolerance = (Math.PI * 8) / 180,
  vertical = Math.cos((Math.PI * 4) / 180)
type Pose = { x: number; y: number; z: number; angle: number }
type Site = { part: Part; pin: number; point: Vector3; under?: true; locked?: StudJoint }
type Match = { site: Site; u: number; v: number }
type Candidate = { pose: Pose; matches: Match[]; error: number; furthest: number }

// A face has a design lattice and an independent world pose. Keep wiring and
// copies on that lattice even for a panel placed at a fractional coordinate.
function post(panel: Part, u: number, v: number, under?: true) {
  const [dx, dz] = quarter(u, under ? (panelOf(panel).rows - 1) * pitch - v : v, panel.turn)
  return { x: panel.x + dx, z: panel.z + dz }
}
// A pin can swing in the simulation between placing a component and
// bringing another board to it. Save its present angle about the first post
// before seating a second socket, without retaining transient solver drift.
function liveSwing(board: Board, p: Part, pins: number[], matrix: ReturnType<typeof poseOf>) {
  if (p.studs?.length !== 1 || !board.runtime?.bodies[p.id]) return p
  const first = p.studs[0]
  if (first.boardId) {
    const host = board.parts.find((item) => item.id === first.boardId)
    if (!host) return p
    matrix = faceMatrix(board, host, first.under).invert().multiply(matrix)
  }
  const axis = new Vector3(1, 0, 0).transformDirection(matrix)
  const angle = Math.atan2(-axis.z, axis.x)
  const yaw = wrapYaw(angle - (p.turn * Math.PI) / 2)
  const [x, z] = spin(pins[first.pin * 2], pins[first.pin * 2 + 1], angle)
  return { ...p, x: first.x - x, z: first.z - z, yaw: Math.abs(yaw) < eps ? undefined : yaw }
}
function panelSites(board: Board, parts: Part[], proposed: Pose) {
  const panel = parts[0],
    onBoard = new Set(parts.map((p) => p.id))
  const fn = panelOf(panel)
  const sites: Site[] = []
  for (const part of board.parts) {
    if (!part.studs?.length) continue
    // A connection crossing the moving set remains attached to its original post.
    const hasOutside = part.studs.some((s) => !s.boardId || !onBoard.has(s.boardId))
    if (!hasOutside) continue
    const existing = part.studs.filter((s) => s.boardId === panel.id)
    if (existing.length) {
      const frame = faceMatrix({ ...board, runtime: undefined }, panel)
      for (const locked of existing) {
        const transform = locked.under ? faceMatrix({ ...board, runtime: undefined }, panel, true) : frame
        const point = new Vector3(locked.x, locked.y, locked.z).applyMatrix4(transform)
        sites.push({ part, pin: locked.pin, point, under: locked.under, locked })
      }
      continue
    }
    if (onBoard.has(part.id) || part.locked) continue
    const pins = anchorPoints({ ...part, x: 0, z: 0, turn: 0, yaw: 0 })
    if (pins.length <= 2 * part.studs.length) continue
    let matrix = poseOf(board, part)
    const normal = new Vector3(0, 1, 0).transformDirection(matrix)
    const under = normal.y < 0 ? true : undefined
    if (under && fn.faces !== 2) continue
    const current = liveSwing(board, part, pins, matrix)
    if (current !== part) matrix = poseOf(previewScene(board, [current]), current)
    for (let pin = 0; pin * 2 < pins.length; pin++) {
      if (part.studs.some((j) => j.pin === pin)) continue
      const point = new Vector3(pins[2 * pin], 0, pins[2 * pin + 1]).applyMatrix4(matrix)
      if (Math.abs(point.y - proposed.y + (under ? 2 : 0)) > reach + eps) continue
      if (
        Math.hypot(point.x - proposed.x, point.z - proposed.z) >
        Math.hypot(fn.cols - 1, fn.rows - 1) * pitch + reach
      )
        continue
      sites.push({ part: current, pin, point, under })
    }
  }
  return sites
}
function nearest(panel: Part, site: Site, pose: Pose, limit: number): Match | undefined {
  if (site.locked) {
    const locked = site.locked
    const [u, w] = quarter(locked.x - panel.x, locked.z - panel.z, -panel.turn)
    return { site, u, v: site.under ? (panelOf(panel).rows - 1) * pitch - w : w }
  }
  const [x, z] = spin(site.point.x - pose.x, site.point.z - pose.z, -pose.angle)
  const u = Math.round(x / pitch) * pitch,
    v = Math.round(z / pitch) * pitch
  if (Math.hypot(x - u, z - v) > limit + eps) return
  const address = post(panel, u, v, site.under)
  if (!hasPost(panel, address.x, address.z, site.under)) return
  return { site, u, v }
}
function height(site: Site) {
  return site.point.y + (site.under ? 2 : 0) + (site.under ? 1 : -1) * (site.locked?.y ?? 0)
}
function seat(match: Match, angle: number): Pose {
  const [dx, dz] = spin(match.u, match.v, angle)
  const { site } = match
  return { x: site.point.x - dx, z: site.point.z - dz, y: height(site), angle }
}
function distance(a: Pose, b: Pose) {
  return Math.hypot(a.x - b.x, a.z - b.z)
}
// Look along the exact circle swept by the second socket. Only lattice
// vectors of that length can mate, even when a nearby post is within reach.
function secondAngles(panel: Part, first: Match, second: Site, angle: number, add: (a: number) => void) {
  const { cols, rows } = panelOf(panel)
  const dx = second.point.x - first.site.point.x,
    dz = second.point.z - first.site.point.z
  const radius = Math.hypot(dx, dz) / pitch
  if (radius < eps || radius > Math.hypot(cols - 1, rows - 1) + eps) return
  const [start] = spin(dx / pitch, dz / pitch, -angle)
  // When both posts can move, their initial errors may point in opposite directions.
  const correction = first.site.locked ? reach : 2 * reach
  const spread = correction / pitch
  const min = Math.max(-first.u / pitch, Math.ceil(start - spread - eps))
  const max = Math.min(cols - 1 - first.u / pitch, Math.floor(start + spread + eps))
  for (let i = min; i <= max; i++) {
    const j = Math.round(Math.sqrt(Math.max(0, radius * radius - i * i)))
    if (Math.abs(Math.hypot(i, j) - radius) * pitch > eps) continue
    for (const k of j ? [j, -j] : [0]) {
      if (first.v / pitch + k < 0 || first.v / pitch + k >= rows) continue
      const a = wrapYaw(Math.atan2(k, i) - Math.atan2(dz, dx))
      const delta = Math.abs(wrapYaw(a - angle))
      if (2 * radius * pitch * Math.sin(delta / 2) <= correction + eps) add(a)
    }
  }
}

// Align flush edges and their stud spacing. An edge match never creates
// a joint or an electrical connection.
function alignEdges(board: Board, parts: Part[], pose: Pose, add: (pose: Pose, error: number) => void) {
  const { cols, rows } = panelOf(parts[0])
  const panels = board.parts.filter((q) => q.panel && !parts.some((p) => p.id === q.id))
  if (!board.noBase) panels.push(initialPlate(board))
  for (const host of panels) {
    const frame = poseOf(board, host)
    const normal = new Vector3(0, 1, 0).transformDirection(frame)
    if (normal.y < vertical) continue
    const origin = new Vector3().setFromMatrixPosition(frame)
    if (Math.abs(origin.y - pose.y) > 2 + eps) continue
    const axis = new Vector3(1, 0, 0).transformDirection(frame)
    const angle = Math.atan2(-axis.z, axis.x)
    const steps = Math.round((pose.angle - angle) / (Math.PI / 2))
    const corrected = angle + (steps * Math.PI) / 2
    if (Math.abs(corrected - pose.angle) > tolerance + eps) continue
    const { cols: w, rows: d } = panelOf(host)
    const [ex, ez] = quarter(cols - 1, rows - 1, steps)
    // Check all corners so rotation around the closest edge doesn't pull
    // the opposite edge of a long board out of range.
    for (const u of [0, (cols - 1) * pitch])
      for (const v of [0, (rows - 1) * pitch]) {
        const [dx, dz] = spin(u, v, pose.angle)
        const [a, b] = spin(pose.x + dx - origin.x, pose.z + dz - origin.z, -angle)
        const [du, dv] = quarter(u, v, steps)
        const x = Math.round(a / pitch),
          z = Math.round(b / pitch)
        const error = Math.hypot(a - x * pitch, b - z * pitch)
        if (error > reach + eps) continue
        const left = x - du / pitch + Math.min(0, ex),
          right = left + Math.abs(ex)
        const back = z - dv / pitch + Math.min(0, ez),
          front = back + Math.abs(ez)
        if (
          !(
            ((right === -1 || left === w) && front >= 0 && back < d) ||
            ((front === -1 || back === d) && right >= 0 && left < w)
          )
        )
          continue
        const [ox, oz] = spin(x * pitch - du, z * pitch - dv, angle)
        add({ x: origin.x + ox, y: pose.y, z: origin.z + oz, angle: corrected }, error)
      }
  }
}

export function alignPanel(
  board: Board,
  parts: Part[],
  pose: Pose,
  turn: number,
  suppress: boolean,
  grab?: Vector3,
): Placement {
  const panel = parts[0],
    shape = panelOf(panel)
  const all = panelSites(board, parts, pose)
  const locked = all.filter((s) => s.locked)
  const sites = suppress ? locked : all
  const candidates: Candidate[] = []
  const seen = new Set<string>()
  function offer(next: Pose, error: number, edge = false) {
    if ((shape.fixed && Math.abs(next.y) > eps) || next.y < (shape.faces === 2 ? 1 : 0) - eps) return
    if (Math.abs(next.y) < eps) next.y = 0
    const key = [next.x, next.z, next.y, wrapYaw(next.angle)].map((n) => n.toFixed(7)).join('/')
    if (seen.has(key)) return
    const matches: Match[] = []
    let closest = Infinity,
      furthest = 0
    for (const site of sites) {
      const m = nearest(panel, site, next, 0)
      if (m && Math.abs(height(site) - next.y) < eps && distance(next, seat(m, next.angle)) < eps) {
        if (!site.locked) {
          const [dx, dz] = spin(m.u, m.v, pose.angle)
          const gap = Math.hypot(pose.x + dx - site.point.x, pose.z + dz - site.point.z, pose.y - next.y)
          if (gap > reach + eps) continue
          closest = Math.min(closest, gap)
          furthest = Math.max(furthest, gap)
        }
        matches.push(m)
      } else if (site.locked) return
    }
    if (!edge && !matches.length) return
    seen.add(key)
    candidates.push({
      pose: next,
      matches,
      error: Number.isFinite(closest)
        ? closest
        : error + Math.abs(wrapYaw(next.angle - pose.angle)) * pitch + Math.abs(next.y - pose.y),
      furthest,
    })
  }
  for (const site of locked.length ? locked.slice(0, 1) : sites) {
    const first = nearest(panel, site, pose, reach)
    if (!first) continue
    let angle = pose.angle
    if (site.locked && grab && locked.length === 1 && Math.abs(wrapYaw(angle - heading(panel))) < eps) {
      const [x, z] = panelOrigin(panel)
      const ax = grab.x - site.point.x,
        az = grab.z - site.point.z
      if (Math.hypot(ax, az) > eps) angle += Math.atan2(az, ax) - Math.atan2(az + pose.z - z, ax + pose.x - x)
    }
    const error = distance(pose, seat(first, pose.angle))
    offer(seat(first, angle), error)
    for (const second of sites) {
      if (second === site) continue
      secondAngles(panel, first, second, angle, (a) => offer(seat(first, a), error))
    }
  }
  if (!suppress && !locked.length)
    alignEdges(board, parts, pose, (target, error) => offer(target, error, true))
  candidates.sort(
    (a, b) =>
      Number(b.matches.length > locked.length) - Number(a.matches.length > locked.length) ||
      (Math.abs(a.error - b.error) > eps ? a.error - b.error : 0) ||
      b.matches.length - a.matches.length ||
      a.furthest - b.furthest,
  )
  if (!locked.length) candidates.push({ pose, matches: [], error: 0, furthest: 0 })
  let invalid: Placement | undefined
  for (const candidate of candidates) {
    const result = commitPose(board, parts, turn, candidate)
    if (result.valid) return result
    invalid ??= result
  }
  return invalid ?? { part: panel, valid: false, reason: 'This space is occupied' }
}

// Rebase each plate to the nearest design grid after spinning the assembly
// as a whole. Its payload, sockets and foreign cable clips use the same shift.
function arrange(parts: Part[], turn: number, pose: Pose) {
  const moved = transform(parts, pose.x, pose.z, turn)
  const [ox, oz] = panelOrigin(parts[0])
  const delta = pose.angle - heading(parts[0])
  const shifts = new Map<string, [number, number]>()
  for (const [i, p] of moved.entries()) {
    if (!p.panel) continue
    const prior = parts[i]
    const [px, pz] = panelOrigin(prior)
    const [dx, dz] = spin(px - ox, pz - oz, delta)
    const x = pose.x + dx,
      z = pose.z + dz
    const u = Math.round(x / pitch) * pitch,
      v = Math.round(z / pitch) * pitch
    if (u !== p.x || v !== p.z) shifts.set(p.id, [u - p.x, v - p.z])
    p.x = u
    p.z = v
    p.y = prior.y + pose.y - parts[0].y
    const yaw = wrapYaw(heading(prior) + delta - (p.turn * Math.PI) / 2)
    if (Math.abs(yaw) > eps) p.yaw = yaw
    else delete p.yaw
    if (Math.hypot(x - u, z - v) > eps) p.panelOffset = [x - u, z - v]
    else delete p.panelOffset
  }
  if (shifts.size) {
    const shift = <T extends { boardId?: string; x: number; z: number }>(q: T) => {
      const amount = q.boardId && shifts.get(q.boardId)
      return amount ? { ...q, x: q.x + amount[0], z: q.z + amount[1] } : q
    }
    for (const [i, p] of moved.entries()) {
      const q = shift(p)
      if (p.studs) q.studs = p.studs.map(shift)
      if (p.lead)
        q.lead = { ...p.lead, ends: p.lead.ends.map((e) => (e.face ? { ...e, face: shift(e.face) } : e)) }
      moved[i] = q
    }
  }
  return moved
}

function commitPose(board: Board, parts: Part[], turn: number, { pose, matches }: Candidate) {
  const moved = arrange(parts, turn, pose)
  const panel = moved[0]
  const changed = new Map(moved.map((p) => [p.id, p]))
  // A lead can live on the opposite board. Preserve the other end's post
  // index on the moving panel, then let normal cable length checks decide.
  const plates = new Map(parts.filter((p) => p.panel).map((p) => [p.id, p]))
  for (const q of board.parts) {
    if (changed.has(q.id) || !q.lead?.ends.some((e) => e.face?.boardId && plates.has(e.face.boardId)))
      continue
    const ends = q.lead.ends.map((e) => {
      const id = e.face?.boardId
      if (!id || !e.face) return e
      const prior = plates.get(id)
      if (!prior) return e
      const next = changed.get(id)!
      const [dx, dz] = quarter(e.face.x - prior.x, e.face.z - prior.z, next.turn - prior.turn)
      return { ...e, face: { ...e.face, x: next.x + dx, z: next.z + dz } }
    })
    changed.set(q.id, { ...q, lead: { ...q.lead, ends } })
  }
  for (const { site, u, v } of matches) {
    const { part, pin, locked, under } = site
    const joint = {
      pin,
      boardId: panel.id,
      ...(under && { under }),
      ...post(panel, u, v, under),
      y: locked?.y ?? 0,
    }
    const q = changed.get(part.id) ?? part
    const studs = locked ? q.studs!.map((j) => (j.pin === pin ? joint : j)) : [...q.studs!, joint]
    const next = { ...q, studs }
    if (locked && part.boardId === panel.id) {
      for (const [i, joint] of part.studs!.entries()) if (!joint.boardId) next.studs[i] = joint
      // Keep a spanning part in its original world pose while the board
      // underneath turns around its one attached stud.
      const design = { ...board, runtime: undefined }
      const local = faceMatrix(design, panel, under).invert().multiply(poseOf(design, part))
      const pos = new Vector3().setFromMatrixPosition(local)
      const axis = new Vector3(1, 0, 0).transformDirection(local)
      const a = wrapYaw(Math.atan2(-axis.z, axis.x) - (next.turn * Math.PI) / 2)
      next.x = pos.x
      next.z = pos.z
      if (Math.abs(a) > eps) next.yaw = a
      else delete next.yaw
    }
    changed.set(q.id, next)
  }
  const edits = [...changed.values()]
  return groupPlacement(previewScene(board, edits), edits)
}

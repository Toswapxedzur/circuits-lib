import { Matrix4, Vector3 as V } from 'three'
import { topSeat } from './contactPlane'
import { anchorPoints } from './board'
import { mountIndex } from './mounts'
import { componentFrame, faceMatrix } from './panelPose'
import { spin } from './panels'
import { heading, placementEpsilon as eps, wrapYaw } from './studTypes'
import type { Board, Part, StudJoint } from './types'
import { poseOf } from './worldModel'

export type Fit = { part: Part; shifts: Part[] }
type Term = [number, number]
type Row = { error: number; terms: Term[] }
const scale = 24
const axis = (m: Matrix4) => Math.atan2(-m.elements[2], m.elements[0])
const point = (s: StudJoint) => new V(s.x, s.y, s.z)
const clean = (n: number) => (Math.abs(n - Math.round(n)) < 1e-10 ? Math.round(n) : n)
const side = (s: StudJoint) => (s.under ? -1 : 1)

export function studFrame(board: Board, s: StudJoint) {
  const parent = s.support && mountIndex(board).byId.get(s.support)
  if (parent) return componentFrame(board, parent)
  const h = s.boardId && mountIndex(board).byId.get(s.boardId)
  return h ? faceMatrix(board, h, s.under) : new Matrix4()
}

function seated(p: Part, studs: StudJoint[], angle: number, pins: number[]): Part {
  const first = studs[0]
  const yaw = wrapYaw(angle - (p.turn * Math.PI) / 2)
  const [dx, dz] = spin(pins[2 * first.pin], pins[2 * first.pin + 1], angle)
  const q = { ...p, x: clean(first.x - dx), y: first.y, z: clean(first.z - dz), studs }
  delete q.loose
  delete q.free
  delete q.releaseRotation
  delete q.grab
  if (first.boardId) q.boardId = first.boardId
  else delete q.boardId
  if (first.under) q.under = true
  else delete q.under
  if (Math.abs(yaw) > 1e-11) q.yaw = yaw
  else delete q.yaw
  return q
}

// One damped least-squares step on the position constraints. Multiply by
// J'J using only the few entries belonging to each hinge, even for chains.
function step(rows: Row[], size: number) {
  const x = new Float64Array(size),
    r = x.slice(),
    a = x.slice()
  for (const row of rows) for (const [i, w] of row.terms) r[i] -= row.error * w
  const d = r.slice()
  const dot = (u: Float64Array, v: Float64Array) => u.reduce((n, t, i) => n + t * v[i], 0)
  let norm = dot(r, r)
  for (let k = 0; k < Math.min(2 * size + 4, 96) && norm > 1e-23; k++) {
    for (let i = 0; i < size; i++) a[i] = d[i] * 1e-9
    for (const { terms } of rows) {
      let v = 0
      for (const [i, w] of terms) v += w * d[i]
      for (const [i, w] of terms) a[i] += w * v
    }
    const f = norm / dot(d, a)
    for (let i = 0; i < size; i++) {
      x[i] += f * d[i]
      r[i] -= f * a[i]
    }
    const next = dot(r, r)
    for (let i = 0; i < size; i++) d[i] = r[i] + (next / norm) * d[i]
    norm = next
  }
  return x
}

function modelPins(p: Part) {
  return anchorPoints({ ...p, x: 0, z: 0, turn: 0, yaw: 0 })
}

// Solve the proposed assembly in isolation. Eliminate each part's position
// using its first socket. All other pins constrain the same rigid angle.
// The saved panel format has three translations and yaw, with a common
// mounting normal. No live body, velocity or electrical node is edited.
export function trialStuds(board: Board, p: Part, studs: StudJoint[], manual = false): Fit | undefined {
  const first = studs[0],
    pins = modelPins(p)
  if (studs.some((s) => !!s.under !== !!first.under || s.pin * 2 >= pins.length)) return
  if (studs.every((s) => s.boardId === first.boardId)) {
    const second = studs[1]
    let angle = manual ? axis(studFrame(board, first).invert().multiply(poseOf(board, p))) : heading(p)
    if (second) {
      const dx = pins[2 * second.pin] - pins[2 * first.pin],
        dz = pins[2 * second.pin + 1] - pins[2 * first.pin + 1]
      angle = Math.atan2(dz, dx) - Math.atan2(second.z - first.z, second.x - first.x)
    }
    const part = seated(p, studs, angle, pins)
    const pos = anchorPoints(part)
    if (studs.some((s) => Math.hypot(s.x - pos[2 * s.pin], s.y - part.y, s.z - pos[2 * s.pin + 1]) > eps))
      return
    return { part, shifts: [] }
  }
  const design = { ...board, runtime: undefined }
  const index = mountIndex(board)
  const frozen = new Set(
    board.parts
      .filter((q) => q.locked)
      .flatMap((q) => [q.id, q.boardId, ...(q.studs ?? []).map((s) => s.boardId)]),
  )
  const connected = new Map<string, Part[]>()
  for (const q of board.parts) {
    if (q.id === p.id || !q.studs?.some((s) => s.boardId !== q.boardId)) continue
    for (const s of q.studs)
      if (s.boardId) {
        if (!connected.has(s.boardId)) connected.set(s.boardId, [])
        connected.get(s.boardId)!.push(q)
      }
  }
  const links = new Set<Part>([{ ...p, studs }])
  const panels = new Map<string, ReturnType<typeof panel>>()
  let size = 0
  function panel(h: Part) {
    const movable = h.loose && !frozen.has(h.id)
    const i = movable ? size : -1
    if (movable) size += 4
    const rest = poseOf(design, h),
      live = poseOf(board, h)
    const at = new V().setFromMatrixPosition(live)
    const base = new V().setFromMatrixPosition(rest)
    const quiet =
      at.distanceTo(base) < 0.005 &&
      live.elements.slice(0, 11).every((v, i) => Math.abs(v - rest.elements[i]) < 1e-5)
    return {
      h,
      i,
      quiet,
      pos: quiet || !movable ? base : at,
      angle: quiet || !movable ? heading(h) : axis(live),
      base: base.clone(),
      rest,
    }
  }
  // Stop traversal at ground and locked boards. Other assemblies touching
  // the same ground plate have no degrees of freedom in common.
  for (const q of links)
    for (const s of q.studs!) {
      if (!s.boardId || panels.has(s.boardId)) continue
      const h = index.byId.get(s.boardId)
      if (!h?.panel) return
      const b = panel(h)
      if (b.i < 0 && !b.quiet) return
      panels.set(h.id, b)
      if (b.i >= 0) for (const other of connected.get(h.id) ?? []) links.add(other)
    }
  function post(s: StudJoint) {
    const b = s.boardId ? panels.get(s.boardId) : undefined
    const frame = studFrame(design, s)
    if (b) frame.premultiply(b.rest.clone().invert())
    const offset = point(s).applyMatrix4(frame)
    return { b, offset, angle: axis(frame) }
  }
  type Post = ReturnType<typeof post>
  function world({ b, offset }: Post) {
    if (!b) return offset.clone()
    const [x, z] = spin(offset.x, offset.z, b.angle)
    return new V(x, offset.y, z).add(b.pos)
  }
  const bodies = Array.from(links, (q) => {
    const joints = q.studs!,
      a = joints[0],
      start = post(a),
      loc = modelPins(q)
    const ends = joints.slice(1).map((s) => ({
      post: post(s),
      x: loc[s.pin * 2] - loc[a.pin * 2],
      z: side(a) * (loc[s.pin * 2 + 1] - loc[a.pin * 2 + 1]),
    }))
    const end = ends[0],
      delta = world(end.post).sub(world(start))
    const angle = Math.atan2(end.z, end.x) - Math.atan2(delta.z, delta.x)
    return { q, start, ends, angle, i: size++, loc }
  })
  // For a free plate at the end of an open chain, close the gap by
  // translation alone. This keeps the held pivot and plate yaw steady.
  const link = bodies[0],
    end = link.ends[0]
  const [x, z] = spin(end.x, end.z, link.angle)
  const gap = world(link.start)
    .add(new V(x, 0, z))
    .sub(world(end.post))
  for (const [b, sign] of [
    [end.post.b, 1],
    [link.start.b, -1],
  ] as const) {
    if (!b || b.i < 0 || connected.has(b.h.id) || link.ends.length > 1) continue
    const next = b.pos.clone().addScaledVector(gap, sign)
    if (next.y < b.h.panel!.faces - 1 - eps) continue
    b.pos = next
    break
  }
  // First try rotating about the previous links in place. A free shear
  // of a parallelogram can otherwise push both wires into a nearby solid.
  // If that cannot close the loop, release those angles and solve together.
  const preferExisting = bodies.length > 1 ? 5 : 0
  for (let pass = 0; pass < 32; pass++) {
    const rows: Row[] = []
    for (const l of bodies) {
      const a = world(l.start)
      for (const e of l.ends) {
        const b = world(e.post),
          [dx, dz] = spin(e.x, e.z, l.angle)
        const turn = l === link || pass >= preferExisting
        const rx: Row = { error: a.x + dx - b.x, terms: turn ? [[l.i, dz / scale]] : [] }
        const rz: Row = { error: a.z + dz - b.z, terms: turn ? [[l.i, -dx / scale]] : [] }
        const ry: Row = { error: a.y - b.y, terms: [] }
        for (const [h, v, k] of [
          [l.start.b, a, 1],
          [e.post.b, b, -1],
        ] as const) {
          if (!h || h.i < 0) continue
          const i = h.i
          rx.terms.push([i, k], [i + 3, (k * (v.z - h.pos.z)) / scale])
          rz.terms.push([i + 2, k], [i + 3, (-k * (v.x - h.pos.x)) / scale])
          ry.terms.push([i + 1, k])
        }
        rows.push(rx, ry, rz)
      }
    }
    if (rows.every((r) => Math.abs(r.error) < 1e-9)) {
      const shifts: Part[] = []
      for (const { h, i, pos, angle, base, quiet } of panels.values()) {
        if (i < 0) continue
        if (
          pos.y < h.panel!.faces - 1 - eps ||
          Math.max(Math.abs(pos.x - h.x), Math.abs(pos.z - h.z)) > 100000
        )
          return
        const yaw = wrapYaw(angle - (h.turn * Math.PI) / 2)
        if (quiet && pos.distanceTo(base) < 1e-10 && Math.abs(wrapYaw(yaw - (h.yaw ?? 0))) < 1e-11) continue
        shifts.push({
          ...h,
          y: clean(Math.max(h.panel!.faces - 1, pos.y)),
          panelOffset: [clean(pos.x - h.x), clean(pos.z - h.z)],
          yaw: clean(yaw),
        })
      }
      const [part, ...others] = bodies.map(({ q, start, angle, loc }) =>
        seated(q, q.studs!, side(q.studs![0]) * (angle - start.angle - (start.b?.angle ?? 0)), loc),
      )
      for (const [i, q] of others.entries()) {
        const old = bodies[i + 1].q
        if (Math.hypot(old.x - q.x, old.z - q.z, wrapYaw(heading(old) - heading(q))) > 1e-10) {
          if (old.locked) return
          shifts.push(q)
        }
      }
      return { part, shifts }
    }
    const d = step(rows, size)
    if (!d.some((v) => Math.abs(v) > 1e-12)) {
      if (pass < preferExisting) {
        pass = preferExisting - 1
        continue
      }
      return
    }
    for (const h of panels.values())
      if (h.i >= 0) {
        const i = h.i
        h.pos.x += d[i]
        h.pos.y = Math.max(h.h.panel!.faces - 1, h.pos.y + d[i + 1])
        h.pos.z += d[i + 2]
        h.angle += d[i + 3] / scale
      }
    for (const l of bodies) l.angle += d[l.i] / scale
  }
}

// Re-seat from the bottom up. A moving post can regain a grid address
// when its host snaps back. Every socket above it must change with it.
export function stackedEdits(board: Board, edits: Part[]): Part[] | undefined {
  if (!board.parts.some((p) => p.studs?.some((s) => s.support === edits[0].id))) return edits
  const moved = new Map(edits.map((p) => [p.id, p]))
  const dependents = board.parts.filter((p) => p.studs?.some((s) => s.support)).sort((a, b) => a.y - b.y)
  for (const p of dependents) {
    if (!p.studs!.some((s) => s.support && moved.has(s.support))) continue
    if (p.locked || moved.has(p.id)) return
    const scene = { ...board, runtime: undefined, parts: board.parts.map((q) => moved.get(q.id) ?? q) }
    const joints: StudJoint[] = []
    for (const s of p.studs!) {
      const host = s.support && moved.get(s.support)
      const replacement = host ? topSeat(scene, host, s.post!, s.pin) : s
      if (!replacement) return
      joints.push(replacement)
    }
    const fit = trialStuds(scene, p, joints)
    if (!fit || fit.shifts.length) return
    moved.set(p.id, fit.part)
  }
  return [...moved.values()]
}

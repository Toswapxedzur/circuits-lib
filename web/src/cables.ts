import { Matrix4, Vector3 as V, Quaternion } from 'three'
import type { Board, Part, Device } from './types'
import { contacts } from './board'
import metadata from './geometry/metadata.json'

type Point = [number, number, number]
type End = { at: Point; target?: string; pin?: number }
export type Lead = { ends: End[]; bends?: (Point | null)[]; ohms?: number }
type Span = [number, number, number]
type Layout = { ends: Point[]; tails: Point[]; runs: Span[] }
const layouts = new Map<string, Layout>([
  [
    'wire',
    {
      ends: [
        [-11, 2, -9],
        [11, 2, -9],
      ],
      tails: [
        [0, 0, 6],
        [0, 0, 6],
      ],
      runs: [[0, 1, 46]],
    },
  ],
  [
    'jumper',
    {
      ends: [
        [-15, 2, -9],
        [-5, 2, -9],
        [15, 2, -9],
        [5, 2, -9],
      ],
      tails: Array(4).fill([0, 0, 6]),
      runs: [
        [0, 1, 39],
        [2, 3, 39],
      ],
    },
  ],
  [
    'audio',
    {
      ends: [
        [16.5, 2, -11],
        [0, 2, 0],
        [-11, 3, 12],
        [11, 3, 12],
      ],
      tails: [
        [-12.5, 0, 5],
        [0, 0, 0],
        [0, -1, -5],
        [0, -1, -5],
      ],
      runs: [
        [0, 1, 10],
        [1, 2, 16],
        [1, 3, 16],
      ],
    },
  ],
])
const boxes = new Map(metadata.map((m) => [m.model, m.collision]))
export const flexible = (p: Part) => layouts.has(p.model) && !p.loose
export const lengths = (p: Part) => layouts.get(p.model)!.runs.map((r) => r[2])
export function leadOf(p: Part): Lead {
  return p.lead ?? { ends: layouts.get(p.model)!.ends.map((at) => ({ at })) }
}
function matrix(p: Part) {
  return new Matrix4().makeRotationY((p.turn * Math.PI) / 2).setPosition(p.x, p.y, p.z)
}
export function local(p: Part, v: V): Point {
  return v.clone().applyMatrix4(matrix(p).invert()).toArray()
}
export const audioHost = (p: Part) => ['speaker', 'amp', 'music', 'radio', 'recording'].includes(p.model)
function socket(host: Part, pin: number) {
  if (host.loose || !boxes.has(host.model)) return
  if (pin === -1)
    return audioHost(host) ? new V(host.x, host.y + boxes.get(host.model)![4], host.z) : undefined
  const pins = contacts(host, true)
  if (Number.isInteger(pin) && pin >= 0 && 2 * pin < pins.length)
    return new V(pins[pin * 2], host.y + 6, pins[pin * 2 + 1])
}
function resolve(p: Part, e: End, parts: Part[]) {
  const host = e.target && parts.find((q) => q.id === e.target)
  return host ? socket(host, e.pin!) : new V(...e.at).applyMatrix4(matrix(p))
}
export function relink(p: Part, parts: Part[], ids: Map<string, string>): Lead | undefined {
  if (!p.lead) return
  return {
    ...p.lead,
    ends: p.lead.ends.map((e) => {
      if (!e.target) return e
      const target = ids.get(e.target)
      if (target) return { ...e, target }
      const at = resolve(p, e, parts)
      return { at: at ? local(p, at) : e.at }
    }),
  }
}
function nodes(p: Part, parts: Part[]) {
  const { tails } = layouts.get(p.model)!
  return leadOf(p).ends.map((e, i) =>
    resolve(p, e, parts)!.add(new V(...tails[i]).applyAxisAngle(new V(0, 1, 0), (p.turn * Math.PI) / 2)),
  )
}
function point(v: Point) {
  return Array.isArray(v) && v.length === 3 && v.every((x) => Number.isFinite(x) && Math.abs(x) <= 100000)
}
export function validLeads(b: Board) {
  return b.parts.findIndex((p) => {
    const l = p.lead
    if (l === undefined) return false
    const def = layouts.get(p.model)
    if (
      !l ||
      !def ||
      b.mode !== '3d' ||
      p.loose ||
      !Array.isArray(l.ends) ||
      l.ends.length !== def.ends.length ||
      Object.keys(l).some((k) => !['ends', 'bends', 'ohms'].includes(k))
    )
      return true
    if (
      l.ohms !== undefined &&
      (p.model !== 'wire' || !Number.isFinite(l.ohms) || l.ohms < 0 || l.ohms > 100)
    )
      return true
    if (
      l.bends !== undefined &&
      (!Array.isArray(l.bends) ||
        l.bends.length !== def.runs.length ||
        l.bends.some((v) => v !== null && !point(v)))
    )
      return true
    for (const [i, e] of l.ends.entries()) {
      if (!e || Object.keys(e).some((k) => !['at', 'pin', 'target'].includes(k)) || !point(e.at)) return true
      if (e.target !== undefined) {
        const host = b.parts.find((q) => q.id === e.target)
        if (
          !host ||
          host === p ||
          !socket(host, e.pin!) ||
          (p.model === 'audio' && (i === 1 || (i === 0) !== (e.pin === -1))) ||
          (p.model !== 'audio' && e.pin === -1)
        )
          return true
      } else if (e.pin !== undefined) return true
    }
    const ends = nodes(p, b.parts)
    return def.runs.some(([a, c, len], i) => {
      const bend = l.bends?.[i]
      if (!bend) return ends[a].distanceTo(ends[c]) > len + 1e-6
      const via = new V(...bend).applyMatrix4(matrix(p))
      return ends[a].distanceTo(via) + ends[c].distanceTo(via) > len + 1e-6
    })
  })
}
export function cableDevices(board: Board, p: Part): Device[] {
  const lead = leadOf(p),
    audio = p.model === 'audio'
  const pairs = audio
    ? [
        [0, 2],
        [0, 3],
      ]
    : p.model === 'wire'
      ? [[0, 1]]
      : [
          [0, 1],
          [2, 3],
        ]
  return pairs.map(([a, b], i) => {
    const id = p.id + (i ? '~b' : '')
    const first = lead.ends[a],
      last = lead.ends[b]
    const plug = audio && board.parts.find((q) => q.id === first.target)
    const start = plug
      ? socket(plug, i ? contacts(plug, true).length / 2 - 1 : 0)
      : resolve(p, first, board.parts)
    const end = resolve(p, last, board.parts)
    if (!first.target || !last.target || !start || !end || (start.x === end.x && start.z === end.z))
      return { id, kind: 'NONE', params: [], xz: [] }
    return {
      id,
      xz: [start.x, start.z, end.x, end.z],
      kind: lead.ohms ? 'RESISTOR' : 'CONDUCTOR',
      params: lead.ohms ? [lead.ohms] : [],
    }
  })
}

// Verlet integration with pinned ends and inextensible links. Solve to rest
// on each layout/gravity change. The worker and the viewport share the path.
type Box = number[]
export function rope(
  a: V,
  b: V,
  length: number,
  gravity: number,
  metal: boolean,
  side: V,
  obstacles: Box[],
  steps = 72,
  retry = true,
) {
  if (a.distanceTo(b) >= length - 1e-6) return [a.clone(), b.clone()]
  const n = Math.max(4, Math.ceil(length / 2)),
    d = length / n
  const axis = b.clone().sub(a).normalize()
  side = side.clone().addScaledVector(axis, -axis.dot(side))
  if (side.lengthSq() < 1e-5) side.set(1, 0, 0).addScaledVector(axis, -axis.x)
  if (side.lengthSq() < 1e-5) side.set(0, 1, 0)
  side.normalize()
  // Start with a bowed rest shape whose polygonal arc length matches the cable.
  let low = 0,
    high = length
  const path = Array.from({ length: n + 1 }, () => new V())
  for (let k = 0; k < 16; k++) {
    const h = (low + high) / 2
    let arc = 0
    for (let j = 0; j <= n; j++) {
      const v = path[j].lerpVectors(a, b, j / n).addScaledVector(side, h * Math.sin((Math.PI * j) / n))
      if (j) arc += v.distanceTo(path[j - 1])
    }
    if (arc < length) low = h
    else high = h
  }
  path[n].copy(b)
  const old = path.map((v) => v.clone()),
    rest = path.map((v) => v.clone()),
    delta = new V()
  for (let frame = 0; frame < steps; frame++) {
    for (let j = 1; j < n; j++) {
      const v = path[j]
      delta.subVectors(v, old[j])
      old[j].copy(v)
      v.addScaledVector(delta, 0.86)
      v.y -= (30 * gravity) / 900
      if (metal) v.lerp(rest[j], 0.34)
    }
    for (let pass = 0; pass < (frame === steps - 1 ? 120 : 12); pass++) {
      for (let k = 0; k < n; k++) {
        const i = pass % 2 ? n - 1 - k : k,
          x = path[i],
          y = path[i + 1]
        delta.subVectors(y, x)
        const err = (1 - d / Math.max(1e-9, delta.length())) / (i && i + 1 < n ? 2 : 1)
        if (i) x.addScaledVector(delta, err)
        if (i + 1 < n) y.addScaledVector(delta, -err)
      }
      for (let j = 1; j < n; j++) {
        const v = path[j]
        v.y = Math.max(0.55, v.y)
        for (const box of obstacles) {
          const { x, y, z } = v
          if (x <= box[0] || y <= box[1] || z <= box[2] || x >= box[3] || y >= box[4] || z >= box[5]) continue
          const dist = [x - box[0], y - box[1], z - box[2], box[3] - x, box[4] - y, box[5] - z]
          const i = dist.indexOf(Math.min(...dist))
          v.setComponent(i % 3, box[i])
        }
      }
    }
  }
  // Projecting a link out of a solid can trap an entire loop behind that
  // solid. Retry from the other side before enforcing the arc length.
  const arc = () => path.slice(1).reduce((sum, v, i) => sum + v.distanceTo(path[i]), 0)
  const error = arc() - length
  if (Math.abs(error) < 0.001) return path
  if (retry && obstacles.length && Math.abs(error) > 0.2)
    return rope(a, b, length, gravity, metal, side.negate(), obstacles, steps, false)
  // Both ends are fixed. Interpolating toward their straight chord shortens
  // the polygon continuously. Under compression, recover the rest bow.
  const chord = path.map((_, i) => new V().lerpVectors(a, b, i / n))
  const offset = path.map((v, i) => (error > 0 ? v : rest[i]).clone().sub(chord[i]))
  low = 0
  high = error > 0 ? 1 : 1.01
  for (let pass = 0; pass < 20; pass++) {
    const scale = (low + high) / 2
    for (let i = 1; i < n; i++) path[i].copy(chord[i]).addScaledVector(offset[i], scale)
    if (arc() > length) high = scale
    else low = scale
  }
  return path
}
type Piece = { name: string; pose: Matrix4; channel: string }
const cache = new WeakMap<Part[], WeakMap<Part, { g: number; pieces: Piece[] }>>()
export function cablePieces(board: Board, p: Part) {
  let table = cache.get(board.parts)
  if (!table) cache.set(board.parts, (table = new WeakMap()))
  const frames = board.runtime?.cords?.[p.id] ?? 48,
    gravity = board.gravity ?? 1,
    g = frames * 10 + gravity,
    prev = table.get(p)
  if (prev?.g === g) return prev.pieces
  const def = layouts.get(p.model)!,
    ends = nodes(p, board.parts),
    lead = leadOf(p)
  const pieces: Piece[] = lead.ends.map((e, i) => ({
    name: '$cord_' + p.model + i,
    channel: 'end:' + i,
    pose: matrix(p)
      .setPosition(resolve(p, e, board.parts)!)
      .multiply(new Matrix4().makeTranslation(...(def.ends[i].map((x) => -x) as Point))),
  }))
  const obstacles: Box[] = []
  for (const q of board.parts) {
    if (q.loose || flexible(q) || !boxes.has(q.model)) continue
    const box = boxes.get(q.model)!,
      m = matrix(q)
    const u = new V().fromArray(box).applyMatrix4(m),
      v = new V().fromArray(box, 3).applyMatrix4(m)
    if (!ends.some((pt) => pt.distanceToSquared(u) < 10000)) continue
    obstacles.push([...u.clone().min(v).addScalar(-0.5).toArray(), ...u.max(v).addScalar(0.5).toArray()])
  }
  def.runs.forEach(([ia, ib, len], i) => {
    const a = ends[ia],
      b = ends[ib],
      bend = lead.bends?.[i],
      via = bend && new V(...bend).applyMatrix4(matrix(p))
    const dir = new V(0, 0, p.model === 'audio' ? -1 : 1).transformDirection(matrix(p))
    const solve = (x: V, y: V, length: number) =>
      rope(x, y, length, gravity, p.model === 'wire', dir, obstacles, Math.max(1, Math.round(frames * 1.5)))
    const first = via ? (len + a.distanceTo(via) - via.distanceTo(b)) / 2 : len
    const points = via
      ? [...solve(a, via, first).slice(0, -1), ...solve(via, b, len - first)]
      : solve(a, b, len)
    for (let j = 1; j < points.length; j++) {
      const x = points[j - 1],
        y = points[j],
        delta = y.clone().sub(x)
      const size = delta.length()
      if (size < 1e-6) continue
      const pose = new Matrix4().compose(
        x.clone().lerp(y, 0.5),
        new Quaternion().setFromUnitVectors(new V(0, 0, 1), delta.normalize()),
        new V(1, 1, size + 0.12),
      )
      pieces.push({ name: '$cord_link_' + p.model + i, pose, channel: 'bend:' + i })
    }
  })
  table.set(p, { g, pieces })
  return pieces
}

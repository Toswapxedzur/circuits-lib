import { isBoardFinish, validSize, type BoardFinish } from './baseboard'
import { heading, placementEpsilon as eps } from './studTypes'
import type { Board, Part } from './types'

export interface Panel {
  cols: number
  rows: number
  finish: BoardFinish
  faces: 1 | 2
  fixed: boolean
  holes?: number[]
}
export const defaultPanel: Panel = { cols: 4, rows: 3, finish: 'clear', fixed: true, faces: 1 }
export const panelOf = (p: Part): Panel => p.panel ?? defaultPanel
export function initialPlate(b: Board): Part {
  return {
    id: '$base',
    model: 'baseboard',
    x: 0,
    y: 0,
    z: 0,
    turn: 0,
    panel: { cols: b.cols, rows: b.rows, finish: b.finish ?? 'clear', fixed: true, faces: 1 },
    color: b.plateFilter,
    reflectivity: b.plateReflectivity,
    opacity: b.plateOpacity,
    roughness: b.plateRoughness,
    absorption: b.plateAbsorption,
    refractiveIndex: b.plateIndex,
  }
}
export function validPanel(s: Panel) {
  if (
    !s ||
    !validSize(s.cols, s.rows) ||
    !isBoardFinish(s.finish) ||
    ![1, 2].includes(s.faces) ||
    typeof s.fixed !== 'boolean' ||
    (s.fixed && s.faces !== 1) ||
    Object.keys(s).some((k) => !['cols', 'rows', 'fixed', 'finish', 'faces', 'holes'].includes(k))
  )
    return false
  const n = s.cols * s.rows
  return (
    s.holes === undefined ||
    (Array.isArray(s.holes) &&
      s.holes.length < n &&
      new Set(s.holes).size === s.holes.length &&
      s.holes.every((i) => Number.isInteger(i) && i >= 0 && i < n))
  )
}
const cuts = new WeakMap<Panel, Set<number>>()
function missing(s: Panel) {
  if (!cuts.has(s)) cuts.set(s, new Set(s.holes))
  return cuts.get(s)!
}
type Rect = { x: number; z: number; cols: number; rows: number }
const batches = new WeakMap<Panel, Rect[]>()
// Join adjacent spans into full rectangular solids, so an uncut plate is one shape.
export function panelRects(s: Panel): Rect[] {
  const result = batches.get(s)
  if (result) return result
  const rects: Rect[] = []
  if (!s.holes?.length) rects.push({ x: 0, z: 0, cols: s.cols, rows: s.rows })
  else {
    const holes = missing(s)
    const runs = new Map<number, Rect>()
    for (let z = 0; z < s.rows; z++) {
      let x = 0
      while (x < s.cols) {
        if (holes.has(z * s.cols + x)) {
          x++
          continue
        }
        const start = x++
        while (x < s.cols && !holes.has(z * s.cols + x)) x++
        const prior = runs.get(start)
        if (prior && prior.z + prior.rows === z && prior.cols === x - start) prior.rows++
        else {
          const next = { x: start, z, cols: x - start, rows: 1 }
          rects.push(next)
          runs.set(start, next)
        }
      }
    }
  }
  batches.set(s, rects)
  return rects
}

export function quarter(x: number, z: number, turn: number): [number, number] {
  switch ((turn + 4) % 4) {
    case 1:
      return [z, -x]
    case 2:
      return [-x, -z]
    case 3:
      return [-z, x]
    default:
      return [x, z]
  }
}
export function hasPost(host: Part, x: number, z: number, under = false) {
  const s = panelOf(host)
  const [a, b] = quarter(x - host.x, z - host.z, -host.turn)
  const i = Math.round(a / 12),
    j = Math.round(b / 12)
  if (
    i < 0 ||
    j < 0 ||
    i >= s.cols ||
    j >= s.rows ||
    (under && s.faces !== 2) ||
    (12 * i - a) ** 2 + (12 * j - b) ** 2 > 1
  )
    return false
  return !missing(s).has((under ? s.rows - 1 - j : j) * s.cols + i)
}
export function spin(x: number, z: number, angle: number): [number, number] {
  const c = Math.cos(angle),
    s = Math.sin(angle)
  return [x * c + z * s, z * c - x * s]
}
export function panelOrigin(p: Part): [number, number] {
  return [p.x + (p.panelOffset?.[0] ?? 0), p.z + (p.panelOffset?.[1] ?? 0)]
}
// The netlist uses the design lattice. Traction, clearance and support use
// the world pose, so turn the sample back into panel-local coordinates first.
export function panelSupports(p: Part, x: number, z: number) {
  const [ox, oz] = panelOrigin(p),
    panel = panelOf(p)
  const [dx, dz] = spin(x - ox, z - oz, -heading(p))
  if (dx < -6 - eps || dz < -6 - eps || dx > panel.cols * 12 - 6 + eps || dz > panel.rows * 12 - 6 + eps)
    return false
  const i = Math.min(panel.cols - 1, Math.round((dx + eps) / 12)),
    j = Math.min(panel.rows - 1, Math.round((dz + eps) / 12))
  return !missing(panel).has(j * panel.cols + i)
}
function footprint(p: Part) {
  const panel = panelOf(p)
  const angle = heading(p)
  const [x, z] = panelOrigin(p)
  const w = panel.cols * 6,
    d = panel.rows * 6
  const [dx, dz] = spin(w - 6, d - 6, angle)
  return { x: x + dx, z: z + dz, angle, w, d }
}
export function panelBounds(p: Part) {
  const { x, z, angle, w, d } = footprint(p)
  const c = Math.abs(Math.cos(angle)),
    s = Math.abs(Math.sin(angle))
  const dx = c * w + s * d,
    dz = s * w + c * d
  return [x - dx, p.y - (panelOf(p).faces === 2 ? 3 : 2), z - dz, x + dx, p.y + 1, z + dz]
}
export function panelsOverlap(a: Part, b: Part): boolean {
  const pa = panelOf(a),
    pb = panelOf(b)
  if (a.y + 1 - eps <= b.y - (pb.faces === 2 ? 3 : 2) || b.y + 1 - eps <= a.y - (pa.faces === 2 ? 3 : 2))
    return false
  const first = footprint(a),
    second = footprint(b)
  const t = first.angle - second.angle,
    c = Math.abs(Math.cos(t)),
    s = Math.abs(Math.sin(t))
  // Separating axes for both panels. Touching edges are legal.
  const dx = first.x - second.x,
    dz = first.z - second.z
  const [u, v] = spin(dx, dz, -first.angle),
    [r, q] = spin(dx, dz, -second.angle)
  if (
    Math.abs(u) + eps >= first.w + c * second.w + s * second.d ||
    Math.abs(v) + eps >= first.d + c * second.d + s * second.w ||
    Math.abs(r) + eps >= second.w + c * first.w + s * first.d ||
    Math.abs(q) + eps >= second.d + c * first.d + s * first.w
  )
    return false
  if (!pa.holes?.length && !pb.holes?.length) return true
  // A transformed solid cell intersects only its 3x3 neighbourhood on
  // the other lattice. Avoid a quadratic test for two perforated plates.
  if (pa.rows * pa.cols > pb.rows * pb.cols) return panelsOverlap(b, a)
  const limit = 6 * (1 + c + s) - eps
  const [ax, az] = panelOrigin(a),
    [bx, bz] = panelOrigin(b)
  const [x, z] = spin(ax - bx, az - bz, -second.angle)
  const cutA = missing(pa),
    cutB = missing(pb)
  for (let j = 0; j < pa.rows; j++)
    for (let i = 0; i < pa.cols; i++) {
      if (cutA.has(j * pa.cols + i)) continue
      const [rx, rz] = spin(12 * i, 12 * j, t)
      const cx = x + rx,
        cz = z + rz,
        ix = Math.round(cx / 12),
        iz = Math.round(cz / 12)
      for (let n = Math.max(0, iz - 1); n <= Math.min(pb.rows - 1, iz + 1); n++)
        for (let m = Math.max(0, ix - 1); m <= Math.min(pb.cols - 1, ix + 1); m++) {
          if (cutB.has(n * pb.cols + m)) continue
          const ex = cx - 12 * m,
            ez = cz - 12 * n
          if (Math.abs(ex) >= limit || Math.abs(ez) >= limit) continue
          const [lx, lz] = spin(ex, ez, -t)
          if (Math.abs(lx) < limit && Math.abs(lz) < limit) return true
        }
    }
  return false
}
export function fitsPanel(b: Board, p: Part) {
  const s = panelOf(p)
  if (!validPanel(s) || p.x % 12 || p.z % 12 || p.mount || p.under || p.boardId || p.free || p.ejected)
    return false
  if (
    p.panelOffset !== undefined &&
    (!Array.isArray(p.panelOffset) ||
      p.panelOffset.length !== 2 ||
      !p.panelOffset.every((v) => Number.isFinite(v) && Math.abs(v) <= (p.loose ? 100000 : 12)))
  )
    return false
  if (s.fixed ? p.y !== 0 || !!p.loose : !p.loose || p.y < (s.faces === 2 ? 1 : 0)) return false
  if (!b.noBase && panelsOverlap(p, initialPlate(b))) return false
  let count = s.rows * s.cols
  for (const q of b.parts) {
    if (q.model !== 'baseboard' || q.id === p.id) continue
    const other = panelOf(q)
    count += other.cols * other.rows
    if (count > 100000 || panelsOverlap(p, q)) return false
  }
  return true
}

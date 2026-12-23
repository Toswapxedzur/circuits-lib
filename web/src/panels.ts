import { isBoardFinish, validSize, type BoardFinish } from './baseboard'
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
export function panelBounds(p: Part) {
  const s = panelOf(p)
  const [dx, dz] = quarter((s.cols - 1) * 12, (s.rows - 1) * 12, p.turn)
  return [
    p.x + Math.min(0, dx) - 6,
    p.y - (s.faces === 2 ? 3 : 2),
    p.z + Math.min(0, dz) - 6,
    p.x + Math.max(0, dx) + 6,
    p.y + 1,
    p.z + Math.max(0, dz) + 6,
  ]
}
export function panelsOverlap(a: Part, b: Part) {
  const [x, y, z, X, Y, Z] = panelBounds(a),
    [u, v, w, U, V, W] = panelBounds(b)
  if (X <= u || U <= x || Z <= w || W <= z || Y <= v || V <= y) return false
  const s = panelOf(a),
    t = panelOf(b)
  if (!s.holes?.length && !t.holes?.length) return true
  for (let i = Math.max(x, u) + 6; i < Math.min(X, U); i += 12)
    for (let j = Math.max(z, w) + 6; j < Math.min(Z, W); j += 12)
      if (hasPost(a, i, j) && hasPost(b, i, j)) return true
  return false
}
export function fitsPanel(b: Board, p: Part) {
  const s = panelOf(p)
  if (!validPanel(s) || p.x % 12 || p.z % 12 || p.mount || p.under || p.boardId || p.free || p.ejected)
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

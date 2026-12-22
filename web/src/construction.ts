import { anchorPoints, contacts, invalidPlacementIndex, snap } from './board'
import { configured } from './inventory'
import { uid } from './worlds'
import type { Board, Part } from './types'

export interface Carry {
  parts: Part[]
  move: boolean
}
export type Placement = { part: Part; valid: boolean; reason?: string; group?: Part[] }
export function drop(board: Board, parts: Part[]) {
  const edits = new Map(parts.map((p) => [p.id, p]))
  const next = board.parts.map((p) => {
    const q = edits.get(p.id)
    edits.delete(p.id)
    return q ?? p
  })
  return { ...board, parts: next.concat([...edits.values()]) }
}

export function groupPlacement(board: Board, parts: Part[]): Placement {
  const valid = invalidPlacementIndex(drop(board, parts)) === -1
  return { part: parts[0], group: parts, valid, reason: valid ? undefined : 'This space is occupied' }
}
// All relative coordinates, including half-pitch centres, turn around one real socket.
export function transform(parts: Part[], x: number, z: number, turn: number, pin = 0) {
  const first = parts[0],
    pins = anchorPoints(first),
    i = (pin * 2) % pins.length
  const quarter = (turn - first.turn + 4) % 4
  return parts.map((p) => {
    let a = p.x - pins[i],
      b = p.z - pins[i + 1]
    for (let j = 0; j < quarter; j++) [a, b] = [b, -a]
    return {
      ...p,
      x: Math.round(x / 12) * 12 + a,
      z: Math.round(z / 12) * 12 + b,
      turn: (p.turn + quarter) % 4,
    }
  })
}
export function carryParts(parts: Part[], move: boolean): Carry {
  if (move) return { parts, move }
  const ids = new Map(parts.map((p) => [p.id, uid()]))
  return {
    move,
    parts: parts.map((p) => {
      const target = p.fibre && ids.get(p.fibre.target)
      return {
        ...p,
        id: ids.get(p.id)!,
        locked: false,
        driver: p.driver && ids.get(p.driver),
        fibre: p.fibre && target ? { ...p.fibre, target } : undefined,
      }
    }),
  }
}
export function suggest(
  board: Board,
  model: string,
  x: number,
  z: number,
  turn: number,
  pin: number,
  manual: boolean,
  source?: Part,
): Placement {
  const attempt = (v: number) => {
    const result = snap(board, model, x, z, v, pin)
    result.part = configured(result.part, source)
    return result
  }
  const initial = attempt(turn)
  if (manual || !board.parts.length || (initial.valid && initial.part.y === 0)) return initial
  let best = initial,
    score = initial.valid ? 0 : -1
  const connected = new Set<string>()
  for (const q of board.parts) {
    if (q.loose) continue
    const pins = contacts(q, true)
    for (let j = 0; j < pins.length; j += 2) connected.add(pins[j] + ',' + pins[j + 1])
  }
  for (let i = 0; i < 4; i++) {
    const result = i ? attempt((turn + i) % 4) : initial
    if (!result.valid) continue
    const pins = anchorPoints(result.part)
    let count = 0
    for (let j = 0; j < pins.length; j += 2) if (connected.has(pins[j] + ',' + pins[j + 1])) count++
    if (count > score) {
      score = count
      best = result
    }
    if (score === pins.length / 2) break
  }
  return best
}

// Straight runs use the longest available conductor. Adjacent plates need a
// two-stud bridge across each seam, otherwise they only touch mechanically.
export function wireRun(
  board: Board,
  x: number,
  z: number,
  endX: number,
  endZ: number,
): Placement | undefined {
  const dx = Math.round((endX - x) / 12),
    dz = Math.round((endZ - z) / 12)
  const vertical = Math.abs(dz) > Math.abs(dx)
  const n = Math.abs(vertical ? dz : dx)
  if (!n || n >= Math.max(board.cols, board.rows)) return
  const sx = vertical ? 0 : Math.sign(dx) * 12,
    sz = vertical ? Math.sign(dz) * 12 : 0
  const turn = vertical ? (dz > 0 ? 3 : 1) : dx > 0 ? 0 : 2
  const run: Part[] = []
  function add(start: number, length: number, y: number) {
    const mid = start + (length - 1) / 2
    run.push({ id: uid(), model: 'wire_' + length, x: x + mid * sx, z: z + mid * sz, y, turn })
  }
  const height = (i: number) => snap(board, 'wire_1', x + i * sx, z + i * sz, 0, 0).part.y
  const start = height(0),
    end = height(n)
  if (n <= 6 && start === end) {
    add(0, n + 1, start)
    return groupPlacement(board, run)
  }
  // Use existing terminals in place of end plates, bridging up to their level.
  const last = n - (end ? 1 : 0)
  for (let i = start ? 1 : 0; i <= last; ) {
    // A final one-stud plate cannot take both the incoming and outgoing bridge.
    const remaining = last - i + 1
    const size = remaining === 8 && end ? 6 : Math.min(7, remaining)
    add(i, size, 0)
    if (i > 0) add(i - 1, 2, 5)
    i += size
  }
  if (end) add(n - 1, 2, 5)
  if (!run.length) return
  return groupPlacement(board, run)
}

import { isHolder, anchorPoints, invalidPlacementIndex, validPlacement, snap } from './board'
import { panelOf } from './panels'
import { blockedEdit } from './clearance'
import { flexible, placedCable, relink, validLeads } from './cables'
import { configured } from './inventory'
import { uid } from './worlds'
import type { Board, Part } from './types'

export interface Carry {
  parts: Part[]
  move: boolean
}
export type Placement = {
  level?: number
  pivot?: import('three').Vector3
  part: Part
  valid: boolean
  adjusted?: boolean
  conflict?: string
  reason?: string
  group?: Part[]
}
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
  const next = drop(board, parts)
  const valid = invalidPlacementIndex(next, 'restore') === -1 && !blockedEdit(next, board)
  return { part: parts[0], group: parts, valid, reason: valid ? undefined : 'This space is occupied' }
}
// All relative coordinates, including half-pitch centres, turn around one real socket.
export function transform(parts: Part[], x: number, z: number, turn: number, pin = 0) {
  const first = parts[0],
    pins = anchorPoints(first),
    i = (pin * 2) % pins.length
  const quarter = (turn - first.turn + 4) % 4
  const panels = new Set(parts.filter((p) => p.panel).map((p) => p.id))
  const point = <T extends { x: number; z: number }>(p: T) => {
    let a = p.x - pins[i],
      b = p.z - pins[i + 1]
    for (let j = 0; j < quarter; j++) [a, b] = [b, -a]
    return { ...p, x: Math.round(x / 12) * 12 + a, z: Math.round(z / 12) * 12 + b }
  }
  return parts.map((p) => {
    const moved = point(p)
    if (p.studs)
      moved.studs = p.studs.map((s) => (panels.size && (!s.boardId || !panels.has(s.boardId)) ? s : point(s)))
    if (p.lead && panels.size)
      moved.lead = {
        ...p.lead,
        ends: p.lead.ends.map((e) =>
          e.face?.boardId && panels.has(e.face.boardId) ? { ...e, face: point(e.face) } : e,
        ),
      }
    return {
      ...moved,
      turn: (p.turn + quarter) % 4,
    }
  })
}
export function carryParts(parts: Part[], move: boolean, all = parts): Carry {
  if (move) return { parts, move }
  const ids = new Map(parts.map((p) => [p.id, uid()]))
  const groups = new Map(parts.filter((p) => p.group).map((p) => [p.group, uid()]))
  return {
    move,
    parts: parts.map((p) => {
      const target = p.fibre && ids.get(p.fibre.target)
      const studs = p.studs
        ?.filter((s) => !s.support || ids.has(s.support))
        .filter((s) => (s.boardId ? ids.has(s.boardId) : !p.boardId))
        .map((s) => ({
          ...s,
          support: s.support && ids.get(s.support),
          boardId: s.boardId && ids.get(s.boardId),
        }))
      return {
        ...p,
        id: ids.get(p.id)!,
        locked: false,
        boardId: p.boardId && ids.get(p.boardId),
        studs:
          p.studs?.length === 0
            ? []
            : studs?.length && (!p.boardId || ids.has(p.boardId))
              ? studs
              : undefined,
        under: p.boardId && ids.has(p.boardId) ? p.under : undefined,
        grab: undefined,
        ...(p.cranking && { control: 0, cranking: undefined }),
        mount: p.mount && ids.has(p.mount.host) ? { ...p.mount, host: ids.get(p.mount.host)! } : undefined,
        group: groups.get(p.group),
        lead: relink(p, all, ids),
        driver: p.driver && ids.get(p.driver),
        fibre: p.fibre && target ? { ...p.fibre, target } : undefined,
      }
    }),
  }
}
export function placement(
  board: Board,
  model: string,
  x: number,
  z: number,
  turn: number,
  pin: number,
  source?: Part,
): Placement {
  const result = snap(board, model, x, z, turn, pin)
  result.part = configured(result.part, source)
  if (board.mode === '3d' && ['motor', 'slowmotor', 'fan'].includes(model)) result.part.motor ??= true
  if (board.mode === '3d' && isHolder(model))
    result.part = { ...result.part, caseCells: true, params: undefined, ejected: undefined }
  if (flexible(result.part)) {
    const part = placedCable(board, result.part)
    if (!validPlacement(board, part))
      return { part, valid: false, reason: 'Align all terminals with board posts' }
    if (validLeads(board, [part]) >= 0) return { part, valid: false, reason: 'Beyond cable length' }
    return { part, valid: true }
  }
  return result
}

// Straight runs use the longest available conductor. Adjacent plates need a
// two-stud bridge across each seam, otherwise they only touch mechanically.
export function wireRun(
  board: Board,
  x: number,
  z: number,
  endX: number,
  endZ: number,
  origin?: Part,
): Placement | undefined {
  const dx = Math.round((endX - x) / 12),
    dz = Math.round((endZ - z) / 12)
  const vertical = Math.abs(dz) > Math.abs(dx)
  const n = Math.abs(vertical ? dz : dx)
  const boardId = origin?.boardId,
    under = origin?.under
  const panel = boardId && board.parts.find((p) => p.id === boardId && p.model === 'baseboard')
  const size = panel ? panelOf(panel) : board
  if (!n || n >= Math.max(size.cols, size.rows)) return
  const sx = vertical ? 0 : Math.sign(dx) * 12,
    sz = vertical ? Math.sign(dz) * 12 : 0
  const turn = vertical ? (dz > 0 ? 3 : 1) : dx > 0 ? 0 : 2
  const run: Part[] = []
  function add(start: number, length: number, y: number) {
    const mid = start + (length - 1) / 2
    run.push({
      ...(boardId ? { boardId, under } : {}),
      id: uid(),
      model: 'wire_' + length,
      x: x + mid * sx,
      z: z + mid * sz,
      y,
      turn,
    })
  }
  const face = {
    ...board,
    parts: board.parts.filter((p) => p.boardId === boardId && p.under === under && p.model !== 'baseboard'),
  }
  const height = (i: number) => snap(face, 'wire_1', x + i * sx, z + i * sz, 0, 0).part.y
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

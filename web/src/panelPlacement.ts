import { Plane, Vector3, type Ray } from 'three'
import { groupPlacement, transform } from './construction'
import { initialPlate, panelOf, quarter, type Panel } from './panels'
import type { Part, Board } from './types'

export function reshape(p: Part, panel: Panel): Part {
  return {
    ...p,
    panel,
    loose: panel.fixed ? undefined : true,
    y: panel.fixed ? 0 : Math.max(p.y, panel.faces === 2 ? 1 : 0),
  }
}

export function cutPanel(panel: Panel, index: number, mode: 'cell' | 'row' | 'column'): Panel {
  const holes = new Set(panel.holes),
    { cols, rows } = panel
  const line =
    mode === 'cell'
      ? [index]
      : Array.from({ length: mode === 'row' ? cols : rows }, (_, k) =>
          mode === 'row' ? Math.floor(index / cols) * cols + k : (index % cols) + k * cols,
        )
  const remove = !line.every((i) => holes.has(i))
  for (const i of line)
    if (remove) holes.add(i)
    else holes.delete(i)
  return holes.size === cols * rows
    ? panel
    : { ...panel, holes: holes.size ? [...holes].sort((a, b) => a - b) : undefined }
}

export function resizePanel(s: Panel, cols: number, rows: number): Panel {
  const holes = (s.holes ?? []).flatMap((i) => {
    const x = i % s.cols,
      z = Math.floor(i / s.cols)
    return x < cols && z < rows ? [z * cols + x] : []
  })
  return { ...s, cols, rows, holes: holes.length && holes.length < cols * rows ? holes : undefined }
}

export function panelAlongRay(
  b: Board,
  parts: Part[],
  ray: Ray,
  turn: number,
  grab?: Vector3,
  layer?: number,
) {
  const p = parts[0],
    s = panelOf(p)
  const y = s.fixed ? 0 : Math.max(s.faces === 2 ? 1 : 0, layer ?? (grab ? p.y : 6))
  const at = ray.intersectPlane(
    new Plane(new Vector3(0, 1, 0), -y - (grab ? grab.y - p.y : 0)),
    new Vector3(),
  )
  if (!at) return
  const [dx, dz] = grab
    ? quarter(grab.x - p.x, grab.z - p.z, turn - p.turn)
    : quarter((s.cols - 1) * 6, (s.rows - 1) * 6, turn)
  const moved = transform(parts, at.x - dx, at.z - dz, turn)
  moved[0].y = y
  return groupPlacement(b, moved)
}

// An untouched legacy slab keeps its compact representation until edited.
export function materialize(board: Board, id: string): Board {
  if (board.noBase) return board
  const root = { ...initialPlate(board), id }
  return {
    ...board,
    noBase: true,
    parts: [
      root,
      ...board.parts.map((q) => (q.boardId || q.mount || q.free || q.panel ? q : { ...q, boardId: id })),
    ],
  }
}

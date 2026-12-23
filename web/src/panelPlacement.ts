import { Plane, Vector3, type Ray } from 'three'
import { alignPanel } from './panelAlignment'
import { heading } from './studTypes'
import { initialPlate, panelOf, panelOrigin, spin, type Panel } from './panels'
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
  yaw?: number,
  suppress = false,
) {
  const p = parts[0],
    s = panelOf(p)
  const y = s.fixed ? 0 : Math.max(s.faces === 2 ? 1 : 0, layer ?? (grab ? p.y : 0))
  const at = ray.intersectPlane(
    new Plane(new Vector3(0, 1, 0), -y - (grab ? grab.y - p.y : 0)),
    new Vector3(),
  )
  if (!at) return
  const angle = (turn * Math.PI) / 2 + (yaw ?? p.yaw ?? 0)
  const [ox, oz] = panelOrigin(p)
  const [dx, dz] = grab
    ? spin(grab.x - ox, grab.z - oz, angle - heading(p))
    : spin((s.cols - 1) * 6, (s.rows - 1) * 6, angle)
  return alignPanel(b, parts, { x: at.x - dx, y, z: at.z - dz, angle }, turn, suppress, grab)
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
      ...board.parts.map((q) => {
        const part = q.boardId || q.mount || q.free || q.panel ? q : { ...q, boardId: id }
        if (!q.studs && !q.lead) return part
        return {
          ...part,
          ...(q.studs && { studs: q.studs.map((j) => (j.boardId ? j : { ...j, boardId: id })) }),
          ...(q.lead && {
            lead: {
              ...q.lead,
              ends: q.lead.ends.map((e) =>
                e.face && !e.face.boardId ? { ...e, face: { ...e.face, boardId: id } } : e,
              ),
            },
          }),
        }
      }),
    ],
  }
}

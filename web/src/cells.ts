import { mountIndex } from './mounts'
import type { Board, Part } from './types'

// The two bays share a single output. Count each occupied bay once, even
// while an editor preview temporarily replaces the cell in that bay.
export function caseVoltage(board: Board, p: Part): number {
  if (!p.caseCells || p.loose) return 0
  let a = false,
    b = false
  for (const cell of mountIndex(board).children.get(p.id) ?? []) {
    if (cell.model !== 'battery_cell' || cell.loose) continue
    if (cell.mount?.port === 'cellA') a = true
    if (cell.mount?.port === 'cellB') b = true
  }
  return 1.5 * (Number(a) + Number(b))
}

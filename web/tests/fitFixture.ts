import { settleMounts } from '../src/mounts'
import type { Board, Part } from '../src/types'

export function fitFixture(count = 2, tree = true, cover = true): Board {
  const parts: Part[] = [
    { id: 'case', model: 'battery', caseCells: true, x: 48, y: 0, z: 66, turn: 0 },
    { id: 'light', model: 'led', x: 48, y: 0, z: 36, turn: 0 },
    { id: 'rail1', model: 'wire_3', x: 36, y: 5, z: 48, turn: 3 },
    { id: 'rail2', model: 'wire_3', x: 60, y: 5, z: 48, turn: 3 },
  ]
  function fit(id: string, model: string, host: string, port: string) {
    parts.push({ id, model, mount: { host, port }, x: 48, y: 0, z: 36, turn: id === 'cellB' ? 2 : 0 })
  }
  if (count > 0) fit('cellA', 'battery_cell', 'case', 'cellA')
  if (count > 1) fit('cellB', 'battery_cell', 'case', 'cellB')
  if (cover) fit('lid', 'cover', 'case', 'tray')
  if (tree) {
    fit('clamp', 'holder', 'light', 'optic')
    fit('tree', 'tree', 'clamp', 'crown')
  }
  return settleMounts({ title: 'Clearance', mode: '3d', cols: 9, rows: 9, parts })
}

import type { Board } from '../src/types'

export function placementPlanesFixture(): Board {
  return {
    mode: '3d',
    title: 'Isolated reverse-side studs',
    cols: 6,
    rows: 6,
    noBase: true,
    gravity: 0,
    parts: [
      {
        id: 'plate',
        model: 'baseboard',
        x: 0,
        y: 48,
        z: 0,
        turn: 0,
        panel: { cols: 5, rows: 5, faces: 2, fixed: false, finish: 'teal', holes: [3, 4] },
        loose: true,
      },
      { id: 'pack', model: 'battery', x: 12, y: 0, z: 6, turn: 0, boardId: 'plate' },
      { id: 'left', model: 'wire_3', x: 0, y: 5, z: 12, turn: 3, boardId: 'plate' },
      { id: 'right', model: 'wire_3', x: 24, y: 5, z: 12, turn: 3, boardId: 'plate' },
      { id: 'load', model: 'resistor', x: 12, y: 0, z: 24, turn: 0, boardId: 'plate' },
      { id: 'back', model: 'resistor', x: 12, y: 0, z: 24, turn: 0, boardId: 'plate', under: true },
    ],
  }
}

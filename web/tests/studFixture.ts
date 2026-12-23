import type { Board, Part } from '../src/types'

export function twoPanels(): Board {
  const wire = (id: string, x: number): Part => ({
    id,
    x,
    y: 5,
    z: 24,
    model: 'wire_5',
    turn: 3,
    boardId: 'a',
    studs: [
      { boardId: 'a', pin: 0, x, y: 5, z: 0 },
      { boardId: 'b', pin: 1, x, y: 5, z: 48 },
    ],
  })
  return {
    mode: '3d',
    title: 'Stud circuit',
    noBase: true,
    cols: 8,
    rows: 8,
    parts: [
      {
        id: 'a',
        model: 'baseboard',
        x: 0,
        y: 0,
        z: 0,
        turn: 0,
        panel: { cols: 4, rows: 2, faces: 1, fixed: true, finish: 'clear' },
      },
      {
        id: 'b',
        model: 'baseboard',
        x: 0,
        y: 0,
        z: 36,
        turn: 0,
        panel: { cols: 4, rows: 3, faces: 1, fixed: false, finish: 'clear' },
        loose: true,
      },
      { id: 'pack', model: 'battery', boardId: 'a', x: 12, y: 0, z: 6, turn: 0 },
      { id: 'load', model: 'resistor', boardId: 'b', x: 12, y: 0, z: 48, turn: 0 },
      wire('left', 0),
      wire('right', 24),
    ],
  }
}

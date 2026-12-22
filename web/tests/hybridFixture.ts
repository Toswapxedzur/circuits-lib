import type { Board } from '../src/types'

export function hybridFixture(blocked = false): Board {
  const board: Board = {
    mode: '3d',
    title: blocked ? 'Shaft stop' : 'Keyed drive',
    cols: 9,
    rows: 9,
    parts: [
      { model: 'battery', id: 'source', turn: 0, x: 48, y: 0, z: 30 },
      { model: 'slowmotor', id: 'drive', turn: 0, x: 48, y: 0, z: 48 },
      { model: 'wire_3', id: 'left', turn: 3, x: 36, y: 5, z: 36 },
      { model: 'wire_3', id: 'right', turn: 3, x: 60, y: 5, z: 36 },
      { model: 'rotor', id: 'hub', turn: 0, x: 48, y: 12, z: 48 },
    ],
  }
  if (blocked) board.parts.push({ model: 'spotlight', id: 'stop', turn: 1, x: 72, y: 0, z: 48 })
  return board
}

export function impactFixture() {
  const board = hybridFixture()
  board.title = 'Rotor impact'
  board.gravity = 0
  board.parts.push({ id: 'loose', model: 'wire_1', x: 60, y: 0, z: 60, turn: 0, loose: true })
  return board
}

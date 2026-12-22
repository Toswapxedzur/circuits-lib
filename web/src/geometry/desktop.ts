import { schematic } from '../kit'
import { invalidPlacementIndex, terminals } from '../board'
import type { Board, Part } from '../types'

// SnapScreen.physFile is the per-world physical side file, independent of
// WorldStorage. PhysicalBoardView.SaveEntry holds only the model ID and the
// column-major libGDX Matrix4.val. Control values, charge, custom electrical
// parameters, lighting, locks and board dimensions do not travel with it.
const models = new Set(schematic)
const turns = [0, 1, 2, 3]

function transform(turn: number, x: number, y: number, z: number) {
  const c = [1, 0, -1, 0][turn]
  const s = [0, 1, 0, -1][turn]
  return [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, x, y, z, 1]
}

function readEntry(entry: unknown, index: number): Part {
  const label = 'Desktop part ' + (index + 1)
  if (
    !entry ||
    typeof entry !== 'object' ||
    !('id' in entry) ||
    typeof entry.id !== 'string' ||
    !models.has(entry.id)
  ) {
    throw Error(label + ' has an unknown model')
  }
  if (
    !('m' in entry) ||
    !Array.isArray(entry.m) ||
    entry.m.length !== 16 ||
    !Array.from(entry.m).every(Number.isFinite)
  ) {
    throw Error(label + ' needs a 16-number transform')
  }
  const m = entry.m
  // A libGDX 90° turn produces a cosine of 5.96e-8. Remove the
  // corresponding translation noise so shared posts are exactly equal.
  const [x, y, z] = m.slice(12, 15).map((v) => Math.round(v) || 0)
  if (Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) > 1e6 || y < 0) {
    throw Error(label + ' is outside the board')
  }
  const turn = turns.find((t) => transform(t, x, y, z).every((v, i) => Math.abs(v - m[i]) < 1e-4))
  if (turn === undefined) throw Error(label + ' needs a grid position and a quarter turn')
  return { id: 'desktop-' + index, model: entry.id, x, y, z, turn }
}

export function importDesktop(raw: unknown): Board {
  if (typeof raw === 'string') raw = JSON.parse(raw)
  if (!Array.isArray(raw)) throw Error('Expected a desktop placement list')
  if (raw.length > 20000) throw Error('Desktop board exceeds 20000 parts')
  const parts = Array.from(raw, readEntry)
  // SnapBoard.createDefault() supplies an 8 by 8 base for new worlds.
  // Grow only where the saved terminals require it, keeping the origin.
  const board: Board = { title: 'Desktop circuit', mode: '3d', cols: 8, rows: 8, parts }
  for (const part of parts) {
    const pins = terminals(part)
    for (let i = 0; i < pins.length; i += 2) {
      if (pins[i] % 12 || pins[i + 1] % 12) throw Error('Desktop terminals must align with board posts')
      board.cols = Math.max(board.cols, pins[i] / 12 + 1)
      board.rows = Math.max(board.rows, pins[i + 1] / 12 + 1)
    }
  }
  if (board.cols > 4096 || board.rows > 4096 || board.cols * board.rows > 100000) {
    throw Error('Desktop board exceeds the supported dimensions')
  }
  // Check the whole assembly. A wire may be listed before its supports.
  const invalid = invalidPlacementIndex(board)
  if (invalid >= 0) throw Error('Invalid desktop placement at part ' + (invalid + 1))
  return board
}

export function exportDesktop(board: Board): string {
  if (board.mode !== '3d') throw Error('Desktop placement files require a 3D board')
  if (board.parts.some((p) => !models.has(p.model) || p.group || p.lead || p.caseCells || p.mount || p.free))
    throw Error('This layout uses web-only parts. Use Export to keep the full circuit.')
  return JSON.stringify(
    board.parts.map((p) => {
      if (
        !models.has(p.model) ||
        !turns.includes(p.turn) ||
        p.pins ||
        ![p.x, p.y, p.z].every(Number.isFinite)
      )
        throw Error('Invalid desktop part')
      return { id: p.model, m: transform(p.turn, p.x, p.y, p.z) }
    }),
  )
}

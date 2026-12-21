import test from 'node:test'
import assert from 'node:assert/strict'
import { invalidPlacementIndex, snap } from '../src/board'
import { paths } from '../src/lightPaths'
import { suggestedLinks } from '../src/fibre'
import { world, exported, imported, validate } from '../src/worlds'
import { createProject, validateProject, compare, sanitizeProject } from '../src/history'
import { previewBoard } from '../src/thumbnails/queue'
import { insertModule } from '../src/modules'
import { bench } from './expansionFixture'
import type { Board, Part } from '../src/types'
const part = (model: string, x: number, z: number): Part => ({ model, x, z, y: 0, turn: 0, id: model })
const board = (...parts: Part[]): Board => ({ parts, title: 'Test', mode: '3d', cols: 24, rows: 24 })
test('collimators can sit on a snap and relay a laser onto a real photodiode', () => {
  const laser = part('laser', 36, 12)
  const diode = part('photodiode', 84, 180)
  const b = board(laser, diode, part('wire_1', 84, 120))
  const result = snap(b, 'collimator', 84, 120, 0, 0)
  assert.ok(result.valid)
  assert.equal(result.part.y, 5)
  b.parts.push(result.part)
  laser.fibre = { target: result.part.id, width: 3, links: suggestedLinks(b, laser, result.part) }
  assert.equal(invalidPlacementIndex(b), -1)
  assert.equal(paths(b).receiver(diode, 0)?.links[0].id, laser.id)
})
test('XXL lens tubes require head clearance even when mounting plates do not overlap', () => {
  const b = board(part('tube_24', 54, 30), { ...part('tube_24', 54, 54), id: 'second' })
  assert.notEqual(invalidPlacementIndex(b), -1)
  b.parts[1].z = 90
  assert.equal(invalidPlacementIndex(b), -1)
})
test('snapshots, previews and module copies retain both ends, settings and saved instrument values', () => {
  const b = bench()
  const w = world(b)
  w.runtime = { rotors: {}, bodies: {}, reeds: {}, instruments: { scope: { a: 1, b: -3 } } }
  validateProject(sanitizeProject(createProject(w)))
  const restored = imported(JSON.parse(exported(w)))
  assert.deepEqual(restored.runtime, w.runtime)
  assert.deepEqual(compare(b, restored.board), [])
  restored.board.parts[1].fibre!.width = 1
  assert.equal(compare(b, restored.board).length, 1)
  const preview = previewBoard(w, 'i_')
  assert.equal(preview.parts[1].fibre?.target, 'i_tube_12')
  assert.equal(preview.runtime?.instruments?.i_scope.b, -3)
  const module = insertModule(board(), { id: 'm', kind: 'module', mode: '3d', name: 'Fibre', parts: b.parts })
  assert.equal(module.parts[1].fibre?.target, module.parts.find((p) => p.model === 'tube_12')!.id)
  for (const patch of [
    { links: 2 },
    { width: 5 },
    { target: 'laser' },
    { target: 'scope' },
    { target: 'absent' },
    { extra: 0 },
  ]) {
    const invalid = structuredClone(b)
    Object.assign(invalid.parts[1].fibre!, patch)
    assert.throws(() => validate(invalid))
  }
})

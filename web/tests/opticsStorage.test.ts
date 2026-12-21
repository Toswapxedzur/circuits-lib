import 'fake-indexeddb/auto'
import assert from 'node:assert/strict'
import test from 'node:test'
import {
  commit,
  compare,
  createBranch,
  createProject,
  merge,
  previewMerge,
  sanitizeProject,
  switchBranch,
  updateWorking,
  validateProject,
  working,
  type Project,
} from '../src/history'
import { createLibrary, entry, keyOf } from '../src/projects'
import type { Board, Part } from '../src/types'
import { exported, imported, uid, validate, world } from '../src/worlds'

const lamp: Part = { id: 'lamp', model: 'lamp', x: 24, y: 0, z: 12, turn: 0 }
const base: Board = { mode: '3d', title: 'Light', cols: 8, rows: 8, parts: [lamp] }
const plate = {
  plateReflectivity: 0,
  plateRoughness: 0.2,
  plateOpacity: 1,
  plateAbsorption: 0.3,
  plateIndex: 2.5,
  plateFilter: '#01afBC',
}
const source = {
  ...lamp,
  reflectivity: 0.7,
  roughness: 1,
  absorption: 0,
  opacity: 0.2,
  color: '#ddA055',
  refractiveIndex: 1,
  beamWidth: 360,
  sourceSize: 0.1,
}

test('optical settings survive world files, local storage and cloud project serialization', async () => {
  Object.assign(globalThis, { localStorage: {} })
  const library = await createLibrary(uid())
  const board: Board = { ...base, ...plate, air: 'fog', parts: [source] }
  const download = JSON.parse(exported(world(board)))
  const loaded = imported(download)
  assert.deepEqual(loaded.board, board)
  const saved = await library.insert(entry(createProject(loaded)))
  const stored = (await library.get(keyOf(saved)))!
  const backup: Project = JSON.parse(JSON.stringify(sanitizeProject(stored.project)))
  validateProject(backup)
  assert.deepEqual(working(backup).board, board)
  assert.deepEqual(backup.commits[0].board, board)
  for (const patch of [
    { air: 'smoke' }, { air: null }, { plateFilter: '#111' }, { plateFilter: ['#ff0000'] },
    { plateReflectivity: -0.01 }, { plateRoughness: 1.1 }, { plateOpacity: false },
    { plateAbsorption: '0.5' }, { plateIndex: 0.99 }, { plateIndex: 2.51 },
  ]) {
    assert.throws(() => imported({ ...download, board: { ...board, ...patch } }))
  }
  backup.commits[0].board.parts[0].roughness = 1.1
  assert.throws(() => validateProject(backup))
})

test('emitter controls enforce each full angle range and restrict radius to emitters', () => {
  for (const [model, min, max] of [
    ['lamp', 1, 360], ['lamp_3v', 1, 360], ['lamp_6v', 1, 360],
    ['led', 1, 180], ['led_green', 1, 180], ['signal', 1, 180], ['rgb', 1, 180],
    ['laser', 0, 10], ['spotlight', 16, 64],
  ] as const) {
    const check = (beamWidth: number, sourceSize: number) =>
      validate({ ...base, parts: [{ ...lamp, model, beamWidth, sourceSize }] })
    check(min, 0.1)
    check(max, 6)
    assert.throws(() => check(min - 0.01, 1))
    assert.throws(() => check(max + 0.01, 1))
    assert.throws(() => check(min, 0.09))
    assert.throws(() => check(max, 6.01))
  }
  for (const patch of [
    { model: 'photo', beamWidth: 25 }, { model: 'photo', sourceSize: 1 },
    { roughness: -0.01 }, { absorption: 1.01 }, { color: '#abcd' }, { sourceSize: NaN },
  ])
    assert.throws(() => validate({ ...base, parts: [{ ...lamp, ...patch }] }))
})

test('schematics reject each optical property independently', () => {
  const part = { ...lamp, pins: [12, 12, 36, 12] }
  const schematic: Board = { ...base, mode: '2d', parts: [part] }
  validate(schematic)
  for (const [key, value] of Object.entries({ ...plate, air: 'normal' }))
    assert.throws(() => validate({ ...schematic, [key]: value }), key)
  for (const [key, value] of Object.entries(source)) {
    if (key in lamp) continue
    assert.throws(() => validate({ ...schematic, parts: [{ ...part, [key]: value }] }), key)
  }
})

function edit(p: Project, patch: Partial<Board>) {
  const w = working(p)
  return commit(updateWorking(p, { ...w, board: { ...w.board, ...patch } }), 'Optics')
}

test('history merges plate settings independently, treats missing air as normal and tracks part changes', () => {
  assert.deepEqual(compare(base, { ...base, air: 'normal' }), [])
  for (const key of ['roughness', 'absorption', 'sourceSize', 'beamWidth'] as const) {
    const change = compare(base, { ...base, parts: [{ ...lamp, [key]: source[key] }] })
    assert.deepEqual(change.map((c) => c.key), ['part/lamp'])
  }
  const incoming = edit(createBranch(createProject(world(base)), 'lighting'), { ...plate, air: 'clear' })
  const main = edit(switchBranch(incoming, 'main'), { air: 'haze', parts: [source] })
  assert.deepEqual(previewMerge(main, 'lighting').conflicts.map((c) => c.key), ['air'])
  const merged = merge(main, 'lighting', { air: 'theirs' })
  validateProject(merged)
  const board = working(merged).board
  assert.deepEqual(JSON.parse(JSON.stringify(board)), { ...base, ...plate, air: 'clear', parts: [source] })
})

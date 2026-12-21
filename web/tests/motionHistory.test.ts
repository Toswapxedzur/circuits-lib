import 'fake-indexeddb/auto'
import assert from 'node:assert/strict'
import test from 'node:test'
import {
  branch,
  commit,
  compare,
  createBranch,
  createProject,
  dirty,
  merge,
  previewMerge,
  restore,
  sanitizeProject,
  switchBranch,
  updateWorking,
  validateProject,
  working,
  type Project,
} from '../src/history'
import { experimentJSON, Recorder, rewindTarget } from '../src/lab/recorder'
import { createLibrary, entry, fork, keyOf, WorkingCopy } from '../src/projects'
import type { Board, PhysicalState } from '../src/types'
import { exported, imported, load, newerCopy, save, uid, world } from '../src/worlds'

function scene(): Board {
  return {
    title: 'Drive',
    mode: '3d',
    cols: 12,
    rows: 12,
    parts: [
      { id: 'motor', model: 'motor', x: 24, y: 0, z: 12, turn: 0, motor: true, tripCurrent: 0.5 },
      { id: 'disk', model: 'mirror', x: 84, y: 0, z: 12, turn: 0 },
      { id: 'cell', model: 'battery_cell', x: 30, y: 0, z: 84, turn: 0, loose: true },
      { id: 'reed', model: 'reed', x: 84, y: 0, z: 84, turn: 0 },
    ],
  }
}
function pose(height: number): PhysicalState {
  return {
    bodies: {
      cell: {
        position: [30, height, 84],
        rotation: [0, 0.6, 0.8, 0],
        velocity: [1, -2, 3],
        angular: [4, 5, 6],
      },
    },
    rotors: { motor: { angle: 4, speed: 5, torque: 0.01 } },
    tripped: { motor: true },
    reeds: { reed: true },
  }
}
const paused = () => ({ ...world(scene()), tick: 9, running: false, runtime: pose(20) })

function edit(p: Project, patch: Partial<Board>) {
  const w = working(p)
  return commit(updateWorking(p, { ...w, board: { ...w.board, ...patch } }), 'Edit')
}

test('a paused physical update survives device autosave, project backup and an independent fork', async () => {
  Object.assign(globalThis, { localStorage: {} })
  const d = await createLibrary(uid())
  const w = paused()
  const first = await d.insert(entry(createProject(w)))
  const copy = new WorkingCopy(d, first, assert.fail, () => {})
  copy.autosave({ ...w, runtime: pose(14) })
  await copy.flushed()
  const saved = (await d.get(keyOf(first)))!
  assert.notEqual(saved.revision, first.revision)
  assert.equal(dirty(saved.project), false)
  assert.deepEqual(working(saved.project).runtime, pose(14))
  const p = createBranch(saved.project, 'new')
  assert.equal(working(p).runtime, undefined)
  const backup: Project = JSON.parse(JSON.stringify(sanitizeProject(p)))
  validateProject(backup)
  const main = switchBranch(backup, 'main')
  assert.deepEqual(working(main).runtime, pose(14))
  assert.equal(working(restore(main, branch(main).head)).runtime, undefined)
  const duplicate = fork(main)
  working(duplicate).runtime!.bodies.cell.position[1] = 5
  assert.deepEqual(working(main).runtime, pose(14))
  assert.equal('runtime' in main.commits[0].board, false)
  working(duplicate).runtime!.bodies.cell.rotation = [0, 0, 0, 0]
  assert.throws(() => validateProject(duplicate))
})

test('legacy tab conflict checks and single-world files account for motion without changing the design', () => {
  const data = new Map<string, string>()
  Object.assign(globalThis, {
    localStorage: {
      getItem: (key: string) => data.get(key),
      setItem: (key: string, value: string) => data.set(key, value),
    },
  })
  const w = paused()
  w.saved = save(w)
  assert.equal(save(w), w.saved)
  const moved = { ...w, runtime: pose(12) }
  assert.ok(save(moved) > w.saved)
  assert.equal(newerCopy(w), true)
  assert.deepEqual(load(w.id).runtime, pose(12))
  const rendered = { ...w.board, runtime: pose(99) }
  const download = JSON.parse(exported({ ...moved, board: rendered }))
  assert.equal('runtime' in download.board, false)
  assert.deepEqual(imported(download).runtime, pose(12))
  assert.throws(() => imported({ ...download, board: rendered }))
  download.runtime.bodies.orphan = download.runtime.bodies.cell
  assert.throws(() => imported(download))
  data.set('circuitslib:world:' + w.id, JSON.stringify(download))
  assert.throws(() => load(w.id))
})

test('design history compares and merges physical settings, with driver links intact after backup', () => {
  const board = scene()
  const [motor, disk, cell, reed] = board.parts
  const gear = { ...disk, joint: 'gear' as const, driver: motor.id, ratio: 2, axis: 'y' as const }
  const first = edit(createBranch(createProject(world(board)), 'drive'), {
    parts: [{ ...motor, tripCurrent: 0.75 }, gear, cell, reed],
    wind: [5, 1, 0],
    showFields: true,
  })
  const main = edit(switchBranch(first, 'main'), {
    parts: [motor, disk, { ...cell, impulse: [5, 0, 0], mass: 1.2 }, reed],
    waterLevel: 6,
    flow: [0, 0, 7],
  })
  const result = sanitizeProject(merge(main, 'drive'))
  validateProject(result)
  const next = working(result).board
  assert.deepEqual(next.parts[1], gear)
  assert.equal(next.parts[0].tripCurrent, 0.75)
  assert.deepEqual(next.parts[2].impulse, [5, 0, 0])
  assert.deepEqual(
    compare(board, next).map((c) => c.key),
    ['wind', 'waterLevel', 'flow', 'showFields', 'part/motor', 'part/disk', 'part/cell'],
  )
  assert.equal(dirty(result), false)
})

test('a deleted driver or a cycle created across branches requires a valid whole-layout choice', () => {
  const board = scene()
  const [motor, disk, ...rest] = board.parts
  const incoming = edit(createBranch(createProject(world(board)), 'link'), {
    parts: [motor, { ...disk, joint: 'gear', driver: motor.id }, ...rest],
  })
  for (const parts of [
    [disk, ...rest],
    [{ ...motor, joint: 'shaft' as const, driver: disk.id }, disk, ...rest],
  ]) {
    const main = edit(switchBranch(incoming, 'main'), { parts })
    validateProject(main)
    assert.equal(previewMerge(main, 'link').conflicts[0].key, 'layout')
    assert.throws(() => merge(main, 'link'), /Resolve/)
    validateProject(merge(main, 'link', { layout: 'theirs' }))
  }
})

test('rewind and experiment files retain the latest pose at a paused tick and its matching readings', () => {
  const lab = new Recorder()
  const w = paused()
  const frame = { tick: w.tick, ms: 1, readings: { motor: { voltage: 3, current: 0.02 } } }
  lab.capture({ ...w, frame })
  lab.start()
  lab.capture(structuredClone({ ...w, runtime: pose(10), frame: { ...frame } }))
  lab.stop()
  lab.capture({ ...w, runtime: pose(5), frame: { ...frame } })
  assert.equal(lab.live.length, 1)
  assert.equal(lab.tape.length, 1)
  const exported = JSON.parse(experimentJSON(lab.tape))
  assert.deepEqual(exported.frames[0].runtime, pose(10))
  assert.deepEqual(exported.frames[0].readings, frame.readings)
  assert.equal('runtime' in exported.boards[0], false)
  const now = { ...w, connection: 'connected', tick: w.tick + 1 }
  const restored = rewindTarget(now, lab.live[0], false, true)!
  assert.deepEqual(restored.runtime, pose(5))
  assert.deepEqual(restored.board, w.board)
})

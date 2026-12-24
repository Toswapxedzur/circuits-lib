import test from 'node:test'
import assert from 'node:assert/strict'
import {
  branch,
  commit,
  compare,
  createBranch,
  createProject,
  deleteBranch,
  dirty,
  merge,
  previewMerge,
  renameBranch,
  restore,
  revision,
  sanitizeProject,
  switchBranch,
  updateWorking,
  validateProject,
  working,
  type Project,
} from '../src/history'
import { demo, snap } from '../src/board'
import { world } from '../src/worlds'
import type { Board, Part } from '../src/types'

const empty = (): Board => ({ title: 'Test', mode: '3d', cols: 12, rows: 12, parts: [] })
const start = () => createProject(world(empty()))
const part = (id: string, x: number, model = 'resistor'): Part => ({
  ...snap(empty(), model, x, 12, 0, 0).part,
  id,
})
function edit(p: Project, patch: Partial<Board>) {
  const w = working(p)
  return updateWorking(p, { ...w, board: { ...w.board, ...patch } })
}
const save = (p: Project, patch: Partial<Board>) => commit(edit(p, patch), 'Update')

test('independent branch working trees survive round trips, commit snapshots stay isolated', () => {
  const p = edit(start(), { parts: [part('r', 0)] })
  const q = createBranch(p, ' first draft ')
  assert.equal(q.active, 'first draft')
  assert.equal(working(q).id, p.id)
  assert.equal(dirty(q), true)
  const saved = commit(q, '  My design ')
  const c = revision(saved, branch(saved).head)
  assert.equal(c.message, 'My design')
  working(saved).board.parts[0].params = [1000]
  assert.equal(c.board.parts[0].params, undefined)
  assert.equal(working(p).board.parts[0].params, undefined)
  assert.equal(p.commits.length, 1)
  const copy: Project = JSON.parse(JSON.stringify(saved))
  validateProject(copy)
  const main = switchBranch(copy, 'main')
  assert.deepEqual(working(main), working(p))
  assert.deepEqual(working(switchBranch(main, 'first draft')), working(saved))
  assert.throws(() => updateWorking(main, world(empty())), /different project/)
  assert.throws(() => commit(main, '   '), /message/)
  assert.throws(() => commit(start(), 'Empty'), /no changes/)
})

test('branching from a historical commit resets simulation and drops room credentials', () => {
  const button = { ...part('button', 0, 'press'), control: 1 }
  const room = 'a'.repeat(32)
  const w = { ...world({ ...empty(), parts: [button] }), room, mode: 'cloud' as const, tick: 150 }
  const p = save(createProject(w), { title: 'Later' })
  const q = createBranch(p, 'experiment', p.commits[0].id)
  assert.equal(working(q).board.title, 'Test')
  assert.equal(working(q).board.parts[0].control, 0)
  assert.equal(working(q).room, undefined)
  assert.equal(working(q).mode, 'local')
  assert.equal(working(q).tick, 0)
  assert.equal(working(q).running, false)
  assert.deepEqual(working(q).charges, {})
  assert.equal(branch(q, 'main').world.room, room)
  assert.throws(() => validateProject(q))
  const clean = sanitizeProject(q)
  validateProject(clean)
  assert.equal(JSON.stringify(clean).includes(room), false)
  assert.equal(branch(clean, 'main').world.mode, 'cloud')
  assert.equal(branch(clean, 'main').world.board.parts[0].control, 0)
  assert.equal(branch(q, 'main').world.board.parts[0].control, 1)
})

test('restore preserves working edits in a parent commit and can itself be undone', () => {
  const p = edit(save(start(), { title: 'Second' }), { title: 'Uncommitted' })
  const restored = restore(p, p.commits[0].id)
  const [first, second, backup, head] = restored.commits
  assert.equal(backup.board.title, 'Uncommitted')
  assert.deepEqual(backup.parents, [second.id])
  assert.deepEqual(head.parents, [backup.id])
  assert.deepEqual(working(restored).board, first.board)
  assert.equal(dirty(restored), false)
  assert.equal(working(restore(restored, backup.id)).board.title, 'Uncommitted')
  validateProject(restored)
  assert.throws(() => restore(p, 'missing'))
})

test('three-way merge preserves disjoint part and environment edits and tracks both parents', () => {
  const p = createBranch(start(), 'optics')
  const q = save(p, { parts: [part('a', 0)], ambient: 0.5 })
  const main = save(switchBranch(q, 'main'), { parts: [part('b', 60)], gravity: 0.1, temperature: 23 })
  const merged = merge(main, 'optics')
  const board = working(merged).board
  assert.equal(board.ambient, 0.5)
  assert.equal(board.gravity, 0.1)
  assert.equal(board.temperature, 23)
  assert.deepEqual(
    board.parts.map((p) => p.id),
    ['b', 'a'],
  )
  assert.deepEqual(merged.commits.at(-1)?.parents, [branch(main).head, branch(q).head])
  assert.throws(() => merge(merged, 'optics'), /Already merged/)
  const advanced = save(merged, { ambient: 0.3 })
  const other = save(switchBranch(advanced, 'optics'), { ambient: 0.1 })
  assert.deepEqual(
    previewMerge(other, 'main').conflicts.map((c) => c.key),
    ['ambient'],
  )
  validateProject(merged)
})

test('board finishes merge independently of size and survive project backups and restores', () => {
  const side = save(createBranch(start(), 'paint'), { finish: 'azure' })
  assert.deepEqual(compare(empty(), { ...empty(), finish: 'clear' }), [])
  const main = save(switchBranch(side, 'main'), { cols: 24, rows: 16, finish: 'clear' })
  const merged = merge(main, 'paint')
  const copy: Project = JSON.parse(JSON.stringify(sanitizeProject(merged)))
  validateProject(copy)
  assert.equal(copy.commits.at(-1)?.board.finish, 'azure')
  assert.deepEqual(working(copy).board, { ...empty(), cols: 24, rows: 16, finish: 'azure' })
  assert.deepEqual(working(restore(copy, copy.commits[0].id)).board, empty())

  const painted = save(main, { finish: 'red' })
  assert.deepEqual(previewMerge(painted, 'paint').conflicts, [
    { key: 'finish', before: 'red', after: 'azure' },
  ])
  assert.equal(working(merge(painted, 'paint', { finish: 'theirs' })).board.finish, 'azure')
})

test('edit/delete and divergent title conflicts require explicit, independent choices', () => {
  const resistor = part('a', 0)
  const p = save(start(), { parts: [resistor] })
  const q = save(createBranch(p, 'new'), { title: 'Theirs', parts: [] })
  const main = save(switchBranch(q, 'main'), { title: 'Ours', parts: [{ ...resistor, params: [150] }] })
  const changes = previewMerge(main, 'new').conflicts
  assert.deepEqual(
    changes.map((c) => c.key),
    ['title', 'part/a'],
  )
  assert.throws(() => merge(main, 'new', { title: 'theirs' }), /Resolve/)
  const resolved = merge(main, 'new', { title: 'theirs', 'part/a': 'ours' })
  assert.equal(working(resolved).board.title, 'Theirs')
  assert.deepEqual(working(resolved).board.parts[0].params, [150])
  const other = merge(main, 'new', { title: 'ours', 'part/a': 'theirs' })
  assert.deepEqual(working(other).board.parts, [])
  validateProject(other)
})

test('independent additions competing for the same socket require a valid layout', () => {
  const p = save(createBranch(start(), 'other'), { parts: [part('a', 0)] })
  const main = save(switchBranch(p, 'main'), { parts: [part('b', 0)] })
  assert.throws(() => merge(main, 'other'), /Resolve/)
  assert.equal(previewMerge(main, 'other').conflicts[0].key, 'layout')
  const result = merge(main, 'other', { layout: 'theirs' })
  assert.deepEqual(working(result).board.parts, [part('a', 0)])
  validateProject(result)
})

test('no silent branch loss, dirty merges, duplicate names, or deletion of unmerged work', () => {
  const p = createBranch(start(), 'v1')
  assert.throws(() => createBranch(p, '  '))
  assert.throws(() => renameBranch(p, 'v1', ' main '))
  assert.throws(() => deleteBranch(p, 'v1'))
  const q = edit(renameBranch(p, 'v1', 'next'), { title: 'Dirty' })
  assert.equal(q.active, 'next')
  assert.throws(() => merge(q, 'main'))
  const main = switchBranch(q, 'main')
  assert.throws(() => deleteBranch(main, 'next'), /Commit/)
  assert.throws(() => merge(main, 'next'), /commit/)
  const ready = switchBranch(commit(q, 'New title'), 'main')
  assert.throws(() => deleteBranch(ready, 'next'), /Merge/)
  const result = deleteBranch(merge(ready, 'next'), 'next')
  assert.deepEqual(
    result.branches.map((b) => b.name),
    ['main'],
  )
  assert.equal(result.commits.length, 3)
  validateProject(result)
})

test('part comparison survives reordering of object keys, and covers optical parameters', () => {
  const lens = { ...part('lens', 0, 'lens'), focalLength: 24 }
  const a = { ...empty(), parts: [lens] }
  const b = { ...empty(), parts: [{ focalLength: lens.focalLength, ...part('lens', 0, 'lens') }] }
  assert.deepEqual(compare(a, b), [])
  assert.equal(compare(a, { ...a, parts: [{ ...lens, focalLength: 36 }] }).length, 1)
})

test('network validation checks every snapshot, head, parent, simulation and room field', () => {
  const p = save(createBranch(createProject(world(demo())), 'next'), { title: 'New' })
  validateProject(p)
  const mutations: Array<(q: Project) => void> = [
    (q) => (q.active = 'unknown'),
    (q) => (q.branches[0].world.room = 'a'.repeat(32)),
    (q) => (q.branches[0].world.mode = 'shared'),
    (q) => (q.branches[0].world.id = 'other'),
    (q) => (q.branches[0].world.tick = Infinity),
    (q) => (q.branches[0].world.charges = { bad: 5 }),
    (q) => (q.branches[0].world.lights = { bad: 0 }),
    (q) => q.branches[0].world.board.parts.push(part('bad', 1200)),
    (q) => (q.branches[0].head = 'missing'),
    (q) => (q.branches[0].name = q.active),
    (q) => (q.commits[0].parents = [q.commits[1].id]),
    (q) => (q.commits[1].parents = [q.commits[1].id]),
    (q) => (q.commits[1].id = q.commits[0].id),
    (q) => (q.commits[1].parents = []),
    (q) => (q.commits[0].board.cols = 0),
    (q) => Object.assign(q.commits[0].board, { finish: 'unknown' }),
    (q) => Object.assign(q.branches[0].world.board, { finish: null }),
    (q) => (q.commits[0].board.parts[0].turn = 42),
    (q) => Object.assign(q.commits[1], { room: 'hidden' }),
    (q) => Object.assign(q.commits[1].board, { room: 'hidden' }),
  ]
  for (const mutate of mutations) {
    const q = structuredClone(p)
    mutate(q)
    assert.throws(() => validateProject(q), String(mutate))
  }
})

test('legacy extra fields cannot smuggle a room into project backups', () => {
  const key = 'f'.repeat(32)
  const p = createProject(world({ ...empty(), parts: [{ ...part('r', 0), ...{ room: key } }] }))
  Object.assign(working(p).board, { room: key })
  Object.assign(p.commits[0], { room: key })
  Object.assign(p, { room: key })
  const clean = sanitizeProject(p)
  assert.equal(JSON.stringify(clean).includes(key), false)
  validateProject(clean)
})

test('a deleted support and an incoming upper wire merge independently', () => {
  const support = part('base', 0)
  const board = { ...empty(), parts: [support] }
  const above = { ...snap(board, 'resistor', 0, 12, 0, 0).part, id: 'upper' }
  const p = save(createBranch(createProject(world(board)), 'new'), { parts: [support, above] })
  const main = save(switchBranch(p, 'main'), { parts: [] })
  validateProject(main)
  assert.deepEqual(working(merge(main, 'new')).board.parts, [above])
})

test('a merge between equal edits requires no conflict resolution', () => {
  const q = save(createBranch(start(), 'second'), { title: 'Equal' })
  const main = save(switchBranch(q, 'main'), { title: 'Equal' })
  const result = merge(main, 'second')
  assert.equal(working(result).board.title, 'Equal')
  assert.equal(result.commits.at(-1)?.parents.length, 2)
})

test('criss-cross merges with different common ancestors do not silently pick a winner', () => {
  const right = save(createBranch(start(), 'right'), { title: 'R' })
  const left = save(switchBranch(right, 'main'), { title: 'L' })
  const savedLeft = createBranch(left, 'left')
  const one = merge(switchBranch(savedLeft, 'main'), 'right', { title: 'ours' })
  const two = merge(switchBranch(one, 'right'), 'left', { title: 'ours' })
  assert.deepEqual(
    previewMerge(two, 'main').conflicts.map((c) => c.key),
    ['title'],
  )
  assert.throws(() => merge(two, 'main'), /Resolve/)
  validateProject(merge(two, 'main', { title: 'theirs' }))
})

test('schematic branch additions at the same location need a choice', () => {
  const p = createProject(world({ ...empty(), mode: '2d' }))
  const resistor = { ...part('r', 0), pins: [0, 12, 24, 12] }
  const left = save(createBranch(p, 'changes'), { parts: [resistor] })
  const right = save(switchBranch(left, 'main'), { parts: [{ ...resistor, id: 'other' }] })
  validateProject(right)
  assert.throws(() => merge(right, 'changes'), /Resolve/)
  const result = merge(right, 'changes', { layout: 'theirs' })
  assert.equal(working(result).board.parts[0].id, 'r')
  validateProject(result)
})

import { cableFixture } from './cableFixture'
import { connected, neighbors } from '../src/modules'
import { fork } from '../src/projects'
test('assemblies and individual endpoint edits survive forks, backup and merge', () => {
  const b = cableFixture()
  const base = createProject(world(b))
  validateProject(base)
  const copy = JSON.parse(JSON.stringify(sanitizeProject(fork(base))))
  validateProject(copy)
  assert.deepEqual(working(copy).board, b)
  assert.deepEqual(connected(b, new Set(['pack'])), new Set(['pack', 'leads', 'load']))
  assert.deepEqual(neighbors(b, b.parts[0]), [b.parts[2]])
  const next = structuredClone(b)
  next.parts[0].group = 'other'
  next.parts[2].lead!.ends[0] = { at: [-12, 6, -24] }
  assert.equal(compare(b, next).length, 2)
  const edited = save(createBranch(base, 'disconnect'), { parts: next.parts })
  const merged = merge(switchBranch(edited, 'main'), 'disconnect')
  validateProject(merged)
  assert.deepEqual(working(merged).board.parts, next.parts)
})

test('release rotation and cable attachment face are structural edits', () => {
  const free: Part = { ...part('free', 24), free: true, releaseRotation: [0, 0, 0, 1] }
  const changed = edit(start(), { parts: [free] })
  assert.deepEqual(working(sanitizeProject(changed)).board.parts[0].releaseRotation, free.releaseRotation)
  assert.equal(
    compare(working(changed).board, { ...empty(), parts: [{ ...free, releaseRotation: [0, 1, 0, 0] }] })
      .length,
    1,
  )
  const cable = (x: number): Board => ({
    ...empty(),
    parts: [{ ...part('cable', 24), lead: { ends: [{ at: [0, 0, 0], face: { x, z: 0 } }] } }],
  })
  assert.equal(compare(cable(12), cable(24)).length, 1)
})

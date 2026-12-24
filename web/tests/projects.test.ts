import 'fake-indexeddb/auto'
import test from 'node:test'
import assert from 'node:assert/strict'
import { createLibrary, entry, WorkingCopy, keyOf, fork } from '../src/projects'
import { demo } from '../src/board'
import {
  branch,
  commit,
  switchBranch,
  deleteBranch,
  dirty,
  createBranch,
  createProject,
  working,
  validateProject,
  type Project,
} from '../src/history'
import { world, uid } from '../src/worlds'
Object.assign(globalThis, { localStorage: {}, window: globalThis })
const local = () => createLibrary(uid())
const fresh = (title = 'First') => createProject(world({ mode: '3d', title, cols: 8, rows: 8, parts: [] }))
const owner = 'alice'
function server() {
  const cloud = new Map<string, { id: string; data: Project; version: number }>()
  globalThis.fetch = async (_, options) => {
    const { action, id, version, user, data } = JSON.parse(String(options?.body))
    assert.equal(user, owner)
    if (action === 'list') return Response.json({ items: [...cloud.values()] })
    if (version !== (cloud.get(id)?.version ?? 0)) return Response.json({ error: 'stale' }, { status: 409 })
    if (action === 'remove') {
      cloud.delete(id)
      return Response.json({ ok: true })
    }
    if (data.folder === 'too large') return Response.json({ error: 'over limit' }, { status: 413 })
    cloud.set(id, { id, version: version + 1, data })
    return Response.json({ version: version + 1 })
  }
  return cloud
}
test('a round trip to the device creates a new cloud identity without losing branches', async () => {
  const remote = server(),
    a = await local(),
    b = await local()
  const design = createProject(
    world({ title: 'First', mode: '3d', cols: 24, rows: 14, finish: 'pink', parts: [] }),
  )
  const original = await a.insert(entry(createBranch(design, 'side')))
  const first = await a.move(original, owner)
  await b.sync(owner)
  const stale = (await b.list(owner))[0]
  assert.deepEqual(working(stale.project).board, working(design).board)
  const device = await a.move(first, null)
  const second = await a.move({ ...device }, owner)
  assert.notEqual(second.project.id, first.project.id)
  validateProject(second.project)
  await b.write(stale, { ...stale.project, favorite: true })
  assert.equal(await b.sync(owner), 1)
  assert.equal(remote.size, 2)
  assert.equal(remote.get(second.project.id)?.data.favorite, false)
  assert.equal((await b.list(null)).length, 0)
})
test('queued edits during tab conflict stay together and remain account private', async () => {
  server()
  const d = await local(),
    first = await d.insert(entry(fresh(), owner))
  await d.write(first, { ...first.project, favorite: true })
  const copy = new WorkingCopy(
    d,
    first,
    () => {},
    () => {},
  )
  copy.write({ ...first.project, folder: 'edited' })
  copy.write(createBranch(copy.project, 'late'))
  await copy.flushed()
  assert.equal(copy.project.active, 'late')
  copy.write({ ...copy.project, favorite: true })
  await copy.flushCloud()
  const stored = (await d.get(keyOf(copy.record)))!
  assert.equal(stored.project.active, 'late')
  validateProject(stored.project)
  assert.equal((await d.list(null)).length, 0)
  assert.equal((await d.list('different')).length, 0)
})
test('removing from a menu after sync uses newly acknowledged version, refusing newer edits', async () => {
  const remote = server(),
    d = await local()
  const first = await d.insert(entry(fresh(), owner))
  await d.sync(owner)
  await d.remove(first)
  assert.equal(remote.size, 0)
  const p = await d.insert(entry(fresh(), owner))
  await d.sync(owner)
  await d.write(p, { ...p.project, favorite: true })
  await assert.rejects(d.remove(p), /changed/)
  assert.equal(remote.size, 1)
})
test('oversized and invalid documents do not block other saves', async () => {
  const remote = server(),
    d = await local()
  const large = await d.insert(entry({ ...fresh(), folder: 'too large' }, owner))
  const other = await d.insert(entry(fresh(), owner))
  await assert.rejects(d.sync(owner), /over limit/)
  assert.equal(remote.has(other.project.id), true)
  remote.set(large.project.id, { id: large.project.id, version: 1, data: {} as Project })
  await d.write(other, { ...other.project, favorite: true })
  await assert.rejects(d.sync(owner), /Invalid cloud/)
  assert.equal(remote.get(other.project.id)?.data.favorite, true)
  assert.equal(working((await d.get(keyOf(large)))!.project).board.title, 'First')
})
test('legacy device migration keeps room secrets out of storage and never uploads guest designs', async (t) => {
  t.after(() => {
    Object.assign(globalThis, { localStorage: {} })
  })
  const d = world({ title: 'Legacy', mode: '2d', cols: 4, rows: 4, parts: [] })
  const raw = JSON.stringify({ ...d, mode: 'cloud', room: 'a'.repeat(32) })
  const store = { ['circuitslib:world:' + d.id]: raw, getItem: () => raw }
  Object.assign(globalThis, { localStorage: store })
  const library = await local(),
    remote = server()
  await library.sync(owner)
  const [design] = await library.list(null)
  assert.equal(working(design.project).room, undefined)
  assert.equal(working(design.project).mode, 'cloud')
  assert.equal(remote.size, 0)
})

test('copying a clean project keeps all branches clean', () => {
  const original = createBranch(fresh(), 'tune')
  const duplicate = fork(original)
  assert.notEqual(original.id, duplicate.id)
  assert.equal(duplicate.copyLabel, ' copy')
  duplicate.branches.forEach((b) => assert.equal(dirty(duplicate, b), false))
  validateProject(duplicate)
})
test('account change suspends previous uploads while keeping offline edits private', async () => {
  const cloud = server(),
    d = await local()
  const copy = new WorkingCopy(
    d,
    await d.insert(entry(fresh(), owner)),
    () => {},
    () => {},
  )
  copy.write({ ...copy.project, folder: 'offline' })
  copy.suspendUploads()
  await copy.flushCloud()
  assert.equal(cloud.size, 0)
  assert.equal((await d.list(null)).length, 0)
  assert.equal((await d.list(owner))[0].project.folder, 'offline')
})

function rename(copy: WorkingCopy, title: string) {
  const w = working(copy.project)
  copy.saveDesign({ ...w, board: { ...w.board, title } })
}

test('concurrent design edits stay on sibling branches including edits queued during the write', async () => {
  const d = await local(),
    first = await d.insert(entry(fresh()))
  const notices: string[] = []
  const open = () =>
    new WorkingCopy(
      d,
      first,
      (m) => notices.push(m),
      () => {},
    )
  const a = open(),
    b = open()
  rename(a, 'A')
  a.write(commit(a.project, 'A1'))
  await a.flushed()
  rename(b, 'B')
  await Promise.resolve()
  rename(b, 'B2')
  b.write(commit(b.project, 'B2'))
  await b.flushed()
  assert.equal(notices.length, 1)
  assert.equal(b.project.active, 'main-conflict-1')
  rename(b, 'B3')
  await b.flushed()
  rename(a, 'A2')
  await a.flushed()
  const records = await d.list(null)
  assert.equal(records.length, 1)
  const p = records[0].project
  validateProject(p)
  assert.equal(p.id, first.project.id)
  assert.equal(p.copyLabel, undefined)
  assert.deepEqual(
    p.branches.map((b) => [b.name, b.world.board.title]),
    [
      ['main', 'A2'],
      ['main-conflict-1', 'B3'],
    ],
  )
  assert.equal(p.commits.length, 3)
  assert.equal(notices.length, 1)
  const third = open()
  rename(third, 'C')
  await third.flushed()
  assert.equal(third.project.active, 'main-conflict-2')
  assert.equal(branch(third.project, 'main').world.board.title, 'A2')
})

test('an idle stale tab, matching edit and library metadata never fork a design', async () => {
  const d = await local(),
    first = await d.insert(entry(fresh()))
  const a = new WorkingCopy(d, first, assert.fail, () => {})
  const b = new WorkingCopy(d, first, assert.fail, () => {})
  rename(a, 'First edit')
  await a.flushed()
  b.saveDesign({ ...working(b.project), tick: 158, charges: {}, running: false })
  await b.flushed()
  assert.equal((await d.get(keyOf(first)))!.revision, a.record.revision)
  rename(b, 'First edit')
  await b.flushed()
  const updated = await d.write(first, { ...first.project, favorite: true })
  assert.equal(working(updated.project).board.title, 'First edit')
  assert.equal(updated.project.favorite, true)
  assert.equal(updated.project.branches.length, 1)
  assert.equal((await d.list(null)).length, 1)
})

test('switching to a branch edited in another tab refreshes the displayed board and keeps both edits', async () => {
  const d = await local(),
    first = await d.insert(entry(createBranch(fresh(), 'side')))
  const a = new WorkingCopy(d, first, assert.fail, () => {})
  let title = ''
  const b = new WorkingCopy(
    d,
    first,
    assert.fail,
    () => {},
    (w) => {
      title = w.board.title
      return true
    },
  )
  a.write(switchBranch(a.project, 'main'))
  rename(a, 'new main')
  await a.flushed()
  b.write(switchBranch(b.project, 'main'))
  await b.flushed()
  assert.equal(title, 'new main')
  b.write(switchBranch(b.project, 'side'))
  rename(b, 'new side')
  await b.flushed()
  assert.deepEqual(
    b.project.branches.map((b) => b.world.board.title),
    ['new main', 'new side'],
  )
})

test('running and operating a circuit never save or leak into the next structural change', async () => {
  const d = await local(),
    w = world(demo()),
    first = await d.insert(entry(createProject(w)))
  const copy = new WorkingCopy(d, first, assert.fail, () => {})
  const live = {
    ...w,
    tick: 123,
    charges: { a: 1 },
    lights: { a: 1 },
    running: false,
    frozen: true,
    board: { ...w.board, parts: w.board.parts.map((p) => (p.model === 'switch' ? { ...p, control: 0 } : p)) },
  }
  copy.saveDesign(live)
  await copy.flushed()
  assert.equal((await d.get(keyOf(first)))!.revision, first.revision)
  copy.saveDesign({ ...live, board: { ...live.board, parts: live.board.parts.slice(0, -1) } })
  await copy.flushed()
  const saved = working(copy.project)
  assert.equal(saved.board.parts.length, w.board.parts.length - 1)
  assert.equal(saved.board.parts[5].control, 1)
  assert.equal(saved.tick, 0)
  assert.equal(saved.running, w.running)
  assert.equal(saved.lights, undefined)
  assert.equal(saved.frozen, undefined)
  assert.deepEqual(saved.charges, {})
  validateProject(copy.project)
})

test('two devices reconnect to one project with separate branches for divergent work', async () => {
  const cloud = server(),
    a = await local(),
    b = await local()
  const first = await a.insert(entry(fresh(), owner))
  await a.sync(owner)
  await b.sync(owner)
  for (const [store, title] of [
    [a, 'A'],
    [b, 'B'],
  ] as const) {
    const copy = new WorkingCopy(store, (await store.get(keyOf(first)))!, assert.fail, () => {})
    copy.suspendUploads()
    rename(copy, title)
    await copy.flushed()
  }
  await a.sync(owner)
  assert.equal(await b.sync(owner), 1)
  assert.equal(await a.sync(owner), 0)
  assert.equal(cloud.size, 1)
  const remote = cloud.get(first.project.id)!.data
  validateProject(remote)
  assert.deepEqual(
    remote.branches.map((b) => b.world.board.title),
    ['A', 'B'],
  )
  assert.equal(remote.active, 'main-conflict-1')
  for (const store of [a, b]) {
    const items = await store.list(owner)
    assert.equal(items.length, 1)
    assert.equal(items[0].dirty, false)
    assert.equal(items[0].base, undefined)
    assert.deepEqual(
      items[0].project.branches.map((b) => b.world.board.title),
      ['A', 'B'],
    )
  }
})

test('opposing branch deletions cannot remove the last branch', async () => {
  const d = await local()
  const p = createBranch(fresh(), 'side')
  const first = await d.insert(entry(p))
  await d.write(first, deleteBranch(switchBranch(p, 'main'), 'side'))
  await d.write(first, deleteBranch(p, 'main'))
  const stored = (await d.get(keyOf(first)))!.project
  validateProject(stored)
  assert.equal(stored.active, 'main')
  assert.equal(working(stored).board.title, 'First')
})

test('a busy editor retains its old baseline when a stale checkout cannot refresh', async () => {
  const d = await local()
  const p = createBranch(fresh(), 'side')
  const first = await d.insert(entry(p))
  const a = new WorkingCopy(d, first, assert.fail, () => {})
  const b = new WorkingCopy(
    d,
    first,
    () => {},
    () => {},
    () => false,
  )
  a.write(switchBranch(p, 'main'))
  rename(a, 'remote edit')
  await a.flushed()
  b.write(switchBranch(p, 'main'))
  await b.flushed()
  b.saveDesign(working(switchBranch(p, 'main')))
  await b.flushed()
  assert.equal(working((await d.get(keyOf(first)))!.project).board.title, 'remote edit')
  rename(b, 'local edit')
  await b.flushed()
  assert.equal(branch(b.project, 'main').world.board.title, 'remote edit')
  assert.equal(branch(b.project, 'main-conflict-1').world.board.title, 'local edit')
})

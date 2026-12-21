import 'fake-indexeddb/auto'
import test from 'node:test'
import assert from 'node:assert/strict'
import { createLibrary, entry, WorkingCopy, keyOf, fork } from '../src/projects'
import { dirty, createBranch, createProject, working, validateProject, type Project } from '../src/history'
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

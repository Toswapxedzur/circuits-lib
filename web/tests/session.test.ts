import test from 'node:test'
import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'
import { Session } from '../src/sim/session'
import { demo, devices } from '../src/board'
import { world, exported, imported, load, validate } from '../src/worlds'
import type { Readings } from '../src/types'

const storage = new Map<string, string>()
class WorkerStub {
  static last: WorkerStub
  version?: number
  lights?: Record<string, number>
  onmessage?: (e: unknown) => void
  constructor() {
    WorkerStub.last = this
  }
  postMessage(m: { version: number; lights?: Record<string, number> }) {
    this.version = m.version
    this.lights = m.lights
  }
  done(readings: Readings = {}) {
    this.onmessage?.({ data: { version: this.version, readings, ms: 1 } })
  }
  terminate() {}
}
class SocketStub {
  static last: SocketStub
  static OPEN = 1
  readyState = 1
  onmessage?: (e: unknown) => void
  onclose?: () => void
  onopen?: () => void
  sent: string[] = []
  constructor() {
    SocketStub.last = this
  }
  send(value: string) {
    this.sent.push(value)
  }
  close() {}
  state(revision: number, requestId?: string) {
    const data = JSON.stringify({
      type: 'state',
      board: demo(),
      running: false,
      charges: {},
      tick: 10,
      room: 'a'.repeat(32),
      peers: 1,
      revision,
      requestId,
    })
    this.onmessage?.({ data })
  }
}
Object.assign(globalThis, {
  window: globalThis,
  location: { href: 'http://127.0.0.1:4875/' },
  Worker: WorkerStub,
  WebSocket: SocketStub,
  localStorage: {
    getItem: (k: string) => storage.get(k),
    setItem: (k: string, v: string) => storage.set(k, v),
  },
})

test('exports omit invite credentials and reject invalid placements and incompatible locks', () => {
  const w = world(demo())
  const key = 'e'.repeat(32)
  const raw = exported({ ...w, mode: 'shared', room: key })
  assert.ok(!raw.includes(key))
  assert.deepEqual(imported(JSON.parse(raw)).board, w.board)
  const overlap = JSON.parse(raw)
  overlap.board.parts.push({ ...overlap.board.parts[0], id: 'dup' })
  assert.throws(() => imported(overlap))
  assert.throws(() =>
    validate({ ...w.board, parts: [{ ...w.board.parts[0], oriented: true, locked: true }] }),
  )
  const ejected = { ...w.board.parts[0], ejected: true }
  assert.deepEqual(devices({ ...w.board, parts: [ejected] })[0].params, [])
})
test('a pending paused step cannot survive reset and a stale worker cannot change another world', async () => {
  const session = new Session({ ...world(demo()), running: false })
  try {
    session.start()
    session.step()
    await delay(10)
    const worker = WorkerStub.last
    assert.equal(worker.version, 0)
    session.reset()
    worker.done()
    await delay(60)
    assert.equal(worker.version, 0)
    assert.equal(session.get().tick, 0)
    session.open({ ...world(demo()), running: false, tick: 55 })
    worker.done()
    assert.equal(session.get().tick, 55)
  } finally {
    session.stop()
  }
})

test('only accepted light levels travel to the next worker step, saved worlds and downloads', async () => {
  const board = demo()
  board.parts = [{ id: 'cell', model: 'photo', x: 12, y: 0, z: 12, turn: 0, control: 0 }]
  const session = new Session({ ...world(board), tick: 5, lights: { cell: 0.5 } })
  const readings = (light: number) => ({ cell: { voltage: 1, current: 0.001, light } })
  try {
    session.start()
    await delay(10)
    const worker = WorkerStub.last
    assert.deepEqual(worker.lights, { cell: 0.5 })
    session.run() // Pause while the first request is in flight.
    worker.done(readings(1))
    assert.equal(session.get().tick, 5)
    assert.deepEqual(session.get().lights, { cell: 0.5 })
    session.step()
    await delay(60)
    assert.deepEqual(worker.lights, { cell: 0.5 })
    worker.done(readings(0.8))
    session.persist()
    const saved = load(session.get().id)
    assert.equal(saved.tick, 6)
    assert.deepEqual(saved.lights, { cell: 0.8 })
    const download = JSON.parse(exported(saved))
    assert.deepEqual(imported(download).lights, saved.lights)
    const press = { ...board.parts[0], id: 'button', model: 'press', control: 1, z: 60 }
    const held = { ...saved, board: { ...board, parts: [...board.parts, press] } }
    assert.equal(JSON.parse(exported(held)).lights, undefined)
    assert.throws(() => imported({ ...download, lights: { cell: 1.1 } }), /stored light/)
    assert.throws(() => imported({ ...download, lights: { other: 1 } }), /stored light/)
    delete download.lights
    assert.equal(imported(download).lights, undefined)
    session.open(saved)
    session.step()
    await delay(60)
    assert.deepEqual(WorkerStub.last.lights, { cell: 0.8 })
    WorkerStub.last.done(readings(0.6))
    session.change({ ...board, title: 'Edited' })
    assert.equal(session.get().lights, undefined)
    session.open(saved)
    session.reset()
    assert.equal(session.get().lights, undefined)
    session.open(saved)
    session.open(world(demo()))
    assert.equal(session.get().lights, undefined)
  } finally {
    session.stop()
  }
})
test('undo restores deleted charges without resetting other capacitors or elapsed time', () => {
  const b = demo()
  b.parts = b.parts.slice(0, 2).map((p) => ({ ...p, model: 'capacitor_small' }))
  const session = new Session({ ...world(b), running: false, charges: { p0: 0.05, p1: 0.07 }, tick: 90 })
  try {
    session.start()
    session.change({ ...b, parts: b.parts.slice(1) })
    assert.deepEqual(session.get().charges, { p1: 0.07 })
    session.undo()
    assert.deepEqual(session.get().charges, { p0: 0.05, p1: 0.07 })
    assert.equal(session.get().tick, 90)
    session.undo(true)
    assert.deepEqual(session.get().charges, { p1: 0.07 })
  } finally {
    session.stop()
  }
})
test('cloud switch checkpoints separately, disconnected edits are recoverable and retry rejection is visible', () => {
  storage.clear()
  const w = { ...world(demo()), running: false, tick: 10 }
  const s = new Session(w)
  try {
    s.start()
    s.switchMode('cloud')
    const cloud = s.get().id
    assert.notEqual(cloud, w.id)
    const socket = SocketStub.last
    socket.onopen!()
    assert.equal(JSON.parse(socket.sent[0]).tick, 10)
    socket.state(0)
    assert.equal(load(w.id).mode, 'local')
    assert.equal(load(cloud).room, 'a'.repeat(32))
    s.change({ ...w.board, title: 'Offline change' })
    socket.onclose!()
    assert.equal(s.get().connection, 'lost')
    assert.equal(load(cloud).board.title, w.board.title)
    assert.ok([...storage.values()].some((v) => v.includes('Offline change (recovered)')))
    s.retryConnection()
    SocketStub.last.onmessage!({ data: JSON.stringify({ type: 'error', message: 'Room busy' }) })
    assert.equal(s.get().connection, 'lost')
    assert.equal(s.get().error, 'Room busy')
  } finally {
    s.stop()
  }
})

test('a stale local tab cannot overwrite another tab and live presses never latch', () => {
  const board = demo()
  board.parts[5] = { ...board.parts[5], model: 'press', control: 0 }
  const initial = { ...world(board), running: false }
  const a = new Session(initial)
  a.start()
  const b = new Session(load(initial.id))
  b.start()
  try {
    a.change({ ...board, title: 'Original' })
    a.persist()
    b.change({ ...board, title: 'New work' })
    b.persist()
    assert.notEqual(a.get().id, b.get().id)
    assert.equal(load(a.get().id).board.title, 'Original')
    assert.equal(load(b.get().id).board.title, 'New work (tab copy)')
    a.change(
      { ...board, parts: board.parts.map((p) => (p.model === 'press' ? { ...p, control: 1 } : p)) },
      'momentary',
    )
    a.persist()
    assert.equal(a.get().board.parts[5].control, 1)
    assert.equal(load(a.get().id).board.parts[5].control, 0)
    assert.equal(JSON.parse(exported(a.get())).board.parts[5].control, 0)
    a.change(board, 'momentary')
    a.undo()
    assert.equal(a.get().board.parts[5].control, 0)
    assert.equal(a.get().undo, false)
  } finally {
    a.stop()
    b.stop()
  }
})

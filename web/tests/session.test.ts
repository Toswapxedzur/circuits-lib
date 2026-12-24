import { mirrorFixture } from './illuminationFixture'
import { activeSources } from '../src/render/lights'
import test from 'node:test'
import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'
import { Session } from '../src/sim/session'
import { createProject, dirty, working } from '../src/history'
import { structuralEdit } from '../src/projectChanges'
import { boardSizes, finishes } from '../src/baseboard'
import { demo, devices } from '../src/board'
import { world, exported, imported, load, validate, type World } from '../src/worlds'
import type { Board, PhysicalState, Readings } from '../src/types'

const storage = new Map<string, string>()
class WorkerStub {
  static last: WorkerStub
  version?: number
  lights?: Record<string, number>
  board?: Board
  runtime?: PhysicalState
  readings?: Readings
  physics?: boolean
  steps = 0
  onmessage?: (e: unknown) => void
  constructor() {
    WorkerStub.last = this
  }
  postMessage(m: {
    version: number
    lights?: Record<string, number>
    board?: Board
    runtime?: PhysicalState
    readings?: Readings
    physics?: boolean
  }) {
    this.steps++
    this.version = m.version
    this.lights = m.lights
    this.board = m.board
    this.runtime = m.runtime
    this.readings = m.readings
    this.physics = m.physics
  }
  done(readings: Readings = {}, runtime?: PhysicalState) {
    this.onmessage?.({ data: { version: this.version, readings, runtime, ms: 1 } })
  }
  moved(runtime: PhysicalState, moving: boolean) {
    this.onmessage?.({ data: { version: this.version, runtime, physics: true, moving } })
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
  receive(message: object) {
    this.onmessage?.({ data: JSON.stringify(message) })
  }
  state(revision: number, requestId?: string, overrides: Partial<World> & { released?: boolean } = {}) {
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
      ...overrides,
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

test('board dimensions retain the legacy per-axis and area limits', () => {
  const template: Board = { title: 'Custom', mode: '3d', cols: 400, rows: 250, parts: [] }
  validate(template)
  validate({ ...template, cols: 4096, rows: 1 })
  for (const [cols, rows] of [
    [400, 251],
    [4097, 1],
    [1, 0],
    [2.5, 8],
  ])
    assert.throws(() => validate({ ...template, cols, rows }), /dimensions/)
})

test('size and finish survive undo, redo, local save and download without rewriting legacy boards', () => {
  const w = world({ title: 'Legacy', mode: '3d', cols: 11, rows: 7, parts: [] })
  const s = new Session({ ...w, running: false })
  try {
    s.start()
    const changed: Board = { ...w.board, cols: 24, rows: 16, finish: 'lgray' }
    s.change(changed)
    assert.deepEqual(s.get().board, changed)
    s.undo()
    assert.deepEqual(s.get().board, w.board)
    s.undo(true)
    s.persist()
    assert.deepEqual(load(w.id).board, changed)
    assert.deepEqual(imported(JSON.parse(exported(s.snapshot()))).board, changed)
  } finally {
    s.stop()
  }
})

test('imports preserve old boards and reject invalid or schematic finishes', () => {
  const raw = JSON.parse(exported(world({ title: 'Legacy', mode: '3d', cols: 11, rows: 7, parts: [] })))
  assert.deepEqual(imported(raw).board, raw.board)
  for (const finish of [null, 0, true, ['red'], {}, '#ffffff', 'unknown', 'constructor']) {
    raw.board.finish = finish
    assert.throws(() => imported(raw), /finish/)
  }
  for (const [cols, rows] of boardSizes)
    for (const finish of finishes) {
      Object.assign(raw.board, { cols, rows, finish })
      assert.deepEqual(imported(raw).board, raw.board)
    }
  raw.board.mode = '2d'
  assert.throws(() => imported(raw), /finish/)
  delete raw.board.finish
  assert.deepEqual(imported(raw).board, raw.board)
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

function flight(height: number): PhysicalState {
  return {
    bodies: {
      p0: {
        position: [20, height, 14],
        rotation: [0, 0, 0, 1],
        velocity: [1, -3, 0],
        angular: [0, 0, 1],
      },
    },
    rotors: {},
    reeds: {},
  }
}
function ejected() {
  const board = demo()
  board.parts = [{ ...board.parts[0], ejected: true }]
  return { ...world(board), tick: 7, runtime: flight(17) }
}

test('only accepted poses seed a worker after pause, edits, reset and branch changes', async () => {
  const w = ejected()
  const s = new Session(w)
  try {
    s.start()
    await delay(10)
    const worker = WorkerStub.last
    assert.deepEqual(worker.board, w.board)
    assert.deepEqual(worker.runtime, w.runtime)
    worker.done({}, flight(16))
    await delay(60)
    assert.equal(worker.board, undefined)
    assert.equal(worker.runtime, undefined)
    assert.equal(worker.readings, undefined)
    s.run()
    s.step()
    worker.done({}, flight(15))
    assert.equal(s.get().tick, 8)
    assert.deepEqual(s.get().runtime, flight(16))
    await delay(60)
    assert.deepEqual(worker.runtime, flight(16))
    worker.done({}, flight(14))
    s.persist()
    const saved = load(w.id)
    assert.equal(saved.tick, 9)
    assert.deepEqual(saved.runtime, flight(14))
    assert.deepEqual(imported(JSON.parse(exported(saved))).runtime, saved.runtime)
    s.change({ ...w.board, title: 'Wind', wind: [2, 0, 0], runtime: flight(42) })
    assert.equal('runtime' in s.snapshot().board, false)
    assert.deepEqual(s.get().runtime, saved.runtime)
    s.step()
    await delay(60)
    assert.deepEqual(worker.runtime, saved.runtime)
    s.change({ ...w.board, parts: [] })
    worker.done({}, flight(13))
    assert.equal(s.get().runtime?.bodies.p0, undefined)
    s.reset()
    s.restore(saved)
    assert.deepEqual(s.get().runtime, saved.runtime)
    s.reset()
    assert.equal(s.get().tick, 0)
    assert.notDeepEqual(s.get().runtime, saved.runtime)
    s.restore({ ...world(w.board), running: false })
    worker.done({}, flight(12))
    assert.equal(s.get().tick, 0)
    assert.notDeepEqual(s.snapshot().runtime, saved.runtime)
    assert.notDeepEqual(s.snapshot().runtime, flight(12))
  } finally {
    s.stop()
  }
})

test('explicit pause freezes motion between steps and discards an in-flight solve', async () => {
  const s = new Session(ejected())
  try {
    s.start()
    await delay(10)
    const worker = WorkerStub.last
    s.run()
    worker.done({}, flight(16))
    await delay(70)
    assert.equal(worker.steps, 1)
    assert.deepEqual(s.get().runtime, flight(17))
    s.step()
    await delay(10)
    assert.equal(worker.physics, false)
    worker.done({}, flight(16))
    const checkpoint = s.snapshot()
    assert.equal(checkpoint.frozen, true)
    s.restore(checkpoint)
    const held = {
      ...s.get().board.parts[0],
      grab: {
        local: [0, 0, 0] as [number, number, number],
        target: [1, 2, 3] as [number, number, number],
        turn: 0,
      },
    }
    s.change({ ...s.get().board, parts: [held] }, 'grab')
    await delay(70)
    assert.equal(s.get().tick, checkpoint.tick)
    assert.deepEqual(s.get().runtime, flight(16))
    s.change({ ...checkpoint.board, title: 'Paused' })
    await delay(70)
    assert.equal(worker.steps, 2)
    assert.deepEqual(s.get().runtime, flight(16))
    s.run()
    await delay(10)
    assert.equal(WorkerStub.last.steps, 1)
    assert.equal(WorkerStub.last.physics, false)
    assert.ok(!s.snapshot().frozen)
  } finally {
    s.stop()
  }
})

test('paused bodies settle independently, retain electrical feedback and wake after an edit', async () => {
  const w = { ...ejected(), running: false }
  const s = new Session(w)
  try {
    s.start()
    await delay(10)
    const worker = WorkerStub.last
    assert.equal(worker.physics, true)
    s.step()
    worker.moved(flight(16), true)
    assert.equal(s.get().tick, w.tick)
    assert.equal(s.canSwitch(), false)
    await delay(60)
    assert.equal(worker.physics, false)
    const readings = { p0: { voltage: 0, current: 0 } }
    worker.done(readings, flight(15))
    assert.equal(s.canSwitch(), true)
    await delay(60)
    assert.equal(worker.physics, true)
    worker.moved(flight(14), false)
    await delay(60)
    assert.equal(worker.steps, 3)
    assert.deepEqual(s.get().frame.readings, readings)
    assert.equal(s.get().tick, w.tick + 1)
    assert.deepEqual(s.snapshot().runtime, flight(14))
    s.change({ ...w.board, gravity: 0.5 })
    await delay(10)
    assert.equal(worker.steps, 4)
    assert.equal(worker.physics, true)
    assert.deepEqual(worker.runtime, flight(14))
  } finally {
    s.stop()
  }
})

test('new rooms seed motion once, then only matching authoritative state and frames persist', () => {
  const w = { ...ejected(), running: false }
  const recovered: World[] = []
  const s = new Session(w, { save: () => {}, recover: (copy) => recovered.push(copy) })
  try {
    s.start()
    s.switchMode('shared')
    const socket = SocketStub.last
    socket.onopen!()
    const open = JSON.parse(socket.sent[0])
    assert.deepEqual(open.runtime, w.runtime)
    assert.equal('runtime' in open.board, false)
    socket.state(3, undefined, { board: w.board, runtime: flight(15) })
    assert.deepEqual(s.snapshot().runtime, flight(15))
    const readings = { p0: { voltage: 0, current: 0 } }
    const frame = { type: 'frame', revision: 3, tick: 11, ms: 1, readings, runtime: flight(14.5) }
    socket.receive(frame)
    socket.receive({ ...frame, tick: 10, runtime: flight(18) })
    socket.receive({ ...frame, tick: 12, revision: 2, runtime: flight(19) })
    assert.deepEqual(s.get().runtime, flight(14.5))
    const accepted = s.get()
    socket.state(3, undefined, { board: w.board, runtime: frame.runtime, tick: 11 })
    socket.receive({ type: 'physics', tick: 11, revision: 3, runtime: flight(14) })
    assert.equal(s.get().board, accepted.board)
    assert.equal(s.get().frame.readings, accepted.frame.readings)
    assert.deepEqual(s.get().frame.readings, readings)
    assert.equal(s.get().tick, 11)
    assert.deepEqual(s.snapshot().runtime, flight(14))
    s.change({ ...s.get().board, title: 'Reinserted', parts: [] })
    const edit = JSON.parse(socket.sent.at(-1)!)
    assert.equal('runtime' in edit, false)
    assert.equal('runtime' in edit.board, false)
    assert.equal(s.get().runtime?.bodies.p0, undefined)
    socket.receive({ ...frame, tick: 12, runtime: flight(13) })
    assert.deepEqual(s.snapshot().runtime, flight(14))
    socket.receive({ type: 'error', requestId: edit.requestId, message: 'Rejected' })
    assert.equal(recovered.length, 1)
    assert.equal(recovered[0].runtime?.bodies.p0, undefined)
    assert.deepEqual(s.get().runtime, flight(14))
    s.reset()
    const reset = JSON.parse(socket.sent.at(-1)!)
    assert.deepEqual(reset.charges, {})
    assert.notDeepEqual(reset.runtime, flight(14))
    socket.onclose!()
    assert.deepEqual(s.snapshot().runtime, flight(14))
    s.switchMode('local')
    assert.deepEqual(s.get().runtime, flight(14))
    s.switchMode('shared', 'b'.repeat(32))
    const join = SocketStub.last
    join.onopen!()
    assert.deepEqual(JSON.parse(join.sent[0]), { type: 'open', room: 'b'.repeat(32), shared: true })
    join.state(0, undefined, { room: 'b'.repeat(32) })
    socket.receive(frame)
    assert.equal(s.get().runtime?.bodies.p0, undefined)
  } finally {
    s.stop()
  }
})

test('schematic room creation and reset omit 3D motion', () => {
  const board = { ...demo(), mode: '2d' as const, parts: [] }
  const s = new Session({ ...world(board), running: false })
  try {
    s.start()
    s.switchMode('cloud')
    const socket = SocketStub.last
    socket.onopen!()
    assert.equal('runtime' in JSON.parse(socket.sent[0]), false)
    socket.state(0, undefined, { board })
    s.reset()
    const reset = JSON.parse(socket.sent.at(-1)!)
    assert.deepEqual(reset.charges, {})
    assert.equal('runtime' in reset, false)
  } finally {
    s.stop()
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
test('cloud switch retains the design, disconnected edits are recoverable and retry rejection is visible', () => {
  storage.clear()
  const w = { ...world(demo()), running: false, tick: 10 }
  const s = new Session(w)
  try {
    s.start()
    s.switchMode('cloud')
    const cloud = s.get().id
    assert.equal(cloud, w.id)
    const socket = SocketStub.last
    socket.onopen!()
    assert.equal(JSON.parse(socket.sent[0]).tick, 10)
    socket.state(0)
    assert.equal(load(w.id).mode, 'cloud')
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
    assert.equal(a.get().id, b.get().id)
    assert.equal(load(a.get().id).board.title, 'Original')
    assert.equal(b.get().board.title, 'New work')
    assert.equal(b.get().storageError, true)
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

test('storage hooks isolate saves, rewinds and interrupted edits from the legacy store', async () => {
  storage.clear()
  const saves: World[] = []
  const recovered: World[] = []
  const w = { ...world(demo()), running: false, tick: 40 }
  const s = new Session(w, { save: (w) => saves.push(w), recover: (w) => recovered.push(w) })
  try {
    s.start()
    assert.equal(s.canSwitch(), true)
    s.setSpeed(0.25)
    s.setSpeed(3)
    assert.equal(s.get().speed, 0.25)
    s.step()
    assert.equal(s.canSwitch(), false)
    await delay(10)
    const worker = WorkerStub.last
    worker.done()
    assert.equal(s.snapshot().tick, 41)
    assert.equal(s.canSwitch(), true)
    s.change({ ...w.board, title: 'Prior branch' })
    assert.equal(saves.at(-1)?.board.title, 'Prior branch')
    const count = saves.length
    const rewind = { ...w, tick: 5 }
    s.restore(rewind)
    assert.deepEqual(
      saves.slice(count).map((saved) => saved.tick),
      [5],
    )
    assert.equal(s.snapshot().saved, w.saved)
    assert.equal(s.get().speed, 0.25)
    worker.done()
    assert.equal(s.get().tick, 5)
    s.switchMode('cloud')
    const socket = SocketStub.last
    socket.onopen!()
    assert.equal(JSON.parse(socket.sent[0]).speed, 0.25)
    assert.equal(s.canSwitch(), false)
    socket.state(0)
    s.change({ ...w.board, title: 'Unconfirmed' })
    assert.equal(s.canSwitch(), false)
    assert.equal(s.snapshot().board.title, w.board.title)
    s.switchMode('local')
    assert.equal(s.get().mode, 'cloud')
    socket.onclose!()
    assert.equal(s.canSwitch(), false)
    assert.equal(recovered.length, 1)
    assert.equal(recovered[0].board.title, 'Unconfirmed (recovered)')
    assert.notEqual(recovered[0].id, w.id)
    s.retryConnection()
    const retry = SocketStub.last
    retry.onopen!()
    assert.deepEqual(JSON.parse(retry.sent[0]), { type: 'open', shared: false, room: 'a'.repeat(32) })
    retry.receive({ type: 'error', code: 'expired', message: 'Expired' })
    assert.equal(s.get().mode, 'local')
    assert.equal(s.get().room, undefined)
    assert.equal(s.get().id, w.id)
    assert.equal(s.get().tick, 10)
    assert.equal(s.canSwitch(), true)
    assert.ok(saves.slice(count).every((saved) => saved.id === w.id && saved.board.title === w.board.title))
  } finally {
    s.stop()
  }
  assert.equal(storage.size, 0)
})

test('only a successful join changes design identity and reconnect keeps the joined identity', async () => {
  const saves: World[] = []
  const w = { ...world(demo()), running: false }
  const s = new Session(w, { save: (w) => saves.push(w), recover: () => assert.fail('Unexpected recovery') })
  try {
    s.start()
    s.switchMode('shared', 'b'.repeat(32))
    SocketStub.last.receive({ type: 'error', code: 'expired', message: 'Invalid invite' })
    assert.equal(s.get().id, w.id)
    assert.equal(s.get().mode, 'local')
    assert.equal(s.get().room, undefined)
    assert.ok(saves.every((item) => item.id === w.id))
    s.switchMode('shared', 'a'.repeat(32))
    const first = SocketStub.last
    first.onopen!()
    assert.deepEqual(JSON.parse(first.sent[0]), { type: 'open', room: 'a'.repeat(32), shared: true })
    assert.equal(s.snapshot().id, w.id)
    first.state(3)
    const joined = s.get().id
    assert.notEqual(joined, w.id)
    assert.equal(saves.at(-1)?.id, joined)
    s.presence({ x: 0.25, y: 0.4 }, null)
    s.presence({ x: 0.5, y: 0.4 }, 'p0')
    await delay(90)
    assert.equal(first.sent.length, 2)
    assert.deepEqual(JSON.parse(first.sent[1]), { type: 'presence', x: 0.5, y: 0.4, selected: 'p0' })
    first.receive({ type: 'presence', id: 2, x: 0.25, y: 0.1, selected: 'p1' })
    first.receive({ type: 'presence', id: 3 })
    const [a, b] = s.get().collaborators
    assert.notEqual(a.color, b.color)
    assert.deepEqual(a.cursor, { x: 0.25, y: 0.1 })
    assert.equal(a.selected, 'p1')
    assert.equal(b.cursor, null)
    first.receive({ type: 'departure', id: 2 })
    assert.deepEqual(s.get().collaborators, [b])
    assert.equal(s.get().revision, 3)
    s.setSpeed(2)
    const command = JSON.parse(first.sent.at(-1)!)
    assert.equal(command.type, 'speed')
    assert.equal(command.speed, 2)
    assert.equal(command.revision, 3)
    first.state(3)
    assert.equal(s.canSwitch(), false)
    first.state(4, command.requestId)
    assert.equal(s.canSwitch(), true)
    first.onclose!()
    assert.deepEqual(s.get().collaborators, [])
    s.retryConnection()
    SocketStub.last.state(4)
    assert.equal(s.get().id, joined)
    s.switchMode('local')
    assert.equal(s.get().id, joined)
    assert.equal(s.get().room, undefined)
    s.switchMode('shared')
    SocketStub.last.state(0)
    assert.equal(s.get().id, joined)
  } finally {
    s.stop()
  }
})

test('shared player samples coalesce with the cursor and stay out of saved worlds', async () => {
  const s = new Session({ ...world(demo()), running: false }, { save: () => {}, recover: () => {} })
  try {
    s.start()
    s.switchMode('shared')
    const socket = SocketStub.last
    socket.onopen!()
    socket.state(0)
    const pose = { x: 5, y: 20, z: 3, yaw: -1.5, pitch: 1, skin: 3, flying: false }
    const original = s.get()
    s.player(pose)
    s.presence({ x: 0.3, y: 0.7 }, 'p0')
    pose.x = 9
    s.player(pose)
    await delay(80)
    assert.equal(socket.sent.length, 2)
    assert.deepEqual(JSON.parse(socket.sent[1]), {
      type: 'presence',
      x: 0.3,
      y: 0.7,
      selected: 'p0',
      player: pose,
    })
    s.presence(null, null)
    await delay(80)
    assert.deepEqual(JSON.parse(socket.sent[2]), { type: 'presence', player: pose })
    s.player({ ...pose })
    await delay(80)
    assert.equal(socket.sent.length, 3)
    assert.equal(s.get(), original)
    const event = { type: 'presence', id: 2, player: pose }
    socket.receive(event)
    const received = s.get()
    assert.deepEqual(received.collaborators[0].player, pose)
    socket.receive(event)
    assert.equal(s.get(), received)
    assert.equal('collaborators' in s.snapshot(), false)
    socket.receive({ type: 'departure', id: 2 })
    assert.deepEqual(s.get().collaborators, [])
    assert.equal(s.get().revision, 0)
  } finally {
    s.stop()
  }
})

test('a late rejection from a competing edit cannot discard the next pending change', () => {
  const backups: World[] = []
  const w = { ...world(demo()), running: false }
  const s = new Session(w, { save: () => {}, recover: (w) => backups.push(w) })
  try {
    s.start()
    s.switchMode('shared')
    const socket = SocketStub.last
    socket.state(0)
    s.change({ ...w.board, title: 'Concurrent edit' })
    const previous = JSON.parse(socket.sent.at(-1)!)
    socket.state(1, 'other-editor')
    assert.equal(backups.length, 1)
    s.change({ ...w.board, title: 'Another edit' })
    const current = JSON.parse(socket.sent.at(-1)!)
    socket.receive({ type: 'error', requestId: previous.requestId, message: 'Another edit arrived first.' })
    socket.state(1)
    assert.equal(s.canSwitch(), false)
    assert.equal(s.get().board.title, 'Another edit')
    socket.receive({
      type: 'state',
      requestId: current.requestId,
      board: current.board,
      running: false,
      charges: {},
      tick: 10,
      room: 'a'.repeat(32),
      peers: 2,
      revision: 2,
    })
    assert.equal(s.canSwitch(), true)
    assert.equal(s.snapshot().board.title, 'Another edit')
    assert.equal(backups.length, 1)
  } finally {
    s.stop()
  }
})

test('reconnecting to an older legacy checkpoint preserves the latest accepted revision locally', () => {
  const w = { ...world(demo()), mode: 'shared' as const, room: 'a'.repeat(32), running: false }
  const s = new Session(w, { save: () => {}, recover: () => assert.fail('No pending edits') })
  try {
    s.start()
    const socket = SocketStub.last
    socket.receive({
      type: 'state',
      room: w.room,
      board: { ...w.board, title: 'Latest title' },
      charges: {},
      running: false,
      revision: 12,
      tick: 30,
      peers: 1,
    })
    socket.onclose!()
    s.retryConnection()
    SocketStub.last.state(5)
    assert.equal(s.get().mode, 'local')
    assert.equal(s.get().id, w.id)
    assert.equal(s.get().board.title, 'Latest title')
    assert.equal(s.get().tick, 30)
  } finally {
    s.stop()
  }
})

test('disconnected capacitor retains its charge across a local step, remount and reset', async () => {
  const part = { id: 'c', model: 'capacitor_big', x: 24, y: 0, z: 24, turn: 0 }
  const b = { ...demo(), parts: [part] }
  const session = new Session({ ...world(b), running: false, charges: { c: 0.002 } })
  try {
    session.start()
    session.change({ ...b, parts: [{ ...part, loose: true }] })
    session.step()
    await delay(20)
    WorkerStub.last.done({})
    assert.equal(session.get().tick, 1)
    assert.equal(session.get().charges.c, 0.002)
    session.change(b)
    assert.equal(session.get().charges.c, 0.002)
    session.reset()
    assert.deepEqual(session.get().charges, {})
  } finally {
    session.stop()
  }
})

test('placing another mirror while paused retraces light without advancing simulation or recording stale measurements', async () => {
  const board = mirrorFixture(5, -12, 16),
    source = board.parts[7]
  const s = new Session({ ...world(board), running: false })
  try {
    s.start()
    s.step()
    await delay(15)
    const worker = WorkerStub.last
    const reading = { [source.id]: { voltage: 5, current: 0.1 } }
    worker.done(reading)
    const tick = s.get().tick
    const second = { ...board.parts[8], id: 'second', x: 48 }
    s.change({ ...board, parts: [...board.parts, second] })
    const state = s.get()
    assert.equal(state.tick, tick)
    assert.equal(state.running, false)
    assert.equal(worker.steps, 1)
    assert.deepEqual(state.frame.readings, {})
    assert.deepEqual(state.frame.preview, reading)
    assert.equal(state.lights, undefined)
    const light = activeSources(state.board, state.frame.preview!)[0]
    assert.ok(light.segments.some((ray) => ray.depth === 1 && ray.part?.id === 'second'))
    assert.ok(
      light.segments.some(
        (ray) => !ray.diffuse && ray.depth === 2 && ray.origin.x > 42 && ray.point.z > 80 && ray.power > 0,
      ),
    )
    s.undo()
    assert.deepEqual(s.get().frame.preview, reading)
    const wire = { id: 'unrelated', model: 'wire_2', x: 78, y: 0, z: 96, turn: 0 }
    s.change({ ...board, parts: [...board.parts, wire] })
    assert.deepEqual(s.get().frame.preview, reading)
    s.change({ ...board, parts: board.parts.filter((p) => p.model !== 'battery') })
    assert.equal(s.get().frame.preview, undefined)
    s.reset()
    assert.equal(s.get().frame.preview, undefined)
  } finally {
    s.stop()
  }
})
test('cloud peers keep a paused emitter preview across an optical revision only', () => {
  const board = mirrorFixture(),
    source = board.parts[7]
  const s = new Session({ ...world(board), mode: 'cloud', running: false })
  try {
    s.start()
    const socket = SocketStub.last
    socket.onopen?.()
    socket.state(3, undefined, { board })
    const readings = { [source.id]: { voltage: 5, current: 0.1 } }
    socket.receive({ type: 'frame', revision: 3, tick: 11, ms: 1, readings })
    const next = { ...board, parts: [...board.parts, { ...board.parts[8], x: 48, id: 'two' }] }
    socket.state(4, undefined, { board: next, tick: 11 })
    assert.deepEqual(s.get().frame.preview, readings)
    socket.state(5, undefined, {
      board: { ...next, parts: next.parts.filter((p) => p.model !== 'switch') },
      tick: 11,
    })
    assert.equal(s.get().frame.preview, undefined)
  } finally {
    s.stop()
  }
})

test('hand cranking is live, excluded from undo and released in saves and exports', () => {
  const board: Board = {
    title: 'Hand generator',
    mode: '3d',
    cols: 8,
    rows: 8,
    parts: [{ id: 'g', model: 'generator', x: 36, y: 0, z: 30, turn: 0 }],
  }
  const s = new Session({ ...world(board), running: false })
  try {
    s.start()
    s.crank('g', 0.75)
    assert.equal(s.get().board.parts[0].cranking, true)
    assert.deepEqual(devices(s.get().board)[0].params, [4.5, 1])
    s.persist()
    for (const w of [s.snapshot(), load(s.get().id), JSON.parse(exported(s.get()))]) {
      assert.equal(w.board.parts[0].cranking, undefined)
      assert.equal(w.board.parts[0].control, 0)
    }
    s.crank('g', 1)
    assert.equal(s.get().board.parts[0].control, 1)
    s.crank('g', 0)
    assert.equal(s.get().undo, false)
    assert.equal(s.get().board.parts[0].cranking, undefined)
    assert.equal(s.get().board.parts[0].control, 0)
    s.undo()
    assert.equal(s.get().board.parts[0].control, 0)
  } finally {
    s.stop()
  }
})

test('undoing deletion preserves the initial switch value even after operating it', () => {
  const w = { ...world(demo()), running: false }
  let p = createProject(w)
  const session = new Session(w, {
    design: () => working(p).board,
    save: (live) => {
      p = structuralEdit(p, live)
    },
    recover: () => assert.fail('unexpected recovery'),
  })
  try {
    session.start()
    const parts = w.board.parts.map((part) => (part.model === 'switch' ? { ...part, control: 0 } : part))
    session.change({ ...w.board, parts })
    assert.equal(session.get().board.parts[5].control, 0)
    assert.equal(dirty(p), false)
    session.change({ ...w.board, parts: parts.filter((part) => part.model !== 'switch') })
    assert.equal(dirty(p), true)
    session.undo()
    assert.equal(working(p).board.parts[5].control, 1)
    assert.equal(dirty(p), false)
  } finally {
    session.stop()
  }
})

test('operating a new switch before cloud acknowledgment keeps its authored initial value', () => {
  const board = demo()
  const empty = { ...board, parts: board.parts.filter((p) => p.model !== 'switch') }
  const w: World = { ...world(empty), mode: 'cloud', running: false }
  let p = createProject(w)
  const session = new Session(w, {
    design: () => working(p).board,
    save: (live) => {
      p = structuralEdit(p, live)
    },
    recover: () => assert.fail('unexpected recovery'),
  })
  try {
    session.start()
    const socket = SocketStub.last
    socket.onopen!()
    socket.state(0, undefined, { board: empty })
    session.change(board)
    const parts = board.parts.map((part) => (part.model === 'switch' ? { ...part, control: 0 } : part))
    session.change({ ...board, parts })
    const ack = (n: number) => {
      const edit = JSON.parse(socket.sent.at(-1)!)
      socket.state(n, edit.requestId, { board: edit.board })
    }
    session.run()
    ack(1)
    ack(2)
    assert.equal(session.get().board.parts[5].control, 0)
    assert.equal(working(p).board.parts[5].control, 1)
    socket.onclose!()
    assert.equal(working(p).board.parts[5].control, 1)
  } finally {
    session.stop()
  }
})

import { overload } from './dynamicFixture'
import { reconcile } from '../src/worldModel'
test('cloud joint break retries an in-flight pointer-up on the released design', () => {
  const board = overload()
  const s = new Session({ ...world(board), mode: 'cloud', running: false })
  try {
    s.start()
    const socket = SocketStub.last
    socket.onopen!()
    socket.state(0, undefined, { board, runtime: reconcile(board) })
    s.change({ ...board, parts: board.parts.map((p) => ({ ...p, grab: undefined })) }, 'grab')
    const stale = JSON.parse(socket.sent.at(-1)!)
    const next = {
      ...board,
      parts: board.parts.map((p) => ({ ...p, studs: [{ pin: 0, x: 36, y: 0, z: 48 }] })),
    }
    socket.state(1, undefined, { board: next, runtime: reconcile(next), released: true })
    const retry = JSON.parse(socket.sent.at(-1)!)
    assert.equal(retry.revision, 1)
    assert.deepEqual(retry.board.parts[0].studs, next.parts[0].studs)
    assert.equal(retry.board.parts[0].grab, undefined)
    socket.receive({ type: 'error', requestId: stale.requestId, message: 'stale' })
    socket.state(2, retry.requestId, { board: retry.board, runtime: reconcile(retry.board) })
    assert.equal(s.get().board.parts[0].grab, undefined)
    assert.ok(!s.get().error)
  } finally {
    s.stop()
  }
})

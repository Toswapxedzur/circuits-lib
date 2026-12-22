import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { setTimeout as delay } from 'node:timers/promises'
import test from 'node:test'
import { reconcile } from '../src/worldModel'
import { world } from '../src/worlds'
import type { Board, Part, PhysicalState } from '../src/types'

const p: Part = { id: 'magnet', model: 'magnet', loose: true, free: true, x: 60, y: 12, z: 48, turn: 0 }
const board: Board = { title: 'Hand', mode: '3d', cols: 16, rows: 12, parts: [p] }
const held: Board = {
  ...board,
  parts: [{ ...p, grab: { local: [0, 4, 0], target: [60, 40, 48], turn: 0 } }],
}

test('grab edits preserve in-flight motion, wake a resting worker and stay out of history and saves', async (t) => {
  const { Session } = await import('../src/sim/session')
  class Worker {
    static instance: Worker
    request!: { version: number; board?: Board; runtime?: PhysicalState }
    onmessage!: (message: object) => void
    constructor() {
      Worker.instance = this
    }
    postMessage(request: Worker['request']) {
      this.request = request
    }
    terminate() {}
  }
  Object.assign(globalThis, { window: globalThis, Worker })
  const runtime = reconcile(board)
  const s = new Session({ ...world(board), runtime, running: false }, { save() {}, recover() {} })
  s.start()
  t.after(() => s.stop())
  await delay(10)
  const worker = Worker.instance
  s.change(held, 'grab')
  assert.ok(s.get().board.parts[0].grab)
  assert.equal(s.snapshot().board.parts[0].grab, undefined)
  const moved = structuredClone(runtime)
  moved.bodies.magnet.position[1] += 1
  worker.onmessage({
    data: { version: worker.request.version, physics: true, runtime: moved, moving: false },
  })
  assert.equal(s.get().runtime, moved)
  await delay(65)
  assert.equal(worker.request.runtime, moved)
  assert.equal(worker.request.board, held)
  s.change(board, 'grab')
  assert.equal(s.get().undo, false)
  assert.equal(s.get().runtime, moved)
})

test('the cloud Bullet worker carries momentum from a paused grab into the released checkpoint', () => {
  function advance(board: Board, previous: Board, runtime: PhysicalState): PhysicalState {
    const result = spawnSync(process.execPath, ['--import', 'tsx', 'scripts/worldServer.ts'], {
      cwd: new URL('..', import.meta.url),
      input: JSON.stringify({ room: 'hand', board, previous, runtime, physics: true }) + '\n',
      encoding: 'utf8',
      timeout: 15000,
    })
    assert.equal(result.status, 0, result.stderr)
    const message = JSON.parse(result.stdout)
    assert.ok(message.runtime, result.stdout)
    return message.runtime
  }
  const runtime = reconcile(board)
  const pulled = advance(held, board, runtime)
  assert.ok(pulled.bodies.magnet.velocity[1] > runtime.bodies.magnet.velocity[1])
  const released = advance(board, held, pulled)
  assert.ok(released.bodies.magnet.position[1] > pulled.bodies.magnet.position[1])
  assert.ok(released.bodies.magnet.velocity[1] < pulled.bodies.magnet.velocity[1])
})

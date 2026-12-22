import test from 'node:test'
import assert from 'node:assert/strict'
import { devices } from '../src/board'
import { paths } from '../src/lightPaths'
import { LightingEncoder, transfer } from '../src/render/lightingFrame'
import { LightingQueue } from '../src/render/lightingQueue'
import { installBatch, traceBatch } from '../src/sim/sourceBatch'
import { RenderScale } from '../src/viewSettings'
import { createSolver } from '../src/sim/spice'
import type { Part, Board, PhysicalState } from '../src/types'
import { illuminationFixture } from './illuminationFixture'

const spin = (angle: number, torque = 0): PhysicalState => ({
  rotors: { rotor: { angle, torque, speed: torque } },
  bodies: {},
  reeds: {},
})
const spot: Part = { id: 'spot', model: 'spotlight', x: 24, y: 0, z: 24, turn: 0 }
const shaft: Part = { id: 'rotor', model: 'slowmotor', x: 204, y: 0, z: 60, turn: 0 }
const scene = (...parts: Part[]): Board => ({
  mode: '3d',
  title: 'bench',
  cols: 20,
  rows: 12,
  parts,
  runtime: spin(0),
})
const power = { current: 0.1, voltage: 5 }
test('torque changes preserve the guide, remote spin reuses transport and a moving obstruction retraces', () => {
  const b = scene(spot, shaft)
  const initial = paths(b)
  assert.equal(paths({ ...b, runtime: spin(0, 1) }), initial)
  const rays = initial.segments(spot)
  assert.equal(paths({ ...b, runtime: spin(1) }).segments(spot), rays)
  const crossing = scene(spot, { ...shaft, model: 'fan', x: 36, z: 48 })
  const before = paths(crossing).segments(spot)
  const next = { ...crossing, runtime: spin(Math.PI / 2) }
  const after = paths(next).segments(spot)
  assert.notEqual(before, after)
  assert.notEqual(
    before.filter((s) => s.part?.id === 'rotor').length,
    after.filter((s) => s.part?.id === 'rotor').length,
  )
  assert.deepEqual(after, paths({ ...next, parts: next.parts.slice() }).segments(spot))
})
test('the full swing of a blade invalidates a laser even when it originally missed', () => {
  const laser = { ...spot, model: 'laser', y: 7 }
  const b = scene(laser, { ...shaft, model: 'fan', x: 36, z: 48 })
  const open = paths({ ...b, runtime: spin(Math.PI / 2) }).beam(laser)!
  assert.equal(open.part, undefined)
  const blocked = paths(b).beam(laser)!
  assert.equal(blocked.part?.id, 'rotor')
  assert.ok(blocked.distance < open.distance)
})
test('transferring an optical frame preserves geometry for the next tick and clears power on switch-off', () => {
  const b = scene(spot)
  const encoder = new LightingEncoder()
  const frame = encoder.encode(b, { spot: power })!
  const received = structuredClone(frame, { transfer: transfer(frame) })
  assert.ok(received.volume.length)
  assert.equal(frame.volume.byteLength, 0)
  assert.equal(encoder.encode({ ...b }, { spot: { ...power } }), undefined)
  const dark = encoder.encode(b, {})!
  assert.equal(dark.volume.length, 0)
  assert.deepEqual(encoder.encode(b, { spot: power }), received)
})
test('parallel batches match the single trace for electrical links, detector colors, geometry and intensity', () => {
  const b = illuminationFixture('haze')
  const lamps = b.parts.filter((p) => ['spotlight', 'lamp', 'laser', 'led_green'].includes(p.model))
  lamps[3].model = 'spotlight'
  const readings = Object.fromEntries(lamps.map((p, i) => [p.id, { current: 0.017 * (1 + i), voltage: 3.5 }]))
  const ref = structuredClone(b)
  const batches = [lamps.slice(2), lamps.slice(0, 2)].flatMap((group) =>
    traceBatch(
      structuredClone(b),
      group.map((p) => p.id),
    ),
  )
  assert.ok(batches.some((batch) => batch.routes.size))
  installBatch(b, structuredClone(batches))
  assert.deepEqual(devices(b), devices(ref))
  const encoder = new LightingEncoder()
  const a = encoder.encode(b, readings)!,
    c = new LightingEncoder().encode(ref, readings)!
  assert.equal(encoder.encode(b, { ...readings }), undefined)
  assert.ok(encoder.encode(b, {}))
  assert.deepEqual(a.detectors, c.detectors)
  assert.equal(a.volume.length, c.volume.length)
  assert.equal(a.count, c.count)
  for (let i = 0; i < a.volume.length; i++) assert.ok(Math.abs(a.volume[i] - c.volume[i]) <= 1e-6)
})
test('a drag coalesces pending traces and ignores late results after a move or cancellation', () => {
  const requests: unknown[] = []
  let disposed = false
  const stub = {
    postMessage: (v: unknown) => requests.push(v),
    onmessage: (_e: { data: unknown }) => {},
    terminate: () => {
      disposed = true
    },
  }
  const q = new LightingQueue(() => stub as unknown as Worker)
  const readings = { spot: power }
  const b = scene(spot)
  q.request(b, readings)
  q.request({ ...b, ambient: 0.3 }, readings)
  q.request({ ...b, ambient: 0.4 }, readings)
  assert.equal(requests.length, 1)
  stub.onmessage({ data: { count: 1 } })
  assert.equal(requests.length, 2)
  assert.equal(Boolean(q.result), false)
  stub.onmessage({ data: { count: 3 } })
  assert.equal(q.result?.count, 3)
  q.request(b, readings)
  q.cancel()
  stub.onmessage({ data: { count: 4 } })
  assert.equal(Boolean(q.result), false)
  q.dispose()
  assert.ok(disposed)
})
test('dense displays adapt only after sustained slow frames and respect the chosen quality ceiling', () => {
  const scale = new RenderScale()
  for (let i = 0; i < 100; i++) assert.equal(scale.next(1600, 900, 2, i === 45 ? 0.09 : 1 / 60), 2)
  for (let i = 0; i < 150; i++) assert.ok(scale.next(1600, 900, 2, 1 / 30) >= 1)
  assert.ok(scale.next(1600, 900, 2, 1 / 60) < 2)
  assert.equal(scale.next(1200, 800, 2, 1 / 60), 2)
  assert.equal(scale.next(1200, 800, 0.6, 1 / 30), 0.6)
  for (let i = 0; i < 20; i++) scale.next(1600, 900, 2, 0.1)
  assert.ok(scale.next(1600, 900, 2, 0.1) < 2)
})
test('identical electrical decks map cached vectors to the current IDs and respect new input', async () => {
  const solver = await createSolver()
  const configure = (id: string, v: number) =>
    solver.configure([
      { id: 'battery', kind: 'BATTERY', xz: [0, 0, 12, 0], params: [v, 0.01] },
      { id, kind: 'RESISTOR', xz: [0, 0, 12, 0], params: [50] },
    ])
  configure('old', 5)
  const initial = await solver.solve({})
  configure('new', 5)
  const next = await solver.solve({})
  assert.equal(next.old, undefined)
  assert.deepEqual(next.new, initial.old)
  configure('new', 3)
  assert.ok((await solver.solve({})).new.current < next.new.current)
})

test('an unrelated waveform cannot starve preview requests, while optical pose still matters', () => {
  const wave = { ...shaft, model: 'wave' }
  const b = scene(spot, wave)
  const phase = (v: number) => ({ ...b, runtime: { ...spin(0), instruments: { rotor: { phase: v } } } })
  assert.equal(paths(phase(0.2)), paths(phase(0.8)))
  const requests: unknown[] = []
  const queue = new LightingQueue(
    () => ({ postMessage: (v: unknown) => requests.push(v), terminate() {} }) as unknown as Worker,
  )
  queue.request(phase(0.2), { spot: power })
  queue.request(phase(0.8), { spot: power })
  assert.equal(requests.length, 1)
  queue.dispose()
  const gate = scene(spot, { ...shaft, model: 'gate' })
  const moved = { ...gate, runtime: { ...spin(0), instruments: { rotor: { pose: 0.7 } } } }
  assert.notEqual(paths(gate), paths(moved))
})

import test from 'node:test'
import assert from 'node:assert/strict'
import { devices, invalidPlacementIndex, terminals } from '../src/board'
import { expanded, pinLabels, stepInstruments } from '../src/expansion'
import metadata from '../src/geometry/metadata.json'
import { Live } from '../src/sim/live'
import { compile, createSolver } from '../src/sim/spice'
import type { Board, Device, Part, Readings } from '../src/types'

const part = (model: string, control?: number): Part => ({
  model,
  id: model,
  x: 48,
  y: 0,
  z: 36,
  turn: 0,
  control,
})
const board = (...parts: Part[]): Board => ({ parts, mode: '3d', title: 'Test', rows: 9, cols: 9 })
const branches = (b: Board, p = b.parts[0]) => expanded(b, p, terminals(p))!
const pins = (p: Part, a: number, b: number) => [a, b].flatMap((i) => terminals(p).slice(i * 2, i * 2 + 2))
const source = (p: Part, a: number, b: number, v: number): Device => ({
  id: 'v' + a,
  xz: pins(p, a, b),
  kind: 'BATTERY',
  params: [v, 0.01],
})
function advance(b: Board, readings: Readings) {
  const instruments = stepInstruments(b, readings, 0.05)
  b.runtime = { bodies: {}, rotors: {}, reeds: {}, ...b.runtime, instruments }
  return instruments
}
const sample = (voltage: number, current = 0) => ({ voltage, current })

test('every electrical expansion maps to real snaps with a unique primary and auxiliary ids', () => {
  for (const { model, electrical, pins: local } of metadata) {
    if (electrical !== 'EXPANSION' || !local.length) continue
    const p = part(model)
    assert.equal(pinLabels(model)?.length, local.length / 2, model)
    for (p.turn = 0; p.turn < 4; p.turn++) {
      const d = branches(board(p))
      assert.equal(d[0].id, p.id)
      assert.equal(new Set(d.map((x) => x.id)).size, d.length)
      for (const x of d) {
        assert.ok(x.id === p.id || x.id.startsWith(p.id + '~'))
        assert.equal(x.xz.length, 4)
        for (const offset of [0, 2]) {
          assert.ok(
            terminals(p).some(
              (v, i, points) => i % 2 === 0 && v === x.xz[offset] && points[i + 1] === x.xz[offset + 1],
            ),
            model,
          )
        }
      }
      compile(d).netlist({})
    }
  }
})

test('bridge gives the same output polarity on both half cycles, matching the printed DC pins', async () => {
  const solver = await createSolver()
  const p = part('bridge')
  for (const polarity of [5, -5]) {
    solver.configure([
      ...branches(board(p)),
      source(p, 0, 3, polarity),
      { id: 'load', kind: 'RESISTOR', params: [100], xz: pins(p, 2, 1) },
    ])
    const readings = await solver.solve({})
    assert.ok(readings.load.voltage > 4.85 && readings.load.voltage < 5)
  }
})

test('relay is isolated and has pull-in hysteresis, both protective devices latch across power loss', () => {
  const relay = part('relay')
  const b = board(relay)
  assert.deepEqual(branches(b)[0].xz, pins(relay, 3, 4))
  for (const [current, selected] of [
    [0, 0],
    [0.03, 2],
    [-0.02, 2],
    [0.01, 0],
  ]) {
    advance(b, { relay: sample(100 * current, current) })
    assert.deepEqual(branches(b)[1].xz, pins(relay, 1, selected))
  }
  for (const model of ['fuse', 'breaker']) {
    const p = part(model)
    const circuit = board(p)
    assert.equal(branches(circuit)[0].kind, 'RESISTOR')
    advance(circuit, { [model]: sample(-0.02, -0.4) })
    advance(circuit, {})
    assert.equal(branches(circuit)[0].kind, 'NONE')
    p.reset = true
    assert.equal(branches(circuit)[0].kind, 'RESISTOR')
    advance(circuit, { [model]: sample(0.02, 0.4) })
    assert.equal(branches(circuit)[0].kind, 'NONE')
  }
})

test('inductor limits turn-on, transformer isolates the output and rejects steady DC', async () => {
  const solver = await createSolver()
  const p = part('inductor')
  const b = board(p)
  let current = 0
  for (let i = 0; i < 5; i++) {
    solver.configure([source(p, 0, 1, 5), ...branches(b)])
    const r = await solver.solve({})
    assert.ok(r.inductor.current > current && r.inductor.current < 0.2)
    current = r.inductor.current
    advance(b, r)
  }
  const t = part('transformer')
  const circuit = board(t)
  assert.deepEqual(
    branches(circuit).map((x) => x.xz),
    [pins(t, 0, 2), pins(t, 1, 3)],
  )
  const dc = { transformer: sample(5) }
  assert.ok(advance(circuit, dc).transformer.secondary > 5)
  for (let i = 0; i < 55; i++) advance(circuit, dc)
  assert.ok(Math.abs(branches(circuit)[1].params[0]) < 0.001)
  assert.ok(advance(circuit, { transformer: sample(-5) }).transformer.secondary < -5)
})

test('servo pin order, stands and controls use live voltage relative to their own supply', () => {
  const b = board(part('servo_b'), part('servo_f'), part('tube_20'))
  const [small, large, tube] = b.parts
  assert.deepEqual(
    branches(b, small).map((x) => x.xz),
    [pins(small, 0, 2), pins(small, 1, 2)],
  )
  assert.deepEqual(
    branches(b, large).map((x) => x.xz),
    [pins(large, 1, 0), pins(large, 2, 0)],
  )
  assert.deepEqual(
    branches(b, tube).map((x) => x.xz),
    [pins(tube, 1, 0), pins(tube, 2, 0), pins(tube, 3, 0)],
  )
  const supply = {
    servo_f: sample(3),
    'servo_f~input': sample(1.5),
    tube_20: sample(3),
    'tube_20~pan': sample(3),
    'tube_20~tilt': sample(0),
  }
  for (let i = 0; i < 10; i++) advance(b, supply)
  const state = b.runtime!.instruments!
  assert.equal(state.servo_f.target, Math.PI / 4)
  assert.equal(state.servo_b.power, 0)
  assert.deepEqual(state.tube_20, { pan: 90, tilt: -60 })
  assert.equal(advance(b, {}).tube_20, undefined)
})

test('wave drives a powered rising-edge counter with reset, preserving phase across a checkpoint', () => {
  const wave = part('wave', 1)
  const counter = part('counter')
  const b = board(wave, counter)
  const tick = () =>
    advance(b, {
      counter: sample(5),
      'counter~input': sample(branches(b)[0].params[0]),
    }).counter.count
  assert.equal(tick(), 1)
  assert.equal(tick(), 1)
  b.runtime = structuredClone(b.runtime)
  for (let i = 0; i < 3; i++) assert.equal(tick(), 1)
  assert.equal(tick(), 2)
  counter.reset = true
  assert.equal(tick(), 0)
  assert.equal(tick(), 0)
})

test('signal ignores reverse current, powered sensors respect their overrides, compass points north', () => {
  const b = board(part('signal'), part('motion', 1), part('range', 0.4), part('fork', 1), part('compass'))
  const state = advance(b, {
    signal: sample(-5, -0.000005),
    'signal~green': sample(5, 0.022),
    motion: sample(5),
    fork: sample(5),
    range: sample(5),
  })
  assert.deepEqual(state.signal, { red: 0, amber: 0, green: 1 })
  assert.equal(state.motion.active, 1)
  assert.equal(state.fork.active, 1)
  assert.equal(state.range.distance, 0.4)
  assert.equal(state.compass.heading, 0)
  assert.equal(advance(b, {}).fork.active, 0)
})

test('a wired board opens a breaker immediately, persists the trip, and energizes the relay after rewiring', async () => {
  const live = new Live(await createSolver())
  const jack = { ...part('jack'), z: 24 }
  const wires = [36, 60].map((x) => ({
    ...part('wire_2'),
    id: 'wire' + x,
    x,
    z: 30,
    y: 5,
    turn: 1,
  }))
  const breaker = { ...part('breaker'), tripCurrent: 0.25 }
  const fault = board(jack, ...wires, breaker)
  assert.equal(invalidPlacementIndex(fault), -1)
  live.configure(fault)
  const first = await live.solve({})
  assert.equal(first.runtime!.instruments!.breaker.tripped, 1)
  assert.equal(first.readings.breaker, undefined)
  live.configure(fault, structuredClone(first.runtime))
  assert.equal((await live.solve({})).runtime!.instruments!.breaker.tripped, 1)

  const relay = { ...part('relay'), z: 42 }
  const load = board(jack, ...wires, relay)
  assert.equal(invalidPlacementIndex(load), -1)
  live.configure(load, first.runtime)
  const { runtime, readings } = await live.solve({})
  assert.ok(readings.relay.current > 0.049)
  assert.equal(runtime!.instruments!.relay.pose, 1)
  assert.equal(runtime!.instruments!.breaker, undefined)
  assert.deepEqual(devices({ ...load, runtime }).find((d) => d.id === 'relay~contact')!.xz, pins(relay, 1, 2))
})

import { transitions } from './expansionFixture'
import { overlay } from '../src/lab/layers'
import { measurementChannels } from '../src/board'
import { measurementsCSV } from '../src/lab/recorder'

test('each tick commits one winding interval and measures the final edges on auxiliary branches', async () => {
  const b = transitions()
  assert.equal(invalidPlacementIndex(b), -1)
  const live = new Live(await createSolver())
  live.configure(b)
  let last = 0
  const aspects = new Set<number>()
  for (let tick = 1; tick <= 12; tick++) {
    const { readings, runtime } = await live.solve({})
    const state = runtime!.instruments!
    assert.ok(Math.abs(readings.gate.current - (5 + 100 * last) / 125.1) < 1e-6)
    last = readings.gate.current
    assert.equal(state.gate.current, last)
    assert.equal(state.scope.b, readings['scope~b'].voltage)
    assert.equal(state.signal.green, Number(readings['signal~green'].current > 0))
    aspects.add(state.signal.green)
    if (tick === 1) {
      const signal = b.parts.find((p) => p.id === 'signal')!
      assert.ok(measurementChannels(b, signal).includes('signal~green'))
      const csv = measurementsCSV([{ id: 'test', board: b, readings, tick, runtime, charges: {} }])
      assert.match(csv, /scope~b/)
      assert.ok(
        overlay(b, readings, 'current').some(
          (m) => m.kind === 'arrow' && m.at[0] === 72 && m.at[2] === 24 && m.to[0] === 96 && m.to[2] === 24,
        ),
      )
    }
  }
  assert.equal(aspects.size, 2)
})

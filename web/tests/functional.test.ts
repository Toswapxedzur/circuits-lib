import test from 'node:test'
import assert from 'node:assert/strict'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { BellSound, monitorTones } from '../src/BellSound'
import { clientDevices, devices, measurementChannels, terminals } from '../src/board'
import { pinLabels, stepInstruments } from '../src/expansion'
import { digitFrame } from '../src/functional'
import { compile, createSolver } from '../src/sim/spice'
import { validateRuntime } from '../src/worldModel'
import type { Board, Device, Part, Readings } from '../src/types'

const part = (model: string, control?: number): Part => ({
  model,
  control,
  id: 'p',
  x: 36,
  y: 0,
  z: 36,
  turn: 0,
})
const board = (p: Part): Board => ({ parts: [p], mode: '3d', title: 'Sound', rows: 9, cols: 9 })
const sample = (voltage: number) => ({ voltage, current: 0 })
function advance(b: Board, values: Record<string, number>) {
  const readings: Readings = Object.fromEntries(
    Object.entries(values).map(([key, v]) => [key ? 'p~' + key : 'p', sample(v)]),
  )
  const instruments = stepInstruments(b, readings, 0.05)
  b.runtime = { bodies: {}, rotors: {}, reeds: {}, instruments }
  validateRuntime(b, b.runtime)
  return instruments.p
}

test('worker branches stay on the rotated physical pins and clients send the original footprint', () => {
  for (const model of [
    'speaker',
    'ic',
    'digit',
    'music',
    'recording',
    'amp',
    'space',
    'alarm',
    'radio',
    'piezo',
  ]) {
    const p = part(model)
    const b = board(p)
    for (p.turn = 0; p.turn < 4; p.turn++) {
      const pins = terminals(p)
      assert.equal(pinLabels(model)!.length, pins.length / 2)
      const client = clientDevices(b)
      assert.equal(client.length, 1)
      assert.deepEqual(client[0].xz, pins)
      assert.equal(client[0].kind, model === 'piezo' ? 'RESISTOR' : 'NONE')
      const plan = devices(b)
      assert.ok(plan.length <= 8 && plan[0].id === 'p')
      assert.deepEqual(
        measurementChannels(b, p),
        plan.map((d) => d.id),
      )
      for (const { xz } of plan)
        for (const offset of [0, 2])
          assert.ok(pins.some((v, i) => !(i % 2) && v === xz[offset] && pins[i + 1] === xz[offset + 1]))
      compile(plan).netlist({})
    }
    if (model === 'ic' || model === 'speaker') {
      b.mode = '2d'
      assert.equal(devices(b)[0].kind, 'NONE')
      assert.deepEqual(measurementChannels(b, p), [])
    }
  }
})

test('powered amplifier responds to input, supply limits and real speaker load', async () => {
  const p = part('amp')
  const b = board(p)
  const solver = await createSolver()
  const pins = terminals(p)
  const pair = (n: number) => [...pins.slice(2 * n, 2 * n + 2), ...pins.slice(-2)]
  const sources: Device[] = [
    { id: 'v', kind: 'BATTERY', params: [5, 0.01], xz: pair(1) },
    { id: 'mic', kind: 'BATTERY', params: [0.05, 600], xz: pair(2) },
  ]
  const solve = (extras: Device[]) => {
    solver.configure([...devices(b), ...extras])
    return solver.solve({})
  }
  const first = await solve(sources)
  assert.equal(first['p~out'].voltage, 0)
  advance(b, { '': first.p.voltage, in: first['p~in'].voltage })
  const open = await solve(sources)
  assert.ok(Math.abs(open['p~out'].voltage - 1) < 0.002)
  const speaker = devices(board(part('speaker')))[0]
  const loaded = await solve([...sources, { ...speaker, id: 'speaker', xz: pair(0) }])
  assert.ok(loaded.speaker.voltage > 0.66 && loaded.speaker.voltage < 0.67)
  assert.ok(loaded.p.current > open.p.current)
  assert.equal((await solve([]))['p~out'].voltage, 0)
  assert.equal(advance(b, { '': 5, in: 1 }).output, 1)
  assert.equal(advance(b, { '': 5, in: 0.05, boost: 3 }).output, 0.4)
  assert.equal(advance(b, { '': -5, in: 1 }).output, 0)
})

test('AND, NAND, manual and BCD displays require power and respond to logic pins', () => {
  const b = board(part('ic'))
  for (const a of [0, 1])
    for (const bBit of [0, 1])
      for (const inv of [0, 1])
        assert.equal(advance(b, { '': 3, a: a * 3, b: bBit * 3, inv: inv * 3 }).output, (a & bBit) ^ inv)
  assert.equal(advance(b, { '': 0, a: 5, b: 5 }).output, 0)
  const digit = part('digit', 1 / 3)
  assert.equal(digitFrame(digit, {}), '$digit_off')
  assert.equal(digitFrame(digit, { p: sample(-3) }), '$digit_off')
  assert.equal(digitFrame(digit, { p: sample(3) }), 'digit_3')
  for (let i = 0; i < 16; i++) {
    const data: Readings = { p: sample(3), 'p~bcd': sample(3) }
    for (const bit of [1, 2, 4, 8]) data['p~' + bit] = sample(i & bit ? 3 : 0)
    assert.equal(digitFrame(digit, data), i < 10 ? 'digit_' + i : '$digit_off')
  }
})

test('the recorder loops the most recent second of terminal samples across checkpoints and power loss', () => {
  const b = board(part('recording'))
  for (let i = 1; i <= 23; i++) advance(b, { '': 5, in: i / 10, rec: 3 })
  assert.equal(advance(b, { '': 0 }).tone, 0)
  const restored: Board = JSON.parse(JSON.stringify(b))
  for (let i = 0; i < 23; i++) {
    const sample = advance(restored, { '': 5 })
    assert.equal(sample.count, 20)
    assert.equal(sample.output, ((i % 20) + 4) / 10 / 5)
  }
  restored.parts[0].control = 1
  assert.equal(advance(restored, { '': 5, in: 1 }).count, 1)
  restored.parts[0].control = 0
  assert.equal(advance(restored, { '': 5 }).output, 0.2)
})

test('sound monitor starts muted, ignores steady speaker DC and drops tones without supply', () => {
  const b = board(part('speaker'))
  assert.match(renderToStaticMarkup(createElement(BellSound, { board: b })), /aria-pressed="false"/)
  advance(b, { '': 5 })
  const hit = b.runtime
  assert.equal(monitorTones(['p'], undefined, hit).length, 1)
  advance(b, { '': 5 })
  assert.equal(monitorTones(['p'], hit, b.runtime).length, 0)
  for (const model of ['music', 'alarm', 'space', 'radio', 'piezo']) {
    const scene = board(part(model))
    const first = advance(scene, { '': 3 })
    assert.ok(first.tone > 0)
    assert.equal(monitorTones(['p'], scene.runtime, scene.runtime).length, 0)
    if (model !== 'piezo') {
      const tones = new Set(Array.from({ length: 15 }, () => advance(scene, { '': 3 }).tone))
      assert.ok(tones.size > 1)
      scene.parts[0].control = 0
      if (model !== 'radio') {
        assert.equal(advance(scene, { '': 3 }).tone, 0)
        assert.equal(advance(scene, { '': 3, play: 3, alt: 3 }).tone, first.tone * 1.5)
      }
    }
    assert.equal(advance(scene, { '': 0 }).tone, 0)
  }
})

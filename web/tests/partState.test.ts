import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { Matrix4, Vector3 } from 'three'
import { BellSound, bellStrike } from '../src/BellSound'
import { stepInstruments } from '../src/expansion'
import { angleOf, modelOf, signalColor } from '../src/partState'
import { animate, bind } from '../src/render/models'
import type { Board, Part, Readings } from '../src/types'

const art = JSON.parse(readFileSync(new URL('../art/expansion-models.json', import.meta.url), 'utf8'))
const part = (model: string, control?: number): Part => ({
  model,
  id: 'p',
  x: 0,
  y: 0,
  z: 0,
  turn: 0,
  control,
})
const design: Board = { mode: '3d', title: 'Motion', cols: 10, rows: 10, parts: [] }
const live = (p: Record<string, number>): Board => ({
  ...design,
  runtime: { rotors: {}, bodies: {}, reeds: {}, instruments: { p } },
})

test('artwork swaps preserve terminals and distinguish manual, powered and latched poses', () => {
  for (const name of [
    'knife',
    'rocker',
    'selector',
    'limit',
    'relay',
    'solenoid',
    'bell',
    'breaker',
    'fuse',
  ]) {
    const manual = ['knife', 'rocker', 'selector', 'limit'].includes(name)
    const latched = ['breaker', 'fuse'].includes(name)
    const active = '$on_' + name
    assert.deepEqual(art[active].connectors, art[name].connectors)
    assert.equal(modelOf(design, part(name)), name)
    assert.equal(modelOf(design, part(name, 1)), manual ? active : name)
    assert.equal(modelOf(live({ tripped: 1 }), part(name)), latched ? active : name)
    const powered = (!manual && !latched) || name === 'limit'
    assert.equal(modelOf(live({ pose: 1 }), part(name)), powered ? active : name)
    if (latched) {
      const reset = { ...part(name), reset: true }
      assert.equal(modelOf(live({ tripped: 1, reset: 0 }), reset), name)
      assert.equal(modelOf(live({ tripped: 1, reset: 1 }), reset), active)
    }
  }
  assert.equal(modelOf(design, { ...part('battery'), ejected: true }), '$openHolder')
})

test('the traffic light and emitted light agree on brightness, ties and dark state', () => {
  const signal = part('signal')
  assert.equal(modelOf(live({ red: 0 }), signal), 'signal')
  assert.equal(signalColor(design, signal), undefined)
  const cases = [
    [1, 1, 1, 'red'],
    [0, 1, 1, 'amber'],
    [0.1, 0.2, 0.3, 'green'],
  ] as const
  for (const [red, amber, green, lens] of cases) {
    const board = live({ red, amber, green })
    const frame = modelOf(board, signal)
    assert.equal(signalColor(board, signal), lens)
    assert.equal(frame, '$' + lens + '_signal')
    assert.deepEqual(art[frame].connectors, art.signal.connectors)
  }
})

test('baked pivots stay fixed and shaft readings take precedence over old servo positions', () => {
  const board = live({ pose: 1, heading: -107 })
  board.runtime!.rotors.p = { angle: Math.PI / 4, speed: 0, torque: 0 }
  const poses = [
    ['electromagnet', 40],
    ['gate', 90],
    ['servo_b', 45],
    ['servo_f', 45],
    ['compass', -107],
  ] as const
  for (const [name, angle] of poses) {
    const p = part(name, 1)
    const binding = art[name].movables[0]
    const pivot = new Vector3(...binding.pivot)
    const value = angleOf(board, p)
    assert.equal(value, angle)
    const matrix = bind(new Matrix4(), new Matrix4(), binding, value)
    assert.ok(pivot.clone().applyMatrix4(matrix).distanceTo(pivot) < 1e-9)
  }
  board.runtime!.rotors.p.angle = 0
  assert.equal(angleOf(board, part('servo_b')), 0)
  assert.equal(angleOf(board, part('winch')), undefined)
  assert.equal(angleOf(design, part('electromagnet')), 0)
  assert.equal(animate(0, part('electromagnet', 0), undefined, 0), -25)
})

test('bell control is contextual and muted by default, and only a new hammer strike rings', () => {
  const off = live({ pose: 0 }).runtime
  const hit = live({ pose: 1 }).runtime
  const board = { ...design, parts: [part('bell')] }
  assert.equal(renderToStaticMarkup(createElement(BellSound, { board: design })), '')
  assert.match(
    renderToStaticMarkup(createElement(BellSound, { board, runtime: hit })),
    /aria-pressed="false"/,
  )
  assert.equal(bellStrike(['p'], off, hit), true)
  assert.equal(bellStrike(['p'], hit, hit), false)
  assert.equal(bellStrike(['p'], hit, off), false)
  assert.equal(bellStrike(['other'], off, hit), false)
})

test('a powered bell produces four audible strikes per simulated second, aligned with the hammer', () => {
  const bell = part('bell')
  const board = { ...live({}), parts: [bell] }
  const strikes: number[] = []
  for (let tick = 0; tick < 40; tick++) {
    const previous = board.runtime!
    const readings: Readings = tick < 20 ? { p: { current: 0.1, voltage: 5 } } : {}
    board.runtime = { ...previous, instruments: stepInstruments(board, readings, 0.05) }
    if (bellStrike(['p'], previous, board.runtime)) {
      assert.equal(modelOf(board, bell), '$on_bell')
      strikes.push(tick)
    }
  }
  assert.deepEqual(strikes, [0, 5, 10, 15])
  assert.equal(modelOf(board, bell), 'bell')
})

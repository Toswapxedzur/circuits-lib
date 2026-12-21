import test from 'node:test'
import assert from 'node:assert/strict'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { schematic } from '../src/kit'
import { devices } from '../src/board'
import FlatEditor, { flatDemo, rotateFlat } from '../src/flat'
import { addParts, isWire, moveFlat, partAt, route, terminals, wire, wireCurrents } from '../src/flat/circuit'
import { createSolver } from '../src/sim/spice'
import type { Board, Part } from '../src/types'
import { validate } from '../src/worlds'

const board = (...parts: Part[]): Board => ({ title: 'Test', mode: '2d', cols: 16, rows: 16, parts })
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-7, `${a} ≠ ${b}`)

test('all catalog symbols and rotations preserve terminal order, validate and render', () => {
  const parts = schematic.map((model, i) => partAt('p' + i, model, [(i % 5) * 40, Math.floor(i / 5) * 36]))
  const scene = board(...parts, partAt('point', 'junction', [-16, 0]))
  validate(scene)
  for (const part of scene.parts) {
    let current = board(part)
    for (let i = 0; i < 4; i++) current = rotateFlat(current, part.id)
    assert.deepEqual(current.parts[0], part)
  }
  const t = partAt('bjt', 'transistor_npn', [0, 0])
  assert.deepEqual(rotateFlat(board(t), 'bjt').parts[0].pins, [-8, -4, 8, -4, 0, 8])
  assert.deepEqual(partAt('source', 'battery', [0, 20], 3).pins, [0, 12, 0, 28])
  const noop = () => {}
  const svg = renderToStaticMarkup(
    createElement(FlatEditor, {
      board: scene,
      change: noop,
      select: noop,
      selected: null,
      tool: '',
      setTool: noop,
      readings: {},
      running: false,
      turn: 0,
      terminal: 0,
      notice: noop,
      resetView: 0,
    }),
  )
  assert.equal(svg.match(/data-id=/g)?.length, schematic.length)
  assert.doesNotMatch(svg, /NaN|Infinity|undefined/)
})

test('soldered taps split conductors once and crossings remain separate until joined', () => {
  const a = wire('a', [-20, 0], [20, 0]),
    b = wire('b', [0, -20], [0, 20])
  const cross = addParts(board(a), [b])
  assert.deepEqual(cross.parts, [a, b])
  const joined = addParts(cross, [partAt('join', 'junction', [0, 0])])
  validate(joined)
  assert.equal(joined.parts.filter(isWire).length, 4)
  for (const p of joined.parts) assert.ok(terminals(p).some(([x, z]) => x === 0 && z === 0))
  assert.equal(addParts(joined, [wire('duplicate', [0, 0], [-20, 0])]), joined)
  const branch = addParts(board(a), [wire('tap', [0, 0], [0, 8])])
  assert.equal(branch.parts.length, 3)
  const inline = addParts(board(a), [partAt('r', 'resistor', [0, 0])])
  assert.deepEqual(
    inline.parts.map((p) => p.pins),
    [
      [-20, 0, -8, 0],
      [8, 0, 20, 0],
      [-8, 0, 8, 0],
    ],
  )
})

test('moving rigid parts stretches wires and rejects locked connections atomically', () => {
  const resistor = partAt('r', 'resistor', [0, 0])
  const left = wire('a', [-20, 0], [-8, 0])
  const right = wire('b', [8, 0], [20, 0])
  const start = board(left, resistor, right)
  const moved = moveFlat(start, resistor, [2, -2])
  assert.deepEqual(
    moved.parts.map((p) => p.pins),
    [
      [-20, 0, -6, -2],
      [-6, -2, 10, -2],
      [10, -2, 20, 0],
    ],
  )
  assert.deepEqual(
    rotateFlat(start, 'r').parts.map((p) => p.pins),
    [
      [-20, 0, 0, 8],
      [0, 8, 0, -8],
      [0, -8, 20, 0],
    ],
  )
  const blocked = board(left, resistor, { ...right, locked: true })
  assert.equal(moveFlat(blocked, resistor, [2, 0]), blocked)
  assert.equal(rotateFlat(blocked, 'r'), blocked)
  assert.deepEqual(moveFlat(blocked, resistor, [0, 6], true).parts[2].pins, right.pins)
  const atNode = moveFlat(board(left), left, [2, 4], false, 0)
  assert.deepEqual(atNode.parts[0].pins, [-18, 4, -8, 0])
})

test('a shared edit preserves new parameter values and rejects stale drag origins', () => {
  const old = partAt('resistor', 'resistor', [0, 0])
  const fresh = { ...old, params: [330] }
  const start = board(fresh)
  const moved = moveFlat(start, old, [2, 0])
  assert.deepEqual(moved.parts[0].params, [330])
  assert.equal(moveFlat(moved, old, [4, 0]), moved)
  const removed = board()
  assert.equal(moveFlat(removed, old, [2, 0]), removed)
})

test('wire routing chooses a clear elbow, with optional direct routing', () => {
  const scene = board(partAt('p', 'led', [10, 0]))
  assert.deepEqual(route(scene, [0, 0], [20, 12]), [
    [0, 0],
    [0, 12],
    [20, 12],
  ])
  assert.deepEqual(route(scene, [0, 0], [20, 12], true), [
    [0, 0],
    [20, 12],
  ])
  assert.deepEqual(route(scene, [0, 0], [0, 0]), [[0, 0]])
})

test('ngspice powers both demo branches and wire flow follows the signed currents', async () => {
  const scene = flatDemo()
  validate(scene)
  const solver = await createSolver()
  solver.configure(devices(scene))
  const readings = await solver.solve({})
  const flow = wireCurrents(scene, readings)
  const voltage = 5 / (1 + 0.01 * (1 / 50 + 1 / 320))
  near(readings.lamp.current, voltage / 50)
  near(readings.led.current, voltage / 320)
  near(flow.get('switch')!, -readings.source.current)
  near(flow.get('w3')!, readings.lamp.current + readings.led.current)
  near(flow.get('w11')!, readings.lamp.current)
  near(flow.get('w8')!, readings.led.current)
  const reversed = rotateFlat(rotateFlat(scene, 'led'), 'led')
  assert.equal(reversed.parts.length, scene.parts.length)
  solver.configure(devices(reversed))
  const reverseReadings = await solver.solve({})
  near(reverseReadings.led.current, -voltage / 1000100)
  assert.deepEqual(rotateFlat(rotateFlat(reversed, 'led'), 'led'), scene)
  scene.parts.find((p) => p.model === 'switch')!.control = 0
  solver.configure(devices(scene))
  const off = await solver.solve({})
  near(off.led.current, 0)
  near(off.lamp.current, 0)
  assert.equal(wireCurrents(scene, off).has('switch'), false)
})

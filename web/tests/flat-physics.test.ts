import test from 'node:test'
import assert from 'node:assert/strict'
import { moveFlat, partAt, rotateFlat, terminals, wire, wireEnd } from '../src/flat/circuit'
import type { Point } from '../src/flat/circuit'
import type { Board, Part } from '../src/types'
import { validate } from '../src/worlds'

// Grid-scale versions of CircuitPhysicsAdapterTest and SolverTopologyTest.
const board = (...parts: Part[]): Board => ({ title: 'Mechanics', mode: '2d', cols: 16, rows: 16, parts })
const bar = (id: string, a: Point, b: Point): Part => ({ ...wire(id, a, b), rigid: true })
const near = (a: number, b: number, tolerance = 1e-6) => assert.ok(Math.abs(a - b) < tolerance, `${a} ≠ ${b}`)
function length(p: Part) {
  const [a, b] = terminals(p)
  return Math.hypot(b[0] - a[0], b[1] - a[1])
}

test('dragging an edge moves the near anchor by the grab delta, keeping its offset', () => {
  const p = wire('lead', [0, 0], [12, 0])
  assert.equal(wireEnd(p, [4, 1]), 0)
  assert.equal(wireEnd(p, [6, 0]), 0)
  assert.equal(wireEnd(p, [8, 0]), 1)
  const moved = moveFlat(board(p), p, [4, 2], false, wireEnd(p, [6, 0]))
  assert.deepEqual(moved.parts[0].pins, [4, 2, 12, 0])
  const rigid = { ...p, rigid: true }
  // Pulling past the opposite end makes it trail the cursor.
  assert.deepEqual(moveFlat(board(rigid), rigid, [30, 0], false, 0).parts[0].pins, [30, 0, 18, 0])
})

test('a shared port links multiple owners, even when there is no wire between them', () => {
  const r = partAt('r', 'resistor', [0, 0])
  const t = partAt('t', 'transistor_npn', [16, 0])
  const j = partAt('j', 'junction', [8, 0])
  const tail = wire('tail', [20, 8], [24, 14])
  const assembly = board(r, t, j, tail)
  const moved = moveFlat(assembly, r, [4, 2])
  const [resistor, transistor, junction, lead] = moved.parts
  assert.deepEqual([resistor.x, resistor.z], [4, 2])
  near(length(resistor), 16)
  near(length(transistor), 16)
  assert.deepEqual(terminals(resistor)[1], terminals(transistor)[2])
  assert.deepEqual(terminals(transistor)[2], junction.pins)
  assert.deepEqual(terminals(transistor)[1], terminals(lead)[0])
  assert.deepEqual(terminals(lead)[1], [24, 14])
  assert.ok(Math.abs(transistor.angle!) > 0.01)
  validate(moved)
  const rotated = rotateFlat(assembly, 'r')
  assert.deepEqual(terminals(rotated.parts[1])[2], [0, -8])
  const fixed = board(r, t, { ...j, locked: true }, tail)
  const pivoted = moveFlat(fixed, r, [4, 2])
  assert.deepEqual(terminals(pivoted.parts[0])[1], [8, 0])
  assert.equal(pivoted.parts[2], fixed.parts[2])
  near(length(pivoted.parts[0]), 16)
  assert.equal(rotateFlat(fixed, 'r'), fixed)
  assert.deepEqual(moveFlat(fixed, r, [4, 2], true).parts.slice(1), fixed.parts.slice(1))
})

test('rigid wires push and pull a second component without stretching', () => {
  const r = partAt('r', 'resistor', [0, 0])
  const rod = bar('rod', [8, 0], [18, 0])
  const lamp = partAt('lamp', 'lamp', [26, 0])
  const stage = board(r, rod, lamp)
  for (const dx of [-4, 4]) {
    const moved = moveFlat(stage, r, [dx, 0])
    assert.equal(moved.parts[2].x, 26 + dx)
    assert.deepEqual(moved.parts[1].pins, [8 + dx, 0, 18 + dx, 0])
    assert.equal(length(moved.parts[1]), 10)
    assert.equal(moved.parts[1].rigid, true)
  }
  const locked = board(r, rod, { ...lamp, locked: true })
  assert.equal(moveFlat(locked, r, [-4, 0]), locked)
  const rotated = rotateFlat(stage, 'r')
  const [a, b] = terminals(rotated.parts[1])
  assert.deepEqual(a, terminals(rotated.parts[0])[1])
  assert.deepEqual(b, terminals(rotated.parts[2])[0])
  assert.equal(length(rotated.parts[1]), 10)
})

test('constraints propagate along rigid chains and stop at flexible edges', () => {
  const scene = board(
    bar('a', [0, 0], [10, 0]),
    bar('b', [10, 0], [20, 0]),
    bar('c', [20, 0], [30, 0]),
    wire('flex', [30, 0], [40, 0]),
    bar('d', [40, 0], [50, 0]),
  )
  const moved = moveFlat(scene, scene.parts[0], [4, 0], false, 0)
  assert.deepEqual(
    moved.parts.map((p) => p.pins),
    [
      [4, 0, 14, 0],
      [14, 0, 24, 0],
      [24, 0, 34, 0],
      [34, 0, 40, 0],
      [40, 0, 50, 0],
    ],
  )
  assert.equal(scene.parts[0].x, 5)
})

test('a locked pivot resists unreachable pulls and preserves exact length through repeated drags', () => {
  const fixed = { ...partAt('j', 'junction', [0, 0]), locked: true }
  const p = bar('bar', [0, 0], [10, 0])
  const scene = board(fixed, p)
  assert.equal(moveFlat(scene, p, [10, 0], false, 1), scene)
  const folded = moveFlat(scene, p, [-4, 8], false, 1)
  near(length(folded.parts[1]), 10)
  near(folded.parts[1].pins![2], 6, 0.01)
  near(folded.parts[1].pins![3], 8, 0.01)
  let moved = moveFlat(scene, p, [-10, 24], false, 1)
  assert.deepEqual(moved.parts[1].pins, [0, 0, 0, 10])
  for (let i = 0; i < 100; i++) {
    const d: Point = [Math.round(Math.cos(i) * 8) * 2, Math.round(Math.sin(i) * 8) * 2]
    moved = moveFlat(moved, moved.parts[1], d, false, 1)
    assert.equal(moved.parts[0], fixed)
    near(length(moved.parts[1]), 10)
    assert.deepEqual(terminals(moved.parts[1])[0], [0, 0])
    assert.ok(moved.parts[1].pins!.every(Number.isFinite))
  }
})

test('four-bar loops close and incompatible fixed poses remain unchanged', () => {
  const scene = board(
    bar('a', [0, 0], [10, 0]),
    bar('b', [10, 0], [10, 10]),
    bar('c', [10, 10], [0, 10]),
    bar('d', [0, 10], [0, 0]),
  )
  const moved = moveFlat(scene, scene.parts[0], [6, 0], false, 0)
  assert.equal(moved.parts.length, 4)
  assert.deepEqual(terminals(moved.parts[0])[0], [6, 0])
  for (const [i, p] of moved.parts.entries()) {
    near(length(p), 10)
    assert.deepEqual(terminals(p)[1], terminals(moved.parts[(i + 1) % 4])[0])
  }
  // A large pull can drive two opposite corners onto one another.
  // Keep the entire four-bar assembly instead of deleting duplicate bars.
  const pulled = moveFlat(scene, scene.parts[0], [-24, -20], false, 0)
  assert.equal(pulled.parts.length, 4)
  assert.equal(new Set(pulled.parts.map((p) => terminals(p)[0].join())).size, 4)
  assert.equal(pulled, scene)
  const constrained = board(...scene.parts, { ...partAt('anchor', 'junction', [10, 0]), locked: true })
  assert.equal(rotateFlat(constrained, 'a'), constrained)
})

test('continuous angular poses preserve the body, its attached lead and persisted terminal order', () => {
  const r = partAt('resistor', 'resistor', [0, 0])
  const w = wire('lead', [8, 0], [22, 0])
  const start = board(r, w)
  const moved = moveFlat(start, r, [2, 6], false, undefined, [4, 0])
  validate(moved)
  const part = moved.parts[0]
  assert.ok(part.angle! > 0 && part.angle! < Math.PI / 2)
  near(length(part), 16)
  near(terminals(part)[1][0], part.x + 8 * Math.cos(part.angle!))
  near(terminals(part)[1][1], part.z + 8 * Math.sin(part.angle!))
  assert.deepEqual(terminals(moved.parts[1])[0], terminals(part)[1])
  assert.deepEqual(terminals(moved.parts[1])[1], [22, 0])
  const reloaded = JSON.parse(JSON.stringify(moved)) as Board
  const turned = rotateFlat(reloaded, r.id)
  validate(turned)
  near(turned.parts[0].angle!, part.angle! - Math.PI / 2)
  near(length(turned.parts[0]), 16)
  const blocked = { ...r, oriented: true }
  const oriented = moveFlat(board(blocked), blocked, [2, 6], false, undefined, [4, 0])
  assert.deepEqual(oriented.parts[0].pins, [-6, 6, 10, 6])
  assert.equal(rotateFlat(oriented, r.id), oriented)
})

test('stored pivots work on both components and edges, and oriented edges slide along their axis', () => {
  const r = { ...partAt('r', 'resistor', [0, 0]), pivot: [-8, 0] as Point }
  const p = moveFlat(board(r), r, [2, 6], false, undefined, [4, 0]).parts[0]
  assert.ok(p.angle! > 0.1)
  assert.deepEqual(terminals(p)[0], [-8, 0])
  near(length(p), 16)
  const turned = rotateFlat(board(r), 'r')
  assert.deepEqual(turned.parts[0].pins, [-8, 0, -8, -16])
  const link = { ...wire('link', [0, 0], [16, 0]), oriented: true }
  const slid = moveFlat(board(link), link, [2, 6], false, 1)
  assert.deepEqual(slid.parts[0].pins, [0, 0, 18, 0])
  for (const rigid of [true, false]) {
    const rod = { ...wire('rod', [0, 0], [16, 0]), pivot: [8, 0] as Point, rigid }
    const moved = moveFlat(board(rod), rod, [2, 6], false, 1)
    const [a, b] = terminals(moved.parts[0])
    near((a[0] - 8) * b[1] - (b[0] - 8) * a[1], 0)
    assert.ok(b[1] > 5)
    if (rigid) near(length(moved.parts[0]), 16)
    else assert.ok(Math.abs(length(moved.parts[0]) - 16) > 0.01)
  }
})

test('a trailing terminal cannot silently short a nearby net after rotation', () => {
  const r = partAt('resistor', 'resistor', [0, 0])
  const drop = moveFlat(board(r), r, [2, 6], false, undefined, [4, 0])
  const [x, z] = terminals(drop.parts[0])[0]
  const point = partAt('other', 'junction', [Math.round(x / 2) * 2, Math.round(z / 2) * 2])
  const start = board(r, point)
  assert.equal(moveFlat(start, r, [2, 6], false, undefined, [4, 0]), start)
})

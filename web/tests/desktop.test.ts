import test from 'node:test'
import assert from 'node:assert/strict'
import { demo, terminals } from '../src/board'
import { exportDesktop, importDesktop } from '../src/geometry/desktop'

const wire = { id: 'wire_2', m: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 6, 0, 0, 1] }

test('libGDX quarter-turn matrices decode in column-major order', () => {
  // Matrix4.setToTranslation(24,5,12).rotate(0f,1f,0f,90f).val, gdx 1.14
  const m = [5.9604645e-8, 0, -0.99999994, 0, 0, 1, 0, 0, 0.99999994, 0, 5.9604645e-8, 0, 24, 5, 12, 1]
  const b = importDesktop([
    { id: 'led', m },
    { id: 'resistor', m: [...m.slice(0, 12), 24.000002, 0, 12, 1] },
  ])
  assert.equal(b.parts[0].turn, 1)
  assert.deepEqual(terminals(b.parts[0]), [24, 24, 24, 0])
  assert.deepEqual(terminals(b.parts[1]), [24, 24, 24, 0])
  assert.deepEqual(JSON.parse(exportDesktop(b))[0], {
    id: 'led',
    m: [0, 0, -1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 24, 5, 12, 1],
  })
})

test('desktop files preserve geometry and model order only', () => {
  const original = demo()
  const json = exportDesktop(original)
  const b = importDesktop(json)
  assert.equal(b.mode, '3d')
  assert.equal(b.cols, 10)
  assert.equal(b.rows, 8)
  assert.equal(exportDesktop(b), json)
  assert.equal(b.parts.find((p) => p.model === 'switch')?.control, undefined)
  assert.equal(new Set(b.parts.map((p) => p.id)).size, b.parts.length)
  assert.deepEqual(b.parts.map(terminals), original.parts.map(terminals))
  assert.deepEqual(importDesktop([]).parts, [])
  assert.deepEqual(JSON.parse(exportDesktop(importDesktop([wire]))), [wire])
  assert.throws(() => exportDesktop({ ...original, mode: '2d' }))
})

test('invalid desktop files fail as a whole', () => {
  for (const bad of [
    null,
    {},
    'bad json',
    [wire, null],
    [{ ...wire, id: 'missing' }],
    [{ ...wire, m: [] }],
    [wire, wire],
  ])
    assert.throws(() => importDesktop(bad))
  for (const [index, value] of [
    [0, -1],
    [2, 0.2],
    [7, 1],
    [12, Infinity],
    [12, -6],
    [12, 7],
    [12, 1e9],
    [13, -5],
    [14, NaN],
    [15, 0],
  ]) {
    const m = [...wire.m]
    m[index] = value
    assert.throws(() => importDesktop([{ ...wire, m }]))
  }
})

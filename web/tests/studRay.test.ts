import assert from 'node:assert/strict'
import test from 'node:test'
import { Ray, Vector3 as V } from 'three'
import { studAtRay } from '../src/studRay'
import type { Board, Part } from '../src/types'
import { twoPanels } from './studFixture'

const source: Part = { id: 'held', model: 'wire_3', x: 12, y: 5, z: 12, turn: 0 }
const board: Board = { mode: '3d', cols: 5, rows: 4, title: '', parts: [source] }
const above = (x: number, z: number) => new Ray(new V(x, 100, z), new V(0, -1, 0))
const below = (x: number, z: number) => new Ray(new V(x, -100, z), new V(0, 1, 0))

test('exposed slab posts ignore the source and preserve the selected bottom socket', () => {
  const pick = (ray: Ray) => studAtRay(board, ray, source, 1)
  assert.deepEqual(pick(above(0, 12)), { pin: 1, x: 0, y: 0, z: 12 })
  assert.equal(pick(above(6, 12)), undefined)
  assert.equal(pick(above(60, 12)), undefined)
  assert.equal(pick(below(12, 12)), undefined)
  assert.equal(pick(new Ray(new V(12, 5, 12), new V(0, 1, 0))), undefined)
  assert.deepEqual(pick(new Ray(new V(-12, 0.5, 12), new V(1, 0, 0))), { pin: 1, x: 0, y: 0, z: 12 })
})

test('closest exposed top wins even at a wire middle, and the housing masks lower posts', () => {
  const bridge = { ...source, id: 'bridge' }
  const bottom = { ...bridge, id: 'base', y: 0 }
  for (const parts of [
    [bridge, bottom],
    [bottom, bridge],
  ]) {
    const b = { ...board, parts }
    assert.deepEqual(studAtRay(b, above(12, 12), source, 0), { pin: 0, x: 12, y: 10, z: 12 })
    assert.deepEqual(studAtRay(b, above(24, 12), source, 1), { pin: 1, x: 24, y: 10, z: 12 })
  }
  const resistor = { ...bridge, model: 'resistor' }
  assert.equal(studAtRay({ ...board, parts: [resistor, bottom] }, above(12, 12), source, 0), undefined)
})

test('a moving double-sided panel returns design addresses and lets the ray through cut cells', () => {
  const host: Part = {
    id: 'moving',
    model: 'baseboard',
    x: 60,
    y: 10,
    z: 24,
    turn: 1,
    loose: true,
    panel: { cols: 3, rows: 2, faces: 2, fixed: false, finish: 'clear', holes: [0] },
  }
  const b: Board = {
    ...board,
    parts: [host],
    runtime: {
      bodies: {
        moving: {
          position: [12, 25, 12],
          rotation: [0, 0, 0, 1],
          angular: [0, 0, 0],
          velocity: [0, 0, 0],
        },
      },
      rotors: {},
      reeds: {},
    },
  }
  const ray = above(24, 12)
  assert.deepEqual(studAtRay(b, ray, source, 1), { pin: 1, x: 60, y: 0, z: 12, boardId: 'moving' })
  assert.deepEqual(ray, above(24, 12))
  assert.deepEqual(studAtRay({ ...b, noBase: true }, below(24, 12), source, 1), {
    pin: 1,
    x: 72,
    y: 0,
    z: 12,
    boardId: 'moving',
    under: true,
  })
  assert.deepEqual(studAtRay(b, above(12, 12), source, 1), { pin: 1, x: 12, y: 0, z: 12 })
  assert.equal(studAtRay({ ...b, noBase: true }, below(12, 12), source, 1), undefined)
  const underside: Part = {
    id: 'underside',
    model: 'wire_1',
    boardId: 'moving',
    under: true,
    x: 72,
    y: 0,
    z: 12,
    turn: 0,
  }
  const stack = { ...b, parts: [underside, host] }
  const angled = new Ray(new V(14, 8, 12), new V(1, 1, 0).normalize())
  assert.deepEqual(studAtRay(stack, angled, source, 0), {
    pin: 0,
    x: 72,
    y: 5,
    z: 12,
    boardId: 'moving',
    under: true,
  })
  assert.deepEqual(studAtRay(stack, ray, source, 0), { pin: 0, x: 60, y: 0, z: 12, boardId: 'moving' })
})

test('the far end and intermediate post on a crossing wire use the second board', () => {
  const b = twoPanels()
  for (const z of [36, 48])
    assert.deepEqual(studAtRay(b, above(0, z), source, 1), { pin: 1, x: 0, y: 10, z, boardId: 'b' })
  assert.equal(studAtRay(b, above(0, 24), source, 1)?.support, 'left')
  b.parts[4].studs!.pop()
  assert.equal(studAtRay(b, above(0, 48), source, 1)?.support, 'left')
})

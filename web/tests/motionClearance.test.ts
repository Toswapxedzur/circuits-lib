import assert from 'node:assert/strict'
import test from 'node:test'
import { Ray, Vector3 } from 'three'
import { OBB } from 'three/examples/jsm/math/OBB.js'
import { obstruction, fittedBounds } from '../src/clearance'
import { intersectsPiece } from '../src/motionClearance'
import { drop } from '../src/construction'
import { placeAlongRay } from '../src/placementRay'
import { invalidPlacementIndex } from '../src/board'
import { mountChoice, settleMounts } from '../src/mounts'
import type { Board, Part } from '../src/types'

const part = (key: string, id = key, x = 0, y = 0, z = 0): Part => ({
  id,
  model: 'motion_' + key,
  x,
  y,
  z,
  turn: 0,
})
function scene(...parts: Part[]): Board {
  return { mode: '3d', title: 'Clearance', cols: 20, rows: 20, parts }
}
function blocked(a: Part, b: Part, expected: boolean) {
  const board = scene(a, b)
  assert.equal(obstruction(board, a)?.id, expected ? b.id : undefined)
  assert.equal(obstruction(board, b)?.id, expected ? a.id : undefined)
}

test('a quad may touch an edge but cannot cross another face or occupy a box', () => {
  const a = new OBB(new Vector3(), new Vector3(1, 1, 1))
  const quad = [new Vector3(0, 0, 0), new Vector3(4, 0, 0), new Vector3(2, 0, 2), new Vector3(0, 0, 2)]
  const sheet = (z: number) => [
    new Vector3(0, -1, z),
    new Vector3(1, -1, z),
    new Vector3(1, 1, z),
    new Vector3(0, 1, z),
  ]
  assert.equal(intersectsPiece(a, a, quad, sheet(0)), false)
  assert.equal(intersectsPiece(a, a, quad, sheet(1)), true)
  assert.equal(intersectsPiece(a, a, quad), true)
  const corner = new OBB(new Vector3(3.9, 0, 1.9), new Vector3(0.1, 0.1, 0.1))
  assert.equal(intersectsPiece(a, corner, quad), false)
})

test('seated rail ends meet, while overlapping tracks and duplicate shells are rejected', () => {
  const track = part('railway0')
  blocked(track, part('railway0', 'next', 72), false)
  blocked(track, part('railway0', 'next', 71.99), true)
  const curve = part('41')
  blocked(curve, part('41', 'other'), true)
  blocked(curve, part('41', 'other', 6), true)
  const left = part('railway1', 'left', 48, 0, 48),
    right = part('railway1', 'right', 120, 0, 48)
  const pair = settleMounts(
    scene(
      left,
      right,
      ...[left, right].map((p) => ({
        ...part('railway0', p.id + 'track'),
        mount: { host: p.id, port: 'track' },
      })),
    ),
  )
  for (const item of pair.parts) assert.equal(obstruction(pair, item), undefined)
  assert.equal(fittedBounds(pair, pair.parts[2])[3], fittedBounds(pair, pair.parts[3])[0])
})

test('wheel treads have a limited running allowance, gears require their pitch distance', () => {
  const track = part('railway0')
  blocked(track, part('rail', 'wheel', 0, 6, 19.5), false)
  blocked(track, part('rail', 'wheel', 0, 4, 19.5), true)
  blocked(part('gear'), part('gear', 'other', 72), false)
  blocked(part('gear'), part('gear', 'other', 71), true)
})

test('a suspended caster must clear the floor and studs before committing', () => {
  const aim = (x: number) => new Ray(new Vector3(x, 100, 48), new Vector3(0, -1, 0))
  for (const height of [5, 6]) {
    let board = scene()
    for (let i = 0; i <= height; i++) {
      const p = i === height ? part('73') : { ...part('1', String(i)), model: 'wire_1' }
      const choice = placeAlongRay(board, [p], aim(48), 0, { pin: 0 })
      assert.ok(choice?.valid)
      board = drop(board, choice.group ?? [choice.part])
    }
    const hit = mountChoice(board, part('29'), aim(90))
    assert.equal(hit.valid, height === 6)
    if (height === 6) {
      assert.ok(hit.candidate)
      const result = settleMounts(drop(board, [hit.candidate]))
      assert.equal(hit.candidate.mount?.port, 'caster34')
      assert.equal(invalidPlacementIndex(result), -1)
      assert.equal(fittedBounds(result, hit.candidate)[1], 2)
    }
  }
})

test('a solid panel blocks the fitted caster but a cutout preserves the available space', () => {
  const host = { ...part('73', 'host', 72, 30, 42) }
  const caster = { ...part('29'), mount: { host: host.id, port: 'caster34' } }
  const panel: Part = {
    id: 'panel',
    model: 'baseboard',
    x: 60,
    y: 12,
    z: 24,
    turn: 0,
    panel: { rows: 5, cols: 6, faces: 1, fixed: true, finish: 'clear' },
  }
  const board = scene(host, caster, panel)
  assert.equal(obstruction(board, caster)?.id, panel.id)
  assert.equal(obstruction(board, panel)?.id, caster.id)
  const window = {
    ...panel,
    panel: { ...panel.panel!, holes: [7, 8, 9, 10, 13, 14, 15, 16, 19, 20, 21, 22] },
  }
  assert.equal(obstruction(scene(host, caster, window), caster), undefined)
})

import assert from 'node:assert/strict'
import test from 'node:test'
import { Ray, Vector3 as V } from 'three'
import { clipAlongRay, placeAlongRay } from '../src/placementRay'
import { carryParts, placement, wireRun } from '../src/construction'
import { poseOf } from '../src/worldModel'
import { defaultPanel } from '../src/panels'
import type { Board, Part } from '../src/types'

const tile = (id = 'tile', x = 0, z = 0): Part => ({ id, x, y: 0, z, model: 'wire_1', turn: 0 })
const fixed: Part = { ...tile('plate', 120), model: 'baseboard', panel: defaultPanel }
const board: Board = { mode: '3d', cols: 8, rows: 5, title: 'Snap', parts: [fixed] }
const down = (x: number, z: number) => new Ray(new V(x, 100, z), new V(0, -1, 0))
const moving: Part = {
  ...fixed,
  y: 1,
  loose: true,
  panel: { ...defaultPanel, cols: 5, fixed: false, faces: 2 },
}
const live: Board = {
  ...board,
  parts: [moving],
  runtime: {
    bodies: {
      plate: {
        position: [320, 20, 90],
        rotation: [0, 0, Math.SQRT1_2, Math.SQRT1_2],
        velocity: [0, 0, 0],
        angular: [0, 0, 0],
      },
    },
    reeds: {},
    rotors: {},
  },
}
// The live board has turned vertical around Z. Its two faces point left and right.
const side = (under: boolean, y = 32, z = 90) =>
  new Ray(new V(under ? 380 : 260, y, z), new V(under ? -1 : 1, 0, 0))

test('a rotated plate accepts studs outside the original slab, and noBase removes the old targets', () => {
  const b: Board = { ...board, parts: [{ ...fixed, turn: 1 }], noBase: true }
  const result = placeAlongRay(b, [tile()], down(132, -24), 0)!
  assert.ok(result.valid)
  assert.deepEqual(result.part, { ...tile('tile', 132, -24), boardId: 'plate' })
  assert.ok(!placeAlongRay(b, [tile()], down(12, 12), 0)?.valid)
  assert.equal(placeAlongRay({ ...b, parts: [] }, [tile()], down(12, 12), 0), undefined)
  const moved = placeAlongRay(board, [result.part], down(12, 12), 0)!
  assert.ok(moved.valid)
  assert.deepEqual(moved.part, tile('tile', 12, 12))
})

test('the ray selects the near live face first and cycles across the thickness in world space', () => {
  for (const under of [false, true]) {
    const ray = side(under)
    const result = placeAlongRay(live, [tile()], ray, 0)!
    assert.ok(result.valid)
    const p = result.part
    assert.equal(p.boardId, 'plate')
    assert.equal(p.under, under || undefined)
    assert.deepEqual([p.x, p.y, p.z], [132, 0, under ? 24 : 0])
    const center = new V().setFromMatrixPosition(poseOf(live, p))
    assert.deepEqual(center.toArray().map(Math.round), [under ? 322 : 320, 32, 90])
    assert.equal(placeAlongRay(live, [tile()], ray, 0, { cycle: 1 })!.part.under, !under || undefined)
    assert.equal(placeAlongRay(live, [tile()], ray, 0, { cycle: 2 })!.part.under, p.under)
  }
})

test('a cut-through row has no posts on either face at the same world position', () => {
  const b = { ...live, parts: [{ ...moving, panel: { ...moving.panel!, holes: [0, 1, 2, 3, 4] } }] }
  for (const under of [false, true]) {
    const result = placeAlongRay(b, [tile()], side(under), 0)!
    if (result.valid) assert.notEqual(result.part.z, result.part.under ? 24 : 0)
    assert.equal(placeAlongRay(b, [tile()], side(under, 32, 102), 0)!.part.z, 12)
  }
})

test('a copied group keeps the off-centre world grip across different panel poses and quarter turns', () => {
  const group: Part[] = [tile('a', 132, 12), tile('b', 144, 12)].map((p) => ({
    ...p,
    boardId: 'plate',
    under: true,
  }))
  const grab = new V(327, 44, 102)
  const held = carryParts(group, false).parts
  const drop = placeAlongRay(live, held, down(24, 24), 1, { grab, grabSource: group[0] })!
  assert.ok(drop.valid)
  const [a, b] = drop.group!
  assert.deepEqual([a.x, a.z, b.x, b.z], [24, 36, 24, 24])
  assert.ok(drop.group!.every((p) => !p.boardId && !p.under))
  const result = placeAlongRay(live, drop.group!, side(true, 44, 102), 0, { grab: new V(24, 5, 24) })!
  assert.ok(result.valid)
  assert.ok(result.group!.every((p) => p.boardId === 'plate' && p.under))
  const pivot = new V().setFromMatrixPosition(poseOf(live, result.part)).add(result.pivot!)
  assert.ok(pivot.distanceTo(grab) < 1e-6)
})

test('a new wire and a retargeted clip only see posts on their own live face', () => {
  const top = { ...tile('top', 132, 12), boardId: 'plate' }
  const bottom: Part = { ...top, id: 'bottom', under: true }
  const b: Board = { ...live, parts: [moving, top, bottom], noBase: true }
  const wire = placement({ ...board, parts: [] }, 'wire', 0, 0, 0, 0).part
  const ray = side(true, 32, 102)
  const result = placeAlongRay(b, [wire], ray, 0, { freshCable: true })!
  assert.ok(result.valid)
  assert.equal(result.part.under, true)
  assert.equal(result.part.lead!.ends[0].target, bottom.id)
  const bare = clipAlongRay(b, result.part, 0, ray, 1)!
  assert.ok(bare.valid && bare.part.lead!.ends[0].stud)
  const clip = clipAlongRay(b, bare.part, 0, ray)!
  assert.ok(clip.valid)
  assert.equal(clip.part.lead!.ends[0].target, bottom.id)
})

test('a drawn conductor stays on the starting face and ignores unrelated terminals behind it', () => {
  const start: Part = { ...tile('start', 120, 12), boardId: 'plate', under: true }
  const other: Part = { ...tile('other', 168, 12), boardId: 'plate' }
  const b: Board = { ...live, noBase: true, cols: 1, rows: 1, parts: [moving, start, other] }
  const result = wireRun(b, 120, 12, 168, 12, start)!
  assert.ok(result.valid)
  assert.ok(result.group!.every((p) => p.boardId === 'plate' && p.under))
  assert.equal(result.group!.filter((p) => p.y === 5).length, 1)
})

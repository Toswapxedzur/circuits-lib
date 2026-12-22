import assert from 'node:assert/strict'
import test from 'node:test'
import { BoxGeometry, Matrix4, PerspectiveCamera, Ray, Vector2, Vector3 as V } from 'three'
import type { Board, Part } from '../src/types'
import { placeAlongRay, clipAlongRay } from '../src/placementRay'
import { selectionVolume } from '../src/render/selection'
import { placement } from '../src/construction'
const stud = (id: string, y = 0, x = 36, z = 36): Part => ({ id, x, y, z, turn: 0, model: 'wire_1' })
const board: Board = { mode: '3d', title: 'placement', cols: 10, rows: 10, parts: [stud('bridge', 5)] }
const above = (x = 36, z = 36) => new Ray(new V(x, 100, z), new V(0, -1, 0))
test('selects an exposed socket on either side and cycles beneath a bridge', () => {
  const hand = [stud('item')]
  const drop = (ray: Ray, cycle = 0) => placeAlongRay(board, hand, ray, 0, { cycle })!.part
  assert.deepEqual(drop(above()), stud('item', 10))
  assert.deepEqual(drop(above(), 1), stud('item'))
  assert.deepEqual(drop(above(), 2), stud('item', 10))
  assert.deepEqual(drop(new Ray(new V(36, -50, 36), new V(0, 1, 0))), stud('item'))
  assert.deepEqual(drop(new Ray(new V(-10, 10, 36), new V(1, 0, 0))), stud('item', 10))
  assert.equal(placeAlongRay(board, hand, above(), 0, { layer: 15 })!.part.y, 15)
  assert.equal(placeAlongRay(board, hand, new Ray(new V(36, 80, 36), new V(0, 1, 0)), 0), undefined)
})
test('off-centre grip turns with a group without reusing its previous snap or its own mounts', () => {
  const a = { ...stud('a'), model: 'wire_3' },
    b = stud('b', 5, 48)
  const all = { ...board, parts: [a, b] }
  const grab = new V(48, 9, 36)
  for (const turn of [0, 1, 2, 3, 0]) {
    const result = placeAlongRay(all, [a, b], above(60, 48), turn, { grab })!
    assert.ok(result.valid)
    const [p, q] = result.group!
    assert.deepEqual([q.x, q.y, q.z], [60, 5, 48])
    assert.equal(p.y, 0)
    assert.equal(p.turn, turn)
    assert.deepEqual(new V(p.x, p.y, p.z).add(result.pivot!).toArray().map(Math.round), [60, 9, 48])
  }
  assert.deepEqual(grab.toArray(), [48, 9, 36])
})
test('a new cable can use the chosen stud under a stack', () => {
  const b = { ...board, parts: [...board.parts, stud('base')] }
  const cable = placement({ ...b, parts: [] }, 'wire', 0, 0, 0, 0).part
  const end = (cycle: number) =>
    placeAlongRay(b, [cable], above(), 0, { cycle, freshCable: true })!.part.lead!.ends[0]
  assert.equal(end(0).target, 'bridge')
  assert.equal(end(1).target, 'base')
  assert.equal(end(2).stud, true)
})
test('marquee includes thin edge overlaps and excludes empty space and geometry behind the eye', () => {
  const camera = new PerspectiveCamera(90, 1, 1, 50)
  camera.updateMatrixWorld()
  const cube = new BoxGeometry(2, 2, 2),
    pose = new Matrix4().makeTranslation(0, 0, -5)
  const touches = (x: number) => selectionVolume(camera, new Vector2(x, 0.01), new Vector2(0.35, -0.01))
  assert.ok(touches(0.24999)(cube, pose))
  assert.ok(!touches(0.251)(cube, pose))
  assert.ok(!touches(0)(cube, new Matrix4().makeTranslation(0, 0, 5)))
  assert.ok(selectionVolume(camera, new Vector2(0.001, 0.001), new Vector2(-0.001, -0.001))(cube, pose))
})

test('moving a raised part back to blank board leaves its old elevation behind', () => {
  assert.deepEqual(placeAlongRay(board, board.parts, above(72), 0)!.part, stud('bridge', 0, 72))
  assert.deepEqual(placeAlongRay(board, board.parts, above(72), 0, { layer: 5 })!.part, stud('bridge', 5, 72))
})
test('clip depth selects only intersected posts or the corresponding board stud', () => {
  const b = { ...board, parts: [...board.parts, stud('bottom')] }
  const p = placement({ ...b, parts: [] }, 'wire', 36, 36, 0, 0).part
  p.lead!.ends[0].turn = 1
  const apply = (cycle: number, level?: number) =>
    clipAlongRay(b, p, 0, above(), cycle, level)!.part.lead!.ends
  assert.equal(apply(0)[0].target, 'bridge')
  assert.equal(apply(1)[0].target, 'bottom')
  assert.ok(apply(2)[0].stud)
  assert.equal(apply(0, 5)[0].target, 'bottom')
  assert.equal(apply(0, 5)[0].turn, 1)
  assert.deepEqual(apply(1)[1], p.lead!.ends[1])
  assert.ok(clipAlongRay(b, p, 0, above(41), 0)!.part.lead!.ends[0].stud)
})

test('a side view can reach two anchors at the same elevation', () => {
  const b = { ...board, parts: [stud('far', 0, 72), stud('near', 0, 36)] }
  const ray = new Ray(new V(-25, 5, 36), new V(1, 0, 0))
  assert.equal(placeAlongRay(b, [stud('new')], ray, 0)!.part.x, 36)
  assert.equal(placeAlongRay(b, [stud('new')], ray, 0, { cycle: 1 })!.part.x, 72)
  assert.equal(placeAlongRay(b, [stud('new')], ray, 0, { layer: 5 })!.part.x, 36)
})

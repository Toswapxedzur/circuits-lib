import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { Quaternion, Ray, Vector3 } from 'three'
import { aimGrab, beginGrab } from '../src/grab'
import { loadBullet } from '../src/render/physics'
import { PhysicalWorld } from '../src/sim/physicalWorld'
import type { Board, Part } from '../src/types'
import { cellPose, poseOf, reconcile } from '../src/worldModel'

const bullet = loadBullet(
  readFileSync(new URL('../node_modules/ammojs3/dist/ammo.wasm.wasm', import.meta.url)),
)
function setup(extra: Partial<Part> = {}) {
  const part: Part = {
    id: 'item',
    model: 'probe',
    x: 60,
    y: 24,
    z: 48,
    turn: 0,
    loose: true,
    free: true,
    ...extra,
  }
  const board: Board = { title: 'Hand', mode: '3d', cols: 16, rows: 12, parts: [part] }
  return { board, part }
}
const down = new Vector3(0, -1, 0)

test('free placement uses its exact position and old loose spawns retain their lift', () => {
  const { board, part } = setup({ x: 61.75, y: 14.25, z: 44.5 })
  assert.deepEqual(reconcile(board).bodies.item.position, [61.75, 14.25, 44.5])
  delete part.free
  assert.deepEqual(reconcile(board).bodies.item.position, [61.75, 26.25, 44.5])
})

test('the picked point on a tumbling ejected cell follows the ray and wheel depth', () => {
  const { board, part } = setup({ model: 'battery', ejected: true, loose: false, free: undefined, turn: 3 })
  board.runtime = reconcile(board)
  const body = board.runtime.bodies.item
  body.rotation = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), 1.1).toArray()
  const local = new Vector3(8, 2, 0)
  const hit = local.clone().applyMatrix4(cellPose(board, part)!)
  const hand = beginGrab(board, part, hit, new Ray(hit.clone().addScaledVector(down, -80), down))
  assert.ok(local.distanceTo(new Vector3(...hand.grab.local)) < 1e-6)
  assert.deepEqual(hand.grab.target, hit.toArray())
  const ray = new Ray(new Vector3(100, 100, 80), down)
  const moved = aimGrab(hand, ray, -100, 1)
  assert.equal(moved.grab.turn, 0)
  assert.ok(moved.depth < hand.depth)
  assert.deepEqual(moved.grab.target, ray.at(moved.depth, new Vector3()).toArray())
  assert.deepEqual(moved.grab.local, hand.grab.local)
})

test('Bullet pulls and rotates at the original contact during pause, then releases under gravity', async (t) => {
  const world = new PhysicalWorld(() => bullet)
  t.after(() => world.dispose())
  const { board, part } = setup()
  let state = reconcile(board)
  const ray = new Ray(new Vector3(68, 100, 48), down)
  const hand = beginGrab(board, part, new Vector3(68, 27, 48), ray)
  part.grab = aimGrab(hand, ray, -100, 1).grab
  for (let i = 0; i < 40; i++) state = await world.advance(board, state, {}, true)
  const pose = poseOf({ ...board, runtime: state }, part)
  const point = new Vector3(...part.grab.local).applyMatrix4(pose)
  assert.ok(point.distanceTo(new Vector3(...part.grab.target)) < 0.6, point.toArray().join())
  assert.ok(new Vector3(1, 0, 0).transformDirection(pose).z < -0.99)
  const moving = {
    ...board,
    parts: [{ ...part, grab: aimGrab(hand, new Ray(new Vector3(98, 100, 48), down), -100, 1).grab }],
  }
  const pulled = await world.advance(moving, state, {})
  assert.ok(pulled.bodies.item.velocity[0] > 1)
  const released = { ...board, parts: [{ ...part, grab: undefined }] }
  const coast = await world.advance(released, reconcile(released, pulled, moving), {})
  assert.ok(coast.bodies.item.position[0] > pulled.bodies.item.position[0])
  assert.ok(coast.bodies.item.velocity[1] < pulled.bodies.item.velocity[1])
})

test('a held body still collides with the board and cannot be pulled through it', async (t) => {
  const world = new PhysicalWorld(() => bullet)
  t.after(() => world.dispose())
  const { board } = setup({
    model: 'battery_cell',
    free: undefined,
    grab: { local: [0, 0, 0], target: [60, -100, 48], turn: 0 },
  })
  let state = reconcile(board)
  for (let i = 0; i < 50; i++) {
    state = await world.advance(board, state, {})
    assert.ok(state.bodies.item.position[1] > 2)
  }
  assert.ok(state.bodies.item.position[1] < 4)
})

test('a displayed local grab survives a later physics pose', () => {
  const { board } = setup()
  const point = new Vector3(12, 3, 18),
    local = new Vector3(2, 1, -3)
  const hand = beginGrab(
    board,
    board.parts[0],
    point,
    new Ray(new Vector3(12, 18, 18), new Vector3(0, -1, 0)),
    local,
  )
  assert.deepEqual(hand.grab.target, point.toArray())
  assert.deepEqual(hand.grab.local, [2, 1, -3])
  assert.equal(hand.depth, 15)
})

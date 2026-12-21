import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import test from 'node:test'
import * as T from 'three'
import type { Board, Part } from '../src/types'
import { BoardPhysics, createEntityWorld, loadBullet } from '../src/render/physics'

const binary = readFileSync(createRequire(import.meta.url).resolve('ammojs3/dist/ammo.wasm.wasm'))
const bullet = await loadBullet(binary)
const half = new T.Vector3(9.5, 3, 3)
const holder: Part = { id: 'source', model: 'battery', turn: 0, x: 24, y: 0, z: 24, ejected: true }
const board = (...parts: Part[]): Board => ({ mode: '3d', cols: 13, rows: 9, title: 'Physics', parts })
const tick = 1 / 60

test('fixed clock caps lag at five steps, gravity advances twice per step without an electrical frame', () => {
  const world = createEntityWorld(bullet)
  const body = world.addBox(half, new T.Matrix4().makeRotationX(0.43).setPosition(5, 20, 7), 1.2)
  assert.equal(world.step(tick / 2), 0)
  assert.equal(world.step(tick / 2), 1)
  const pose = world.pose(body, new T.Matrix4())
  assert.ok(Math.abs(pose.elements[13] - (20 - (30 * 3) / 120 ** 2)) < 1e-5)
  assert.ok(Math.abs(pose.elements[6] - Math.sin(0.43)) < 1e-6)
  assert.equal(world.step(10), 5)
  assert.equal(world.step(0), 0)
  assert.ok(Math.abs(body.rigid.getLinearVelocity().y() + 3) < 1e-6)
  world.remove(body)
  assert.equal(world.bodyCount, 0)
  world.dispose()
})

test('a 1.2-mass cell falls onto a 28-degree ramp, rotates to match it, and sleeps in contact', () => {
  const world = createEntityWorld(bullet)
  const angle = (28 * Math.PI) / 180
  const ramp = new T.Matrix4().makeRotationZ(angle).setPosition(0, 22, 0)
  world.addBox(new T.Vector3(38, 1, 12), ramp)
  const cell = world.addBox(half, new T.Matrix4().makeTranslation(4, 36, 0), 1.2)
  for (let i = 0; i < 360; i++) world.step(tick)
  const local = ramp.clone().invert().multiply(world.pose(cell, new T.Matrix4()))
  assert.ok(Math.abs(local.elements[13] - 4) < 0.001, 'ramp thickness + cell height')
  assert.ok(local.elements[0] > 0.9999 && local.elements[5] > 0.9999, 'aligned with ramp')
  assert.equal(cell.rigid.isActive(), false)
  world.dispose()
  assert.equal(world.bodyCount, 0)
})

test('ejected cells follow their own full pose across edits and release all bodies on reinsertion or deletion', () => {
  const scene = new BoardPhysics(bullet)
  const on = board(holder)
  const off = board({ ...holder, ejected: false })
  scene.update(off, tick)
  assert.equal(scene.bodyCount, 2)
  assert.equal(scene.poses.size, 0)
  scene.update(on, 0)
  const pose = scene.poses.get(holder.id)!
  assert.equal(scene.bodyCount, 3)
  assert.equal(pose.elements[13], 14)
  scene.update(on, tick)
  assert.ok(pose.elements[13] > 14 && pose.elements[12] > 30)
  const edited = board({ ...holder }, { ...holder, model: 'resistor', id: 'load', x: 96, ejected: false })
  for (let i = 0; i < 300; i++) scene.update(edited, tick)
  assert.equal(scene.bodyCount, 4)
  assert.equal(scene.poses.get(holder.id), pose)
  assert.ok(Math.abs(pose.elements[1]) > 0.25, 'tilted across holder edge and plate')
  assert.ok(pose.elements[13] < 10)
  const relocated = board({ ...holder, x: 96 })
  for (let i = 0; i < 300; i++) scene.update(relocated, tick)
  assert.ok(Math.abs(pose.elements[13] - 3) < 0.01, 'sleeping cell woke after its support moved')
  assert.ok(pose.elements[12] < 70, 'moving a holder left its loose cell behind')
  for (let i = 0; i < 200; i++) {
    scene.update(off, tick)
    assert.equal(scene.bodyCount, 2)
    assert.equal(scene.poses.size, 0)
    scene.update(on, 0)
    assert.equal(scene.bodyCount, 3)
    assert.equal(scene.poses.get(holder.id)!.elements[13], 14)
  }
  scene.update(board(), tick)
  assert.equal(scene.bodyCount, 1)
  assert.equal(scene.poses.size, 0)
  scene.dispose()
  assert.equal(scene.bodyCount, 0)
  scene.dispose()
})

test('rotated holders launch along their local axis and each loose cell is independent', () => {
  const scene = new BoardPhysics(bullet)
  const b = board(holder, { ...holder, id: 'other', turn: 1, x: 96, z: 72 })
  scene.update(b, 0)
  const pose = scene.poses.get('other')!
  const before = pose.clone()
  scene.update(b, tick)
  assert.equal(scene.poses.size, 2)
  assert.ok(Math.abs(pose.elements[12] - before.elements[12]) < 1e-5)
  assert.ok(pose.elements[14] < before.elements[14])
  scene.update(board(holder), tick)
  assert.equal(scene.poses.size, 1)
  assert.equal(scene.bodyCount, 3)
  scene.dispose()
})

test('the 3 V holder ejects one cell, keeps it across edits and accepts reinsertion', () => {
  const scene = new BoardPhysics(bullet)
  const p = { ...holder, model: 'battery_3v' }
  scene.update(board(p), tick)
  const pose = scene.poses.get(p.id)
  assert.ok(pose)
  scene.update(board({ ...p }), tick)
  assert.equal(scene.poses.get(p.id), pose)
  scene.update(board({ ...p, ejected: false }), tick)
  assert.equal(scene.poses.size, 0)
  assert.equal(scene.bodyCount, 2)
  scene.dispose()
})

test('changing gravity in flight preserves the loose body and immediately changes acceleration', () => {
  const scene = new BoardPhysics(bullet)
  const zero = { ...board(holder), gravity: 0 }
  const strong = { ...zero, gravity: 4 }
  scene.update(zero, 0)
  const pose = scene.poses.get(holder.id)!
  for (let i = 0; i < 12; i++) scene.update(zero, tick)
  const high = pose.elements[13]
  assert.ok(Math.abs(high - (14 + 9 * 0.2)) < 1e-4)
  for (let i = 0; i < 12; i++) scene.update(strong, tick)
  assert.equal(scene.poses.get(holder.id), pose)
  assert.ok(pose.elements[13] < high)
  scene.dispose()
})

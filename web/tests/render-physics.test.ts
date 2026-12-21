import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import test from 'node:test'
import * as T from 'three'
import type { Board, Part, Wrench } from '../src/types'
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

const loose: Part = { id: 'free', model: 'wire_1', turn: 1, x: 48, y: 0, z: 36, loose: true }

test('an oversized magnet lands on a one-post plate without wedging between travel limits', () => {
  const scene = new BoardPhysics(bullet)
  const tiny = { ...board({ ...loose, x: 0, z: 0, model: 'magnet' }), cols: 1, rows: 1 }
  for (let i = 0; i < 300; i++) scene.update(tiny, tick)
  const [x, y, z] = scene.advance(tiny, 0).free.position
  assert.ok(Math.abs(y + 1) < 0.01 && Math.abs(x) < 6 && Math.abs(z) < 6)
  scene.dispose()
})

test('shrinking a plate or loading a wider checkpoint keeps loose bodies in reach without relaunching', () => {
  const scene = new BoardPhysics(bullet)
  const design = board({ ...loose, model: 'cover' }, holder)
  const bodies = { ...scene.advance(design, 0) }
  bodies.free = { ...bodies.free, position: [132, 24, 28], velocity: [-2, 3, 1], angular: [1, 2, 3] }
  const runtime = { bodies, rotors: {}, reeds: {} }
  const large = { ...design, runtime }
  const small = { ...large, cols: 6, rows: 5 }
  const previous = structuredClone(runtime)
  scene.advance(large, 0)
  const shifted = scene.advance(small, 0)
  const x = shifted.free.position[0]
  assert.ok(x > 55 && x < 66)
  assert.deepEqual(shifted.free, { ...bodies.free, position: [x, 24, 28] })
  assert.deepEqual(shifted.source, bodies.source)
  assert.deepEqual(runtime, previous)
  const restored = new BoardPhysics(bullet)
  assert.deepEqual(restored.advance(small, 0), shifted)
  assert.ok(scene.advance({ ...small, runtime: { ...runtime, bodies: shifted } }, tick).free.position[1] > 24)
  scene.dispose()
  restored.dispose()
})

test('launch velocity is applied once and a wrench acts throughout the fixed ticks', () => {
  const scene = new BoardPhysics(bullet)
  const b = { ...board({ ...loose, mass: 2, impulse: [2, 0, -1] }), gravity: 0 }
  const start = scene.advance(b, 0).free
  assert.deepEqual(start.position, [48, 12, 36])
  assert.deepEqual(start.velocity, [2, 0, -1])
  assert.equal(scene.bodyCount, 2, 'released part leaves no fixed copy')
  const moved = scene.advance(b, 3 * tick, { free: { force: [12, 0, 0], torque: [0, 0, 80] } }).free
  assert.ok(Math.abs(moved.velocity[0] - 2.3) < 1e-5)
  assert.ok(moved.angular[2] > 0 && moved.rotation[2] > 0)
  const coast = scene.advance({ ...b }, tick).free
  assert.equal(coast.velocity[0], moved.velocity[0])
  assert.deepEqual(start.position, [48, 12, 36], 'older snapshots remain immutable')
  assert.deepEqual(Object.keys(scene.advance(board({ ...loose, loose: false }), tick)), [])
  assert.equal(scene.bodyCount, 2)
  scene.dispose()
})

test('restoring model origins, full rotations and velocities resumes free and ejected bodies', () => {
  const scene = new BoardPhysics(bullet)
  const restored = new BoardPhysics(bullet)
  const design = board({ ...loose, model: 'mirror', impulse: [2, 3, 0] }, holder)
  const bodies = scene.advance(design, 3 * tick, { free: { force: [0, 0, 0], torque: [24, 0, 13] } })
  const b: Board = {
    ...design,
    runtime: { rotors: {}, reeds: {}, bodies: JSON.parse(JSON.stringify(bodies)) },
  }
  const loaded = restored.advance(b, 0)
  assert.deepEqual(loaded.free, bodies.free)
  assert.deepEqual(loaded.source, bodies.source)
  const next = scene.advance(b, tick)
  const copy = restored.advance(b, tick)
  for (const id of ['free', 'source'])
    for (const key of ['position', 'rotation', 'velocity', 'angular'] as const)
      assert.ok(
        copy[id][key].every((v, i) => Math.abs(v - next[id][key][i]) < 1e-5),
        id + ' ' + key,
      )
  assert.deepEqual(
    scene.advance({ ...b }, 0).free,
    bodies.free,
    'an earlier checkpoint replaces a newer state',
  )
  scene.dispose()
  restored.dispose()
})

test('a cell lands on a fan blade or on the exposed mount as the rotor turns', () => {
  const fan: Part = { id: 'fan', x: 36, y: 0, z: 36, model: 'fan', turn: 0, motor: true }
  const cell: Part = { ...loose, y: 16, model: 'battery_cell', restitution: 0 }
  const scene = new BoardPhysics(bullet)
  const b = board(fan, cell)
  for (const [angle, expected] of [
    [0, 22],
    [Math.PI / 2, 8],
  ]) {
    const rotors = { fan: { angle, speed: 0, torque: 0 } }
    const mounted: Board = { ...board(fan), runtime: { bodies: {}, reeds: {}, rotors } }
    scene.advance(mounted, tick)
    const drop = { ...b, runtime: mounted.runtime }
    for (let i = 0; i < 120; i++) scene.advance(drop, tick)
    assert.ok(Math.abs(scene.poses.get('free')!.elements[13] - expected) < 0.01)
  }
  scene.dispose()
})

test('material density controls acceleration and contact overrides affect sliding and bounce', () => {
  const scene = new BoardPhysics(bullet)
  const steel = { ...loose, id: 'steel', material: 'steel' as const }
  const wood = { ...loose, id: 'wood', x: 96, material: 'wood' as const }
  const push: Wrench = { force: [10, 0, 0], torque: [0, 0, 0] }
  const result = scene.advance(board(steel, wood), tick, { steel: push, wood: push })
  assert.ok(result.wood.velocity[0] > 5 * result.steel.velocity[0])
  const drop = (friction: number, restitution: number) => {
    scene.advance(board(), tick)
    const b = board({ ...loose, model: 'battery_cell', impulse: [6, 0, 0], friction, restitution })
    for (let i = 0; i < 59; i++) scene.advance(b, tick)
    return scene.advance(b, tick).free.velocity
  }
  assert.ok(Math.abs(drop(0, 0)[0] - 6) < 0.01)
  assert.ok(Math.abs(drop(1, 0)[0]) < 0.01)
  assert.ok(drop(0, 0.9)[1] > 10)
  scene.dispose()
})

test('a driven loose assembly exports only its free rotation and carries its moving children', () => {
  const scene = new BoardPhysics(bullet)
  const shaft: Part = { ...loose, axis: 'x', joint: 'shaft' }
  const fan: Part = { ...loose, id: 'fan', x: 96, model: 'fan', motor: true, impulse: [2, 0, 0] }
  const b = { ...board(shaft, fan), gravity: 0 }
  let bodies = scene.advance(b, 0)
  const initial = new T.Quaternion().fromArray(bodies.free.rotation)
  for (let i = 1; i <= 60; i++) {
    const rotor = { angle: i * tick, speed: 1, torque: 0 }
    const runtime = { bodies, rotors: { free: rotor, fan: rotor }, reeds: {} }
    bodies = scene.advance({ ...b, runtime }, tick)
    const saved = new T.Quaternion().fromArray(bodies.free.rotation)
    assert.ok(initial.angleTo(saved) < 1e-4)
    const posed = new T.Quaternion().setFromRotationMatrix(scene.poses.get('free')!)
    const expected = initial
      .clone()
      .multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), rotor.angle))
    assert.ok(posed.angleTo(expected) < 1e-4)
  }
  assert.ok(Math.abs(bodies.fan.position[0] - 98) < 0.001)
  assert.equal(scene.bodyCount, 3, 'fan moves with its blades in one compound')
  scene.dispose()
})

test('a wide loose guide does not let smaller parts fall off a one-column board', () => {
  const scene = new BoardPhysics(bullet)
  const b: Board = {
    ...board(
      { id: 'guide', model: 'guide', loose: true, x: 0, y: 0, z: 0, turn: 0 },
      { id: 'wire', model: 'wire_1', loose: true, x: 0, y: 0, z: 36, turn: 0, impulse: [14, 0, 0] },
    ),
    cols: 1,
    rows: 5,
  }
  try {
    for (let i = 0; i < 240; i++) {
      const { wire } = scene.advance(b, tick)
      assert.ok(
        wire.position[1] >= -1 && Math.abs(wire.position[0]) < 6,
        'wire left slab at ' + wire.position,
      )
    }
  } finally {
    scene.dispose()
  }
})

import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import type { Board, Part, V3, Wrench } from '../src/types'
import { BoardPhysics, createEntityWorld, loadJolt } from '../src/render/physics'
import { PhysicalWorld } from '../src/sim/physicalWorld'
import { reconcile } from '../src/worldModel'

const jolt = await loadJolt()
const half = new T.Vector3(9.5, 3, 3)
const holder: Part = { id: 'source', model: 'battery', turn: 0, x: 24, y: 0, z: 24, ejected: true }
const board = (...parts: Part[]): Board => ({ mode: '3d', cols: 13, rows: 9, title: 'Physics', parts })
const tick = 1 / 60

test('fixed clock caps lag at five steps, gravity advances twice per step without an electrical frame', () => {
  const world = createEntityWorld(jolt)
  const body = world.addBox(half, new T.Matrix4().makeRotationX(0.43).setPosition(5, 20, 7), 1.2)
  assert.equal(world.step(tick / 2), 0)
  assert.equal(world.step(tick / 2), 1)
  const pose = world.pose(body, new T.Matrix4())
  assert.ok(Math.abs(pose.elements[13] - (20 - (30 * 3) / 120 ** 2)) < 1e-5)
  assert.ok(Math.abs(pose.elements[6] - Math.sin(0.43)) < 1e-6)
  assert.equal(world.step(10), 5)
  assert.equal(world.step(0), 0)
  assert.ok(Math.abs(body.GetLinearVelocity().GetY() + 3) < 1e-6)
  world.remove(body)
  assert.equal(world.bodyCount, 0)
  world.dispose()
})

test('a 1.2-mass cell falls onto a 28-degree ramp, rotates to match it, and sleeps in contact', () => {
  const world = createEntityWorld(jolt)
  const angle = (28 * Math.PI) / 180
  const ramp = new T.Matrix4().makeRotationZ(angle).setPosition(0, 22, 0)
  world.addBox(new T.Vector3(38, 1, 12), ramp)
  const cell = world.addBox(half, new T.Matrix4().makeTranslation(4, 36, 0), 1.2)
  for (let i = 0; i < 360; i++) world.step(tick)
  const local = ramp.clone().invert().multiply(world.pose(cell, new T.Matrix4()))
  assert.ok(Math.abs(local.elements[13] - 4) < 0.001, 'ramp thickness + cell height')
  assert.ok(local.elements[0] > 0.9999 && local.elements[5] > 0.9999, 'aligned with ramp')
  assert.equal(cell.IsActive(), false)
  world.dispose()
  assert.equal(world.bodyCount, 0)
})

test('ejected cells follow their own full pose across edits and release all bodies on reinsertion or deletion', () => {
  const scene = new BoardPhysics(jolt)
  const on = board(holder)
  const off = board({ ...holder, ejected: false })
  scene.update(off, tick)
  assert.equal(scene.bodyCount, 3)
  assert.equal(scene.poses.size, 0)
  scene.update(on, 0)
  const pose = scene.poses.get(holder.id)!
  assert.equal(scene.bodyCount, 4)
  assert.equal(pose.elements[13], 14)
  scene.update(on, tick)
  assert.ok(pose.elements[13] > 14 && pose.elements[12] > 30)
  const edited = board({ ...holder }, { ...holder, model: 'resistor', id: 'load', x: 96, ejected: false })
  for (let i = 0; i < 300; i++) scene.update(edited, tick)
  assert.equal(scene.bodyCount, 5)
  assert.equal(scene.poses.get(holder.id), pose)
  assert.ok(Math.abs(pose.elements[1]) > 0.25, 'tilted across holder edge and plate')
  assert.ok(pose.elements[13] < 10)
  const relocated = board({ ...holder, x: 96 })
  for (let i = 0; i < 300; i++) scene.update(relocated, tick)
  assert.ok(Math.abs(pose.elements[13] - 3) < 0.01, 'sleeping cell woke after its support moved')
  assert.ok(pose.elements[12] < 70, 'moving a holder left its loose cell behind')
  for (let i = 0; i < 200; i++) {
    scene.update(off, tick)
    assert.equal(scene.bodyCount, 3)
    assert.equal(scene.poses.size, 0)
    scene.update(on, 0)
    assert.equal(scene.bodyCount, 4)
    assert.equal(scene.poses.get(holder.id)!.elements[13], 14)
  }
  scene.update(board(), tick)
  assert.equal(scene.bodyCount, 2)
  assert.equal(scene.poses.size, 0)
  scene.dispose()
  assert.equal(scene.bodyCount, 0)
  scene.dispose()
})

test('rotated holders launch along their local axis and each loose cell is independent', () => {
  const scene = new BoardPhysics(jolt)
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
  assert.equal(scene.bodyCount, 4)
  scene.dispose()
})

test('the 3 V holder ejects one cell, keeps it across edits and accepts reinsertion', () => {
  const scene = new BoardPhysics(jolt)
  const p = { ...holder, model: 'battery_3v' }
  scene.update(board(p), tick)
  const pose = scene.poses.get(p.id)
  assert.ok(pose)
  scene.update(board({ ...p }), tick)
  assert.equal(scene.poses.get(p.id), pose)
  scene.update(board({ ...p, ejected: false }), tick)
  assert.equal(scene.poses.size, 0)
  assert.equal(scene.bodyCount, 3)
  scene.dispose()
})

test('changing gravity in flight preserves the loose body and immediately changes acceleration', () => {
  const scene = new BoardPhysics(jolt)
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

test('an oversized magnet can balance on a one-post plate', () => {
  const scene = new BoardPhysics(jolt)
  const tiny = { ...board({ ...loose, x: 0, z: 0, model: 'magnet' }), cols: 1, rows: 1 }
  for (let i = 0; i < 300; i++) scene.update(tiny, tick)
  const [x, y, z] = scene.advance(tiny, 0).free.position
  assert.ok(Math.abs(y + 1) < 0.01 && Math.abs(x) < 6 && Math.abs(z) < 6)
  scene.dispose()
})

test('shrinking the plate and loading a checkpoint preserve off-board poses, speeds and spin', () => {
  const scene = new BoardPhysics(jolt)
  const design = board({ ...loose, model: 'cover' }, holder)
  const bodies = { ...scene.advance(design, 0) }
  bodies.free = { ...bodies.free, position: [132, 24, 28], velocity: [-2, 3, 1], angular: [1, 2, 3] }
  const runtime = { bodies, rotors: {}, reeds: {} }
  const large = { ...design, runtime }
  const small = { ...large, cols: 6, rows: 5 }
  const previous = structuredClone(runtime)
  scene.advance(large, 0)
  const resized = scene.advance(small, 0)
  assert.deepEqual(resized.free, bodies.free)
  assert.deepEqual(resized.source, bodies.source)
  assert.deepEqual(runtime, previous)
  const restored = new BoardPhysics(jolt)
  assert.deepEqual(restored.advance(small, 0), resized)
  assert.ok(scene.advance(small, tick).free.position[1] > 24)
  scene.dispose()
  restored.dispose()
})

test('launch velocity is applied once and a wrench acts throughout the fixed ticks', () => {
  const scene = new BoardPhysics(jolt)
  const b = { ...board({ ...loose, mass: 2, impulse: [2, 0, -1] }), gravity: 0 }
  const start = scene.advance(b, 0).free
  assert.deepEqual(start.position, [48, 12, 36])
  assert.deepEqual(start.velocity, [2, 0, -1])
  assert.equal(scene.bodyCount, 3, 'released part leaves no fixed copy')
  const moved = scene.advance(b, 3 * tick, { free: { force: [12, 0, 0], torque: [0, 0, 80] } }).free
  assert.ok(Math.abs(moved.velocity[0] - 2.3) < 1e-5)
  assert.ok(moved.angular[2] > 0 && moved.rotation[2] > 0)
  const coast = scene.advance({ ...b }, tick).free
  assert.equal(coast.velocity[0], moved.velocity[0])
  assert.deepEqual(start.position, [48, 12, 36], 'older snapshots remain immutable')
  assert.deepEqual(Object.keys(scene.advance(board({ ...loose, loose: false }), tick)), [])
  assert.equal(scene.bodyCount, 3)
  scene.dispose()
})

test('restoring model origins, full rotations and velocities resumes free and ejected bodies', () => {
  const scene = new BoardPhysics(jolt)
  const restored = new BoardPhysics(jolt)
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
  const scene = new BoardPhysics(jolt)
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
  const scene = new BoardPhysics(jolt)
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
  const scene = new BoardPhysics(jolt)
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
  assert.equal(scene.bodyCount, 4, 'fan moves with its blades in one compound')
  scene.dispose()
})

test('zero gravity lets launches coast beyond all four edges and above the plate', () => {
  const launches: V3[] = [
    [120, 0, 0],
    [-120, 0, 0],
    [0, 0, 120],
    [0, 0, -120],
    [0, 120, 0],
  ]
  for (const impulse of launches) {
    const scene = new BoardPhysics(jolt)
    const b = { ...board({ ...loose, impulse }), gravity: 0 }
    try {
      const start = scene.advance(b, 0).free
      for (let i = 0; i < 120; i++) scene.advance(b, tick)
      const end = scene.advance(b, 0).free
      assert.deepEqual(end.velocity, impulse)
      assert.ok(end.position.every((x, i) => Math.abs(x - start.position[i] - 2 * impulse[i]) < 0.001))
    } finally {
      scene.dispose()
    }
  }
})

test('a part crossing a narrow plate lands on the ground even beside a wider accessory', () => {
  const scene = new BoardPhysics(jolt)
  const b: Board = {
    ...board(
      { id: 'guide', model: 'guide', loose: true, x: 0, y: 0, z: 0, turn: 0 },
      { ...loose, x: 0, model: 'battery_cell', impulse: [14, 0, 0], restitution: 0 },
    ),
    cols: 1,
    rows: 5,
  }
  try {
    for (let i = 0; i < 360; i++) scene.advance(b, tick)
    const [x, y] = scene.advance(b, 0).free.position
    assert.ok(x > 9)
    assert.ok(Math.abs(y - 1) < 0.01, 'cell rests three units above the ground')
  } finally {
    scene.dispose()
  }
})

test('resizing wakes a sleeping cell to fall the slab thickness, leaving a distant cell undisturbed', () => {
  const scene = new BoardPhysics(jolt)
  const cell = { ...loose, model: 'battery_cell', restitution: 0 }
  const b = board(cell, { ...cell, id: 'far', x: -5000, z: 7000, impulse: [0, -120, 0] })
  try {
    assert.deepEqual(scene.advance(b, 0).far.position, [-5000, 12, 7000])
    for (let i = 0; i < 300; i++) scene.advance(b, tick)
    const before = scene.advance(b, 0)
    assert.ok(Math.abs(before.free.position[1] - 3) < 0.01)
    assert.ok(Math.abs(before.far.position[1] - 1) < 0.01)
    const small = { ...b, cols: 2 }
    for (let i = 0; i < 240; i++) scene.advance(small, tick)
    const after = scene.advance(small, 0)
    assert.ok(Math.abs(after.free.position[1] - 1) < 0.01)
    assert.ok(Math.abs(after.far.position[1] - 1) < 0.01)
    assert.equal(scene.bodyCount, 4)
  } finally {
    scene.dispose()
  }
})

function launch(model: string, x: number): Board {
  return {
    ...board({ ...loose, model, x, turn: 0, impulse: [40, 0, 0], area: 0, restitution: 0 }),
    cols: 4,
    rows: 7,
    gravity: 1,
  }
}

test('growing a plate underneath a sleeping resistor raises it onto the new surface', () => {
  const scene = new BoardPhysics(jolt)
  const small = launch('resistor', 24)
  const large = { ...small, cols: 16 }
  let runtime = reconcile(small)
  function advance(b: Board, dt: number) {
    runtime = { ...runtime, bodies: scene.advance({ ...b, runtime }, dt) }
    return runtime.bodies.free
  }
  try {
    for (let i = 0; i < 400; i++) advance(small, tick)
    const before = runtime.bodies.free
    assert.ok(before.position[0] > 60 && Math.abs(before.position[1] + 1) < 0.01)
    const after = advance(large, 0)
    assert.ok(Math.abs(after.position[1] - 1) < 0.01)
    assert.deepEqual(after, {
      ...before,
      position: [before.position[0], after.position[1], before.position[2]],
    })
    for (let i = 0; i < 600; i++) advance(large, tick)
    assert.ok(Math.abs(runtime.bodies.free.position[1] - 1) < 0.01)
  } finally {
    scene.dispose()
  }
})

test('slab clearance uses the overlapping pieces and preserves motion at the edge', () => {
  const scene = new BoardPhysics(jolt)
  const b = { ...launch('wire_2', 18), rows: 4 }
  b.parts.push({ ...loose, id: 'corner', model: 'battery_cell' })
  const runtime = reconcile(b)
  // The left end overhangs the plate by half a unit. Both lower studs miss it.
  const wire = runtime.bodies.free
  wire.position = [52, -1, 18]
  wire.angular = [1, 2, 3]
  // The diagonal cell's bounding box overlaps the corner, but its solid does not.
  const cell = runtime.bodies.corner
  cell.position = [48, 1, 48]
  cell.rotation = [0, Math.sin(Math.PI / 8), 0, Math.cos(Math.PI / 8)]
  const original = structuredClone(runtime)
  try {
    const after = scene.advance({ ...b, runtime }, 0)
    assert.deepEqual(after.corner, cell)
    const y = after.free.position[1]
    assert.ok(Math.abs(y) < 0.001, 'only the base of the wire needs to clear the surface')
    assert.deepEqual(after.free, { ...wire, position: [52, y, 18] })
    assert.deepEqual(runtime, original)
  } finally {
    scene.dispose()
  }
})

test('a fresh physics world restores a grounded wire on top of an expanded plate', async () => {
  const small = launch('wire_2', 18)
  const large = { ...small, cols: 16 }
  let world = new PhysicalWorld(async () => jolt)
  let state = reconcile(small)
  try {
    for (let i = 0; i < 135; i++) state = await world.advance(small, state, {})
    assert.ok(Math.abs(state.bodies.free.position[1] + 1) < 0.01)
    world.dispose()
    world = new PhysicalWorld(async () => jolt)
    state = reconcile(large, state, small)
    for (let i = 0; i < 200; i++) state = await world.advance(large, state, {})
    assert.ok(Math.abs(state.bodies.free.position[1] - 1) < 0.01)
    assert.ok(Math.hypot(...state.bodies.free.velocity) < 0.001)
  } finally {
    world.dispose()
  }
})

test('a cell sliding on the ground transfers momentum to another cell outside the plate', () => {
  const scene = new BoardPhysics(jolt)
  const cell = { ...loose, model: 'battery_cell', free: true, y: 1, friction: 0, restitution: 0 }
  const b = board({ ...cell, x: 180, impulse: [30, 0, 0] }, { ...cell, id: 'target', x: 204 })
  try {
    for (let i = 0; i < 60; i++) scene.advance(b, tick)
    const { free, target } = scene.advance(b, 0)
    assert.ok(free.velocity[0] < 25 && target.velocity[0] > 5)
    assert.ok(Math.abs(free.velocity[0] + target.velocity[0] - 30) < 0.01)
    assert.ok(target.position[0] > 204)
  } finally {
    scene.dispose()
  }
})

test('restoring a fast checkpoint preserves both speeds above Jolt defaults', () => {
  const scene = new BoardPhysics(jolt)
  try {
    const b = { ...board(loose), gravity: 0 }
    const bodies = scene.advance(b, 0)
    const fast = { ...bodies.free, velocity: [800, 0, 0] as V3, angular: [0, 120, 0] as V3 }
    const result = scene.advance(
      { ...b, runtime: { rotors: {}, reeds: {}, bodies: { free: fast } } },
      tick,
    ).free
    assert.ok(Math.abs(result.velocity[0] - 800) < 1e-4)
    assert.ok(Math.abs(result.angular[1] - 120) < 1e-4)
  } finally {
    scene.dispose()
  }
})

test('adding a large jumper layout grows the native world without resetting a moving part', () => {
  const scene = new BoardPhysics(jolt)
  try {
    const flying = { ...loose, impulse: [12, 0, 0] as V3, y: 120 }
    const before = scene.advance({ ...board(flying), gravity: 0 }, tick).free
    const leads: Part[] = Array.from({ length: 180 }, (_, i) => ({
      id: 'j' + i,
      model: 'jumper',
      turn: 0,
      x: 36 + 84 * (i % 15),
      z: 36 + 84 * Math.floor(i / 15),
      y: 0,
    }))
    const after = scene.advance({ ...board(...leads, flying), cols: 125, rows: 98, gravity: 0 }, tick).free
    assert.ok(scene.bodyCount > 16384)
    assert.ok(Math.abs(after.position[0] - before.position[0] - 12 * tick) < 1e-4)
    assert.deepEqual(after.velocity, before.velocity)
  } finally {
    scene.dispose()
  }
})

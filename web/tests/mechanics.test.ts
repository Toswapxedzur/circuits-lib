import assert from 'node:assert/strict'
import test from 'node:test'
import { devices } from '../src/board'
import { initialBody } from '../src/geometry/colliders'
import { inertia, mechanicalForces, motorEmf, motorResistance, stepRotors } from '../src/mechanics'
import { PhysicalWorld } from '../src/sim/physicalWorld'
import { createSolver } from '../src/sim/spice'
import { reconcile } from '../src/worldModel'
import type { Board, Part, Readings, Wrench } from '../src/types'

const part = (model: string, props: Partial<Part> = {}): Part => ({
  model,
  id: model,
  x: 24,
  y: 0,
  z: 24,
  turn: 0,
  ...props,
})
const board = (...parts: Part[]): Board => ({
  title: 'Mechanics',
  cols: 12,
  rows: 8,
  mode: '3d',
  parts,
  runtime: { bodies: {}, rotors: {}, reeds: {} },
})
const step = (b: Board, readings: Readings = {}, loads: Record<string, number> = {}) =>
  (b.runtime!.rotors = stepRotors(b, readings, 1 / 60, loads))

function near(a: number, b: number, tolerance = 1e-9) {
  assert.ok(Math.abs(a - b) < tolerance, `${a} should be within ${tolerance} of ${b}`)
}

test('motors and the manual generator retain their ratings until a transmission is attached', () => {
  for (const id of ['motor', 'fan', 'slowmotor', 'generator']) {
    const p = part(id, { control: 0.25 })
    const b = board(p)
    assert.equal(motorResistance(b, p), undefined)
    assert.equal(motorEmf(b, p), undefined)
    const rotor = step(b, { [id]: { current: 0.05, voltage: 5 } })[id]
    assert.ok(rotor.angle > 0)
    near(rotor.angle, rotor.speed / 60)
    assert.equal(rotor.torque, 0)
    assert.deepEqual(devices(b)[0].params, id === 'generator' ? [1.5, 1] : [100])
    const linked = board(p, part('mirror', { joint: 'shaft', driver: p.id }))
    assert.equal(motorResistance(linked, p), id === 'generator' ? 1 : 25)
    assert.equal(motorEmf(linked, p), 0)
  }
})

test('ngspice sees start-up current, lower running current and a loaded shaft stalling', async () => {
  const solver = await createSolver()
  const brake = part('mirror', { joint: 'gear', driver: 'motor', ratio: 0.5, z: 72 })
  const motor = part('motor')
  // Coincident nodes exercise both signed source branches without a wire.
  const b = board(part('battery', { z: 30 }), motor, brake)
  const physics = new PhysicalWorld()
  b.runtime = reconcile(b)
  async function tick() {
    const input = devices(b)
    assert.equal(input[1].kind, 'BATTERY')
    solver.configure(input)
    const readings = await solver.solve({})
    b.runtime = await physics.advance(b, b.runtime!, readings)
    return readings.motor.current
  }
  const initial = await tick()
  near(initial, 5 / 25.01, 1e-6)
  for (let i = 0; i < 15; i++) await tick()
  const running = await tick()
  near(running, 0.05, 0.002)
  assert.ok(b.runtime!.rotors.motor.speed > 27)
  brake.load = 0.08
  for (let i = 0; i < 8; i++) await tick()
  near(b.runtime!.rotors.motor.speed, 0)
  near(await tick(), initial, 1e-6)
  near(b.runtime!.rotors.mirror.torque, -2 * b.runtime!.rotors.motor.torque)
  brake.load = 0
  motor.turn = 2
  assert.ok((await tick()) < 0)
  assert.ok(b.runtime!.rotors.motor.speed < 0)
  physics.dispose()
})

test('gears transmit signed angle, reflected load and inertia across branches', () => {
  const drive = part('motor')
  const gear = part('rotor', { joint: 'gear', driver: drive.id, ratio: 0.5 })
  const mirror = part('mirror', { joint: 'shaft', driver: gear.id })
  const lens = part('lens', { joint: 'gear', driver: gear.id, ratio: 3 })
  const input = { motor: { current: 0.1, voltage: 2.5 } }
  const b = board(lens, mirror, gear, drive)
  const initial = step(b, input)
  assert.ok(initial.motor.speed > 0)
  near(initial.rotor.speed, -initial.motor.speed / 2)
  near(initial.mirror.angle, -initial.motor.angle / 2)
  near(initial.lens.angle, initial.motor.angle * 1.5)
  const resist = step(board(...b.parts), input, { mirror: 0.01 })
  assert.ok(resist.motor.speed < initial.motor.speed)
  const heavy = board(drive, gear, { ...mirror, inertia: 0.01 }, lens)
  assert.ok(step(heavy, input).motor.speed < initial.motor.speed / 5)
  const coast = step(b)
  assert.ok(coast.motor.speed > 0 && coast.motor.speed < initial.motor.speed)
  assert.ok(coast.mirror.angle < initial.mirror.angle)
  assert.ok(inertia({ ...mirror, axis: 'x' }) > inertia({ ...mirror, axis: 'y' }))
})

test('a torsion hinge returns from deflection and dissipates energy', () => {
  const b = board(part('mirror', { joint: 'hinge', stiffness: 0.04, inertia: 0.001 }))
  b.runtime!.rotors.mirror = { angle: 1, speed: 0, torque: 0 }
  assert.ok(step(b).mirror.speed < 0)
  for (let i = 0; i < 300; i++) step(b)
  near(b.runtime!.rotors.mirror.angle, 0, 0.002)
})

test('a back-driven generator powers a separate resistor through ngspice and loads its motor', async () => {
  const motor = part('slowmotor')
  const generator = part('generator', { joint: 'gear', driver: 'slowmotor' })
  const b = board(motor, generator, part('resistor', { z: 30, params: [9] }))
  const input = { slowmotor: { current: 0.2, voltage: 5 } }
  for (let i = 0; i < 12; i++) step(b, input)
  assert.ok(motorEmf(b, generator)! < 0)
  const solver = await createSolver()
  solver.configure(devices(b))
  const { generator: reading, resistor } = await solver.solve({})
  near(reading.current, -motorEmf(b, generator)! / 10, 1e-6)
  near(resistor.current, -reading.current, 1e-6)
  assert.ok(resistor.voltage * resistor.current > 0)
  const loaded = stepRotors(b, { ...input, generator: reading }, 1 / 60, {})
  assert.ok(loaded.slowmotor.speed < step(b, input).slowmotor.speed)
  const hand = board(part('generator', { motor: true, control: 1 }))
  for (let i = 0; i < 60; i++) step(hand)
  near(motorEmf(hand, hand.parts[0])!, 6, 0.15)
})

test('a damped tether pulls both ends, and a rotated motor housing takes the opposite torque', () => {
  const a = part('tree', { loose: true, joint: 'spring', driver: 'magnet', stiffness: 10 })
  const b = part('magnet', { loose: true, x: 48 })
  const motor = part('motor', { loose: true, motor: true })
  const world = board(a, b, motor)
  const bodies = world.runtime!.bodies
  for (const p of world.parts) bodies[p.id] = initialBody(world, p)
  bodies.tree.position[0] += 5
  bodies.magnet.position[0] += 2
  bodies.motor.rotation = [0, 0, Math.SQRT1_2, Math.SQRT1_2]
  step(world, { motor: { current: 0.1, voltage: 2.5 } })
  const forces: Record<string, Wrench> = { tree: { force: [0, 1, 0], torque: [0, 0, 0] } }
  mechanicalForces(world, forces)
  near(forces.tree.force[0], -30)
  near(forces.tree.force[1], 1)
  near(forces.magnet.force[0], 30)
  assert.ok(forces.motor.torque[0] > 0)
  near(forces.motor.torque[1], 0)
})

test('gravity about a horizontal hinge acts through the center of mass only once', () => {
  const mirror = part('mirror', { joint: 'hinge', axis: 'x', stiffness: 0 })
  const b = board(mirror)
  b.runtime!.rotors.mirror = { angle: Math.PI / 2, speed: 0, torque: 0 }
  const fall = stepRotors(b, {}, 1 / 60, {}).mirror
  assert.ok(fall.speed > 0 && fall.torque > 0)
  near(step({ ...b, gravity: 0 }).mirror.speed, 0)
})

test('high gear ratios and small winding resistance keep all rotor values finite', () => {
  const drive = part('motor', { params: [0.4], inertia: 1e-6 })
  const chain = Array.from({ length: 400 }, (_, i) =>
    part('rotor', {
      id: 'r' + i,
      driver: i ? 'r' + (i - 1) : 'motor',
      joint: 'gear',
      ratio: 20,
      inertia: 1e-6,
    }),
  )
  const b = board(drive, ...chain)
  const states = step(b, { motor: { current: 50, voltage: 5 } }, { r399: -0.1 })
  assert.equal(Object.keys(states).length, 401)
  for (const state of Object.values(states)) {
    for (const value of Object.values(state)) assert.ok(Number.isFinite(value) && Math.abs(value) <= 1e6)
  }
})

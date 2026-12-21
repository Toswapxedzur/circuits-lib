import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import test from 'node:test'
import { devices } from '../src/board'
import { fields, sampleFields } from '../src/fields'
import { massProp } from '../src/geometry/colliders'
import { stepRotors } from '../src/mechanics'
import { loadBullet } from '../src/render/physics'
import { PhysicalWorld } from '../src/sim/physicalWorld'
import type { Board, Part, V3 } from '../src/types'
import { reconcile } from '../src/worldModel'

const part = (model: string, x = 0, attrs: Partial<Part> = {}): Part => ({
  id: model,
  model,
  x,
  y: 0,
  z: 0,
  turn: 0,
  ...attrs,
})

function scene(...parts: Part[]): Board {
  const board: Board = { mode: '3d', cols: 20, rows: 20, title: 'Field tests', parts }
  board.runtime = { rotors: {}, reeds: {}, bodies: {} }
  for (const p of parts)
    if (p.loose || p.ejected) {
      board.runtime.bodies[p.id] = {
        position: [p.x, p.y, p.z],
        rotation: [0, 0, 0, 1],
        velocity: [0, 0, 0],
        angular: [0, 0, 0],
      }
    }
  return board
}
function approx(actual: number, expected: number) {
  assert.ok(Math.abs(actual - expected) < 1e-6, `${actual} ≈ ${expected}`)
}

test('dipole direction follows the board turn and runtime pose, with the inverse-cube far field', () => {
  const board = scene(part('magnet'))
  const sample = sampleFields(board, {})
  approx(sample.magnetic([12, 4, 0])[0], 2)
  approx(sample.magnetic([24, 4, 0])[0], 0.25)
  approx(sample.magnetic([0, 4, 12])[0], -1)
  board.parts[0].turn = 1
  approx(sampleFields(board, {}).magnetic([0, 4, -12])[2], -2)
  const loose = scene(part('magnet', 0, { loose: true }))
  const state = loose.runtime!.bodies.magnet
  state.position = [20, 10, 5]
  state.rotation = [0, 1, 0, 0]
  approx(sampleFields(loose, {}).magnetic([32, 14, 5])[0], -2)
})

test('opposite poles attract, like poles repel, alignment turns the body and reactions balance', () => {
  const other = part('magnet', 24, { id: 'b', loose: true })
  const board = scene(part('magnet'), other)
  const { forces } = fields(board, {})
  assert.ok(forces.b.force[0] < 0)
  approx(forces.magnet.force[0], -forces.b.force[0])
  other.magnetic = -1
  approx(fields(board, {}).forces.b.force[0], -forces.b.force[0])
  board.runtime!.bodies.b.rotation = [0, Math.SQRT1_2, 0, Math.SQRT1_2]
  assert.ok(fields(board, {}).forces.b.torque[1] > 0)
  board.runtime!.bodies.b.position = [0, 0, 0]
  assert.ok(fields(board, {}).forces.b.force.every(Number.isFinite))
})

test('coil follows solved current including sign while steel and ejected cells prefer either pole', () => {
  const coil = part('resistor', 0, { coil: 200 })
  const target = part('base_yellow', 24, { material: 'steel', loose: true })
  const board = scene(coil, target)
  const powered = (current: number) => ({ resistor: { current, voltage: current * 100 } })
  approx(fields(board, {}).forces.base_yellow.force[0], 0)
  const pull = fields(board, powered(0.05)).forces.base_yellow.force[0]
  assert.ok(pull < 0)
  approx(fields(board, powered(-0.05)).forces.base_yellow.force[0], pull)
  target.material = 'plastic'
  approx(fields(board, powered(0.05)).forces.base_yellow.force[0], 0)
  target.magnetic = 1
  assert.ok(fields(board, powered(-0.05)).forces.base_yellow.force[0] > 0)
  const ejected = scene(coil, part('battery', 24, { ejected: true }))
  assert.ok(fields(ejected, powered(0.05)).forces.battery.force[0] < 0)
})

test('reed closes automatically with hysteresis and still accepts manual stimulus', () => {
  const reed = part('reed', 24)
  const magnet = part('magnet')
  const board = scene(magnet, reed)
  assert.equal(fields(board, {}).reeds.reed, true)
  reed.x = 34
  assert.equal(fields(board, {}).reeds.reed, false)
  board.runtime!.reeds.reed = true
  assert.equal(fields(board, {}).reeds.reed, true)
  reed.x = 48
  assert.equal(fields(board, {}).reeds.reed, false)
  reed.control = 1
  assert.equal(fields(board, {}).reeds.reed, true)
})

test('fan wake accelerates a separate body, opposes thrust and reverses with shaft speed', () => {
  const board = scene(part('fan', 0, { motor: true }), part('cover', 0, { loose: true, y: 30 }))
  const rotor = (board.runtime!.rotors.fan = { angle: 0, speed: 28, torque: 0 })
  const sample = sampleFields(board, {})
  approx(sample.flow([0, 18.5, 0])[1], 84)
  assert.ok(sample.flow([0, 40, 0])[1] > sample.flow([40, 40, 0])[1])
  assert.ok(sample.flow([0, 40, 0])[1] > sample.flow([0, -3, 0])[1])
  const { forces, loads } = fields(board, {})
  assert.ok(forces.cover.force[1] > 0)
  assert.ok(forces.fan.force[1] < 0)
  approx(loads.fan, -0.005)
  rotor.speed *= -1
  assert.ok(fields(board, {}).forces.fan.force[1] > 0)
  approx(fields(board, {}).loads.fan, 0.005)
  rotor.speed = 0
  assert.equal(sampleFields(board, {}).fans.length, 0)
  board.wind = [0, 10, 0]
  assert.ok(fields(board, {}).loads.fan > 0)
})

test('moving a fan underwater confines its wake and increases shaft resistance', () => {
  const board = scene(part('fan'))
  board.runtime!.rotors.fan = { angle: 0, speed: 28, torque: 0 }
  board.waterLevel = 40
  assert.ok(fields(board, {}).loads.fan < -0.005)
  const sample = sampleFields(board, {})
  assert.ok(sample.flow([0, 30, 0])[1] > 0)
  approx(sample.flow([0, 45, 0])[1], 0)
})

test('partial immersion displaces a fraction of solid volume and respects gravity', () => {
  const cell = part('battery_cell', 24, { loose: true })
  const board = scene(cell)
  const lift = () => fields(board, {}).forces.battery_cell.force[1]
  approx(lift(), 0)
  board.waterLevel = 0
  const partial = lift()
  board.waterLevel = 10
  const full = lift()
  approx(full, 30 * 0.0015 * massProp(cell.model).volume)
  approx(partial, full / 2)
  board.gravity = 0
  approx(lift(), 0)
})

test('drag uses relative velocity, lift changes sign and submerged parts follow the current', () => {
  const plate = part('base_yellow', 24, { loose: true, lift: 0.5 })
  const board = scene(plate)
  const force = (): V3 => fields(board, {}).forces.base_yellow.force
  board.wind = [10, 0, 0]
  const [drag, lift] = force()
  assert.ok(drag > 0 && lift > 0)
  plate.lift = -0.5
  approx(force()[1], -lift)
  const state = board.runtime!.bodies.base_yellow
  state.velocity = [...board.wind]
  approx(Math.hypot(...force()), 0)
  state.velocity[0] = 11
  assert.ok(force()[0] < 0)
  state.velocity[0] = 0
  board.waterLevel = 40
  board.flow = [-10, 0, 0]
  assert.ok(force()[0] < -drag)
  plate.area = 0
  approx(force()[0], 0)
})

test('rotation through water resists a loose body and a supported shaft', () => {
  const board = scene(part('base_yellow', 0, { loose: true }), part('rotor', 48, { joint: 'shaft' }))
  board.runtime!.bodies.base_yellow.angular = [0, 2, 0]
  board.runtime!.rotors.rotor = { speed: 2, angle: 0, torque: 0 }
  const air = fields(board, {})
  assert.ok(air.forces.base_yellow.torque[1] < 0)
  assert.ok(air.loads.rotor < 0)
  board.waterLevel = 20
  const water = fields(board, {})
  assert.ok(water.forces.base_yellow.torque[1] < air.forces.base_yellow.torque[1])
  assert.ok(water.loads.rotor < air.loads.rotor)
})

test('a fast submerged fan cannot inject energy by overshooting the axial flow in one step', () => {
  const fan = part('fan', 24, { motor: true, loose: true, mass: 0.05 })
  const board = scene(fan)
  board.waterLevel = 50
  board.gravity = 0
  board.runtime!.rotors.fan = { speed: 200, angle: 0, torque: 0 }
  const { forces, loads } = fields(board, {})
  const speed = stepRotors(board, {}, 1 / 60, loads).fan.speed
  const velocity = forces.fan.force[1] / (60 * fan.mass!)
  assert.ok(speed > 0 && speed < 200)
  assert.ok(velocity < 0 && velocity + 3 * speed > 0)
})

test('water brakes a wide paddle with low custom inertia without reversing it', () => {
  const board = scene(part('base_yellow', 12, { joint: 'shaft', inertia: 1e-6 }))
  board.waterLevel = 40
  board.runtime!.rotors.base_yellow = { speed: 200, angle: 0, torque: 0 }
  for (let i = 0; i < 30; i++) {
    const { loads } = fields(board, {})
    const prev = board.runtime!.rotors.base_yellow.speed
    const next = stepRotors(board, {}, 1 / 60, loads)
    assert.ok(next.base_yellow.speed >= 0 && next.base_yellow.speed < prev)
    board.runtime!.rotors = next
  }
})

test('a powered coil closes a real circuit contact as the submerged cell sinks and wood rises', async () => {
  const board = scene(
    part('resistor', 24, { coil: 200, z: 24 }),
    part('battery_cell', 48, { loose: true, z: 24 }),
    part('reed', 24, { z: 48 }),
    part('base_yellow', 96, { loose: true, material: 'wood', z: 24 }),
  )
  board.waterLevel = 35
  board.flow = [0, 0, 30]
  const state = reconcile(board)
  const wasm = createRequire(import.meta.url).resolve('ammojs3/dist/ammo.wasm.wasm')
  const world = new PhysicalWorld(() => loadBullet(readFileSync(wasm)))
  try {
    assert.equal(devices(board).find((d) => d.id === 'reed')?.kind, 'NONE')
    const runtime = await world.advance(board, state, { resistor: { voltage: 5, current: 0.05 } })
    assert.equal(devices({ ...board, runtime }).find((d) => d.id === 'reed')?.kind, 'CONDUCTOR')
    const { battery_cell: cell, base_yellow: wood } = runtime.bodies
    assert.ok(cell.velocity[0] < 0 && cell.velocity[1] < 0)
    assert.ok(wood.velocity[1] > 0)
    assert.ok(cell.velocity[2] > 0 && wood.velocity[2] > 0)
  } finally {
    world.dispose()
  }
})

test('pair reactions cancel across multiple magnets without transferring ambient forces', () => {
  const board = scene(
    part('magnet', 12, { loose: true, id: 'left' }),
    part('magnet', 36, { loose: true, id: 'middle' }),
    part('magnet', 72, { loose: true, id: 'right' }),
  )
  board.wind = [30, 0, 0]
  const windOnly = scene(board.parts[0])
  windOnly.wind = board.wind
  const drag = fields(windOnly, {}).forces.left.force[0]
  assert.ok(drag > 0)
  const total = Object.values(fields(board, {}).forces).reduce((x, w) => x + w.force[0], 0)
  approx(total, 3 * drag)
})

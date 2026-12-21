import assert from 'node:assert/strict'
import test from 'node:test'
import { stepInstruments } from '../src/expansion'
import { fields, sampleFields } from '../src/fields'
import { motorEmf, motorResistance, stepRotors } from '../src/mechanics'
import { fieldGlyphs } from '../src/render/fieldOverlay'
import { sensorInputs } from '../src/sensors'
import { PhysicalWorld } from '../src/sim/physicalWorld'
import type { Board, Part } from '../src/types'
import { poseOf, reconcile } from '../src/worldModel'

function part(model: string, attrs: Partial<Part> = {}): Part {
  return { id: model, model, x: 0, y: 0, z: 0, turn: 0, ...attrs }
}

function scene(...parts: Part[]): Board {
  const board: Board = { title: 'Workbench', mode: '3d', cols: 20, rows: 20, parts }
  board.runtime = reconcile(board)
  return board
}

function near(actual: number, expected: number, tolerance = 1e-6) {
  assert.ok(Math.abs(actual - expected) < tolerance, `${actual} ≈ ${expected}`)
}

test('the energized pole follows the head pivot, elevation, board turn and polarity', () => {
  const head = part('electromagnet')
  const b = scene(head)
  const source = (current: number) =>
    sampleFields(b, { electromagnet: { voltage: current * 50, current } }).magnets[0]
  assert.equal(source(0), undefined)
  assert.deepEqual(source(0.1).at, [0, 12.5, 0])
  near(source(0.1).strength, 3)
  near(source(0.1).direction[2], 1)
  head.turn = 1
  head.control = 1
  near(source(-0.1).direction[0], -Math.cos((40 * Math.PI) / 180))
  near(source(-0.1).direction[1], -Math.sin((40 * Math.PI) / 180))
  head.control = 0
  near(source(0.1).direction[1], -Math.sin((25 * Math.PI) / 180))
  head.coil = 0
  assert.equal(source(0.1), undefined)
  for (const model of ['relay', 'solenoid']) {
    const reading = { [model]: { current: 0.05, voltage: 5 } }
    const magnet = sampleFields(scene(part(model)), reading).magnets[0]
    near(magnet.direction[1], 1)
    near(magnet.strength, 0.5)
  }
})

test('water pump needs submerged ports and current, with recoil and reversible outlet', () => {
  const pump = part('pump', { turn: 1 })
  const plate = part('base_yellow', { loose: true, y: 10, z: -4 })
  const b = scene(pump, plate)
  const forward = { pump: { voltage: 5, current: 0.1 } }
  const reverse = { pump: { voltage: -5, current: -0.1 } }
  assert.equal(sampleFields(b, forward).fans.length, 0)
  b.waterLevel = 12
  assert.equal(sampleFields(b, forward).fans.length, 0)
  b.waterLevel = 50
  assert.equal(sampleFields(b, {}).fans.length, 0)
  near(sampleFields(b, forward).flow([0, 15, -4])[1], 90)
  near(sampleFields(b, forward).flow([0, 55, -4])[1], 0)
  const { forces } = fields(b, forward)
  assert.ok(forces.pump.force[1] < 0)
  assert.ok(forces.base_yellow.force[1] > fields(b, {}).forces.base_yellow.force[1])
  near(sampleFields(b, reverse).flow([7.5, 7.5, -4])[0], 90)
  assert.ok(fields(b, reverse).forces.pump.force[0] < 0)
})

test('the winch feeds back shaft speed and stalls under reflected gear load', () => {
  const winch = part('winch')
  const gear = part('rotor', { joint: 'gear', driver: 'winch', ratio: 0.5 })
  const b = scene(winch, gear)
  const readings = { winch: { voltage: 5, current: 0.1 } }
  assert.equal(motorResistance(b, winch), 25)
  b.runtime!.rotors = stepRotors(b, readings, 1 / 60, {})
  const { winch: drum, rotor } = b.runtime!.rotors
  assert.ok(drum.speed > 0 && motorEmf(b, winch)! > 0)
  near(rotor.speed, -drum.speed / 2)
  gear.load = 1
  near(stepRotors(b, readings, 1 / 60, {}).winch.speed, 0)
})

test('unlinked drives move their own shafts without turning the housing', async () => {
  const winch = part('winch')
  const horn = part('servo_f', { x: 48 })
  const b = scene(winch, horn)
  const world = new PhysicalWorld()
  b.runtime = await world.advance(b, b.runtime!, {
    winch: { current: 0.1, voltage: 5 },
    servo_f: { current: 0.1, voltage: 5 },
    'servo_f~input': { current: 0, voltage: 4 },
  })
  world.dispose()
  assert.ok(b.runtime.rotors.winch.angle > 0 && b.runtime.rotors.servo_f.angle > 0)
  for (const part of b.parts) {
    near(poseOf(b, part).elements[0], 1)
    part.joint = 'shaft'
  }
  b.showFields = true
  const [drum, servo] = fieldGlyphs(b, {})
  near(drum.span.x, 24)
  near(drum.origin.y, 13)
  near(servo.span.y, -24)
  near(servo.origin.x, 50)
  near(servo.origin.z, -3)
})

test('servo commands drive linked gears, respect stops and stall according to capacity', () => {
  for (const model of ['servo_b', 'servo_f']) {
    const servo = part(model)
    const gear = part('rotor', { joint: 'gear', driver: model, ratio: 2 })
    const b = scene(servo, gear)
    const run = (voltage: number, input: number) => {
      b.runtime!.instruments = stepInstruments(
        b,
        {
          [model]: { voltage, current: voltage / 100 },
          [model + '~input']: { voltage: input, current: 0 },
        },
        0.05,
      )
      for (let i = 0; i < 3; i++) b.runtime!.rotors = stepRotors(b, {}, 1 / 60, {})
      const angle = b.runtime!.rotors[model].angle
      near(b.runtime!.rotors.rotor.angle, -2 * angle)
      assert.ok(angle >= -1e-9 && angle <= Math.PI / 2 + 1e-9)
      return angle
    }
    near(run(0, 5), 0)
    gear.load = 0.04
    assert.equal(run(5, 5) > 0, model === 'servo_f')
    gear.load = 0
    for (let i = 0; i < 50; i++) run(5, 5)
    near(run(5, 5), Math.PI / 2, 0.001)
    for (let i = 0; i < 50; i++) run(5, 2.5)
    near(run(5, 2.5), Math.PI / 4, 0.001)
  }
})

test('fork and limit probes close only when the beam or leaf is obstructed', () => {
  const blocker = part('base_yellow', { x: 16, y: 10 })
  const fork = scene(part('fork'), blocker)
  assert.equal(sensorInputs(fork).fork.active, 1)
  blocker.z = 12
  assert.equal(sensorInputs(fork).fork.active, 0)
  blocker.x = 0
  blocker.z = 0
  blocker.y = 15.5
  const limit = scene(part('limit'), blocker)
  assert.equal(sensorInputs(limit).limit.active, 0)
  blocker.y = 14.9
  assert.equal(sensorInputs(limit).limit.active, 1)
  blocker.y = 10
  assert.equal(sensorInputs(limit).limit.active, 1)
})

test('range selects the nearest forward surface and motion requires visibility and movement', () => {
  const nearWall = part('base_yellow', { x: 36, y: 8 })
  const range = part('range', { turn: 1 })
  const b = scene(range, nearWall, part('base_yellow', { x: 96, y: 8, id: 'far' }))
  near(sensorInputs(b).range.distance, (36 - 16.5 - 3.5) / 120)
  nearWall.z = 30
  near(sensorInputs(b).range.distance, (96 - 16.5 - 3.5) / 120)
  range.turn = 3
  assert.equal(sensorInputs(b).range.distance, undefined)

  const moving = scene(part('motion'), part('battery_cell', { loose: true, y: 30 }))
  assert.equal(sensorInputs(moving).motion.active, 0)
  moving.runtime!.bodies.battery_cell.velocity[0] = 10
  assert.equal(sensorInputs(moving).motion.active, 1)
  moving.parts.push(part('base_yellow', { y: 20 }))
  assert.equal(sensorInputs(moving).motion.active, 0)
})

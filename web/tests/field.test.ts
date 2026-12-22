import assert from 'node:assert/strict'
import test from 'node:test'
import { contacts, devices } from '../src/board'
import { network } from '../src/net'
import { pinLabels, stepInstruments } from '../src/expansion'
import { airDensityRatio } from '../src/fields'
import { paths } from '../src/lightPaths'
import { matchesPart } from '../src/partNames'
import { angleOf } from '../src/partState'
import { Live } from '../src/sim/live'
import { createSolver } from '../src/sim/spice'
import { reconcile } from '../src/worldModel'
import { validate } from '../src/worlds'
import { fieldFixture } from './fieldFixture'

const fixture = fieldFixture()
const part = (id: string) => fixture.parts.find((p) => p.id === id)!
const power = { current: 0.1, voltage: 5 }

test('all six additions have searchable names and the handoff pin order', () => {
  for (const [id, query] of Object.entries({
    color_sensor: 'guangse',
    rangefinder: 'guangxueceju',
    barometer: 'qiya',
    anemometer: 'fengsu',
    servo_compact: 'xiaoxingduoji',
    servo_heavy: 'zhongxingduoji',
  })) {
    assert.ok(matchesPart(id, query, false), id)
    assert.deepEqual(
      pinLabels(id),
      id === 'color_sensor'
        ? ['R', 'G', 'B', '+', 'GND']
        : ['+', id.startsWith('servo') ? 'SIG' : 'OUT', 'GND'],
    )
  }
  assert.deepEqual(pinLabels('servo_f'), ['GND', '+', 'SIG'])
  validate(fixture)
  assert.throws(() => validate({ ...fixture, pressure: 121 }))
})

test('hover follows the physical studs on multi-branch devices', () => {
  const net = network(devices(fixture), true)
  const supply = net('color_sensor', 3, contacts(part('color_sensor'), true)).split(' ')
  assert.ok(supply.includes('color_sensor_-12'))
  assert.ok(!supply.includes('color_sensor_12'))
  const signal = net('servo_heavy', 1, contacts(part('servo_heavy'), true)).split(' ')
  assert.ok(signal.includes('servo_heavy_command'))
  assert.ok(!signal.includes('servo_heavy_12'))
})

test('loaded sensor outputs follow supply and both servo drives move under command', async () => {
  const live = new Live(await createSolver())
  live.configure(fixture)
  const first = await live.solve({})
  const rotors = first.runtime!.rotors
  assert.ok(rotors.servo_compact.angle > rotors.servo_heavy.angle && rotors.servo_heavy.angle > 0)
  let frame = first
  for (let i = 0; i < 11; i++) frame = await live.solve({})
  for (const id of ['servo_compact', 'servo_heavy'])
    assert.equal(angleOf({ ...fixture, runtime: frame.runtime }, part(id)), 90)
  const readings = frame.readings
  assert.ok(Math.abs(readings.color_sensor.current + readings.color_sensor_power.current) < 1e-7)
  assert.ok(readings.color_sensor.current > 0.019)
  const protectedBoard = {
    ...fixture,
    parts: fixture.parts.map((p) => (p.model === 'color_sensor' ? { ...p, tripCurrent: 0.01 } : p)),
  }
  live.configure(protectedBoard)
  await live.solve({})
  const trip = await live.solve({})
  assert.equal(trip.runtime?.tripped?.color_sensor, true)
  for (const [id, value] of [
    ['barometer~output', 3.5],
    ['anemometer~output', 2.9],
    ['color_sensor~red', 1],
    ['color_sensor~blue', 1],
    ['color_sensor~green', 1],
  ] as const)
    assert.ok(Math.abs(readings[id].voltage - value) < 0.1, id)
  assert.ok(readings['rangefinder~output'].voltage > 0.1 && readings['rangefinder~output'].voltage < 4.9)
  live.configure({
    ...fixture,
    parts: fixture.parts.map((p) => (p.model.startsWith('servo_') ? { ...p, load: 0.08 } : p)),
  })
  const stalled = (await live.solve({})).runtime!.rotors
  assert.equal(stalled.servo_compact.angle, 0)
  assert.ok(stalled.servo_heavy.angle > 0)
})

test('RGB channels receive powered rays and direct sunlight only through the exposed window', () => {
  const rgb = part('color_sensor')
  const lamp = { ...rgb, id: 'lamp', model: 'lamp', y: 24, z: 12, tint: 'green' as const }
  const dark = { ...fixture, ambient: 0, parts: [rgb, lamp] }
  const guide = paths(dark)
  const [r, g, b] = guide.colorChannels(rgb, { lamp: power })
  assert.equal(r + b, 0)
  assert.ok(g > 0.5)
  assert.deepEqual(guide.colorChannels(rgb, {}), [0, 0, 0])
  const cover = { ...rgb, id: 'cover', model: 'battery', y: 10 }
  assert.deepEqual(paths({ ...fixture, parts: [rgb, cover] }).colorChannels(rgb, {}), [0, 0, 0])
  assert.equal(stepInstruments(dark, { lamp: power }, 0.05).color_sensor.green, 0)
})

test('rangefinder uses forward path, return and actual target position', () => {
  const finder = part('rangefinder'),
    target = part('target')
  const probe = (p = finder, z = target.z) =>
    paths({ ...fixture, parts: [p, { ...target, z }] }).rangefinder(p)
  assert.equal(paths(fixture).rangefinder(finder), probe())
  assert.equal(
    paths({ ...fixture, parts: fixture.parts.filter((p) => p !== target) }).rangefinder(finder),
    Infinity,
  )
  const glass = {
    ...target,
    id: 'glass',
    z: 162,
    reflectivity: 0,
    opacity: 0,
    roughness: 0,
    refractiveIndex: 1,
  }
  assert.ok(
    Math.abs(paths({ ...fixture, parts: [finder, glass, target] }).rangefinder(finder) - probe()) < 0.001,
  )
  assert.ok(probe() > 60 && probe() < 66)
  assert.ok(probe(finder, 174) < probe() - 22)
  assert.equal(probe({ ...finder, turn: 1 }), Infinity)
  assert.equal(probe(finder, 276), Infinity)
  assert.equal(
    paths({ ...fixture, parts: [finder, { ...target, reflectivity: 0 }] }).rangefinder(finder),
    Infinity,
  )
})

test('wind rotor responds to axial flow, coasts without power and stops sensing underwater', () => {
  const fan = part('anemometer')
  const board = { ...fixture, parts: [fan] }
  const state = stepInstruments(board, { anemometer: power }, 0.05)
  const coast = stepInstruments(
    { ...board, wind: [0, 0, 0], runtime: { ...reconcile(board), instruments: state } },
    {},
    0.05,
  ).anemometer
  assert.ok(coast.speed > 0 && coast.speed < state.anemometer.speed)
  assert.ok(coast.angle > state.anemometer.angle)
  assert.equal(coast.output, 0)
  assert.ok(
    stepInstruments({ ...board, parts: [{ ...fan, turn: 1 }] }, { anemometer: power }, 0.05).anemometer
      .speed < 1e-6,
  )
  assert.equal(
    stepInstruments({ ...board, waterLevel: 18 }, { anemometer: power }, 0.05).anemometer.active,
    0,
  )
  assert.ok(airDensityRatio({ ...board, temperature: 70 }) < airDensityRatio(board))
  assert.ok(airDensityRatio({ ...board, pressure: 120 }) > airDensityRatio(board))
})

test('a rotating wind sensor reuses rays outside its swept volume', () => {
  const sensor = part('anemometer')
  const lamp = { ...sensor, id: 'lamp', model: 'lamp', x: 300 }
  const board = { ...fixture, parts: [sensor, lamp], cols: 30 }
  function turn(angle: number) {
    return paths({ ...board, runtime: { ...reconcile(board), instruments: { anemometer: { angle } } } })
  }
  const first = turn(1)
  const ray = first.segments(lamp)
  const second = turn(2)
  assert.notEqual(first, second)
  assert.ok(ray.length)
  assert.equal(ray, second.segments(lamp))
})

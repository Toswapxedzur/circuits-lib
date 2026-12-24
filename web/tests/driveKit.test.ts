import assert from 'node:assert/strict'
import test from 'node:test'
import { settleMounts } from '../src/mounts'
import { validate } from '../src/worlds'
import { motionExample } from './motionExample'
import { Vector3 } from 'three'
import { interfaces } from '../src/interfaces'
import { clutchOutput, seatKitPhases, sliderTravel } from '../src/driveKit'
import { inertia, motorEmf, motorResistance, stepRotors } from '../src/mechanics'
import { stopAtContacts } from '../src/shaftContacts'
import { solveBelts } from '../src/constraints'
import { poseOf, reconcile } from '../src/worldModel'
import type { Board, Part, Readings } from '../src/types'

const part = (name: string, extra: Partial<Part> = {}): Part => ({
  id: name,
  model: 'motion_' + name,
  x: 0,
  y: 0,
  z: 0,
  turn: 0,
  ...extra,
})
const mount = (name: string, host: string, port: string, id = name) =>
  part(name, { id, mount: { host, port } })
function board(...parts: Part[]): Board {
  const b: Board = { title: 'Drive test', mode: '3d', cols: 16, rows: 16, parts }
  b.runtime = reconcile(b)
  return b
}
function step(b: Board, readings: Readings = {}, torque: Record<string, number> = {}) {
  const r = stepRotors(b, readings, 1 / 60, torque)
  solveBelts(interfaces(b.parts), r, 1 / 60, b)
  b.runtime!.rotors = r
  return r
}
const near = (x: number, y: number, tol = 1e-7) => assert.ok(Math.abs(x - y) < tol, x + ' differs from ' + y)

test('only powered kit shafts generate back EMF; an engaged gear pair starts out of phase', () => {
  const gear = part('gear'),
    other = part('gear', { id: 'second', x: 72 }),
    motor = part('16', { z: -48 })
  gear.joint = 'shaft'
  gear.driver = motor.id
  const b = board(motor, gear, other)
  seatKitPhases(interfaces(b.parts), b.runtime!.rotors)
  near(Math.abs(b.runtime!.rotors.second.angle + b.runtime!.rotors.gear.angle), Math.PI / 24)
  assert.equal(motorResistance(b, motor), 25)
  assert.equal(motorResistance(b, gear), undefined)
  const r = step(b, { '16': { voltage: 5, current: 0.1 } })
  assert.ok(r.gear.speed > 0)
  near(r.second.speed, -r.gear.speed)
  assert.ok(motorEmf(b, motor)! > 0)
  const idle = board(gear, part('gear', { id: 'apart', x: 73 }))
  assert.equal(step(idle, {}, { gear: 0.1 }).apart.speed, 0)
})

test('coaxial encoder, flywheel and brake load an inserted shaft; open clutch isolates the output', () => {
  const axle = part('axle'),
    encoder = part('32', { y: -5, z: 12 }),
    flywheel = part('shaft1', { y: -4, z: -21 }),
    brake = part('shaft2')
  const b = board(axle, encoder, flywheel, brake)
  const r = step(b, {}, { axle: 0.05 })
  assert.ok(r.axle.speed > 0)
  near(r.axle.speed, r['32'].speed)
  near(r.axle.speed, r.shaft1.speed)
  assert.ok(inertia(flywheel) > inertia(axle))
  b.runtime!.instruments = { shaft2: { pose: 1 } }
  near(step(b).axle.speed, 0)
  const clutch = part('5')
  const c = board(clutch, mount('axle', '5', 'driveB', 'input'), mount('axle', '5', 'drive', 'output'))
  const open = step(c, {}, { input: 0.001 })
  assert.ok(open.input.speed > 0)
  near(open.output.speed, 0)
  c.runtime!.instruments = { '5': { pose: 1 } }
  const engaged = step(c)
  near(engaged.input.speed, engaged.output.speed)
  assert.ok(engaged.output.speed > 0)
  near(engaged.output.angle, clutchOutput(c, clutch))
})

test('a fitted belt transfers torque but does not rigidly lock two pulleys', () => {
  const first = part('pulley'),
    second = part('pulley', { id: 'second', x: 60 })
  const b = board(first, second, mount('belt', 'pulley', 'belt'))
  assert.equal(interfaces(b.parts).belts.length, 1)
  const r = step(b, {}, { pulley: 0.4 })
  assert.ok(r.second.speed > 0 && r.second.speed < r.pulley.speed)
})

test('worm reduction, rack stops, servo shaft coupling and wind vane use their local frames', () => {
  const worm = part('2', { turn: 1, x: -24, y: -44, z: 11 })
  const b = board(worm, part('gear'))
  const r = step(b, {}, { '2': 0.05 })
  assert.ok(r['2'].speed > 0)
  near(Math.abs(r.gear.speed), r['2'].speed / 24)
  const rack = board(part('gear', { y: 36, z: -11 }), part('3'))
  for (let i = 0; i < 45; i++) step(rack, {}, { gear: 1 })
  near(rack.runtime!.rotors['3'].angle, 18)
  near(rack.runtime!.rotors.gear.speed, 0)
  const servo = part('servo', { model: 'servo_compact' })
  const c = board(servo, mount('axle', 'servo', 'drive'))
  c.runtime!.instruments = { servo: { target: Math.PI, power: 1 } }
  for (let i = 0; i < 30; i++) step(c)
  near(c.runtime!.rotors.axle.angle, Math.PI / 2)
  const vane = board(part('78'))
  vane.wind = [0, 0, -12]
  assert.ok(step(vane)['78'].speed > 0)
})

test('a retained connecting rod keeps both eyes on the crank and slider during rotation', () => {
  const rod = mount('rod', 'crank', 'crank')
  const b = board(part('bearing'), mount('crank', 'bearing', 'arm'), part('slide', { x: 36, z: 12 }), rod)
  for (let i = 0; i < 40; i++) {
    const { slide, crank } = step(b, {}, { crank: 0.001 })
    near(slide.angle, sliderTravel(crank.angle))
    const pose = poseOf(b, rod)
    const left = new Vector3(0, 20, 0).applyMatrix4(pose)
    const right = new Vector3(36, 20, 0).applyMatrix4(pose)
    near(left.x, 8 * Math.cos(crank.angle))
    near(left.y, 16 + 8 * Math.sin(crank.angle))
    near(right.x, 36 + slide.angle)
    near(right.y, 16)
  }
})

test('automatic gearing requires a common moving frame or two fixed supports', () => {
  const panel = (id: string, x: number, loose: boolean) =>
    part('board', {
      model: 'baseboard',
      id,
      x,
      loose,
      panel: { cols: 4, rows: 4, finish: 'clear', faces: 1, fixed: !loose },
    })
  const gears = (a: string, b: string, x: number) => [
    part('gear', { boardId: a }),
    part('gear', { id: 'other', boardId: b, x }),
  ]
  for (const loose of [true, false]) {
    const b = board(panel('left', 0, loose), panel('right', 72, loose), ...gears('left', 'right', 72))
    if (loose) b.runtime!.bodies.right.position[0] += 200
    const r = step(b, {}, { gear: 0.05 })
    assert.ok(r.gear.speed > 0)
    near(r.other.speed, loose ? 0 : -r.gear.speed)
  }
  const supported = board(panel('car', 0, true), ...gears('car', 'car', 72))
  const r = step(supported, {}, { gear: 0.05 })
  near(r.other.speed, -r.gear.speed)
})

test('a reverse-mounted slide starts aligned and travels toward the rod', () => {
  const rod = mount('rod', 'crank', 'crank')
  const b = board(
    part('bearing'),
    mount('crank', 'bearing', 'arm'),
    part('slide', { x: 36, z: 24, turn: 2 }),
    rod,
  )
  near(b.runtime!.rotors.slide.angle, -8)
  const { slide, crank } = step(b, {}, { crank: 0.003 })
  near(slide.angle, -sliderTravel(crank.angle))
  assert.ok(slide.speed > 0)
})

test('an obstruction in the slider path stalls the entire crank linkage', () => {
  const wall = Array.from({ length: 5 }, (_, i) =>
    part('wire', { model: 'wire_1', id: 'wall' + i, x: 48, z: 24, y: 5 * i }),
  )
  const b = board(
    part('bearing'),
    mount('crank', 'bearing', 'arm'),
    part('slide', { x: 36, z: 12 }),
    mount('rod', 'crank', 'crank'),
    part('16', { joint: 'shaft', driver: 'crank', x: 72, z: 48 }),
    ...wall,
  )
  const rig = interfaces(b.parts)
  const readings = { '16': { current: -0.1, voltage: -5 } }
  const r = b.runtime!.rotors
  r.crank.angle = Math.PI / 2
  r.slide.angle = sliderTravel(Math.PI / 2)
  r.crank.speed = -9
  r.slide.speed = 72
  for (let i = 0; i < 30; i++) {
    const next = stepRotors(b, readings, 1 / 60, {})
    solveBelts(rig, next, 1 / 60, b)
    stopAtContacts(b, rig, next, 1 / 60, readings, {})
    near(next.slide.angle, sliderTravel(next.crank.angle))
    b.runtime!.rotors = next
  }
  const { crank, slide } = b.runtime!.rotors
  assert.ok(crank.angle > 0 && crank.angle < Math.PI / 2)
  near(crank.speed, 0)
  near(slide.speed, 0)
})

test('the encoder fits a raised bearing and the powered gear example through ordinary wire layers', () => {
  const stack = (x: number, z: number, count: number) =>
    Array.from({ length: count }, (_, level) =>
      part('post', { model: 'wire_1', x, z, y: 5 * level, id: 'wire_' + x + '_' + z + '_' + level }),
    )
  const bearing = settleMounts(
    board(
      part('32', { x: 96, z: 90 }),
      ...stack(84, 108, 1),
      ...stack(108, 108, 1),
      part('bearing', { x: 96, z: 108, y: 5 }),
      mount('axle', 'bearing', 'drive'),
    ),
  )
  delete bearing.runtime
  validate(bearing)
  assert.ok(interfaces(bearing.parts).members.has('32'))
  assert.equal(interfaces(bearing.parts).members.get('axle'), interfaces(bearing.parts).members.get('32'))
  const example = motionExample()
  const b = settleMounts({
    ...example,
    parts: [
      ...example.parts,
      ...[36, 60].flatMap((x) => [36, 48].flatMap((z) => stack(x, z, 5))),
      part('32', { x: 48, z: 42, y: 25 }),
      mount('axle', 'follower', 'drive'),
    ],
  })
  validate(b)
  const rig = interfaces(b.parts)
  const readings = { motor: { current: 0.1, voltage: 5 } }
  b.runtime = reconcile(b)
  for (let i = 0; i < 30; i++) {
    const next = stepRotors(b, readings, 1 / 60, {})
    stopAtContacts(b, rig, next, 1 / 60, readings, {})
    b.runtime.rotors = next
  }
  assert.ok(b.runtime.rotors.follower.speed > 0)
  near(b.runtime.rotors.follower.speed, b.runtime.rotors['32'].speed)
  near(b.runtime.rotors.follower.angle, b.runtime.rotors['32'].angle)
})

import test from 'node:test'
import assert from 'node:assert/strict'
import { devices } from '../src/board'
import { expanded, pinLabels, stepInstruments } from '../src/expansion'
import kit from '../src/motionKit.json'
import { compile, createSolver } from '../src/sim/spice'
import type { Board, Device, Part, Readings } from '../src/types'

const part = (model: string, extra: Partial<Part> = {}): Part => ({
  id: model,
  model,
  x: 48,
  y: 0,
  z: 36,
  turn: 0,
  ...extra,
})
const board = (...parts: Part[]): Board => ({
  title: 'Kit',
  mode: '3d',
  cols: 12,
  rows: 12,
  parts,
  runtime: { rotors: {}, bodies: {}, reeds: {} },
})
const sample = (voltage: number, current = 0) => ({ voltage, current })
function tick(b: Board, r: Readings) {
  return (b.runtime!.instruments = stepInstruments(b, r, 0.05))
}

test('every powered kit part has the design pinout and at most eight solver branches', () => {
  let count = 0
  for (const [model, entry] of Object.entries(kit)) {
    if (!entry.contacts.length) continue
    count++
    const p = part(model)
    const b = board(p)
    assert.deepEqual(
      pinLabels(model),
      entry.contacts.map((x) => x.signal),
    )
    tick(b, { [model]: sample(5, 0.1) })
    const list = devices(b)
    assert.equal(list[0].id, model)
    assert.ok(list.length <= 8)
    for (const d of list) {
      assert.equal(d.xz.length, 4, model)
      assert.ok(d.xz.every(Number.isFinite), model)
      assert.ok(d.params.every(Number.isFinite), model)
    }
    compile(list).netlist({})
  }
  assert.equal(count, 17)
})

test('program drives two independent motors with opposite polarities and clocks the IMU over actual pins', async () => {
  const controller = part('motion_73', { out1: 0.7, out2: -0.8 })
  const driver = part('motion_31')
  const second = part('motion_31', { id: 'second' })
  const imu = part('motion_35')
  const left = part('motion_16', { id: 'left' })
  const right = part('motion_48', { id: 'right' })
  const b = board(controller, driver, second, imu, left, right)
  const xz = (...pins: number[]) => pins.flatMap((x) => [12 * x, 0])
  const solver = await createSolver()
  const battery: Device = { kind: 'BATTERY', xz: xz(1, 0), params: [5, 0.01], id: 'supply' }
  let r: Readings = {}
  async function solve(clockPin = 6) {
    solver.configure([
      battery,
      ...expanded(b, controller, xz(1, 2, 3, 4, 0, 5, 6, 7, 8))!,
      ...expanded(b, driver, xz(1, 5, 0, 9, 10))!,
      ...expanded(b, second, xz(1, 8, 0, 11, 12))!,
      ...expanded(b, imu, xz(1, 0, clockPin, 7))!,
      ...expanded(b, left, xz(9, 10))!,
      ...expanded(b, right, xz(11, 12))!,
    ])
    r = await solver.solve({})
    return tick(b, r)
  }
  for (let i = 0; i < 15; i++) await solve()
  assert.ok(r.left.voltage > 3 && r.left.voltage < 3.5)
  assert.ok(r.right.voltage < -3.5 && r.right.voltage > -4)
  assert.ok(Math.abs(r.supply.current) > 0.25)
  const state = b.runtime!.instruments![controller.id]
  assert.ok(Math.abs(state.ay - 30) < 0.3, JSON.stringify(state))
  for (const key of ['ax', 'az', 'wx', 'wy', 'wz']) assert.ok(Math.abs(state[key]) < 0.3, key)
  const stalled = r.left.current
  b.runtime!.rotors.left = { angle: 0, speed: 3, torque: 0 }
  await solve()
  assert.ok(stalled > r.left.current && r.left.current > 0)
  b.runtime!.rotors.left.speed = 0
  controller.out1 = 0
  controller.out2 = 0
  for (let i = 0; i < 3; i++) await solve()
  assert.ok(Math.abs(r.supply.current) < 0.03)
  assert.ok(Math.abs(r.left.voltage) < 0.01 && Math.abs(r.right.voltage) < 0.01)
  // A floating clock lead clears stale channels. Reconnect in the middle
  // of a frame and let the sensor synchronize on the extra low interval.
  for (let i = 0; i < 16; i++) await solve(15)
  assert.equal(b.runtime!.instruments![controller.id].ay, undefined)
  for (let i = 0; i < 18; i++) await solve()
  assert.ok(Math.abs(b.runtime!.instruments![controller.id].ay - 30) < 0.3)
})

test('controller gates output on power, stops on IN3 and corrects course away from bumps or toward dark lines', () => {
  const p = part('motion_73', { program: 'inputs' })
  const b = board(p)
  function drive(left: number, center: number, right: number, power = 5) {
    const { out1, out2 } = tick(b, {
      [p.id]: sample(power),
      [p.id + '~in1']: sample(left),
      [p.id + '~in2']: sample(center),
      [p.id + '~in3']: sample(right),
    })[p.id]
    return [out1, out2]
  }
  assert.deepEqual(drive(2, -4, 0), [0.4, -0.8])
  assert.deepEqual(drive(2, -4, 3), [0, 0])
  assert.deepEqual(drive(2, -4, 0, 0), [0, 0])
  p.program = 'line'
  const [a, b1] = drive(0, 4, 4)
  assert.ok(a < b1)
  assert.deepEqual(drive(4, 4, 4), [0, 0])
  p.program = 'avoid'
  assert.deepEqual(drive(5, 0, 0), [0.65, 0.65])
  assert.deepEqual(drive(5, 5, 5), [-0.6, -0.6])
  assert.ok(drive(0.5, 0, 0)[1] < 0)
})

test('coils pull in with either polarity, actuator holds its travel and reverses', () => {
  for (const m of ['motion_5', 'motion_27', 'motion_shaft2']) {
    const b = board(part(m))
    for (const v of [3, -3]) {
      assert.equal(tick(b, { [m]: sample(v, v / 50) })[m].pose, 1)
      assert.equal(tick(b, { [m]: sample(v / 3, v / 150) })[m].pose, 1)
      assert.equal(tick(b, {})[m].pose, 0)
    }
  }
  const p = part('motion_39'),
    b = board(p)
  assert.equal(tick(b, { [p.id]: sample(-5) })[p.id].pose, 0.05)
  assert.equal(tick(b, {})[p.id].pose, 0.05)
  assert.equal(tick(b, { [p.id]: sample(5) })[p.id].pose, 0)
})

test('encoder reads quadrature in both directions and vane wraps negative angles', () => {
  const encoder = part('motion_32'),
    vane = part('motion_78')
  const b = board(encoder, vane)
  b.runtime!.rotors[vane.id] = { angle: -Math.PI / 2, speed: 0, torque: 0 }
  const phases = [0, 1, 2, 3, 4, -1].map((n) => {
    b.runtime!.rotors[encoder.id] = { angle: ((n + 0.1) * Math.PI) / 16, speed: 0, torque: 0 }
    const r = tick(b, { [encoder.id]: sample(3), [vane.id]: sample(3) })
    assert.equal(r[vane.id].heading, 270)
    const { a, b: bit } = r[encoder.id]
    return [a, bit]
  })
  assert.deepEqual(phases, [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
    [0, 0],
    [0, 1],
  ])
})

test('probes follow visible geometry and the bumper also closes manually', () => {
  const plate = part('motion_77')
  const payload = part('wire_1', { x: 56.5, z: 32, y: 15, mass: 2 })
  const b = board(plate, payload)
  const power = { [plate.id]: sample(5) }
  assert.equal(tick(b, power)[plate.id].load, 60)
  payload.y = 18
  assert.equal(tick(b, power)[plate.id].load, 0)
  const gauge = part('motion_79', { control: 0.4 })
  assert.equal(tick(board(gauge), { [gauge.id]: sample(5) })[gauge.id].rain, 40)
  const roof = part('wire_2', { y: 22, z: 32 })
  assert.equal(tick(board(gauge, roof), { [gauge.id]: sample(5) })[gauge.id].rain, 0)
  const sensor = part('motion_33')
  const line = part('wire_1', { y: 12, z: 32, color: '#000000' })
  const scan = tick(board(sensor, line, roof), { [sensor.id]: sample(3) })[sensor.id]
  assert.ok(scan.left > 0.65 && scan.right > 0.65 && scan.center === 0, JSON.stringify(scan))
  const bumper = part('motion_34')
  const wall = part('wire_1', { y: 4, z: 36 + 13 + 4.5 })
  const vehicle = board(bumper, wall)
  tick(vehicle, {})
  assert.equal(devices(vehicle)[0].kind, 'CONDUCTOR')
  wall.z += 1
  tick(vehicle, {})
  assert.equal(devices(vehicle)[0].kind, 'NONE')
  bumper.control = 1
  assert.equal(devices(vehicle)[0].kind, 'CONDUCTOR')
})

test('Hall probe reads opposite signed voltage for opposite magnetic poles', () => {
  const sensor = part('motion_36')
  const magnet = part('magnet', { turn: 1, z: 15 })
  const b = board(sensor, magnet)
  const voltage = (polarity: number) => {
    magnet.magnetic = polarity
    tick(b, { [sensor.id]: sample(3) })
    const branch = devices(b).find((d) => d.id === sensor.id + '~output')!
    assert.equal(branch.kind, 'BATTERY')
    return branch.params[0]
  }
  assert.ok(voltage(1) * voltage(-1) < 0)
})

test('inertial sensor distinguishes free fall from an upright supported case', () => {
  const p = part('motion_35', { loose: true })
  const b = board(p)
  const r = { [p.id]: sample(5) }
  b.runtime!.bodies[p.id] = {
    position: [48, 24, 36],
    rotation: [0, 0, 0, 1],
    angular: [0, 0, 0],
    velocity: [0, 0, 0],
  }
  assert.equal(tick(b, r)[p.id].ay, 30)
  b.runtime!.bodies[p.id].velocity[1] = -1.5
  assert.equal(tick(b, r)[p.id].ay, 0)
  b.runtime!.bodies[p.id].angular[2] = -2
  assert.equal(tick(b, r)[p.id].wz, -2)
})

test('axle counter measures signed passages once per axle and clears on power loss', () => {
  const counter = part('motion_28', { x: 0, z: 0 })
  const panel = part('baseboard', {
    id: 'car',
    x: 0,
    z: 0,
    loose: true,
    panel: { fixed: false, faces: 1, cols: 4, rows: 3, finish: 'clear' },
  })
  const wheels = [1, -1].map((sign, i) =>
    part('motion_rail', { id: 'wheel' + i, boardId: 'car', x: 18, z: 12 + sign * 19.5, y: -36, turn: i * 2 }),
  )
  const b = board(counter, panel, ...wheels)
  b.noBase = true
  b.runtime!.bodies.car = {
    position: [-12, 82, 0],
    angular: [0, 0, 0],
    velocity: [12, 0, 0],
    rotation: [0, 0, 0, 1],
  }
  const read = () => tick(b, { [counter.id]: sample(5) })[counter.id]
  assert.equal(read().count, 1)
  assert.ok(devices(b).find((d) => d.id === counter.id + '~output')!.params[0] > 0)
  assert.equal(read().pulse, 0)
  b.runtime!.bodies.car.velocity[0] = 0
  assert.equal(read().count, 1)
  b.runtime!.bodies.car.velocity[0] = 12
  assert.equal(read().count, 1)
  b.runtime!.bodies.car.position[0] += 7
  assert.equal(read().pulse, 0)
  b.runtime!.bodies.car.position[0] -= 7
  b.runtime!.bodies.car.velocity[0] = -12
  assert.equal(read().count, 0)
  assert.ok(devices(b).find((d) => d.id === counter.id + '~output')!.params[0] < 0)
  assert.equal(tick(b, {})[counter.id].count, 0)
})

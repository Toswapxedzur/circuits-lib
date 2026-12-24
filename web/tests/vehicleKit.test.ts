import assert from 'node:assert/strict'
import test from 'node:test'
import { Matrix4, Vector3 } from 'three'
import {
  axleOver,
  axlePulse,
  constrainVehicles,
  coupleVehicles,
  interlockDecks,
  lockPoints,
} from '../src/vehicleKit'
import { createEntityWorld, loadJolt } from '../src/render/physics'
import type { Board, Part, PhysicalState, Wrench } from '../src/types'
import { PhysicalWorld } from '../src/sim/physicalWorld'
import { colliders } from '../src/geometry/colliders'
import { poseOf, reconcile } from '../src/worldModel'
import { interfaces } from '../src/interfaces'
import { defaultPanel } from '../src/panels'

const dt = 1 / 60
const panel: Part = {
  id: 'car',
  model: 'baseboard',
  loose: true,
  turn: 0,
  x: 0,
  y: 0,
  z: 0,
  panel: { ...defaultPanel, fixed: false },
}
const part = (id: string): Part => ({ id, model: 'motion_' + id, turn: 0, x: 0, y: 0, z: 0 })
const rotor = (speed: number) => ({ angle: 0, torque: 0, speed })
function vehicle(track?: Part, offset = 0, height = 26, spacing = 39) {
  const rail = !!track
  const wheels = [1, -1].map((sign, i) => ({
    ...part(rail ? 'rail' : 'road'),
    id: 'w' + i,
    boardId: 'car',
    x: 18,
    y: -36,
    z: 12 + (sign * spacing) / 2,
    turn: i * 2,
    inertia: 0.1,
  }))
  const runtime: PhysicalState = {
    reeds: {},
    rotors: { w0: rotor(0), w1: rotor(0) },
    bodies: {
      car: {
        position: [-18, height + 16, offset - 12],
        angular: [0, 0, 0],
        velocity: [0, 0, 0],
        rotation: [0, 0, 0, 1],
      },
    },
  }
  const board: Board = {
    title: 'Car',
    mode: '3d',
    noBase: true,
    cols: 8,
    rows: 8,
    parts: [panel, ...wheels, ...(track ? [track] : [])],
    runtime,
  }
  return { board, runtime, run: () => constrainVehicles(board, interfaces(board.parts), dt, runtime) }
}
const near = (a: number, b: number, eps = 1e-4) => assert.ok(Math.abs(a - b) < eps, a + ' expected near ' + b)
test('wheelsets guide in both directions and release outside the rail gauge or track extent', () => {
  const { runtime, run } = vehicle(part('railway0'), 2)
  runtime.bodies.car.velocity = [-10, 0, 4]
  run()
  near(runtime.bodies.car.position[2], -12)
  near(runtime.bodies.car.velocity[2], 0)
  assert.ok(runtime.bodies.car.velocity[0] < -9)
  for (const [spacing, x] of [
    [41, 0],
    [39, 46],
  ]) {
    const { runtime, run } = vehicle(part('railway0'), 2, 26, spacing)
    runtime.bodies.car.position[0] += x
    run()
    near(runtime.bodies.car.position[2], -10)
  }
})
test('axle detector uses travel direction and requires a matching wheelset', () => {
  const counter = { ...part('28'), x: -6, z: -12 }
  const { runtime, board } = vehicle(counter, 0, 66)
  for (const speed of [0, 12, -12]) {
    runtime.bodies.car.velocity[0] = speed
    assert.equal(axlePulse(board, counter), Math.sign(speed))
    assert.ok(axleOver(board, counter))
  }
  assert.equal(axlePulse(vehicle(counter, 5, 66).board, counter), 0)
})
test('turnout locks the previous route until the train leaves', () => {
  const track = { ...part('42'), control: 1 }
  const { runtime, board } = vehicle(track)
  board.parts.push({ ...part('27'), mount: { host: track.id, port: 'points' } })
  const locked = lockPoints(board, { ...runtime, instruments: { '27': { pose: 0 } } })
  assert.equal(locked.instruments!['42'].pose, 1)
  assert.equal(locked.instruments!['27'].pose, 1)
  board.parts.pop()
  runtime.instruments = { '42': { pose: 0 } }
  assert.equal(lockPoints(board, runtime).instruments!['42'].pose, 0)
  runtime.bodies.car.position[0] -= 45
  assert.equal(lockPoints(board, runtime).instruments!['42'].pose, 1)
})
test('road traction uses signed hub motion, back-drives both shafts and cannot accelerate in air', () => {
  const moving = (height: number, left: number, right: number) => {
    const { run, runtime } = vehicle(undefined, 0, height)
    runtime.rotors.w0.speed = left
    runtime.rotors.w1.speed = right
    run()
    return runtime
  }
  const forward = moving(10, 4, -4)
  assert.ok(forward.bodies.car.velocity[0] < 0)
  assert.ok(forward.rotors.w0.speed < 4 && forward.rotors.w1.speed > -4)
  near(forward.bodies.car.angular[1], 0, 0.001)
  const pivot = moving(10, 4, 4).bodies.car
  near(pivot.velocity[0], 0, 0.001)
  assert.ok(Math.abs(pivot.angular[1]) > 0.001)
  near(moving(14, 4, -4).bodies.car.velocity[0], 0)
})
test('couplers apply a balanced force only between facing poles in reach', () => {
  const a = part('22'),
    b = { ...a, id: 'b', turn: 2, x: 49 }
  const forces: Record<string, Wrench> = {}
  const board = { ...vehicle().board, parts: [a, b] }
  coupleVehicles(board, forces)
  assert.ok(forces.b.force[0] < 0)
  near(forces.b.force[0], -forces[a.id].force[0])
  const far: Record<string, Wrench> = {}
  coupleVehicles({ ...board, parts: [a, { ...b, x: 60 }] }, far)
  assert.deepEqual(far, {})
})
test('the rail turntable stops a moving train before turning and holds it between exits', () => {
  const { board, runtime } = vehicle(part('48'), 0, 66)
  runtime.rotors['48'] = rotor(0)
  runtime.bodies.car.velocity[0] = 4
  const next = { '48': rotor(1) }
  interlockDecks(board, next, dt)
  near(next['48'].angle, 0)
  runtime.bodies.car.velocity[0] = 0
  next['48'].speed = 1
  interlockDecks(board, next, dt)
  assert.ok(next['48'].angle > 0)
})
test('Jolt tire contact uses smooth rolling radius and preserves tangential speed', async () => {
  const world = createEntityWorld(await loadJolt())
  try {
    world.mount('$head_motion_road', new Matrix4().makeTranslation(0, -20, 0), false)
    const body = world.addBox(
      new Vector3(1, 1, 1),
      new Matrix4().makeTranslation(0, 13.05, 0),
      1,
      new Vector3(0, 0, 2),
    )
    for (let i = 0; i < 24; i++) world.step(dt)
    near(body.GetPosition().GetY(), 13, 0.08)
    assert.ok(body.GetLinearVelocity().GetZ() > 1.8)
  } finally {
    world.dispose()
  }
})

test('a mounted bogie rolls on the supported rail and back-drives both journal pairs', async () => {
  const car: Part = { ...panel, x: -12, z: 0, y: 106, panel: { ...defaultPanel, faces: 2, fixed: false } }
  const mount = (key: string, host: string, port: string, id = key): Part => ({
    ...part(key),
    id,
    mount: { host, port },
  })
  const foot: Part = { ...part('frame1'), boardId: 'car', under: true, z: 12 }
  const parts = [car, foot, mount('frame0', foot.id, 'post0'), mount('21', 'frame0', 'cap0')]
  for (let i = 0; i < 4; i++) {
    parts.push(mount('hub', '21', 'hub' + i, 'h' + i), mount('rail', 'h' + i, 'wheel', 'w' + i))
  }
  parts.push({ ...part('railway1'), z: 12 }, mount('railway0', 'railway1', 'track'))
  const board: Board = { title: 'Car', mode: '3d', noBase: true, cols: 8, rows: 8, parts }
  const world = new PhysicalWorld()
  try {
    let runtime = reconcile(board)
    runtime.bodies.car.velocity = [8, 0, 0]
    for (let i = 0; i < 4; i++) runtime = await world.advance(board, runtime, {})
    const body = runtime.bodies.car
    near(body.position[1], 106, 0.03)
    near(body.position[2], 0, 0.03)
    assert.ok(body.velocity[0] > 6)
    for (const id of ['w0', 'w1', 'w2', 'w3']) {
      const r = runtime.rotors[id]
      assert.ok(Math.abs(r.angle) > 0.02)
      near(Math.abs(r.speed) * 12, body.velocity[0], 0.4)
    }
  } finally {
    world.dispose()
  }
})
test('crossings preserve heading, curves guide the axle and inclines preserve slope velocity', () => {
  const crossing = vehicle({ ...part('43'), turn: 1 }, 1)
  crossing.runtime.bodies.car.velocity = [3, 0, 1]
  crossing.run()
  near(crossing.runtime.bodies.car.position[2], -12)
  const bend = (84 / (Math.PI / 4)) * (Math.cos(Math.PI / 8) - 1)
  const curve = vehicle(part('41'), bend + 1)
  curve.run()
  near(curve.runtime.bodies.car.position[2], bend - 12)
  const s = 24 / 108,
    c = Math.sqrt(1 - s * s)
  const grade = vehicle(part('44'), 0, 17 + 22 / c)
  grade.runtime.bodies.car.velocity = [6, 0, 0]
  grade.run()
  const [vx, vy] = grade.runtime.bodies.car.velocity
  near(vy / vx, s / c)
})

test('board-mounted counter and turntable line up with track supported at rail height 54', () => {
  const deck = { ...part('48'), x: 204, z: 96 }
  const stand = { ...part('railway1'), x: 48, z: 96 }
  const rail = { ...part('railway0'), mount: { host: stand.id, port: 'track' } }
  const counter = { ...part('28'), x: 96, z: 84 }
  // Check the baked 3D rails themselves as well as the analytic path.
  const layout: Board = { mode: '3d', cols: 32, rows: 20, title: 'Seam', parts: [rail, stand, counter, deck] }
  for (const [track, start, end] of [
    [rail, 12, 84],
    [counter, 84, 120],
    [deck, 120, 288],
  ] as const) {
    const frame = poseOf(layout, track)
    for (const z of [96 - 19.5, 96 + 19.5]) {
      const heads = colliders(track.model).filter((piece) => {
        const center = piece.center.clone().applyMatrix4(frame)
        return center.y + piece.half.y === 54 && center.z === z && piece.half.z === 1.5
      })
      const spans = heads.map(({ center, half }) => [
        center.x + frame.elements[12] - half.x,
        center.x + frame.elements[12] + half.x,
      ])
      near(Math.min(...spans.map((s) => s[0])), start)
      near(Math.max(...spans.map((s) => s[1])), end)
    }
  }
  // A 72 px straight, then a 36 px sensor, then a 168 px rotating deck.
  for (const x of [83, 84, 85, 102, 119, 120, 121]) {
    const { board, runtime, run } = vehicle(rail, 97, 66)
    board.parts.push(stand, counter, deck)
    runtime.rotors[deck.id] = rotor(0)
    runtime.bodies.car.position[0] += x
    runtime.bodies.car.velocity[0] = 4
    run()
    near(runtime.bodies.car.position[2], 84)
    assert.ok(runtime.bodies.car.velocity[0] > 0)
    assert.equal(axlePulse(board, counter), x === 102 ? 1 : 0)
  }
})

test('caster trails the chassis velocity and holds its steering while parked', () => {
  const caster = { ...part('29'), boardId: 'car', x: 12, z: 12 }
  const { runtime, board, run } = vehicle()
  board.parts = [panel, caster]
  runtime.bodies.car.position = [0, 21, 0]
  runtime.bodies.car.velocity = [0, 0, 45]
  runtime.rotors[caster.id] = rotor(0)
  const yaw = () => runtime.instruments![caster.id].swivel
  run()
  assert.ok(yaw() > 0 && yaw() < Math.PI / 2)
  for (let i = 0; i < 80; i++) run()
  near(yaw(), Math.PI / 2, 0.001)
  near(runtime.rotors[caster.id].speed, 5, 0.001)
  const parked = yaw()
  runtime.bodies.car.velocity = [0, 0, 0]
  run()
  near(yaw(), parked)
  runtime.bodies.car.velocity = [-45, 0, 0]
  for (let i = 0; i < 80; i++) run()
  near(yaw(), 0, 0.001)
})

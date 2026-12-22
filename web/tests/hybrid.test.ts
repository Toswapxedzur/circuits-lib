import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { Ray, Vector3 } from 'three'
import { devices, invalidPlacementIndex, snap } from '../src/board'
import { constrainBodies, reactToContacts, solveBelts } from '../src/constraints'
import { compileInterfaces, interfaces, type Port, type Profiles } from '../src/interfaces'
import { stepRotors } from '../src/mechanics'
import { connected, neighbors } from '../src/modules'
import { placeAlongRay } from '../src/placementRay'
import { BoardPhysics, loadBullet } from '../src/render/physics'
import { Live } from '../src/sim/live'
import { PhysicalWorld } from '../src/sim/physicalWorld'
import { createSolver } from '../src/sim/spice'
import type { Board, BodyState, Part } from '../src/types'
import { reconcile } from '../src/worldModel'
import { hybridFixture, impactFixture } from './hybridFixture'

const close = (x: number, y: number) => assert.ok(Math.abs(x - y) < 1e-7, `${x} vs ${y}`)
const spin = (speed = 0) => ({ angle: 0, speed, torque: 0 })
const fixture = (model: string, x = 0, z = 0): Part => ({
  id: model,
  model,
  x,
  y: 0,
  z,
  turn: 0,
  inertia: 0.001,
})
const body = (): BodyState => ({
  position: [4, 2, 1],
  velocity: [2, 4, 5],
  rotation: [0, 0, 0, 1],
  angular: [6, 5, 4],
})
const point = { at: [0, 0, 0], axis: [0, 1, 0] } as const
const port = (variant: Omit<Port, 'axis' | 'at'> & Record<string, unknown>) =>
  ({ ...point, ...variant }) as Port
const boardOf = (...parts: Part[]): Board => ({ ...hybridFixture(), parts })

test('keyed seat is reachable by ray and stud placement and keeps phase across edits', () => {
  const board = hybridFixture(),
    hub = board.parts.pop()!
  const ray = new Ray(new Vector3(48, 100, 48), new Vector3(0, -1, 0))
  for (const turn of [0, 1, 2, 3]) {
    const result = placeAlongRay(board, [hub], ray, turn)!
    assert.ok(result.valid)
    assert.equal(result.part.y, 12)
    assert.equal(snap(board, 'rotor', 48, 48, turn, 0).part.y, 12)
  }
  const mounted = hybridFixture()
  const state = reconcile(board)
  state.rotors.drive = { angle: 3, speed: 1, torque: 0 }
  const seated = reconcile(mounted, state, board)
  assert.deepEqual(seated.rotors.hub, state.rotors.drive)
  assert.equal(interfaces(mounted.parts).edges[0].kind, 'shaft')
  assert.deepEqual(
    neighbors(mounted, hub).map((p) => p.id),
    ['drive'],
  )
  assert.ok(connected(mounted, new Set(['drive'])).has('hub'))
  for (const change of [
    { loose: true },
    { y: 13 },
    { x: 49 },
    { axis: 'z' as const },
    { joint: 'hinge' as const },
  ]) {
    const lifted = boardOf(...board.parts, { ...hub, ...change })
    assert.equal(interfaces(lifted.parts).seats.size, 0)
    assert.ok(!connected(lifted, new Set(['drive'])).has('hub'))
    assert.equal(devices(lifted).find((d) => d.id === 'drive')!.kind, 'RESISTOR')
    if (!('joint' in change)) assert.ok(!reconcile(lifted, seated, mounted).rotors.hub)
  }
})

test('real powered rotor stops on the blade, raises current and can back out or restart', async () => {
  const sim = new Live(await createSolver())
  const clear = hybridFixture(),
    blocked = hybridFixture(true)
  const run = async (board: Board) => {
    assert.equal(invalidPlacementIndex(board), -1)
    sim.configure(board)
    for (let i = 0; i < 20; i++) await sim.solve({})
    return sim.solve({})
  }
  const running = await run(clear),
    held = await run(blocked)
  const state = held.runtime!
  assert.ok(running.runtime!.rotors.hub.speed > 6)
  assert.ok(state.rotors.hub.angle > 0.5 && state.rotors.hub.angle < 0.6)
  assert.equal(state.rotors.hub.speed, 0)
  assert.equal(state.rotors.drive.speed, 0)
  close(state.rotors.hub.torque, state.rotors.drive.torque)
  assert.ok(held.readings.drive.current > 3.8 * running.readings.drive.current)
  assert.deepEqual((await sim.physics()).runtime.rotors, state.rotors)
  const back = await new PhysicalWorld().advance(blocked, state, { drive: { current: -0.1, voltage: -5 } })
  assert.ok(back.rotors.hub.speed < 0)
  const braked = hybridFixture(true)
  braked.parts[1].load = 0.01
  const stopped = (await run(braked)).runtime!.rotors
  assert.equal(stopped.hub.speed, 0)
  close(stopped.hub.torque, stopped.drive.torque - 0.01)
  sim.configure(clear, state)
  const released = await sim.solve({})
  assert.ok(released.runtime!.rotors.drive.speed > 0)
  close(released.runtime!.rotors.drive.angle, released.runtime!.rotors.hub.angle)
})

test('Bullet collision imparts motion to a loose part and returns a reaction through the shaft', async () => {
  const bullet = await loadBullet(
    readFileSync(new URL('../node_modules/ammojs3/dist/ammo.wasm.wasm', import.meta.url)),
  )
  const scene = new BoardPhysics(bullet)
  try {
    const board = hybridFixture()
    board.gravity = 0
    board.parts.push({ id: 'loose', model: 'wire_1', x: 60, y: 3, z: 40, turn: 0, loose: true })
    const runtime = reconcile(board),
      impulses = new Map<Part, number>()
    for (let i = 0; i < 30; i++) {
      runtime.rotors.hub.angle = runtime.rotors.drive.angle = i * 0.03
      runtime.bodies = scene.advance({ ...board, runtime }, 1 / 60, {}, impulses)
    }
    assert.ok(runtime.bodies.loose.velocity[2] < -5)
    assert.ok(impulses.get(board.parts[4])! < 0)
    runtime.rotors.hub.speed = runtime.rotors.drive.speed = 1.8
    reactToContacts(interfaces(board.parts), runtime.rotors, impulses)
    assert.ok(runtime.rotors.drive.speed < 1.8)
    close(runtime.rotors.drive.speed, runtime.rotors.hub.speed)
  } finally {
    scene.dispose()
  }
})

// Test-only interface declarations use existing rigid bodies. None enter the catalog.
test('pitch, axial overlap and module determine mesh, speed and reflected load', () => {
  const a = fixture('wire_1'),
    b = fixture('wire_2', 15)
  const gear = (teeth: number, module = 1) => port({ kind: 'gear', teeth, module, width: 2 })
  const map: Profiles = new Map([
    [a.model, [gear(10)]],
    [b.model, [gear(20)]],
  ])
  const parts = [a, b],
    rig = compileInterfaces(parts, map)
  assert.equal(rig.edges.length, 1)
  const board = boardOf(...parts)
  const r = stepRotors(board, {}, 1 / 60, { wire_1: 0.01 }, rig)
  close(r.wire_2.speed, -0.5 * r.wire_1.speed)
  const brake = stepRotors(board, {}, 1 / 60, { wire_1: 0.01, wire_2: 0.02 }, rig)
  close(brake.wire_1.speed, 0)
  for (const change of [{ x: 15.2 }, { y: 2 }, { loose: true }])
    assert.equal(compileInterfaces([a, { ...b, ...change }], map).edges.length, 0)
  assert.equal(compileInterfaces(parts, new Map([...map, [b.model, [gear(20, 2)]]])).edges.length, 0)
  const c = fixture('wire_3', 10 / 3, Math.sqrt(100 - (10 / 3) ** 2))
  const triangle = [a, b, c]
  const loop = compileInterfaces(triangle, new Map([...map, [c.model, [gear(10)]]]))
  assert.equal(loop.edges.length, 3)
  assert.ok(loop.members.get(a.id)?.jammed)
  close(stepRotors(boardOf(...triangle), {}, 1 / 60, { wire_1: 1 }, loop).wire_1.speed, 0)
})

test('a slack belt transmits nothing, a taut belt can grip or slip under load', () => {
  const a = fixture('wire_1'),
    b = fixture('wire_2', 24),
    belt = fixture('wire_3')
  const rig = (length: number, friction: number) =>
    compileInterfaces(
      [a, b, belt],
      new Map([
        [a.model, [port({ kind: 'pulley', radius: 4, width: 2 })]],
        [b.model, [port({ kind: 'pulley', radius: 8, width: 2 })]],
        [belt.model, [port({ kind: 'belt', other: [24, 0, 0], length, friction, stiffness: 20 })]],
      ]),
    )
  assert.equal(rig(90, 1).belts.length, 0)
  const spins = { wire_1: spin(5), wire_2: spin() }
  solveBelts(rig(80, 0.001), spins, 1 / 60)
  assert.ok(spins.wire_2.speed > 0 && spins.wire_2.speed < 1)
  solveBelts(rig(80, 1), spins, 1 / 60)
  close(spins.wire_1.speed, 2 * spins.wire_2.speed)
  close(spins.wire_1.speed, 4)
})

test('rail keeps inertia along its tangent and bearing accepts twist and optional sliding', () => {
  const a = fixture('wire_1'),
    b = { ...fixture('wire_2'), loose: true }
  function solve(host: Port, child: Port, state = body()) {
    const rig = compileInterfaces(
      [a, b],
      new Map([
        [a.model, [host]],
        [b.model, [child]],
      ]),
    )
    const bodies = { wire_2: state }
    constrainBodies(rig, bodies, {}, 1, 1 / 60)
    return bodies.wire_2
  }
  const rail = port({ kind: 'rail', gauge: 2, halfLength: 4 }),
    train = port({ kind: 'carriage', gauge: 2 })
  const free = solve(rail, train)
  assert.deepEqual(free.position, [0, 2, 0])
  assert.deepEqual(free.velocity, [0, 4, 0])
  assert.deepEqual(free.angular, [0, 0, 0])
  const end = solve(rail, train, { ...body(), position: [1, 5, 0] })
  assert.equal(end.position[1], 4)
  assert.equal(end.velocity[1], 0)
  assert.equal(solve(rail, train, { ...end, velocity: [0, -1, 0] }).velocity[1], -1)
  const bearing = (slide: boolean) => port({ kind: 'bearing', width: 1, length: 2, slide })
  const shaft = port({ kind: 'shaft', width: 1, length: 8 })
  const locked = solve(bearing(false), shaft)
  assert.deepEqual(locked.angular, [0, 5, 0])
  assert.equal(locked.position[1], 0)
  assert.equal(solve(bearing(true), shaft).velocity[1], 4)
})

test('wheel traction respects contact, friction limit and reaction on wheel', () => {
  const p = { ...fixture('wire_1'), loose: true, axis: 'x' as const, mass: 1, friction: 0.5 }
  const rig = compileInterfaces(
    [p],
    new Map([[p.model, [port({ kind: 'wheel', radius: 4, axis: [1, 0, 0] })]]]),
  )
  const bodies = { wire_1: body() },
    spins = { wire_1: spin(8) }
  bodies.wire_1.position[1] = 5
  constrainBodies(rig, bodies, spins, 1, 1 / 60)
  close(bodies.wire_1.velocity[2], 5)
  bodies.wire_1.position[1] = 4
  constrainBodies(rig, bodies, spins, 1, 1 / 60)
  close(bodies.wire_1.velocity[2], 5.25)
  assert.ok(spins.wire_1.speed < 8)
})

test('a fresh JSON layout each tick preserves motion and loose impact impulses', async () => {
  const bullet = await loadBullet(
    readFileSync(new URL('../node_modules/ammojs3/dist/ammo.wasm.wasm', import.meta.url)),
  )
  const board = impactFixture()
  assert.equal(invalidPlacementIndex(board), -1)
  const simulate = async (copy: boolean) => {
    const world = new PhysicalWorld(async () => bullet)
    let state = reconcile(board)
    try {
      for (let i = 0; i < 7; i++) {
        const current = copy ? structuredClone(board) : board
        state = await world.advance(current, state, { drive: { current: 0.05, voltage: 5 } })
      }
      return state
    } finally {
      world.dispose()
    }
  }
  const local = await simulate(false),
    remote = await simulate(true)
  assert.ok(Math.abs(local.bodies.loose.velocity[2]) > 1)
  assert.deepEqual(remote, local)
})

import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Vector3 as V, Ray } from 'three'
import { loadBullet } from '../src/render/physics'
import { PhysicalWorld } from '../src/sim/physicalWorld'
import { reconcile, poseOf, validateDynamics } from '../src/worldModel'
import { devices, invalidPlacementIndex } from '../src/board'
import { heldPlacement, placeAlongRay } from '../src/placementRay'
import { grabForces } from '../src/grab'
import { mechanicalForces } from '../src/mechanics'
import { defaultPanel } from '../src/panels'
import { movingPost, dynamicFixture, overload } from './dynamicFixture'
import type { Part, Wrench } from '../src/types'
const bullet = loadBullet(
  readFileSync(new URL('../node_modules/ammojs3/dist/ammo.wasm.wasm', import.meta.url)),
)
const panel: Part = {
  id: 'base',
  model: 'baseboard',
  x: 0,
  y: 20,
  z: 0,
  turn: 0,
  panel: { ...defaultPanel, fixed: false },
  loose: true,
}
test('a rigid grip through an installed component accelerates and turns the loaded plate', async (t) => {
  const part: Part = {
    id: 'p',
    boardId: 'base',
    model: 'wire_3',
    x: 12,
    y: 0,
    z: 0,
    turn: 0,
    grab: { turn: 0, local: [-12, 0, 0], target: [0, 21, 0] },
  }
  const b = { ...dynamicFixture(panel, part), noBase: true as const }
  validateDynamics(b)
  const state = reconcile(b)
  const forces: Record<string, Wrench> = {}
  grabForces({ ...b, runtime: state }, forces)
  assert.ok(forces.base.force[1] > 0 && forces.base.torque[2] < 0)
  const world = new PhysicalWorld(() => bullet)
  t.after(() => world.dispose())
  const next = await world.step(b, state, {})
  assert.equal(next.board, b)
  assert.ok(next.runtime.bodies.base.velocity[1] > 0)
  assert.ok(next.runtime.bodies.base.angular[2] < 0)
})
test('motor reaction reaches the carrier and a carried spring can pull it back', () => {
  const motor: Part = {
    id: 'drive',
    model: 'slowmotor',
    motor: true,
    x: 12,
    y: 0,
    z: 0,
    turn: 0,
    boardId: 'base',
  }
  const b = dynamicFixture(panel, motor)
  const runtime = reconcile(b)
  runtime.rotors.drive.torque = 0.002
  const forces: Record<string, Wrench> = {}
  mechanicalForces({ ...b, runtime }, forces)
  assert.ok(Math.abs(forces.base.torque[1] + 2000) < 1e-6)
  motor.joint = 'spring'
  runtime.bodies.base.position[0] += 2
  mechanicalForces({ ...b, runtime }, forces)
  assert.ok(forces.base.force[0] < 0)
})
test('the most stressed socket releases first. Motion alone cannot seat it again', async (t) => {
  const world = new PhysicalWorld(() => bullet)
  t.after(() => world.dispose())
  const b = overload()
  const first = await world.step(b, reconcile(b), {})
  const p = first.board.parts[0]
  assert.equal(p.studs?.length, 1)
  assert.equal(p.studs[0].pin, 0)
  assert.deepEqual(devices(first.board)[0].nodes, ['36,48', '@link:1', '@link:2'])
  const rest = dynamicFixture({ ...p, grab: undefined })
  const settled = await world.step(rest, first.runtime, {})
  assert.equal(settled.board, rest)
  assert.equal(settled.board.parts[0].studs?.length, 1)
  const pull = dynamicFixture({ ...p, grab: { local: [-12, 0, 0], target: [36, 100, 48], turn: 0 } })
  const last = await world.step(pull, settled.runtime, {})
  assert.ok(last.board.parts[0].free)
  assert.equal(devices(last.board)[0].kind, 'NONE')
  assert.ok(last.runtime.bodies.link)
  validateDynamics(last.board)
})
test('moving free post accepts a stack and retains both hinge and node under rotation', async (t) => {
  const b = movingPost()
  validateDynamics(b)
  assert.equal(invalidPlacementIndex(b, 'restore'), -1)
  const [arm, tip] = b.parts
  const world = new PhysicalWorld(() => bullet)
  t.after(() => world.dispose())
  arm.grab = { local: [12, 0, 0], target: [56, 0, 30], turn: 0 }
  let runtime = reconcile(b)
  const start = runtime.bodies.arm.position
  for (let k = 0; k < 8; k++) {
    const next = await world.step(b, runtime, {})
    assert.equal(next.board, b)
    runtime = next.runtime
    const live = { ...b, runtime }
    const end = new V(12, 5, 0).applyMatrix4(poseOf(live, arm))
    const bottom = new V(-6, 0, 0).applyMatrix4(poseOf(live, tip))
    assert.ok(end.distanceTo(bottom) < 0.001)
    const plan = devices(live)
    assert.equal(plan[1].nodes?.[0], plan[0].nodes?.[2])
  }
  assert.ok(new V(...start).distanceTo(new V(...runtime.bodies.arm.position)) > 1)
  const base = { ...dynamicFixture(arm), runtime }
  const post = new V(12, 5, 0).applyMatrix4(poseOf(base, arm))
  const hit = placeAlongRay(
    base,
    [{ ...tip, id: 'new', studs: undefined }],
    new Ray(post.add(new V(0, 50, 0)), new V(0, -1, 0)),
    0,
  )
  assert.equal(hit?.part.studs?.[0].support, 'arm')
  assert.ok(hit?.valid)
  tip.studs![0].post = 3
  assert.throws(() => validateDynamics(b))
})
test('a release never catches a loose wire until a deliberate hand action', async (t) => {
  const p: Part = { id: 'free', model: 'wire_3', turn: 0, x: 48, y: 3, z: 48, free: true, loose: true }
  const b = dynamicFixture(p)
  const world = new PhysicalWorld(() => bullet)
  t.after(() => world.dispose())
  const result = await world.step(b, reconcile(b), {})
  assert.equal(result.board, b)
  const fit = heldPlacement({ ...b, runtime: result.runtime }, p)
  assert.ok(fit?.valid)
  assert.ok(!fit.part.loose && !fit.part.free)
  assert.equal(fit.part.y, 0)
  result.runtime.bodies.free.position[1] = 7
  assert.equal(heldPlacement({ ...b, runtime: result.runtime }, p), undefined)
})

import { drop, placement } from '../src/construction'
import { topSeat } from '../src/contactPlane'
import { releaseSeat, StudLoads } from '../src/studRelease'
test('third layer rotates on the second and conducts down to the first', () => {
  const b = movingPost(),
    tip = b.parts[1]
  const joint = topSeat(b, tip, 0, 0)!
  assert.equal(joint.support, tip.id)
  const board = { ...b, parts: [...b.parts, { ...tip, id: 'last', y: 10, studs: [joint] }] }
  validateDynamics(board)
  assert.equal(devices(board)[2].nodes?.[0], '@arm:2')
  const next = releaseSeat(board, reconcile(board), b.parts[0], 0)!
  validateDynamics(next.board)
  assert.equal(next.board.parts[0].studs?.length, 0)
  assert.equal(devices(next.board)[2].nodes?.[0], '@arm:2')
})
test('a lower joint breaking carries the occupants of its top posts', async (t) => {
  const p: Part = { model: 'wire_3', id: 'root', x: 48, y: 0, z: 48, turn: 0 }
  const board = dynamicFixture(p, { ...p, id: 'above', y: 5 }, { ...p, id: 'top', y: 10 })
  const first = releaseSeat(board, reconcile(board), p, 1)!
  validateDynamics(first.board)
  assert.equal(first.board.parts[1].studs?.[1].support, 'root')
  assert.equal(first.board.parts[2].studs?.[1].support, 'above')
  const last = releaseSeat(first.board, first.runtime, first.board.parts[0], 0)!
  validateDynamics(last.board)
  assert.equal(last.board.parts[1].studs?.[0].support, 'root')
  assert.equal(devices(last.board)[2].nodes?.[0], '@root:0')
  const fit = heldPlacement({ ...last.board, runtime: last.runtime }, last.board.parts[0])!
  assert.ok(fit.valid)
  const restored = drop(last.board, fit.group ?? [fit.part])
  validateDynamics(restored)
  assert.equal(devices(restored)[2].nodes?.[0], '36,48')
  assert.equal(invalidPlacementIndex(restored, 'restore'), -1)
  const world = new PhysicalWorld(() => bullet)
  t.after(() => world.dispose())
  const result = await world.step(last.board, last.runtime, {})
  assert.equal(result.board, last.board)
})
test('fixed magnets load their individual studs even on the same board', async (t) => {
  const a: Part = { id: 'a', model: 'wire_1', x: 48, y: 0, z: 48, turn: 0, magnetic: 5 }
  const b = dynamicFixture(a, { ...a, id: 'b', x: 60 })
  validateDynamics(b)
  const world = new PhysicalWorld(() => bullet)
  t.after(() => world.dispose())
  const next = await world.step(b, reconcile(b), {})
  assert.equal(next.board.parts.filter((p) => p.free).length, 1)
})
test('a sudden carrier impulse loads an ungripped payload', () => {
  const b = dynamicFixture(panel, { id: 'a', model: 'wire_1', x: 12, y: 0, z: 0, turn: 0, boardId: panel.id })
  const runtime = reconcile(b),
    after = structuredClone(runtime)
  after.bodies.base.velocity[0] = 5000
  const stress = new StudLoads()
  stress.sample({ ...b, runtime }, after.bodies, {}, 1 / 60)
  assert.ok(stress.release(b, after, 1 / 60).board.parts[1].free)
})

test('new motors and fans have a loaded shaft by default and respect explicit overrides', () => {
  for (const model of ['motor', 'slowmotor', 'fan']) {
    const part = placement(dynamicFixture(), model, 48, 48, 0, 0).part
    assert.equal(part.motor, true)
    assert.equal(
      placement(dynamicFixture(), model, 48, 48, 0, 0, { ...part, motor: false }).part.motor,
      false,
    )
  }
})

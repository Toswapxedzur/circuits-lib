import assert from 'node:assert/strict'
import test from 'node:test'
import { Ray, Vector3 } from 'three'
import { invalidPlacementIndex, devices } from '../src/board'
import { drop, type Placement } from '../src/construction'
import { placeAlongRay } from '../src/placementRay'
import { connectTerminal, disconnectTerminal, terminalSeats } from '../src/terminalEdit'
import { reconcile } from '../src/worldModel'
import { world, exported, imported } from '../src/worlds'
import type { Board, Part } from '../src/types'

const wire: Part = { id: 'new', model: 'wire_4', x: 54, z: 24, y: 0, turn: 0 }
const left = { pin: 0, x: 36, z: 24, y: 0 }
const right = { pin: 1, x: 72, z: 24, y: 0, boardId: 'b' }
const one: Part = { ...wire, studs: [left] }
const anchor: Part = {
  ...wire,
  id: 'old',
  z: 0,
  studs: [
    { ...left, z: 0 },
    { ...right, z: 0 },
  ],
}
const panel: Part = {
  id: 'b',
  x: 72,
  z: 0,
  y: 0,
  turn: 0,
  model: 'baseboard',
  panel: { cols: 4, rows: 5, faces: 1, fixed: false, finish: 'clear' },
  loose: true,
}
function setup(yaw = 0): Board {
  return { mode: '3d', title: 'Two wires', cols: 4, rows: 6, parts: [{ ...panel, yaw }, anchor] }
}
function apply(b: Board, q: Placement) {
  assert.ok(q.valid, q.reason)
  const next = drop({ ...b, runtime: undefined }, q.group ?? [q.part])
  assert.equal(invalidPlacementIndex(next), -1)
  assert.deepEqual(imported(JSON.parse(exported(world(next)))).board, JSON.parse(JSON.stringify(next)))
  return next
}
test('parallel link closes on a previously hinged board from either side without changing first wire addresses', () => {
  for (const deg of [-8, -3, -0.1, 0, 0.1, 1, 3, 5, 8])
    for (const pin of [0, 1]) {
      const a = (deg * Math.PI) / 180,
        b = setup(a)
      const original = structuredClone(b)
      const ray = new Ray(
        new Vector3(pin ? 72 + 24 * Math.sin(a) : 36, 100, pin ? 24 * Math.cos(a) : 24),
        new Vector3(0, -1, 0),
      )
      const result = placeAlongRay(b, [wire], ray, 0, { pin, yaw: pin ? -a : 0 })!
      assert.equal(result.part.studs?.length, 2, JSON.stringify({ deg, pin, result }))
      const next = apply(b, result)
      assert.deepEqual(next.parts[1].studs, anchor.studs)
      assert.deepEqual(
        result.part.studs?.find((j) => j.pin === 1),
        right,
      )
      assert.deepEqual(
        result.part.studs?.find((j) => j.pin === 0),
        left,
      )
      assert.deepEqual(b, original)
    }
})
test('disconnect either end then reconnect from live positions after the board moves', () => {
  for (const pin of [0, 1]) {
    const b = drop(setup(), [{ ...wire, studs: [left, right] }])
    const detached = apply(b, disconnectTerminal(b, b.parts[2], pin))
    const part = detached.parts[2]
    assert.deepEqual(part.studs, [pin ? left : right])
    const runtime = reconcile(detached)
    runtime.bodies.b.rotation = [0, Math.sin(0.04), 0, Math.cos(0.04)]
    if (!pin) runtime.bodies.new.position[0] += 1
    const live = { ...detached, runtime },
      before = structuredClone(live)
    const q = connectTerminal(live, part, pin, pin ? right : left)
    const next = apply(live, q)
    assert.equal(q.part.studs?.length, 2)
    assert.deepEqual(next.parts[1].studs, anchor.studs)
    assert.deepEqual(live, before)
    assert.equal(devices(next).at(-1)?.nodes?.at(-1), 'b:top|72,24')
  }
})
test('an impossible loop or occupied target does not consume any post or move a locked plate', () => {
  const h = { ...panel, locked: true, yaw: 0.1 }
  const b = drop(setup(), [h, one])
  const before = structuredClone(b)
  const failed = connectTerminal(b, one, 1, right)
  assert.equal(failed.valid, false)
  assert.match(failed.reason!, /breaking/)
  assert.deepEqual(b, before)
  const beyond = connectTerminal(b, one, 1, { ...right, x: 96 })
  assert.equal(beyond.reason, 'Stud out of reach')
  const crowded = drop(setup(), [one, { ...wire, model: 'wire_1', boardId: 'b', x: 72, id: 'block' }])
  const blocked = connectTerminal(crowded, one, 1, right)
  assert.equal(blocked.valid, false)
  assert.equal(blocked.conflict, 'block')
})
test('a compact same-board wire releases both ends at its current height and can be picked up again', () => {
  const p = { ...wire, x: 18 },
    b: Board = { ...setup(), parts: [p] }
  assert.equal(terminalSeats(b, p).length, 2)
  const a = apply(b, disconnectTerminal(b, p, 0))
  const c = apply(a, disconnectTerminal(a, a.parts[0], 1))
  assert.equal(c.parts[0].free, true)
  assert.deepEqual(reconcile(c).bodies.new.position, [18, 0, 24])
  const d = apply(c, connectTerminal(c, c.parts[0], 1, { ...left, pin: 1 }))
  assert.deepEqual(d.parts[0].studs, [{ ...left, pin: 1 }])
  assert.equal(d.parts[0].loose, undefined)
})
test('a paused reconnection at the original design pose closes immediately, even with explicit zero offsets', () => {
  const b: Board = { ...setup(), parts: [{ ...panel, yaw: 0, panelOffset: [0, 0] }, one] }
  const runtime = reconcile(b)
  runtime.bodies.b.position[0] = 76
  const q = connectTerminal({ ...b, runtime }, one, 1, right)
  const changed = apply(b, q)
  assert.ok(q.adjusted)
  const after = reconcile(changed, runtime, b)
  assert.equal(after.bodies.b.position[0], 72)
  assert.equal(runtime.bodies.b.position[0], 76)
  const frozen = { ...b, runtime, parts: [{ ...panel, locked: true }, one] }
  assert.equal(connectTerminal(frozen, one, 1, right).valid, false)
})
test('an elevated plate can connect directly to the top of a stacked post', () => {
  const b = {
    ...setup(),
    parts: [
      { ...panel, y: 5 },
      { ...wire, id: 'stack', model: 'wire_1', x: 36 },
    ],
  }
  const q = placeAlongRay(b, [wire], new Ray(new Vector3(72, 100, 24), new Vector3(0, -1, 0)), 0, { pin: 1 })!
  assert.equal(q.part.studs?.length, 2)
  assert.equal(q.part.studs?.[1].y, 5)
  assert.equal(q.group, undefined)
  apply(b, q)
})
test('last underside release preserves the world pose across saving and reset', () => {
  const plate: Part = { ...panel, panel: { ...panel.panel!, faces: 2 }, y: 18 }
  const p: Part = { ...wire, x: 90, boardId: 'b', under: true, studs: [{ ...right, pin: 0, under: true }] }
  const b = { ...setup(), parts: [plate, p] }
  const before = reconcile(b)
  const changed = apply(b, disconnectTerminal({ ...b, runtime: before }, p, 0))
  const next = reconcile(changed, before, b)
  assert.deepEqual(next.bodies.new.position, before.bodies.new.position)
  assert.ok(Math.abs(next.bodies.new.rotation[0]) > 0.99999)
  assert.deepEqual(reconcile(changed).bodies.new.rotation, next.bodies.new.rotation)
})
test('a second link can close around a pack without shearing the old link into it', async () => {
  const { twoPanels } = await import('./studFixture')
  const b = twoPanels(),
    right = b.parts.at(-1)!
  const open = disconnectTerminal(b, right, 1)
  assert.ok(open.valid)
  const a = 0.08
  const swung = drop(b, [
    open.part,
    { ...b.parts[1], yaw: a, panelOffset: [-12 * Math.sin(a), 12 * (1 - Math.cos(a))] },
  ])
  const next = apply(swung, connectTerminal(swung, open.part, 1, right.studs![1]))
  assert.deepEqual(next.parts.at(-2), b.parts.at(-2))
  assert.deepEqual(next.parts.at(-1), right)
})

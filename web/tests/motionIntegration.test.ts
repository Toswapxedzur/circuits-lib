import type { Board } from '../src/types'
import { motionExample } from './motionExample'
import { topPinKey } from '../src/contactPlane'
import test from 'node:test'
import assert from 'node:assert/strict'
import { controlKitFixture, railLineFixture } from './controlKitFixture'
import { Live } from '../src/sim/live'
import { PhysicalWorld } from '../src/sim/physicalWorld'
import { createSolver } from '../src/sim/spice'
import { exported, imported, validate, world } from '../src/worlds'
import { contacts, devices, validPlacement } from '../src/board'
import { worldSocket } from '../src/cables'
import { placementStats } from '../src/placementStats'

test('signed drive programs survive export, reject invalid targets and respect placement controls', () => {
  const b = controlKitFixture()
  const p = imported(JSON.parse(exported(world(b)))).board.parts[0]
  assert.equal(p.program, 'manual')
  assert.equal(p.out1, -0.65)
  assert.equal(p.out2, 0.8)
  assert.equal(contacts(p, true).length, 18)
  assert.equal(placementStats(p).length, 2)
  assert.equal(placementStats({ ...p, program: 'line' }).length, 0)
  for (const patch of [{ out1: 1.01 }, { out2: -1.01 }, { model: 'jack' }, { program: 'invalid' as const }]) {
    assert.throws(() => validate({ ...b, parts: [{ ...p, ...patch } as typeof p] }))
  }
})

test('the shelf motor only connects at its own pair of raised terminals', () => {
  const b = controlKitFixture(true)
  const [stand, turnout, coil] = b.parts
  assert.equal(validPlacement(b, { ...coil, mount: undefined }), false)
  assert.equal(worldSocket(b, stand, 0), undefined)
  assert.equal(worldSocket(b, turnout, 0), undefined)
  assert.deepEqual(worldSocket(b, coil, 0)?.toArray(), [72, 46, 48])
  assert.deepEqual(
    devices(b)
      .filter((d) => d.nodes)
      .map((d) => d.nodes),
    [
      ['@control:0', '@control:1'],
      ['72,24', '@control:0'],
      ['96,24', '@control:1'],
    ],
  )
})

test('a jumper powers both signed outputs or physically switches the turnout', async () => {
  const solver = await createSolver()
  for (const points of [false, true]) {
    const b = imported(JSON.parse(exported(world(controlKitFixture(points))))).board
    const engine = new PhysicalWorld()
    try {
      const live = new Live(solver, engine)
      live.configure(b)
      for (let i = 0; i < 4; i++) await live.solve({})
      const { runtime, readings } = await live.solve({})
      const s = runtime!.instruments!
      assert.equal(s.control.active, 1)
      if (points) {
        assert.equal(s.control.pose, 1)
        assert.equal(s.turnout.pose, 1)
        assert.ok(Math.abs(readings.control.current) > 0.05)
      } else {
        assert.equal(s.control.out1, -0.65)
        assert.equal(s.control.out2, 0.8)
        assert.ok(readings['control~out1'].voltage < -3)
        assert.ok(readings['control~out2'].voltage > 3)
      }
    } finally {
      engine.dispose()
    }
  }
})

test('raised rail contacts retain socket order through the supports', () => {
  const board: Board = {
    mode: '3d',
    title: 'Rail contacts',
    cols: 32,
    rows: 22,
    parts: [
      ...[84, 96, 108].map((x) => ({ id: 'p' + x, model: 'wire_1', x, y: 0, z: 84, turn: 0 })),
      { id: 'counter', model: 'motion_28', x: 96, y: 5, z: 84, turn: 0 },
      { id: 'deck', model: 'motion_48', x: 240, y: 0, z: 96, turn: 0 },
    ],
  }
  const b = imported(JSON.parse(exported(world(board)))).board
  const counter = b.parts[3]
  assert.deepEqual(worldSocket(b, counter, 0)?.toArray(), [90, 51, 90])
  assert.deepEqual(worldSocket(b, b.parts[4], 0)?.toArray(), [228, 18, 204])
  assert.equal(topPinKey(counter, 1, b), '96,84')
  assert.deepEqual(
    devices(b)
      .filter((d) => d.nodes)
      .map((d) => d.nodes),
    [
      ['84,84', '108,84'],
      ['96,84', '108,84'],
    ],
  )
})

test('a mounted kit rotor accepts an explicit driver without turning into a battery', () => {
  const b = motionExample()
  const gear = b.parts.find((p) => p.id === 'drive')!
  gear.joint = 'shaft'
  gear.driver = 'motor'
  gear.ratio = 1
  validate(b)
  const saved = imported(JSON.parse(exported(world(b)))).board
  assert.equal(saved.parts.find((p) => p.id === gear.id)?.driver, 'motor')
  assert.equal(devices(saved).find((p) => p.id === gear.id)?.kind, 'NONE')
})

test('the supported railway, counter and turning deck can be installed end-to-end', () => {
  const b = railLineFixture()
  assert.equal(imported(JSON.parse(exported(world(b)))).board.parts.length, 4)
})

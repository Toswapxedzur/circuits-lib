import { terminalInfo } from '../src/probes'
import assert from 'node:assert/strict'
import test from 'node:test'
import { Rope } from '../src/rope'
import { Vector3 } from 'three'
import { devices, invalidPlacementIndex, clientDevices } from '../src/board'
import { validLeads, cablePieces, relink, leadOf } from '../src/cables'
import { carryParts, transform } from '../src/construction'
import { validate, world, imported, exported } from '../src/worlds'
import { reconcile } from '../src/worldModel'
import { PhysicalWorld } from '../src/sim/physicalWorld'
import { cableFixture } from './cableFixture'
test('independent jumpers connect only explicitly paired terminals', () => {
  const board = cableFixture(),
    lead = board.parts[2].lead!
  assert.equal(invalidPlacementIndex(board), -1)
  assert.equal(clientDevices(board)[2].kind, 'NONE')
  assert.match(terminalInfo(board.parts[0], 0, board, new Map()), /1 connected/)
  assert.deepEqual(
    devices(board)
      .slice(2)
      .map((d) => d.xz),
    [
      [24, 12, 24, 48],
      [48, 12, 48, 48],
    ],
  )
  lead.ends[0] = { at: [-12, 6, -24] }
  assert.deepEqual(
    devices(board)
      .slice(2)
      .map((d) => d.kind),
    ['NONE', 'CONDUCTOR'],
  )
  board.parts[1].z = 60
  assert.equal(validLeads(board), 2)
  assert.throws(() => validate(board))
})
test('group rotation, clipboard and removal preserve only surviving links', () => {
  const b = cableFixture()
  const copy = carryParts(b.parts, false).parts
  const parts = transform(copy, 60, 60, 1)
  assert.notEqual(copy[0].group, b.parts[0].group)
  assert.ok(parts.every((p) => p.group === copy[0].group))
  assert.equal(parts[2].lead!.ends[0].target, parts[0].id)
  const next = { ...b, parts }
  assert.equal(invalidPlacementIndex(next), -1)
  assert.deepEqual(devices(next)[2].xz, [60, 60, 96, 60])
  const before = cablePieces(next, parts[2])[0]
  const detached = { ...parts[2], lead: relink(parts[2], parts, new Map([[parts[1].id, parts[1].id]])) }
  const after = cablePieces({ ...b, parts: [parts[1], detached] }, detached)[0]
  assert.ok(before.pose.elements.every((x, i) => Math.abs(x - after.pose.elements[i]) < 1e-6))
  assert.equal(detached.lead!.ends[0].target, undefined)
  const saved = imported(JSON.parse(exported(world(next))))
  assert.deepEqual(saved.board.parts[2].lead, parts[2].lead)
})
test('gravity bends suspended leads, steel resists and the length stays constrained', () => {
  const a = new Vector3(0, 20, 0),
    b = new Vector3(24, 20, 0)
  const solve = (g: number, stiff: boolean) => new Rope(a, b, 39, g, stiff, new Vector3(0, 0, 1), []).at(72)
  const soft = solve(1, false),
    steel = solve(1, true)
  assert.ok(soft[2].y < steel[2].y - 4)
  assert.equal(solve(0, false)[2].y, 20)
  for (const path of [soft, steel]) {
    assert.deepEqual(path[0], a)
    assert.deepEqual(path.at(-1), b)
    const arc = path.slice(1).reduce((s, v, i) => s + v.distanceTo(path[i]), 0)
    assert.ok(Math.abs(arc - 39) < 0.2, String(arc))
  }
})
test('paused gravity advances to a stable checkpoint and rejects invalid connections', async () => {
  const board = cableFixture(),
    world = new PhysicalWorld()
  let state = reconcile(board)
  const start = cablePieces({ ...board, runtime: state }, board.parts[2])
  for (let i = 0; i < 50; i++) state = await world.advance(board, state, {}, true)
  assert.equal(state.cords?.leads, 48)
  const settled = cablePieces({ ...board, runtime: state }, board.parts[2])
  assert.notDeepEqual(start, settled)
  const part = board.parts[2]
  part.model = 'audio'
  part.lead = leadOf({ ...part, lead: undefined })
  part.lead.ends[0].target = 'pack'
  part.lead.ends[0].pin = -1
  assert.throws(() => validate(board))
  part.model = 'wire'
  part.lead = { ends: [part.lead.ends[0], part.lead.ends[1]], ohms: 2 }
  assert.throws(() => validate(board))
  part.lead.ends[0].pin = 0
  part.lead.ends[1] = { at: [12, 6, 12], target: 'load', pin: 0 }
  validate(board)
  assert.deepEqual(devices(board)[2].params, [2])
})
test('a lamp in the middle of the bend cannot stretch either conductor', () => {
  for (const model of ['jumper', 'wire']) {
    const b = cableFixture()
    const p = { ...b.parts[2], model, lead: undefined }
    b.parts = [p, b.parts[1]]
    const pieces = cablePieces(b, p)
    for (const i of model === 'wire' ? [0] : [0, 1]) {
      const arc = pieces
        .filter((q) => q.channel === 'bend:' + i)
        .reduce((sum, q) => sum + new Vector3().setFromMatrixColumn(q.pose, 2).length() - 0.12, 0)
      assert.ok(Math.abs(arc - (model === 'wire' ? 46 : 39)) < 0.002, model + ' ' + arc)
    }
  }
})

test('a sagging cable rests two pixels lower outside the board footprint', () => {
  const low = (x: number) => {
    const path = new Rope(
      new Vector3(x, 3, 24),
      new Vector3(x + 24, 3, 24),
      39,
      1,
      false,
      new Vector3(0, 0, 1),
      [],
      false,
      { cols: 10, rows: 10 },
    ).at(72)
    return Math.min(...path.map((p) => p.y))
  }
  assert.ok(Math.abs(low(24) - low(-72) - 2) < 0.15)
})

import assert from 'node:assert/strict'
import test from 'node:test'
import { Vector3 as V } from 'three'
import {
  rotateEnd,
  endPoint,
  cableDevices,
  cablePieces,
  cableUpdates,
  receiveCables,
  studPins,
  onStud,
  relink,
  validLeads,
} from '../src/cables'
import { placement, carryParts, transform } from '../src/construction'
import { invalidPlacementIndex } from '../src/board'
import { neighbors } from '../src/modules'
import { world, imported, exported } from '../src/worlds'
import { reconcile } from '../src/worldModel'
import { Rope } from '../src/rope'
import { studFixture } from './cableFixture'

test('new clips land at real studs, rotate with the part, and conduct on both ends', () => {
  const board = { ...studFixture(), parts: [] }
  for (const model of ['wire', 'jumper', 'audio']) {
    const { part, valid } = placement(board, model, 24, 36, 0, 0)
    assert.ok(valid, model)
    const pins = studPins(part)
    assert.deepEqual(pins.slice(0, 2), [24, 36])
    assert.equal(pins.length, model === 'jumper' ? 8 : 4)
    assert.ok(pins.every((x) => x % 12 === 0))
    if (model === 'audio') continue
    const [copy] = transform(carryParts([part], false).parts, 60, 60, 1)
    assert.equal(invalidPlacementIndex({ ...board, parts: [copy] }), -1)
    assert.deepEqual(cableDevices(board, copy)[0].xz, model === 'wire' ? [60, 72, 60, 48] : [60, 72, 60, 60])
  }
  const edge = placement(board, 'wire', 120, 36, 0, 0)
  assert.equal(edge.valid, false)
  assert.equal(invalidPlacementIndex({ ...board, parts: [edge.part] }), 0)
})
test('dragging a clip can join a bare stud and a post without retargeting nearby posts', () => {
  const b = studFixture(),
    p = placement(b, 'wire', 24, 12, 0, 0).part
  assert.deepEqual(
    p.lead!.ends.map((e) => e.target),
    ['pack', 'pack'],
  )
  p.lead!.ends[1] = onStud(p, 23.9, 35.8)
  assert.deepEqual(cableDevices(b, p)[0].xz, [24, 12, 24, 36])
  assert.equal(validLeads(b, [p]), -1)
  p.lead!.ends[1].at[0]++
  assert.equal(validLeads(b, [p]), 0)
  p.lead!.ends[1] = onStud(p, 84, 24)
  assert.equal(validLeads(b, [p]), 0)
})
test('stud links persist and unplug independently of old floating leads', () => {
  const b = imported(JSON.parse(exported(world(studFixture())))).board
  const p = b.parts[2]
  assert.deepEqual(
    neighbors(b, p).map((q) => q.id),
    ['pack', 'load'],
  )
  assert.deepEqual(
    cableDevices(b, p).map((d) => d.xz),
    [
      [24, 12, 24, 48],
      [48, 12, 48, 48],
    ],
  )
  const free = { ...p, lead: relink(p, b.parts, new Map(), true) }
  assert.ok(cableDevices(b, free).every((d) => d.kind === 'NONE'))
  assert.deepEqual(cablePieces(b, p), cablePieces(b, free))
})
test('joint spacing remains 8 px across models and arbitrary replay times', () => {
  for (const [length, expected] of [
    [46, [8, 8, 8, 8, 8, 6]],
    [39, [8, 8, 8, 8, 7]],
    [16, [8, 8]],
    [10, [8, 2]],
  ] as const) {
    for (const span of [length, length * 0.7]) {
      const rope = new Rope(new V(0, 12, 0), new V(span, 12, 0), length, 1, false, new V(0, 0, 1), [])
      const first = structuredClone(rope.at(72))
      for (const step of [1, 5, 21, 72]) {
        const path = rope.at(step)
        assert.deepEqual(
          path.slice(1).map((v, i) => +v.distanceTo(path[i]).toFixed(5)),
          expected,
        )
      }
      assert.deepEqual(structuredClone(rope.at(72)), first)
    }
  }
})
test('only geometry changes wake settled cords, worker poses round trip without mutating snapshots', () => {
  const b = studFixture(),
    p = b.parts[2],
    runtime = reconcile(b)
  runtime.cords!.leads = 48
  const frame = { ...b, runtime }
  const pieces = cablePieces(frame, p)
  assert.equal(cablePieces(frame, p), pieces)
  assert.deepEqual(cableUpdates(frame, { leads: 48 }), [])
  const updates = cableUpdates(frame, { leads: 47 })
  const target = structuredClone(frame)
  receiveCables(target, structuredClone(updates))
  assert.deepEqual(cablePieces(target, target.parts[2]), pieces)
  const distant = { ...b.parts[1], id: 'extra', x: 108, z: 108 }
  const withExtra = { ...b, parts: [...b.parts, distant] }
  assert.equal(cablePieces({ ...withExtra, runtime }, p), pieces)
  assert.equal(reconcile(withExtra, runtime, b).cords!.leads, 48)
  assert.equal(
    reconcile({ ...b, parts: [...b.parts, { ...distant, x: 36, z: 36 }] }, runtime, b).cords!.leads,
    0,
  )
  assert.equal(reconcile({ ...b, gravity: 0.4 }, runtime, b).cords!.leads, 0)
  assert.equal(cablePieces(frame, p), pieces)
})

test('plate collisions keep both slack and tight metal links above the floor at fixed length', () => {
  for (const [distance, box] of [
    [24, [7, -1.5, 19, 17, 5.5, 29]],
    [12, [-5, -1.5, 7, 5, 5.5, 17]],
  ] as [number, number[]][]) {
    const rope = new Rope(new V(0, 2, 6), new V(distance, 2, 6), 46, 1, true, new V(0, 0, 1), [box])
    for (let tick = 1; tick <= 72; tick++) {
      const points = rope.at(tick)
      for (let j = 1; j < points.length; j++) {
        const a = points[j - 1],
          b = points[j]
        assert.ok(Math.abs(a.distanceTo(b) - (j === 6 ? 6 : 8)) < 1e-6)
        for (let f = 0; f <= 1; f += 0.0625) {
          const { x, y, z } = a.clone().lerp(b, f)
          assert.ok(y >= 0.55)
          assert.ok(
            x <= box[0] || y >= box[4] || z <= box[2] || x >= box[3] || z >= box[5],
            JSON.stringify({ distance, tick, j, x, y, z }),
          )
        }
      }
    }
  }
})

test('a quarter turn changes only one clip and its tail, retaining the stud and saved angle', () => {
  const b = studFixture(),
    p = b.parts[2],
    q = rotateEnd(p, 1)
  assert.equal(validLeads(b, [q]), -1)
  assert.deepEqual(cableDevices(b, p), cableDevices(b, q))
  assert.deepEqual(endPoint(p, 1, b.parts), endPoint(q, 1, b.parts))
  const old = cablePieces(b, p),
    now = cablePieces(b, q)
  assert.deepEqual(now[0], old[0])
  assert.notDeepEqual(now[1].pose, old[1].pose)
  assert.notDeepEqual(now[4].pose, old[4].pose)
  b.parts[2] = q
  const copy = imported(JSON.parse(exported(world(b)))).board.parts[2]
  assert.deepEqual(copy.lead, q.lead)
  assert.equal(carryParts([q], false).parts[0].lead!.ends[1].turn, 1)
  assert.equal(relink(q, b.parts, new Map(), true)!.ends[1].turn, 1)
  assert.equal(validLeads(b, [rotateEnd(p, 0, 2)]), 0)
  for (const angle of [-1, 1.5, 4]) {
    copy.lead!.ends[1].turn = angle
    assert.equal(validLeads(b, [copy]), 0)
  }
})

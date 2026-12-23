import test from 'node:test'
import assert from 'node:assert/strict'
import { Ray, Vector3 as V } from 'three'
import { anchorPoints, devices, invalidPlacementIndex, rotateSnap } from '../src/board'
import { placeAlongRay } from '../src/placementRay'
import { defaultPanel } from '../src/panels'
import { heading } from '../src/studTypes'
import { obstruction } from '../src/clearance'
import { drop } from '../src/construction'
import { world, imported, exported } from '../src/worlds'
import type { Board, Part } from '../src/types'

const wire: Part = { id: 'link', x: 0, y: 0, z: 0, turn: 0, model: 'wire_4' }
const plate: Part = { id: 'second', x: 72, z: 0, y: 0, model: 'baseboard', turn: 0, panel: defaultPanel }
const board: Board = { mode: '3d', title: 'Work', cols: 4, rows: 5, parts: [plate] }
const ray = (x: number, z: number) => new Ray(new V(x, 150, z), new V(0, -1, 0))
const aim = (x: number, z: number, yaw = 0, b = board) => placeAlongRay(b, [wire], ray(x, z), 0, { yaw })
test('a supported wire spans two plates and keeps the same electrical seats when saved', () => {
  const q = aim(36, 12)!
  assert.equal(q.valid, true)
  assert.deepEqual(q.part.studs, [
    { pin: 0, x: 36, y: 0, z: 12 },
    { pin: 1, x: 72, y: 0, z: 12, boardId: 'second' },
  ])
  const next = drop(board, [q.part])
  assert.equal(invalidPlacementIndex(next), -1)
  assert.deepEqual(imported(JSON.parse(exported(world(next)))).board, next)
  assert.equal(devices(next).at(-1)!.nodes?.at(-1), 'second:top|72,12')
  const forged = structuredClone(next)
  forged.parts[1].studs![1].x += 12
  assert.notEqual(invalidPlacementIndex(forged), -1)
  assert.throws(() => imported(JSON.parse(exported(world(forged)))))
})
test('no anchor means no ghost, including the complete wire over empty ground', () => {
  assert.equal(aim(24, 204), undefined)
  assert.equal(aim(116, 12), undefined)
  assert.equal(aim(24, 12)?.part.studs?.length, 1)
  assert.equal(
    aim(36, 12, 0, { ...board, parts: [{ ...plate, panel: { ...defaultPanel, holes: [4] } }] })?.part.studs
      ?.length,
    1,
  )
})
test('distance alone identifies the secondary socket, fixed plates are never nudged', () => {
  const angle = (8 * Math.PI) / 180
  assert.equal(aim(36, 12, angle)!.part.studs!.length, 2)
  assert.equal(aim(36, 12, angle + 0.001)!.part.studs!.length, 2)
  const shifted = { ...plate, panelOffset: [2, 0] as [number, number] }
  const result = aim(36, 12, 0, { ...board, parts: [shifted] })!
  assert.equal(result.part.studs?.length, 1)
  assert.equal(result.group, undefined)
})
test('a near miss previews a correction only on a movable board, within 3D distance', () => {
  function fit(dx: number, y: number) {
    const host = {
      ...plate,
      panelOffset: [dx, 0] as [number, number],
      loose: true,
      panel: { ...defaultPanel, fixed: false },
      y,
    }
    return aim(36, 12, 0, { ...board, parts: [host] })!
  }
  const ok = fit(2, 1)
  assert.ok(ok.valid)
  assert.equal(ok.part.studs?.length, 2)
  assert.equal(ok.group?.[1].y, 0)
  assert.deepEqual(ok.group?.[1].panelOffset, [0, 0])
  assert.equal(fit(6.01, 0).part.studs?.length, 1)
  assert.equal(fit(0, 2.01).part.studs?.length, 2)
  const short = { ...wire, model: 'wire_2' }
  const host = { ...plate, x: 48, loose: true, panel: { ...defaultPanel, fixed: false } }
  for (const [angle, count] of [
    [3.99, 2],
    [4.01, 2],
    [25, 2],
    [27, 1],
  ]) {
    const b = { ...board, parts: [{ ...host, y: 12 * Math.tan((angle * Math.PI) / 180) }] }
    assert.equal(placeAlongRay(b, [short], ray(36, 12), 0)?.part.studs?.length, count)
  }
})
test('a 3–4–5 diagonal fits at either end, and any angle remains available on a single pin', () => {
  const b = { ...board, cols: 14, rows: 15, parts: [] }
  const a = Math.atan2(3, 4)
  for (const pin of [0, 1]) {
    const p = placeAlongRay(b, [{ ...wire, model: 'wire_6' }], ray(72, 72), 0, { pin, yaw: a + 0.09 })!.part
    assert.ok(Math.abs(heading(p) - a) < 1e-6)
    assert.equal(p.studs?.length, 2)
    const pins = anchorPoints(p)
    assert.equal(pins[2 * pin], 72)
    assert.equal(pins[2 * pin + 1], 72)
  }
  const p = placeAlongRay(b, [wire], ray(72, 72), 0, { yaw: 0.31 })!.part
  assert.equal(p.studs?.length, 1)
  assert.ok(Math.abs(heading(p) - 0.31) < 1e-9)
})

test('a resting panel does not shift to absorb numerical contact jitter', () => {
  const b: Board = {
    mode: '3d',
    title: 'Cross-board test',
    cols: 12,
    rows: 8,
    noBase: true,
    parts: [
      {
        id: 'alpha',
        model: 'baseboard',
        turn: 0,
        x: 0,
        y: 0,
        z: 0,
        panel: { cols: 6, rows: 8, faces: 1, fixed: true, finish: 'clear' },
      },
      {
        id: 'beta',
        model: 'baseboard',
        turn: 0,
        x: 96,
        y: 0,
        z: 0,
        panel: { cols: 5, rows: 8, faces: 1, fixed: false, finish: 'clear' },
        loose: true,
      },
    ],
  }
  b.runtime = {
    rotors: {},
    reeds: {},
    bodies: {
      beta: {
        position: [96.00002031163312, -9.473818629590625e-8, -0.000027953788716672534],
        rotation: [2.5973409534249996e-10, -4.234355230891729e-7, -9.583812632384648e-10, 0.9999999999999105],
        velocity: [0, 0, 0],
        angular: [0, 0, 0],
      },
    },
  }
  const q = aim(60, 36, 0, b)!
  assert.ok(q.valid)
  assert.equal(q.group, undefined)
  assert.deepEqual(anchorPoints(q.part), [60, 36, 96, 36])
  assert.equal(q.part.studs?.length, 2)
  assert.ok(aim(5.9, 5.9, 0, b)?.valid)
})
test('a panel edit moves its attached pivot in a paused checkpoint', async () => {
  const { reconcile, poseOf } = await import('../src/worldModel')
  const b = { ...board, parts: [plate] }
  const q = aim(108, 12, 0.4, b)!.part
  assert.equal(q.studs?.length, 1)
  const prev = drop(b, [q])
  const moved = drop(prev, [{ ...plate, panelOffset: [2, 1] }])
  const before = reconcile(prev),
    after = reconcile(moved, before, prev)
  const at = (s: Board) => new V(-18, 0, 0).applyMatrix4(poseOf(s, q))
  assert.ok(
    at({ ...moved, runtime: after })
      .sub(at({ ...prev, runtime: before }))
      .distanceTo(new V(2, 0, 1)) < 1e-7,
  )
})
test('capture a board after travel, with either end held, and keep the fit on reset', async () => {
  const { reconcile } = await import('../src/worldModel')
  for (const x of [72, 74])
    for (const reverse of [false, true]) {
      const b: Board = {
        ...board,
        parts: [{ ...plate, x: 120, loose: true, panel: { ...defaultPanel, fixed: false } }],
      }
      b.runtime = reconcile(b)
      b.runtime.bodies.second.position[0] = x
      const q = placeAlongRay(b, [wire], ray(reverse ? x : 36, 12), 0, { pin: reverse ? 1 : 0 })!
      assert.ok(q.valid)
      assert.equal(q.part.studs?.length, 2)
      assert.deepEqual(q.group?.[1].panelOffset, [-48, 0])
      const reset = drop({ ...b, runtime: undefined }, q.group!)
      assert.equal(invalidPlacementIndex(reset), -1)
      assert.deepEqual(imported(JSON.parse(exported(world(reset)))).board, JSON.parse(JSON.stringify(reset)))
      assert.notEqual(invalidPlacementIndex(drop({ ...b, runtime: undefined }, [q.part])), -1)
    }
})
test('turn a placed link about its first socket and translate a group with pivoted members', () => {
  const joined = drop(board, [aim(36, 12)!.part])
  const rotated = rotateSnap(joined, joined.parts[1])
  assert.notEqual(rotated, joined)
  assert.deepEqual(rotated.parts[1].studs, [{ pin: 0, x: 36, y: 0, z: 12 }])
  const other = { ...rotated.parts[1], id: 'other', x: 12, studs: [{ pin: 0, x: 12, y: 0, z: 12 }] }
  const result = placeAlongRay(
    { ...board, cols: 20, rows: 20, parts: [] },
    [rotated.parts[1], other],
    ray(96, 84),
    1,
  )!
  assert.ok(result.valid)
  assert.deepEqual(
    result.group!.map((q) => q.studs![0].x),
    [96, 72],
  )
})

test('only terminal distance gates capture, regardless of pointer radius', () => {
  const b = { ...board, cols: 20, rows: 20, parts: [] }
  const held = { pin: 0, x: 36, y: 0, z: 36 }
  const place = (yaw: number, pointerRadius: number) =>
    placeAlongRay(b, [{ ...wire, model: 'wire_6' }], ray(36, 36), 0, {
      yaw,
      pivotStud: held,
      pointer: new V(pointerRadius, 0, 0).applyAxisAngle(new V(0, 1, 0), yaw),
    })!
  for (const radius of [1, 53.99, 66.01, 170]) {
    const q = place(0.02, radius)
    assert.ok(q.valid)
    assert.equal(q.part.studs, undefined)
    assert.equal(heading(q.part), 0)
  }
  assert.equal(place(0, 66).part.studs, undefined)
  const boundary = 2 * Math.asin(6 / 120)
  assert.equal(place(boundary, 170).part.studs, undefined)
  assert.equal(place(boundary + 0.00001, 60).part.studs?.length, 1)
  assert.equal(place(0.11, 60).part.studs?.length, 1)
  assert.equal(place(0.09, 60).part.studs, undefined)
})
test('nearest socket wins even when another fit would not need a movable panel', () => {
  const host: Part = {
    ...plate,
    x: 12,
    z: -12,
    panelOffset: [-0.62, -0.8],
    panel: { ...defaultPanel, cols: 1, rows: 1, fixed: false },
    loose: true,
  }
  const b = { ...board, cols: 3, rows: 1, parts: [host] }
  const q = placeAlongRay(b, [{ ...wire, model: 'tee_blue' }], ray(0, 0), 0, { yaw: 0.05 })!
  assert.ok(q.valid)
  assert.equal(q.part.studs?.[1].pin, 2)
  assert.equal(q.part.studs?.[1].boardId, host.id)
  assert.equal(q.group?.[1].id, host.id)
  assert.equal(invalidPlacementIndex(drop(b, q.group!)), -1)
})
test('a blocked sweep stays red until the free pose clears the neighbouring part', () => {
  const obstacle: Part = { ...wire, model: 'wire_1', x: 72, z: 36, id: 'stop' }
  const b = { ...board, cols: 20, rows: 20, parts: [obstacle] }
  const swing = (yaw: number) =>
    placeAlongRay(b, [wire], ray(36, 36), 0, { yaw, pivotStud: { pin: 0, x: 36, y: 0, z: 36 } })!
  assert.equal(swing(0.03).valid, false)
  assert.equal(swing(0.03).reason, 'This space is occupied')
  assert.equal(swing(0.31).valid, true)
  assert.equal(swing(0.31).part.studs?.length, 1)
})
test('aiming at one branch also seats the other coincident terminal', () => {
  const b = { ...board, cols: 20, rows: 20, parts: [] }
  const q = placeAlongRay(b, [{ ...wire, model: 'tee_blue' }], ray(36, 36), 0, {
    pivotStud: { pin: 0, x: 36, y: 0, z: 36 },
    pointer: new V(24, 0, 0),
  })!
  assert.ok(q.valid)
  assert.equal(q.part.studs, undefined)
  assert.deepEqual(anchorPoints(q.part), [36, 36, 60, 36, 48, 24])
})
test('rotated solid faces allow contact and roundoff but reject real penetration in both orders', () => {
  for (const yaw of [0, 0.34, Math.PI / 2]) {
    const a = { ...wire, model: 'wire_1', yaw }
    for (const [overlap, blocked] of [
      [0, false],
      [1e-8, false],
      [0.0001, true],
    ] as const) {
      const b = { ...a, id: 'b', x: (9 - overlap) * Math.cos(yaw), z: -(9 - overlap) * Math.sin(yaw) }
      assert.equal(!!obstruction({ ...board, parts: [b] }, a), blocked)
      assert.equal(!!obstruction({ ...board, parts: [a] }, b), blocked)
    }
  }
})

test('358.8 degrees on a three-stud wire seats both ends from either pivot', () => {
  const b = { ...board, cols: 12, rows: 8, parts: [] }
  const yaw = (-1.2 * Math.PI) / 180
  for (const pin of [0, 1]) {
    const part = { ...wire, model: 'wire_3' }
    const aligned = placeAlongRay(b, [part], ray(60, 36), 0, { pin, yaw })!
    assert.ok(aligned.valid)
    assert.equal(heading(aligned.part), 0)
    assert.deepEqual(anchorPoints(aligned.part), pin ? [36, 36, 60, 36] : [60, 36, 84, 36])
    assert.equal(aligned.part.studs, undefined)
    const free = placeAlongRay(b, [part], ray(60, 36), 0, { pin, yaw, suppress: true })!
    assert.equal(free.part.studs?.length, 1)
    assert.ok(Math.abs(heading(free.part) - yaw) < 1e-8)
  }
})

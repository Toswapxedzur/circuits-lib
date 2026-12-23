import assert from 'node:assert/strict'
import test from 'node:test'
import { Ray, Vector3 } from 'three'
import { defaultPanel, hasPost, panelOrigin, panelsOverlap, spin } from '../src/panels'
import { materialize, panelAlongRay } from '../src/panelPlacement'
import { supportHeight } from '../src/scenery'
import { drop } from '../src/construction'
import type { Board, Part } from '../src/types'
import { poseOf } from '../src/worldModel'

const plate: Part = { id: 'P', x: 0, y: 0, z: 0, turn: 0, panel: defaultPanel, model: 'baseboard' }
const open: Board = { title: 'Alignment', mode: '3d', cols: 3, rows: 3, parts: [] }
const radians = (degrees: number) => (degrees * Math.PI) / 180
const down = (x: number, z: number) => new Ray(new Vector3(x, 100, z), new Vector3(0, -1, 0))
const wire = (z: number): Part => ({
  id: 'w' + z,
  model: 'wire_4',
  x: 42,
  z,
  y: 0,
  turn: 0,
  studs: [{ pin: 0, x: 24, z, y: 0 }],
})
function put(board: Board, x: number, z: number, angle: number, suppress = false, p = plate) {
  const [dx, dz] = spin(18, 12, angle)
  return panelAlongRay(board, [p], down(x + dx, z + dz), 0, undefined, undefined, angle, suppress)!
}
test('two exposed sockets pick an exact orientation within reach, one allows free rotation', () => {
  const board = { ...open, parts: [wire(0), wire(24)] }
  const fitted = put(board, 62, 1, radians(7))
  assert.ok(fitted.valid)
  assert.equal(fitted.part.yaw, undefined)
  assert.deepEqual(panelOrigin(fitted.part), [60, 0])
  assert.deepEqual(
    fitted.group!.slice(1).map((p) => p.studs![1]),
    [0, 24].map((z) => ({ pin: 1, boardId: 'P', x: 60, y: 0, z })),
  )
  assert.equal(put(board, 60, 0, radians(9)).group!.length, 3)
  const a = radians(20)
  const centered = put(board, 60 - 12 * Math.sin(a), 12 - 12 * Math.cos(a), a)
  assert.equal(centered.group!.length, 3)
  const free = put(board, 60, 0, radians(16))
  assert.ok(free.valid)
  assert.ok(Math.abs(free.part.yaw! - radians(16)) < 1e-8)
  assert.equal(free.group!.length, 2)
  const far = put(board, 66.1, 0, 0)
  assert.equal(far.group!.length, 1)
  assert.ok(Math.abs(panelOrigin(far.part)[0] - 66.1) < 1e-6)
  const suppressed = put(board, 61, 0, 0, true)
  assert.equal(suppressed.group!.length, 1)
  assert.deepEqual(panelOrigin(suppressed.part), [61, 0])
})
test('holes do not attract joints, and board-only alignment never adds a wire', () => {
  const perforated = { ...plate, panel: { ...defaultPanel, holes: [0] } }
  const result = put({ ...open, parts: [wire(0)] }, 60, 0, 0, false, perforated)
  assert.ok(result.valid)
  assert.equal(result.group!.length, 1)
  const flush = put(open, 37.5, 0, radians(6))
  assert.ok(flush.valid)
  assert.equal(flush.group!.length, 1)
  assert.deepEqual(panelOrigin(flush.part), [36, 0])
  assert.equal(flush.part.yaw, undefined)
  assert.equal(put(open, 34, 0, 0, true).valid, false)
})
test('a board already attached by one joint swings around that post without breaking the wire', () => {
  const board = { ...open, parts: [wire(0)] }
  const fitted = put(board, 60, 0, 0)
  const next = drop(board, fitted.group!)
  const moved = panelAlongRay(next, [fitted.part], down(60, -24), 0, new Vector3(84, 0, 0))!
  assert.ok(moved.valid)
  assert.deepEqual(panelOrigin(moved.part), [60, 0])
  assert.ok(Math.abs(moved.part.yaw! - Math.PI / 2) < 1e-8)
  assert.deepEqual(moved.group![1].studs, fitted.group![1].studs)
})
test('fractional orientation rotates support and true collision boundaries around the grabbed point', () => {
  const blank = { ...open, noBase: true as const }
  const pose = panelAlongRay(
    blank,
    [plate],
    down(30.25, 64),
    0,
    new Vector3(12, 0, 0),
    undefined,
    Math.PI / 4,
  )!
  assert.ok(pose.valid)
  const p = pose.part
  const m = poseOf(blank, p)
  const world = new Vector3(12, 0, 0).applyMatrix4(m)
  assert.ok(world.distanceTo(new Vector3(30.25, 0, 64)) < 1e-6)
  assert.ok(hasPost(p, p.x + 12, p.z))
  const cut = { ...p, panel: { ...p.panel!, holes: [1] } }
  assert.equal(supportHeight({ ...blank, parts: [p] }, world.x, world.z), 0)
  assert.equal(supportHeight({ ...blank, parts: [cut] }, world.x, world.z), -2)
  const [x, z] = panelOrigin(p)
  const [dx, dz] = spin(48, 0, Math.PI / 4)
  const flush = put(blank, x + dx, z + dz, Math.PI / 4).part
  assert.equal(panelsOverlap(p, flush), false)
  assert.equal(
    panelsOverlap(p, { ...flush, panelOffset: [flush.panelOffset![0] - 0.01, flush.panelOffset![1]] }),
    true,
  )
})
test('materializing the initial board remaps dangling implicit face references', () => {
  const cable: Part = {
    id: 'c',
    model: 'wire',
    x: 60,
    y: 0,
    z: 0,
    turn: 0,
    boardId: 'p',
    lead: { ends: [{ face: { x: 0, z: 0 }, at: [0, 2, 0], stud: true }] },
  }
  const [_, wireOnBoard, lead] = materialize({ ...open, parts: [wire(0), cable] }, 'base').parts
  assert.equal(wireOnBoard.studs![0].boardId, 'base')
  assert.equal(lead.lead!.ends[0].face!.boardId, 'base')
  assert.equal(lead.boardId, 'p')
})
test('the simulated angle of a swinging pin is kept when the other end lands', () => {
  const p = wire(0)
  const yaw = radians(-35)
  const [dx, dz] = spin(18, 0, yaw)
  const moving: Board = {
    ...open,
    parts: [p],
    runtime: {
      reeds: {},
      rotors: {},
      bodies: {
        w0: {
          position: [24 + dx, 0, dz],
          rotation: [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)],
          velocity: [0, 0, 0],
          angular: [0, 0, 0],
        },
      },
    },
  }
  const next = put(moving, 24 + 2 * dx + 1, 2 * dz, 0)
  assert.ok(next.valid)
  const span = next.group![1]
  assert.ok(Math.abs(span.yaw! - yaw) < 1e-6)
  assert.equal(span.studs!.length, 2)
  assert.ok(Math.abs(panelOrigin(next.part)[0] - 24 - 2 * dx) < 1e-6)
})

test('copying two plates and turning the set keeps their relative positions and post addresses', () => {
  const second = { ...plate, id: 'other', x: 60 }
  const span: Part = {
    ...wire(0),
    boardId: 'P',
    studs: [
      { pin: 0, boardId: 'P', x: 24, y: 0, z: 0 },
      { pin: 1, boardId: 'other', x: 60, y: 0, z: 0 },
    ],
  }
  const blank = { ...open, noBase: true as const }
  const yaw = radians(38)
  const result = panelAlongRay(
    blank,
    [plate, second, span],
    down(98.25, 120),
    0,
    new Vector3(0, 0, 0),
    undefined,
    yaw,
  )!
  assert.ok(result.valid)
  const [a, b, p] = result.group!
  const [x, z] = panelOrigin(a)
  const [dx, dz] = spin(60, 0, yaw)
  assert.ok(Math.abs(panelOrigin(b)[0] - x - dx) < 1e-6)
  assert.ok(Math.abs(panelOrigin(b)[1] - z - dz) < 1e-6)
  assert.deepEqual([p.studs![1].x, p.studs![1].z], [b.x, b.z])
})
test('moving a plate moves a remote lead by post index, and cannot overstretch it', () => {
  const q = { ...plate, x: 48 }
  const lead: Part = {
    id: 'c',
    model: 'wire',
    x: 24,
    y: 0,
    z: 0,
    turn: 0,
    lead: {
      ends: [
        { at: [0, 2, 0], stud: true },
        { face: { x: 48, z: 0, boardId: 'P' }, at: [24, 2, 0], stud: true },
      ],
    },
  }
  const board = { ...open, parts: [q, lead] }
  const proposal = put(board, 60, 0, 0, true, q)
  assert.ok(proposal.valid)
  assert.deepEqual(proposal.group![1].lead!.ends[1].face, { x: 60, z: 0, boardId: 'P' })
  assert.equal(put(board, 96, 0, 0, true, q).valid, false)
})
test('roll alone cannot disqualify a nearby socket', () => {
  const p = wire(0)
  function fit(tilt: number) {
    const a = radians(tilt)
    const b: Board = {
      ...open,
      parts: [p],
      runtime: {
        reeds: {},
        rotors: {},
        bodies: {
          w0: {
            position: [42, 0, 0],
            rotation: [Math.sin(a / 2), 0, 0, Math.cos(a / 2)],
            velocity: [0, 0, 0],
            angular: [0, 0, 0],
          },
        },
      },
    }
    return put(b, 61, 0, 0)
  }
  assert.equal(fit(3.9).group!.length, 2)
  assert.equal(fit(4.1).group!.length, 2)
})
test('edges may touch within roundoff. Solid overlaps are rejected in either order', () => {
  const free = { ...plate, loose: true, panel: { ...defaultPanel, fixed: false } }
  for (const [amount, blocked] of [
    [0, false],
    [1e-8, false],
    [0.001, true],
  ] as const) {
    for (const other of [
      { ...free, y: 3 - amount },
      { ...free, x: 48, panelOffset: [-amount, 0] as [number, number] },
    ]) {
      assert.equal(panelsOverlap(plate, other), blocked)
      assert.equal(panelsOverlap(other, plate), blocked)
    }
  }
})
test('an out-of-range socket does not pull the panel into an unconnected pose', () => {
  const board = { ...open, parts: [wire(0)] }
  const p = { ...plate, y: 2, loose: true, panel: { ...defaultPanel, fixed: false } }
  const placed = panelAlongRay(board, [p], down(65.9 + 18, 12), 0, undefined, 2)!
  assert.ok(placed.valid)
  assert.equal(placed.part.y, 2)
  assert.ok(Math.abs(panelOrigin(placed.part)[0] - 65.9) < 1e-6)
  assert.equal(placed.group!.length, 1)
})

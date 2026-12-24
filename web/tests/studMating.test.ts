import assert from 'node:assert/strict'
import test from 'node:test'
import { Ray, Vector3 } from 'three'
import { contacts, invalidPlacementIndex, validPlacement } from '../src/board'
import { obstruction } from '../src/clearance'
import { matedPosts } from '../src/contactPlane'
import { drop } from '../src/construction'
import { colliders, surfacePin } from '../src/geometry/colliders'
import data from '../src/geometry/metadata.json' with { type: 'json' }
import { placeAlongRay } from '../src/placementRay'
import type { Board, Part } from '../src/types'

const base: Part = { turn: 0, x: 120, z: 120, model: 'wire_1', id: 'base', y: 0 }
const board: Board = { title: 'Stack', cols: 25, rows: 25, mode: '3d', parts: [base] }
function upper(model: string, pin: number, yaw: number): Part {
  const p: Part = { ...base, model, y: 5, yaw, id: 'test', studs: [{ pin, x: 120, y: 5, z: 120 }] }
  const pts = contacts({ ...p, x: 0, z: 0 }, false)
  p.x -= pts[pin * 2]
  p.z -= pts[pin * 2 + 1]
  return p
}
test('every catalog post and all four walls of every socket have a matching local pin', () => {
  for (const m of data.filter((m) => m.pins.length && m.model !== 'battery_cell')) {
    const pieces = colliders(m.model)
    for (const kind of ['post', 'rim'] as const) {
      const pts = kind === 'post' ? (m.studs ?? m.pins) : m.pins
      for (let pin = 0; pin < pts.length / 2; pin++) {
        const surfaces = pieces.filter(({ stud }) => stud?.kind === kind && surfacePin(m.model, stud) === pin)
        // The caster hangs by two upper posts and has a wheel underneath.
        const expected = kind === 'post' ? 1 : m.model === 'motion_29' ? 0 : 4
        assert.equal(surfaces.length, expected, m.model + ' ' + kind + ' ' + pin)
      }
    }
  }
})
test('all exposed catalog sockets accept a centered square post at arbitrary yaw in either collision order', () => {
  for (const m of data.filter((m) => m.pins.length && m.model !== 'battery_cell')) {
    if (m.model === 'motion_29') continue // Top posts only.
    for (let i = 0; i < m.pins.length; i += 2) {
      const p = upper(m.model, i / 2, 0.61)
      // The turnout motor's dedicated shelf already fills its lower sockets.
      if (m.model === 'motion_27') {
        assert.equal(obstruction(board, p)?.id, base.id)
        assert.equal(obstruction({ ...board, parts: [p] }, base)?.id, p.id)
        continue
      }
      assert.equal(obstruction(board, p)?.id, undefined, m.model + ':' + i)
      assert.equal(obstruction({ ...board, parts: [p] }, base)?.id, undefined, m.model + ':' + i)
    }
  }
})
test('post clearance is local to the matching socket and preserves neighboring collisions', () => {
  for (const deg of [-0.1, 0.01, 1, 5, 25, 45, 60, 89.9, 90, 180, 210]) {
    const p = upper('wire_4', 0, (deg * Math.PI) / 180)
    assert.ok(validPlacement(board, p), String(deg))
    assert.equal(obstruction(board, { ...p, x: p.x + 0.01 })?.id, 'base')
    assert.equal(obstruction(board, { ...p, y: p.y - 0.01 })?.id, 'base')
  }
  const lower = { ...base, model: 'wire_4', x: 138 }
  const stacked = { ...board, parts: [lower] }
  assert.equal(obstruction(stacked, upper('wire_4', 0, 0.02))?.id, 'base')
  const outward = upper('wire_4', 0, 3.7)
  assert.ok(validPlacement(stacked, outward))
  assert.equal(matedPosts(drop(stacked, [outward]), lower), '|-18,0|')
  assert.equal(matedPosts(stacked, lower), '')
  assert.equal(
    obstruction({ ...board, parts: [{ ...base, model: 'lamp' }] }, upper('wire_4', 0, 0.3))?.id,
    'base',
  )
})
test('ray placement can stack at the far stud of a rotated link on another board', () => {
  const a = 0.4,
    dx = 36 * (Math.cos(a) - 1),
    dz = -36 * Math.sin(a)
  const panel: Part = {
    id: 'b',
    model: 'baseboard',
    x: 72,
    y: 0,
    z: 0,
    turn: 0,
    loose: true,
    panelOffset: [dx, dz],
    panel: { cols: 4, rows: 3, faces: 1, fixed: false, finish: 'clear' },
  }
  const link: Part = {
    ...base,
    model: 'wire_4',
    x: 54 + dx / 2,
    z: 12 + dz / 2,
    yaw: a,
    studs: [
      { pin: 0, x: 36, y: 0, z: 12 },
      { pin: 1, x: 72, y: 0, z: 12, boardId: 'b' },
    ],
  }
  const b = { ...board, cols: 4, parts: [panel, link] }
  const r = placeAlongRay(
    b,
    [{ ...base, id: 'new', model: 'wire_3' }],
    new Ray(new Vector3(72 + dx, 100, 12 + dz), new Vector3(0, -1, 0)),
    0,
    { pin: 0, yaw: 0.87, suppress: true },
  )
  assert.ok(r?.valid, JSON.stringify(r))
  assert.equal(r.part.y, 5)
  assert.equal(r.part.boardId, 'b')
  const after = drop(b, r.group ?? [r.part])
  assert.equal(invalidPlacementIndex(after), -1)
  assert.equal(matedPosts(after, link), '|18,0|')
})
test('the second socket of a 3-4-5 diagonal only clears the second post when seated', () => {
  const near = { ...base, x: 36, z: 36 },
    far = { ...base, id: 'other', x: 84, z: 72 }
  const b = { ...board, parts: [near, far] }
  const first = { pin: 0, x: 36, y: 5, z: 36 },
    second = { pin: 1, x: 84, y: 5, z: 72 }
  const single = {
    ...base,
    model: 'wire_6',
    id: 'diagonal',
    x: 60,
    y: 5,
    z: 54,
    yaw: -Math.atan2(3, 4),
    studs: [first],
  }
  const ray = new Ray(new Vector3(36, 100, 36), new Vector3(0, -1, 0))
  const aim = { pivotStud: first, yaw: single.yaw }
  const distant = placeAlongRay(b, [single], ray, 0, { ...aim, pointer: new Vector3(96, 0, 72) })
  assert.ok(distant?.valid)
  assert.deepEqual(distant.part.studs, [first, second])
  assert.equal(placeAlongRay(b, [single], ray, 0, aim)?.valid, true)
  assert.equal(obstruction(b, single)?.id, far.id)
  assert.equal(matedPosts(drop(b, [single]), far), '')
  const both = { ...single, studs: [first, second] }
  assert.ok(validPlacement(b, both))
  assert.equal(matedPosts(drop(b, [both]), far), '|0,0|')
  const implicit = { ...both, studs: undefined }
  assert.equal(obstruction(b, implicit), undefined)
  assert.equal(matedPosts(drop(b, [implicit]), far), '|0,0|')
})

test('ejecting a cell leaves the angled stud seated in the holder', () => {
  const post = { ...base, x: 36, z: 36, yaw: 0.6, studs: [{ pin: 0, x: 36, y: 0, z: 36 }] }
  for (const model of ['battery', 'battery_3v']) {
    for (const ejected of [false, true]) {
      const holder = { ...base, id: 'holder', model, x: 48, y: 5, z: 42, ejected }
      const b = { ...board, parts: [post, holder] }
      assert.equal(invalidPlacementIndex(b), -1)
      assert.equal(matedPosts(b, post), '|0,0|')
    }
  }
})

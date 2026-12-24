import assert from 'node:assert/strict'
import test from 'node:test'
import { Ray, Vector3 as V } from 'three'
import { deviceKey } from '../src/contactPlane'
import {
  cableDevices,
  cablePieces,
  endPoint,
  fitsStuds,
  mountedCablePieces,
  onStud,
  relink,
  validLeads,
  worldNodes,
} from '../src/cables'
import { constrainCables } from '../src/cableLimits'
import { defaultPanel } from '../src/panels'
import { clipAlongRay, placeAlongRay } from '../src/placementRay'
import { placement, carryParts } from '../src/construction'
import { reconcile } from '../src/worldModel'
import { validate } from '../src/worlds'
import type { Board, Part } from '../src/types'

const ray = (x: number, z = 12) => new Ray(new V(x, 120, z), new V(0, -1, 0))
function scene(loose = false) {
  const plate = (id: string, x: number): Part => ({
    id,
    model: 'baseboard',
    x,
    y: 0,
    z: 0,
    turn: 0,
    panel: { ...defaultPanel, fixed: !loose },
    loose: loose || undefined,
  })
  const a = plate('a', 0),
    b = plate('b', 48)
  const lead: Part = { id: 'lead', model: 'wire', x: 24, y: 0, z: 12, turn: 0, boardId: a.id }
  lead.lead = { ends: [onStud(lead, 12, 12), onStud(lead, 36, 12)] }
  const board: Board = { title: 'Plates', mode: '3d', cols: 8, rows: 4, noBase: true, parts: [a, b, lead] }
  return { board, a, b, lead }
}
test('fresh clips use only exact studs across plates, foreign studs conduct, unplug and copy independently', () => {
  const { board, b, lead } = scene()
  const source = placement({ ...board, noBase: undefined, parts: [] }, 'wire', 0, 0, 0, 0).part
  const out = placeAlongRay(board, [source], ray(24), 0, { freshCable: true })!
  assert.ok(out.valid)
  assert.equal(out.part.boardId, 'a')
  assert.equal(out.part.lead!.ends[1].face?.boardId, 'b')
  assert.equal(out.part.lead!.ends[1].face?.x, 48)
  assert.equal(clipAlongRay(board, lead, 1, ray(132)), undefined)
  const chosen = clipAlongRay(board, lead, 1, ray(48))!
  assert.ok(chosen.valid)
  const part = chosen.part
  board.parts[2] = part
  validate(board)
  const [d] = cableDevices(board, part)
  assert.equal(deviceKey(d, 0), 'a:top|12,12')
  assert.equal(deviceKey(d, 2), 'b:top|48,12')
  const copy = carryParts(board.parts, false).parts
  assert.equal(copy[2].lead!.ends[1].face?.boardId, copy[1].id)
  const unplugged = { ...part, lead: relink(part, board.parts, new Map([['a', 'a']])) }
  assert.equal(cableDevices(board, unplugged)[0].kind, 'NONE')
  const far = clipAlongRay(board, lead, 1, ray(72))!
  assert.equal(far.reason, 'Beyond cable length')
  b.panel = { ...b.panel!, holes: [4] }
  assert.equal(fitsStuds(board, part), false)
  assert.equal(validLeads(board, [part]), 0)
})
test('targeted part sockets on another plate use its own circuit and depth cycle', () => {
  const { board, b, lead } = scene()
  const post = { id: 'post', model: 'wire_1', x: 48, y: 0, z: 12, turn: 0, boardId: b.id }
  board.parts.push(post)
  const first = clipAlongRay(board, lead, 1, ray(48))!
  const bare = clipAlongRay(board, lead, 1, ray(48), 1)!
  assert.equal(first.part.lead!.ends[1].target, post.id)
  assert.equal(bare.part.lead!.ends[1].face?.boardId, b.id)
  assert.equal(deviceKey(cableDevices(board, first.part)[0], 2), 'b:top|48,12')
  assert.ok(first.valid && bare.valid)
})
test('world clips follow each moving panel, with slack until the two clips reach full length', () => {
  const { board, b, lead } = scene(true)
  const part = clipAlongRay(board, lead, 1, ray(48))!.part
  board.parts[2] = part
  const runtime = reconcile(board)
  const live = { ...board, runtime }
  const previous = cablePieces(live, part)
  const prior = runtime.bodies[b.id]
  const bodies: typeof runtime.bodies = {
    ...runtime.bodies,
    b: { ...prior, position: [52, 6, 0] as [number, number, number] },
  }
  constrainCables(live, bodies)
  assert.deepEqual(bodies.b.position, [52, 6, 0])
  const moved = { ...live, runtime: { ...runtime, bodies } }
  assert.notEqual(cablePieces(moved, part), previous)
  const end = endPoint(part, 1, board.parts, moved)
  assert.deepEqual(end.toArray(), [52, 8, 12])
  const tip = new V(11, 2, -9).applyMatrix4(mountedCablePieces(moved, part)[1].pose)
  assert.ok(tip.distanceTo(end) < 1e-6)
  bodies.b = { ...prior, position: [72, 0, 0], velocity: [5, 0, 0] }
  constrainCables(live, bodies)
  const [x, y] = worldNodes(moved, part)
  assert.ok(Math.abs(x.distanceTo(y) - 46) < 1e-6)
  assert.ok(Math.hypot(...bodies.b.angular) > 0, 'off-center cable impulse rotates the board')
  assert.ok(bodies.a.position[0] > 0 && bodies.b.position[0] < 72)
  assert.deepEqual(runtime.bodies.a.position, [0, 0, 0])
  assert.equal(validLeads(moved, [part]), -1)
})
test('clips must reach at reset as well as the current live pose', () => {
  const { board, b, lead } = scene(true)
  b.x = 72
  const runtime = reconcile(board)
  runtime.bodies.b.position = [48, 0, 0]
  const choice = clipAlongRay({ ...board, runtime }, lead, 1, ray(48))!
  assert.equal(choice.part.lead!.ends[1].face?.x, 72)
  assert.equal(choice.reason, 'Beyond cable length')
})
test('sockets on a hinged component follow its current yaw instead of stale grid addresses', () => {
  const { board, lead } = scene()
  const arm: Part = {
    id: 'pivot',
    model: 'wire_3',
    x: 24,
    y: 0,
    z: 12,
    turn: 0,
    boardId: 'a',
    studs: [{ pin: 0, x: 12, y: 0, z: 12, boardId: 'a' }],
  }
  board.parts.push(arm)
  const runtime = reconcile(board)
  const live = { ...board, runtime }
  runtime.bodies.pivot.position = [12, 0, 24]
  runtime.bodies.pivot.rotation = [0, -Math.SQRT1_2, 0, Math.SQRT1_2]
  const tip = clipAlongRay(live, lead, 1, ray(12, 36))!.part
  assert.equal(tip.lead!.ends[1].target, 'pivot')
  assert.equal(tip.lead!.ends[1].pin, 2)
  assert.equal(deviceKey(cableDevices(live, tip)[0], 2), '@pivot:2')
  assert.ok(endPoint(tip, 1, board.parts, live).distanceTo(new V(12, 6, 36)) < 1e-6)
  const empty = clipAlongRay(live, lead, 1, ray(36))!.part
  assert.equal(empty.lead!.ends[1].target, undefined)
  assert.equal(empty.lead!.ends[1].stud, true)
})
test('an actual gap can hold a cable midpoint but never an unattached clip', () => {
  const { board, b } = scene()
  b.x = 60
  board.parts = board.parts.slice(0, 2)
  const source = placement({ ...board, noBase: undefined, parts: [] }, 'wire', 0, 0, 0, 0).part
  const out = placeAlongRay(board, [source], ray(36), 0, { freshCable: true })!
  assert.ok(out.valid)
  assert.equal(out.part.x, 48)
  assert.equal(out.part.lead!.ends[1].face?.x, 60)
  assert.equal(clipAlongRay(board, out.part, 1, ray(48)), undefined)
  validate({ ...board, parts: [...board.parts, out.part] })
})
test('audio and jumper clips can use a second board and retain their original per-run lengths', () => {
  const { board } = scene()
  board.parts = board.parts.slice(0, 2)
  for (const model of ['audio', 'jumper']) {
    const source = placement({ ...board, noBase: undefined, parts: [] }, model, 0, 0, 0, 0).part
    const out = placeAlongRay(board, [source], ray(24), 0, { freshCable: true })!
    assert.ok(out.valid, model)
    assert.equal(out.part.lead!.ends.filter((e) => e.face?.boardId === 'b').length, model === 'audio' ? 1 : 2)
    validate({ ...board, parts: [...board.parts, out.part] })
    if (model === 'jumper') {
      const devices = cableDevices(board, out.part)
      assert.equal(deviceKey(devices[0], 0), 'a:top|24,12')
      assert.equal(deviceKey(devices[1], 0), 'b:top|60,12')
      assert.equal(deviceKey(devices[1], 2), 'b:top|48,12')
    }
  }
})
test('a pinned bend uses the sum of the spans and only pulls movable panels', () => {
  const { board, b, lead } = scene()
  b.panel = { ...b.panel!, fixed: false }
  b.loose = true
  const part = clipAlongRay(board, lead, 1, ray(48))!.part
  board.parts[2] = part
  part.lead!.bends = [[6, 6, 6]]
  const runtime = reconcile(board)
  const live = { ...board, runtime }
  runtime.bodies.b.position = [80, 0, 0]
  constrainCables(live, runtime.bodies)
  const [a, c] = worldNodes(live, part),
    via = new V(30, 6, 18)
  assert.ok(Math.abs(a.distanceTo(via) + c.distanceTo(via) - 46) < 1e-6)
  assert.equal(validLeads(live, [part]), -1)
  assert.equal(runtime.bodies.a, undefined)
})
test('a taut lead can turn a hinged arm without pulling its first post out', () => {
  const arm: Part = {
    id: 'arm',
    model: 'wire_3',
    turn: 0,
    x: 48,
    y: 0,
    z: 36,
    studs: [{ pin: 0, x: 36, y: 0, z: 36 }],
  }
  const lead: Part = { id: 'lead', model: 'wire', x: 36, y: 0, z: 12, turn: 0 }
  lead.lead = { ends: [onStud(lead, 36, 0), { at: [24, 6, 24], target: 'arm', pin: 2 }] }
  const board: Board = { mode: '3d', title: 'Arm', cols: 8, rows: 8, parts: [arm, lead] }
  const runtime = reconcile(board),
    live = { ...board, runtime }
  const state = runtime.bodies.arm
  state.position = [36, 0, 48]
  state.rotation = [0, -Math.SQRT1_2, 0, Math.SQRT1_2]
  state.angular = [0, 1, 0]
  const span = () => {
    const [a, b] = worldNodes(live, lead)
    return a.distanceTo(b)
  }
  assert.ok(span() > 54)
  constrainCables(board, runtime.bodies)
  assert.ok(span() <= 46.000001, String(span()))
  assert.equal(validLeads(live), -1)
  assert.ok(Math.abs(runtime.bodies.arm.angular[1]) < 1e-6)
})

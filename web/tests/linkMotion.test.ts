import assert from 'node:assert/strict'
import test from 'node:test'
import { Matrix4, Vector3 } from 'three'
import { cablePieces, cableUpdates, receiveCables } from '../src/cables'
import { endOf, fibreRoute } from '../src/fibre'
import { LinkMotion } from '../src/render/linkMotion'
import { poseOf } from '../src/worldModel'
import { cableFixture } from './cableFixture'
import type { Board, Part } from '../src/types'

const frame = (parts: Part[], clock: number, pan = 0): Board => ({
  title: '',
  mode: '3d',
  cols: 16,
  rows: 16,
  parts,
  runtime: { bodies: {}, rotors: {}, reeds: {}, cords: { w: clock }, instruments: { tube: { pan } } },
})
function tip(pose: Matrix4, sign: number) {
  const z = new Vector3().setFromMatrixColumn(pose, 2)
  const distance = z.length() / 2 - 0.06
  return new Vector3().setFromMatrixPosition(pose).addScaledVector(z.normalize(), sign * distance)
}

test('worker links share moving joints and keep both clips and a pinned bend fixed through the last step', () => {
  const wire: Part = {
    id: 'w',
    model: 'wire',
    x: 36,
    y: 12,
    z: 36,
    turn: 0,
    lead: { ends: [{ at: [-11, 2, -9] }, { at: [11, 2, -9] }], bends: [[0, 2, 4]] },
  }
  const parts = [wire]
  const first = frame(parts, 47)
  const next = frame(parts, 48)
  const motion = new LinkMotion()
  motion.sample(first, 1, true)
  const a = motion.pieces(first, wire)
  const updates = cableUpdates(frame([{ ...wire }], 48), { w: 47 })
  receiveCables(next, updates)
  const b = cablePieces(next, wire)
  assert.ok(a.some((p, i) => !p.pose.equals(b[i].pose)))
  const original = JSON.stringify([a, b])
  for (const t of [0, 0.25, 0.8]) {
    motion.sample(next, t)
    assert.ok(motion.changed.has('w'))
    const pieces = motion.pieces(next, wire)
    assert.equal(pieces[0], b[0])
    assert.equal(pieces[1], b[1])
    const nodes = pieces.slice(2).map((p) => tip(p.pose, -1))
    nodes.push(tip(pieces.at(-1)!.pose, 1))
    assert.ok(nodes[0].distanceTo(new Vector3(25, 14, 33)) < 1e-8)
    assert.ok(nodes.at(-1)!.distanceTo(new Vector3(47, 14, 33)) < 1e-8)
    assert.ok(nodes.some((p) => p.distanceTo(new Vector3(36, 14, 40)) < 1e-8))
    for (let i = 2; i < pieces.length; i++) {
      assert.ok(tip(pieces[i].pose, 1).distanceTo(nodes[i - 1]) < 1e-8)
      const expected = tip(a[i].pose, -1).lerp(tip(b[i].pose, -1), t)
      assert.ok(expected.distanceTo(nodes[i - 2]) < 1e-8)
    }
  }
  assert.equal(JSON.stringify([a, b]), original)
  motion.sample(next, 1)
  assert.ok(motion.changed.has('w'))
  assert.equal(motion.pieces(next, wire), b)
  motion.sample(frame(parts, 48), 0)
  assert.equal(motion.changed.size, 0)
  assert.equal(motion.pieces(next, wire), b)
})

test('the jacket follows the visible tube arc while its middle samples only solved routes', () => {
  const laser: Part = {
    id: 'source',
    model: 'laser',
    x: 24,
    y: 0,
    z: 24,
    turn: 0,
    fibre: { target: 'tube', width: 3, links: 20 },
  }
  const tube: Part = { id: 'tube', model: 'tube_12', x: 60, y: 0, z: 108, turn: 0 }
  const parts = [laser, tube]
  const motion = new LinkMotion()
  const a = frame(parts, 48, -10),
    b = frame(parts, 48, 10)
  motion.sample(a, 1)
  const previous = motion.route(a, laser)!
  const current = fibreRoute(b, laser)!
  assert.equal(previous.status, 'connected')
  assert.equal(current.status, 'connected')
  for (const t of [0, 0.25, 0.5, 0.75]) {
    motion.sample(b, t)
    const visible = frame(parts, 48, -10 + 20 * t)
    const route = motion.route(visible, laser)!
    const end = endOf(visible, tube)
    assert.ok(route.ends[1].pose.equals(end.pose))
    assert.ok(route.points[20].distanceTo(end.at.clone().addScaledVector(end.axis, 12)) < 1e-8)
    assert.ok(route.points[19].distanceTo(end.at.clone().addScaledVector(end.axis, 16)) < 1e-8)
    assert.ok(route.points[10].distanceTo(previous.points[10].clone().lerp(current.points[10], t)) < 1e-8)
  }
  motion.sample(b, 0.8, true)
  const settled = motion.route(b, laser)!
  assert.deepEqual(settled, current)
  const same = frame(parts, 48, 10)
  motion.sample(same, 0.1)
  assert.equal(motion.route(same, laser), settled)
  const move = new Matrix4().makeRotationY(0.4)
  motion.sample(same, 1, true, new Map([[tube.id, poseOf(same, tube).premultiply(move)]]))
  const edited = motion.route(same, laser)!
  assert.ok(edited.points[0].equals(settled.points[0]))
  assert.ok(edited.points[20].distanceTo(settled.points[20].clone().applyMatrix4(move)) < 1e-6)
  motion.sample(same, 1)
  assert.equal(motion.route(same, laser), settled)
})

test('host edits carry only attached clips and clear the offsets after release', () => {
  const board = cableFixture()
  const [pack, , wire] = board.parts
  const motion = new LinkMotion()
  motion.sample(board, 1)
  const solved = motion.pieces(board, wire)
  const offset = new Vector3(1, 2, -3)
  const delta = new Matrix4().makeTranslation(offset)
  const poses = new Map([[pack.id, poseOf(board, pack).premultiply(delta)]])
  motion.sample(board, 1, false, poses)
  assert.ok(motion.changed.has(wire.id))
  const edited = motion.pieces(board, wire)
  assert.ok(edited[0].pose.equals(solved[0].pose.clone().premultiply(delta)))
  assert.ok(edited[1].pose.equals(solved[1].pose))
  for (const channel of ['bend:0', 'bend:1']) {
    const i = solved.findIndex((p) => p.channel === channel)
    assert.ok(tip(edited[i].pose, -1).distanceTo(tip(solved[i].pose, -1).add(offset)) < 1e-8)
    assert.ok(tip(edited[i].pose, 1).distanceTo(tip(solved[i].pose, 1)) < 1e-8)
  }
  poses.clear()
  motion.sample(board, 1, false, poses)
  assert.ok(motion.changed.has(wire.id))
  assert.equal(motion.pieces(board, wire), solved)
  poses.set(pack.id, poseOf(board, pack).premultiply(delta))
  poses.set(wire.id, poseOf(board, wire).premultiply(delta))
  motion.sample(board, 1, false, poses)
  assert.equal(motion.pieces(board, wire), solved)
})

test('changing the slab footprint invalidates settled cable poses even at an unchanged clock', () => {
  const p: Part = {
    id: 'p',
    model: 'jumper',
    x: 24,
    y: 0,
    z: 36,
    turn: 0,
    lead: { ends: [-12, 0, 24, 12].map((x) => ({ at: [x, 2, 0], stud: true })) },
  }
  const board: Board = { title: 'Glass', mode: '3d', rows: 4, cols: 8, parts: [p] }
  const links = new LinkMotion()
  const minimum = (rows: number) => {
    const b = { ...board, rows }
    links.sample(b, 1, true)
    return Math.min(
      ...links
        .pieces(b, p)
        .filter((piece) => piece.channel.startsWith('bend:'))
        .map((piece) => piece.pose.elements[13]),
    )
  }
  assert.ok(minimum(4) < -1)
  assert.ok(minimum(10) > 0.5)
  assert.ok(minimum(4) < -1)
})

import { fields } from '../src/fields'
import { groundY, supportHeight } from '../src/scenery'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import test from 'node:test'
import { Vector3 } from 'three'
import type { Board, Part } from '../src/types'
import { BoardPhysics, loadBullet } from '../src/render/physics'
import { defaultPanel } from '../src/panels'
import { panelMass } from '../src/panelPayload'
import { massProp } from '../src/geometry/colliders'
import { PhysicalWorld } from '../src/sim/physicalWorld'
import { poseOf, reconcile } from '../src/worldModel'

const binary = readFileSync(createRequire(import.meta.url).resolve('ammojs3/dist/ammo.wasm.wasm'))
const bullet = await loadBullet(binary)
const fixed: Part = { id: 'panel', model: 'baseboard', turn: 0, x: 0, y: 0, z: 0, panel: defaultPanel }
const loose: Part = { ...fixed, loose: true, y: 9, panel: { ...defaultPanel, fixed: false, faces: 2 } }
const scene = (...parts: Part[]): Board => ({
  mode: '3d',
  cols: 9,
  rows: 8,
  title: 'Panel',
  parts,
  noBase: true,
})
const cell: Part = { id: 'cell', model: 'battery_cell', turn: 0, x: 18, y: 8, z: 12, loose: true, free: true }
const near = (a: number, b: number, tolerance = 0.05) =>
  assert.ok(Math.abs(a - b) < tolerance, a + ' expected near ' + b)

test('a fixed board supports a cell on its studs but has no collision across a missing row', () => {
  const physics = new BoardPhysics(bullet)
  const board = scene({ ...fixed, panel: { ...defaultPanel, holes: [4, 5, 6, 7] } }, cell, {
    ...cell,
    id: 'other',
    z: 24,
  })
  for (let i = 0; i < 240; i++) physics.update(board, 1 / 60)
  assert.equal(physics.bodyCount, 4)
  near(physics.poses.get('cell')!.elements[13], 1)
  near(physics.poses.get('other')!.elements[13], 4)
  physics.update(scene(), 0)
  assert.equal(physics.bodyCount, 1)
  physics.update({ ...scene(), noBase: undefined }, 0)
  assert.equal(physics.bodyCount, 2)
  physics.dispose()
})

test('board mass tracks missing cells and bottom posts support a free board above the glass', () => {
  near(massProp('baseboard', false, { ...loose.panel!, holes: [1, 5, 9] }).volume, 9 * (288 + 18))
  const physics = new BoardPhysics(bullet)
  const board = scene(loose)
  physics.update(board, 0)
  near(physics.poses.get('panel')!.elements[13], 9)
  for (let i = 0; i < 240; i++) physics.update(board, 1 / 60)
  near(physics.poses.get('panel')!.elements[13], 1)
  physics.dispose()
})

test('a mounted payload on the underside is part of one rigid body and can act as feet', () => {
  const feet = [0, 24].map(
    (z) =>
      ({ id: 'foot' + z, x: 0, z, y: 0, turn: 0, model: 'resistor', boardId: loose.id, under: true }) as Part,
  )
  const board = scene(loose, ...feet)
  const physics = new BoardPhysics(bullet)
  assert.ok(panelMass(board, loose).mass > panelMass(scene(loose), loose).mass)
  for (let i = 0; i < 300; i++) physics.update(board, 1 / 60)
  assert.equal(physics.bodyCount, 2)
  assert.ok(physics.poses.get('panel')!.elements[13] > 3)
  const bare = scene(loose)
  for (let i = 0; i < 200; i++) physics.update(bare, 1 / 60)
  near(physics.poses.get('panel')!.elements[13], 1)
  physics.dispose()
})

test('the spring can lift, rotate and release a loaded board without leaving static colliders behind', async () => {
  const payload: Part = { id: 'load', model: 'resistor', x: 0, z: 12, y: 0, turn: 0, boardId: loose.id }
  const held = scene({ ...loose, grab: { local: [18, 0, 12], target: [40, 25, 20], turn: 1 } }, payload)
  const simulation = new PhysicalWorld(async () => bullet)
  let runtime = reconcile(held)
  for (let i = 0; i < 40; i++) runtime = await simulation.advance(held, runtime, {})
  const pose = poseOf({ ...held, runtime }, loose)
  assert.ok(pose.elements[2] < -0.95)
  assert.ok(new Vector3(18, 0, 12).applyMatrix4(pose).distanceTo(new Vector3(40, 25, 20)) < 1)
  const local = pose
    .clone()
    .invert()
    .multiply(poseOf({ ...held, runtime }, payload))
  near(local.elements[12], 0)
  near(local.elements[14], 12)
  const free = scene(loose, payload)
  for (let i = 0; i < 90; i++) runtime = await simulation.advance(free, runtime, {})
  near(runtime.bodies.panel.position[1], 1)
  simulation.dispose()
})

test('off-center magnetic attraction transfers both force and torque to a loose board', () => {
  const carried: Part = { id: 'left', model: 'magnet', x: 0, y: 0, z: 0, turn: 0, boardId: loose.id }
  const other: Part = { ...carried, id: 'right', boardId: undefined, x: -24, y: loose.y }
  const b = scene(loose, carried, other)
  const { forces } = fields(b, {})
  assert.ok(Math.hypot(...forces.panel.force) > 0)
  assert.ok(Math.hypot(...forces.panel.torque) > 0)
  near(forces.panel.force[0], -forces.right.force[0])
})

test('placement and wheel supports see through a rotated cutout and ignore a removed board', () => {
  const board = scene({ ...fixed, x: 144, z: 36, turn: 1, panel: { ...defaultPanel, holes: [1] } })
  assert.equal(supportHeight(board, 0, 0), groundY)
  assert.equal(supportHeight(board, 144, 24), groundY)
  assert.equal(supportHeight(board, 144, 36), 0)
  assert.equal(supportHeight(scene(loose), 12, 12), groundY)
})

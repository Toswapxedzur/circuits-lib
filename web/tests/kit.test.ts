import test from 'node:test'
import assert from 'node:assert/strict'
import motionKit from '../src/motionKit.json'
import expansion from '../art/expansion-labels.json'
import square from '../art/square-labels.json'
import fibre from '../art/fibre-labels.json'
import { anchorPoints, catalog, devices, released, snap, terminals, validPlacement } from '../src/board'
import { collection, families, fibreEnds, physical, physicsKit } from '../src/kit'
import { collectionModels } from '../src/modules'
import { createSolver } from '../src/sim/spice'
import { exported, imported, validate, world } from '../src/worlds'
import type { Board, Part } from '../src/types'

const part = (model: string, control?: number): Part => ({
  id: model,
  model,
  x: 36,
  y: 0,
  z: 36,
  turn: 0,
  control,
})
const board = (...parts: Part[]): Board => ({ title: 'Kit', cols: 10, rows: 8, mode: '3d', parts })
const plan = (model: string, control?: number) => devices(board(part(model, control)))[0]

test('all 60 new designs are named 3D parts and survive saved hands and board exports', () => {
  const designs = { ...expansion, ...square, ...fibre }
  const ids = Object.keys(designs)
  assert.equal(ids.length, 60)
  assert.deepEqual(collectionModels('3d', ids), ids)
  assert.deepEqual(collectionModels('2d', ids), [])
  const labels = new Map(catalog.map((c) => [c.model, c.label]))
  for (const [id, name] of Object.entries(designs)) assert.equal(labels.get(id), name)
  const saved = imported(JSON.parse(exported(world(collection()))))
  assert.deepEqual(
    saved.board.parts.map((p) => p.model).sort(),
    physical.filter((m) => !m.startsWith('motion_')).sort(),
  )
})

test('panels group three axes per size and clear fibre lists only connectable ends', () => {
  for (const width of [6, 8, 10, 12, 16, 20, 24]) {
    assert.ok(families.Panels.includes(`panel_h_${width} panel_v_${width} panel_dual_${width}`))
    assert.ok(fibreEnds.includes('tube_' + width))
  }
  for (const id of ['laser', 'led', 'lamp_3v', 'collimator', 'photodiode']) assert.ok(fibreEnds.includes(id))
  for (const id of ['fiber', 'adapters', 'tree', 'panel_h_6']) {
    assert.ok(physical.includes(id))
    assert.ok(!fibreEnds.includes(id))
  }
})

test('loose accessories have movable anchors and no electrical or structural posts', () => {
  const tree = snap(board(), 'tree', 36, 36, 0, 0)
  assert.ok(tree.valid)
  assert.deepEqual(anchorPoints(tree.part), [36, 36])
  assert.deepEqual(terminals(tree.part), [])
  assert.deepEqual(devices(board(tree.part))[0].xz, [])
  assert.equal(validPlacement(board(), { ...tree.part, y: 5 }), true)
  assert.equal(snap(board(tree.part), 'wire_1', 36, 36, 0, 0).valid, false)
  assert.equal(snap(board(part('wire_1')), 'tree', 36, 36, 0, 0).valid, false)
  assert.equal(snap(board(), 'magnet', -12, 0, 0, 0).valid, false)
  assert.throws(() => validate({ ...board({ ...part('tree'), pins: [0, 0, 1, 1] }), mode: '2d' }))
})

test('kit ratings and stored charge survive local export/import', () => {
  const capacitors = ['film20', 'film100', 'capacitor_small_10', 'capacitor_medium_100', 'capacitor_big_470']
  assert.deepEqual(
    capacitors.map((m) => plan(m).params[0]),
    [2e-8, 1e-7, 1e-5, 1e-4, 4.7e-4],
  )
  assert.deepEqual(plan('resistor_5k1').params, [5100])
  assert.deepEqual(plan('battery_3v').params, [3, 0.01])
  for (const model of capacitors) {
    const item = world(board(part(model)))
    item.charges[model] = 1e-9
    assert.deepEqual(imported(JSON.parse(exported(item))).charges[model], 1e-9)
  }
  const open = { ...part('battery_3v'), ejected: true }
  validate(board(open))
  assert.equal(devices(board(open))[0].kind, 'NONE')
})

test('only a held touch or vibration contact conducts and a tilt switch never shorts both throws', () => {
  for (const model of ['touch', 'vibration']) {
    const held = board(part(model, 1))
    assert.equal(devices(held)[0].kind, 'CONDUCTOR')
    assert.equal(devices(released(held))[0].kind, 'NONE')
  }
  assert.deepEqual(plan('tilt', 0).xz, [24, 36, 36, 24])
  assert.deepEqual(plan('tilt', 1).xz, [48, 36, 36, 24])
  assert.deepEqual(plan('ir', 1).xz, [24, 36, 48, 36])
  assert.equal(plan('ir', 0).kind, 'NONE')
  assert.equal(plan('reed', 1).kind, 'CONDUCTOR')
  assert.equal(plan('photo', 0).params[0], 100000)
  assert.equal(plan('photo', 1).params[0], 100)
  assert.equal(plan('photodiode', 0.5).params[0], 0.005)
})

test('a generator drives the full potentiometer track and a meter reads the wiper', async () => {
  const solver = await createSolver()
  for (const control of [0, 0.5, 1]) {
    // Probe the same nodes directly to isolate the electrical model from placement.
    solver.configure(
      devices(
        board({ ...part('generator', 0.5), z: 30 }, part('varres_tee', control), {
          ...part('voltmeter'),
          pins: [36, 24, 48, 36],
        }),
      ),
    )
    const values = await solver.solve({})
    const resistance = 1000 - 990 * control
    const lower = 1 / (1 / resistance + 1 / 1e7)
    const current = 3 / (1 + 1010 - resistance + lower)
    assert.ok(Math.abs(values.voltmeter.voltage - current * lower) < 1e-6)
    assert.ok(Math.abs(values.generator.current + current) < 1e-8)
    assert.ok(Math.abs(values.varres_tee.current - current) < 1e-8)
  }
})

test('the Physics kit filter exposes all 60 designs once and only in 3D', () => {
  const ids = Object.keys(motionKit)
  assert.equal(ids.length, 54)
  assert.deepEqual(
    [...physicsKit].sort(),
    [...ids, 'servo_compact', 'servo_heavy', 'color_sensor', 'rangefinder', 'anemometer', 'barometer'].sort(),
  )
  assert.deepEqual(collectionModels('3d', physicsKit), physicsKit)
  assert.deepEqual(collectionModels('2d', physicsKit), [])
})

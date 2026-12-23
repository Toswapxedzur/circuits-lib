import assert from 'node:assert/strict'
import test from 'node:test'
import { Ray, Vector3 } from 'three'
import { fittedBounds } from '../src/clearance'
import { endOf, fibreRoute, suggestedLinks } from '../src/fibre'
import { LightGeometry } from '../src/lightGeometry'
import { paths } from '../src/lightPaths'
import { attachments, mountChoice, needsMount, settleMounts } from '../src/mounts'
import { insertModels } from '../src/opticalParts'
import { modelOf, renderedModel } from '../src/partState'
import { standSpec, standWidths } from '../src/stands'
import type { Board, Part } from '../src/types'
import { exported, imported, validate, world } from '../src/worlds'

const board = (...parts: Part[]): Board => ({
  title: 'Interchangeable optics',
  mode: '3d',
  cols: 40,
  rows: 40,
  ambient: 0,
  parts,
})
const part = (model: string, props: Partial<Part> = {}): Part => ({
  id: model,
  model,
  x: 48,
  z: 48,
  y: 0,
  turn: 0,
  ...props,
})
const insert = (model: string, host: Part, props: Partial<Part> = {}) =>
  part(model, { mount: { host: host.id, port: 'insert' }, ...props })
const near = (actual: number, expected: number) =>
  assert.ok(Math.abs(actual - expected) < 1e-7, actual + ' != ' + expected)
const compact = part('optic_base')
const panel = part('panel_dual_12', { empty: true })
const ray = new Ray(new Vector3(48, 100, 48), new Vector3(0, -1, 0))

test('inserts need a compatible vacant stand and clear volume', () => {
  assert.deepEqual(attachments(board(compact), compact), insertModels.slice(0, 3))
  assert.deepEqual(attachments(board(panel), panel), insertModels)
  for (const model of insertModels) {
    assert.ok(needsMount(model))
    assert.throws(() => validate(board(part(model))))
    assert.equal(
      mountChoice(board(compact), part(model), ray).valid,
      insertModels.slice(0, 3).includes(model),
    )
    const choice = mountChoice(board(panel), part(model), ray)
    assert.equal(choice.valid, true, model)
    assert.deepEqual(choice.candidate?.mount, { host: panel.id, port: 'insert' })
    const filled = board(panel, choice.candidate!)
    validate(filled)
    assert.equal(mountChoice(filled, part('glass_insert', { id: 'second' }), ray).valid, false)
    assert.throws(() => validate(board({ ...panel, empty: false }, choice.candidate!)))
    assert.equal(mountChoice(board(panel, part('wire_1', { y: 10 })), part(model), ray).valid, false, model)
    assert.deepEqual(settleMounts(board(choice.candidate!), filled).parts, [])
  }
})

test('a compact base with an insert reproduces the original aperture and reflection', () => {
  const laser = part('laser', { z: 24 })
  const target = part('photodiode', { x: 84 })
  const mirror = insert('mirror_insert', compact)
  assert.equal(new LightGeometry(board(compact)).panes.length, 0)
  for (const model of ['mirror', 'lens', 'splitter']) {
    const [stock] = new LightGeometry(board(part(model))).panes
    const [fitted] = new LightGeometry(board(compact, insert(model + '_insert', compact))).panes
    near(stock.center.distanceTo(fitted.center), 0)
    near(stock.normal.distanceTo(fitted.normal), 0)
    near(stock.halfDepth, fitted.halfDepth)
  }
  const scene = board(laser, compact, mirror, target)
  near(paths(scene).routes(target, laser.id)[0].weight, 0.92)
  const splitter = insert('splitter_insert', compact, { splitRatio: 0.6 })
  near(paths(board(laser, compact, splitter, target)).routes(target, laser.id)[0].weight, 0.54)
  const saved = imported(JSON.parse(exported(world(board(compact, splitter)))))
  assert.deepEqual(saved.board.parts[1], splitter)
  assert.equal(
    paths(board(laser, compact, { ...mirror, control: 0.5 }, target)).routes(target, laser.id).length,
    0,
  )
})

test('panels and tubes share width, bearing and live angles with their collision geometry', () => {
  for (const width of standWidths)
    for (const model of ['glass_insert', 'mirror_insert', 'tube_insert']) {
      const host = part((model === 'tube_insert' ? 'panel_dual_' : 'tube_') + width, { empty: true })
      const child = insert(model, host)
      const scene = board(host, child)
      const frame = modelOf(scene, host)
      assert.equal(frame, (model === 'tube_insert' ? 'tube_' : 'panel_dual_') + width)
      const [flat] = new LightGeometry(scene).panes
      near(flat.center.y, standSpec(frame)!.pivot)
      near(flat.right.length(), width / 2)
      const [left, , , right] = fittedBounds(scene, child)
      // Placement uses the full width without the shaft solver inset. The tube rim adds a pixel per side.
      near(right - left, width + (model === 'tube_insert' ? 2 : 0))
      scene.runtime = { bodies: {}, rotors: {}, reeds: {}, instruments: { [host.id]: { pan: 90, tilt: 30 } } }
      const [turned] = new LightGeometry(scene).panes
      near(turned.center.distanceTo(flat.center), 0)
      near(turned.normal.y, 0.5)
      near(turned.normal.x, Math.sqrt(3) / 2)
    }
})

test('a fitted lens and adjustable tube focus actual rays and expose a working fibre end', () => {
  const lens = insert('lens_insert', panel, { focalLength: 24 })
  const source = part('laser', { x: 50, z: 24 })
  const slope = (scene: Board, laser: Part) => {
    const [, segment] = paths(scene).segments(laser)
    const delta = segment.point.clone().sub(segment.origin)
    return delta.x / delta.z
  }
  near(slope(board(panel, lens, source), source), -2 / 24)
  const elevated = { ...source, y: 6 }
  for (let power = -3; power <= 3; power++) {
    const tube = insert('tube_insert', panel, { power })
    const scene = board(panel, tube, elevated)
    near(slope(scene, elevated), (-2 * power) / 96)
    assert.equal(renderedModel(tube, modelOf(scene, tube)), 'tube_insert_12_' + power)
    assert.ok(attachments(scene, tube).includes('adapters'))
  }
  const host = { ...panel, z: 144 }
  const tube = insert('tube_insert', host, { z: 144 })
  const laser = part('laser', { z: 24 })
  const scene = board(host, tube, laser)
  const stock = part('tube_12', { z: 144 })
  near(endOf(scene, tube).at.distanceTo(endOf(board(stock), stock).at), 0)
  laser.fibre = { target: tube.id, links: suggestedLinks(scene, laser, tube), width: 3 }
  assert.ok(fibreRoute(scene, laser)?.output)
})

import assert from 'node:assert/strict'
import test from 'node:test'
import { Vector3 } from 'three'
import { suggestedLinks } from '../src/fibre'
import { LightGeometry } from '../src/lightGeometry'
import { paths } from '../src/lightPaths'
import { focalLength } from '../src/opticalParts'
import { activeSources } from '../src/render/lights'
import { standAngles, standModel, standPose, standSpec, standWidths } from '../src/stands'
import type { Board, Part } from '../src/types'

const board = (...parts: Part[]): Board => ({
  title: 'Square optics',
  cols: 40,
  rows: 40,
  mode: '3d',
  ambient: 0,
  parts,
})
const part = (model: string, x: number, z: number, y = 0): Part => ({ id: model, model, x, z, y, turn: 0 })
const live = (scene: Board, id: string, controls: Record<string, number>): Board => ({
  ...scene,
  runtime: { bodies: {}, rotors: {}, reeds: {}, instruments: { [id]: controls } },
})
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-7, a + ' != ' + b)
const laser = part('laser', 48, 24)
const panel = { ...part('panel_dual_12', 48, 48), pan: -45, reflectivity: 0.5, opacity: 0.5 }
const ahead = part('photodiode', 48, 84)
const right = { ...part('photodiode', 84, 48), id: 'right' }

test('every insert pivots at the baked aperture and follows only its stand axes', () => {
  for (const family of ['panel_h', 'panel_v', 'panel_dual', 'tube']) {
    for (const width of standWidths) {
      const model = standModel(family + '_6', width)
      const p = { ...part(model, 48, 48, 5), pan: -30, tilt: 15, turn: 1 }
      const scene = live(board(p), p.id, { pan: 90, tilt: 30 })
      const center = new Vector3(p.x, p.y + standSpec(model)!.pivot, p.z)
      const [pane] = new LightGeometry(scene).apertures.around(center, 1)
      const pose = standPose(scene, p)
      near(pane.center.distanceTo(center), 0)
      near(pane.right.length(), width / 2)
      near(pane.up.length(), width / 2)
      near(pane.normal.distanceTo(new Vector3().setFromMatrixColumn(pose, 2)), 0)
      near(pane.normal.y, family === 'panel_h' ? 0 : 0.5)
      near(pane.normal.x, family === 'panel_v' ? Math.sqrt(3) / 2 : 0)
      assert.deepEqual(standAngles(p), {
        pan: family === 'panel_v' ? 0 : -30,
        tilt: family === 'panel_h' ? 0 : 15,
      })
    }
  }
})

test('panels reflect before opacity, keep tint on both paths, and leave an empty opening', () => {
  const scene = (settings: Partial<Part> = {}) =>
    paths(board({ ...laser, tint: 'white' }, { ...panel, ...settings }, ahead, right))
  const transmitted = scene().routes(ahead, laser.id)[0]
  const reflected = scene().routes(right, laser.id)[0]
  near(transmitted.weight, 0.25)
  near(reflected.weight, 0.5)
  const red = scene({ color: '#ff0000' })
  for (const [target, fraction] of [
    [ahead, 0.25],
    [right, 0.5],
  ] as const) {
    const [route] = red.routes(target, laser.id)
    const ray = red.segments(laser).find((s) => s.part === target)!
    assert.deepEqual(ray.color, [1, 0, 0])
    assert.deepEqual(route.color, ray.color)
    near(route.weight, fraction / 3)
    near(ray.power, route.weight)
  }
  assert.equal(scene({ color: '#000000' }).segments(laser).length, 1)
  near(scene({ reflectivity: 1 }).routes(right, laser.id)[0].weight, 1)
  near(scene({ reflectivity: 0, opacity: 0 }).routes(ahead, laser.id)[0].weight, 1)
  assert.equal(scene({ empty: true }).beam(laser)?.part, ahead)
})

test('solar samples and individual rays share the tint and attenuation of panel rays', () => {
  const sun = part('solar_panel', 48, 48)
  const lit = (opacity: number) =>
    paths({
      ...board(sun, { ...part('panel_dual_24', 48, 72, 15), tilt: 45, opacity }),
      sun: [0, 1, 1],
    }).solar(sun)
  assert.ok(lit(0) > 0)
  near(lit(0.5), lit(0) / 2)
  near(lit(1), 0)
  const spot = part('spotlight', 48, 24)
  const guide = paths(board(spot, { ...panel, color: '#ff0000' }, right))
  const segments = guide.segments(spot)
  const paneHit = segments.find((s) => s.aperture?.part === panel || s.aperture?.part.id === panel.id)!
  const outputs = segments.filter((s) => s.origin === paneHit.point)
  assert.equal(outputs.length, 2)
  near(outputs[0].power, 2 * outputs[1].power)
  assert.deepEqual(outputs[0].color, [1, 0, 0])
  assert.ok(
    guide.routes(right, spot.id).some((r) => r.points.length === 3 && r.color[1] === 0 && r.color[2] === 0),
  )
})

test('all seven tube powers focus or diverge off-axis rays and a flat tube passes straight through', () => {
  const tube = part('tube_12', 48, 48)
  near(focalLength(tube), 48)
  const shifted = { ...laser, x: 50, y: 6 }
  for (let power = -3; power <= 3; power++) {
    const [, ray] = paths(board(shifted, { ...tube, power })).segments(shifted)
    const d = ray.point.clone().sub(ray.origin)
    near(d.x / d.z, (-2 * power) / 96)
    near(ray.power, 0.94)
  }
  const edge = { ...shifted, x: 54.5 }
  const rim = paths(board(edge, tube)).beam(edge)!
  assert.equal(rim.part, tube)
  assert.equal(rim.aperture, undefined)
})

test('a fitted fibre follows a powered tube and a relay can bridge more than one beam range', () => {
  const tube = part('tube_12', 84, 108)
  const remote = part('photodiode', 96, 144, 6)
  const source: Part = { ...laser, fibre: { target: tube.id, width: 3, links: 20 } }
  const b = board(tube, source, remote)
  assert.equal(paths(b).receiver(remote, 0), undefined)
  const aimed = paths(live(b, tube.id, { pan: (Math.atan2(12, 36) * 180) / Math.PI }))
  assert.equal(aimed.beam(source)?.part, remote)
  near(aimed.routes(remote, source.id)[0].weight, 0.9)
  const input = { ...part('collimator', 48, 60, 7), turn: 2, id: 'input' }
  const output = part('collimator', 48, 384, 7)
  const far = part('photodiode', 48, 420)
  const links = suggestedLinks(board(input, output), input, output)
  const relay = { ...input, fibre: { target: output.id, width: 3 as const, links } }
  const guide = paths(board(laser, relay, output, far))
  near(guide.routes(far, laser.id)[0].weight, 0.9)
  assert.equal(guide.segments(laser)[1].part, far)
})

test('the lit signal lens uses its own branch current and the measured position', () => {
  const signal = part('signal', 48, 24)
  const b = board(signal, ahead)
  assert.equal(paths(b).segments(signal).length, 0)
  for (const [lens, x] of [
    ['red', 42],
    ['amber', 48],
    ['green', 54],
  ] as const) {
    const scene = live(b, signal.id, { [lens]: 0.5 })
    const guide = paths(scene)
    const branch = lens === 'red' ? signal.id : signal.id + '~' + lens
    assert.equal(guide.receiver(ahead, 0)?.links[0].id, branch)
    const light = guide.source(signal)!
    const lit = activeSources(scene, { [branch]: { voltage: 3, current: 0.01 } })
    assert.equal(lit[0].segments, guide.segments(signal))
    assert.equal(activeSources(scene, {}).length, 0)
    near(light.pose.elements[12], x)
    near(light.pose.elements[13], 10.5)
    near(light.pose.elements[14], 27.5)
    near(lit[0].gain, 0.5)
    assert.deepEqual(guide.routes(ahead, branch)[0].color, light.color)
  }
})

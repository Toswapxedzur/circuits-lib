import assert from 'node:assert/strict'
import test from 'node:test'
import { Vector3 } from 'three'
import { paths } from '../src/lightPaths'
import { LightingEncoder } from '../src/render/lightingFrame'
import { installBatch, traceBatch } from '../src/sim/sourceBatch'
import { poseOf } from '../src/worldModel'
import type { Board, Part } from '../src/types'

const part = (model: string, z = 24): Part => ({ model, id: model, x: 48, y: 0, z, turn: 0 })
const board = (...parts: Part[]): Board => ({
  mode: '3d',
  title: 'Light conductors',
  parts,
  cols: 20,
  rows: 32,
  ambient: 0,
})
const mount = (model: string, host: Part, port = 'optic'): Part => ({
  ...part(model),
  mount: { host: host.id, port },
})
const reading = { current: 0.02, voltage: 5 }
const close = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-6, a + ' != ' + b)

test('only the mounted guide transmits a laser, through its actual outlet and with two end losses', () => {
  const laser: Part = { ...part('laser'), tint: 'blue' }
  const guide = mount('guide', laser)
  const sensor = part('photodiode', 288)
  const b = board(guide, sensor, laser)
  const p = paths(b)
  const rays = p.segments(laser)
  assert.equal(rays.length, 2)
  const [entrance, exit] = rays
  assert.equal(entrance.part, guide)
  assert.equal(exit.part, sensor)
  const outlet = new Vector3(19.5, 3, 0).applyMatrix4(poseOf(b, guide))
  close(outlet.distanceTo(exit.origin), 0)
  close(exit.origin.distanceTo(entrance.point), 39)
  close(exit.startPower, 0.96 ** 2)
  const [link] = p.receiver(sensor, 0)!.links
  assert.equal(link.id, laser.id)
  close(link.weight, exit.power)
  assert.equal(p.routes(sensor, laser.id)[0].points, exit.points)
  const frame = new LightingEncoder().encode(b, { laser: reading })!
  assert.deepEqual(frame.detectors.get(guide.id), [0, 0, exit.startPower])
  assert.deepEqual(frame.detectors.get(sensor.id), [0, 0, exit.power])
  assert.equal(paths(board(sensor, laser)).receiver(sensor, 0), undefined)
  const blocker = part('speaker', 108)
  assert.equal(paths(board(sensor, laser, guide, blocker)).receiver(sensor, 0), undefined)
  const legacy = { ...guide, z: 60, y: 8.5, mount: undefined }
  const old = paths(board(legacy, laser))
  assert.equal(old.beam(laser)?.part, legacy)
  assert.equal(old.sourceGlow(laser), undefined)
})

test('a pitched and rolled guide conducts only intercepted packets, retaining the source spectrum', () => {
  for (const model of ['lamp', 'led', 'led_green', 'rgb', 'lamp_3v', 'lamp_6v', 'spotlight', 'laser']) {
    const source = { ...part(model), control: 0.7, turn: 1, tint: 'green' as const }
    const rod = { ...mount('guide', source), mount: { host: model, port: 'optic', twist: 1.2 } }
    const b = board(source, rod)
    const p = paths(b),
      inverse = poseOf(b, rod).invert()
    const hits = p.segments(source).filter((r) => !r.depth && r.part === rod)
    const exits = p.segments(source).filter((r) => r.depth === 1 && r.points.length >= 4)
    assert.ok(exits.length > 0, model)
    const sum = exits.reduce((s, r) => s + r.startPower, 0)
    assert.ok(sum < hits.reduce((s, r) => s + r.power, 0))
    for (const ray of exits) {
      const inlet = ray.points[1].clone().applyMatrix4(inverse)
      const out = ray.origin.clone().applyMatrix4(inverse)
      close(inlet.x, -19.5)
      close(out.x, 19.5)
      assert.ok(Math.abs(out.y - 3) <= 2.001 && Math.abs(out.z) <= 2.501)
      assert.deepEqual(ray.color, [0, 1, 0])
    }
    if (model === 'spotlight') assert.ok(exits.some((r) => r.points.length > 5))
  }
})

test('all 15 tree tips split the collected power, drive filtered receivers and follow the host current', () => {
  for (const model of ['lamp', 'led', 'rgb']) {
    const source = { ...part(model), tint: 'blue' as const }
    const holder = mount('holder', source),
      tree = mount('tree', holder, 'crown')
    const sensor = part('photo', 48)
    const b = board(tree, holder, source, sensor)
    const p = paths(b)
    const rays = p.segments(source)
    const tips = new Map<Vector3, number>()
    for (const r of rays)
      if (r.depth === 1 && r.points.length >= 6) {
        const center = r.points.at(-3)!
        tips.set(center, (tips.get(center) ?? 0) + r.startPower)
      }
    assert.equal(tips.size, 15)
    const colors = p.accessoryColor(tree, { [model]: reading })
    assert.equal(colors[0] + colors[1], 0)
    assert.ok(colors[2] > 0)
    const incident = rays.filter((r) => !r.depth && r.part === tree).reduce((s, r) => s + r.power, 0)
    for (const perTip of tips.values()) close(perTip, (incident * 0.96 ** 2) / 25)
    const routes = p.routes(sensor, model)
    assert.ok(routes.some((r) => r.points.length >= 6))
    const red = { ...sensor, filter: 'red' as const }
    assert.equal(paths(board(source, holder, tree, red)).receiver(red, 0), undefined)
    assert.deepEqual(p.accessoryColor(tree, {}), [0, 0, 0])
    const disconnected = board(tree, source, { ...holder, mount: undefined })
    assert.deepEqual(paths(disconnected).accessoryColor(tree, { [model]: reading }), [0, 0, 0])
  }
})

test('worker batches preserve accessory power, filter losses and switch-off', () => {
  const source = { ...part('led'), tint: 'white' as const }
  const guide = { ...mount('guide', source), color: '#ff0000', absorption: 0.25 }
  const b = board(guide, source)
  const encoder = new LightingEncoder()
  const reference = encoder.encode(b, { led: reading })!.detectors.get('guide')!
  assert.ok(reference[0] > 0)
  assert.equal(reference[1] + reference[2], 0)
  const copy = structuredClone(b)
  installBatch(copy, structuredClone(traceBatch(b, ['led'])))
  assert.deepEqual(encoder.encode(copy, { led: reading })!.detectors.get('guide'), reference)
  const dim = encoder.encode(copy, { led: { ...reading, current: 0.01 } })!
  close(dim.detectors.get('guide')![0], reference[0] / 2)
  assert.deepEqual(encoder.encode(copy, {})!.detectors.get('guide'), [0, 0, 0])
})

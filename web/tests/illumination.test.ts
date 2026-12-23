import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { invalidPlacementIndex, devices } from '../src/board'
import { airOf } from '../src/illumination'
import { paths, beamWidth } from '../src/lightPaths'
import { activeSources } from '../src/render/lights'
import { LightingEncoder } from '../src/render/lightingFrame'
import { stride, Volume } from '../src/render/volume'
import { detectorColor } from '../src/render/optics'
import { createSolver } from '../src/sim/spice'
import { validate } from '../src/worlds'
import type { Board, Part } from '../src/types'
import { overlay } from '../src/lab/layers'
import { drive } from '../src/emitterPower'
import { illuminationFixture, mirrorFixture, sunFixture } from './illuminationFixture'

const lamp: Part = { model: 'lamp', id: 'lamp', x: 48, y: 0, z: 24, turn: 0 }
const receiver: Part = { model: 'photodiode', id: 'diode', x: 48, y: 0, z: 72, turn: 0, control: 0 }
const board = (...parts: Part[]): Board => ({ title: 'Power', mode: '3d', rows: 10, cols: 10, parts })
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-6, a + ' != ' + b)

test('each powered emitter has a visible path and the detector is invariant across graphics quality', async () => {
  const b = illuminationFixture('haze')
  validate(b)
  assert.equal(invalidPlacementIndex(b), -1)
  const solver = await createSolver()
  solver.configure(devices(b))
  const readings = await solver.solve({})
  const sources = activeSources(b, readings)
  assert.equal(sources.length, 4)
  const laser = b.parts.find((p) => p.model === 'laser')!
  const diode = b.parts.find((p) => p.model === 'photodiode')!
  const transport = paths(b)
  const before = detectorColor(b, diode, readings).toArray()
  assert.ok(before[0] > 0.3)
  assert.equal(transport.segments(laser).length, 3)
  const depth = new T.DepthTexture(1, 1)
  const volume = new Volume(depth)
  const packets = sources.flatMap((s) => s.segments.filter((ray) => !ray.pencil || ray.normal))
  let calls = 0
  for (const width of [816, 1088, 1360]) {
    const gl = {
      getRenderTarget: () => ({ width, height: 500 }),
      render(mesh: T.Mesh<T.InstancedBufferGeometry, T.ShaderMaterial>) {
        calls++
        assert.equal(mesh.geometry.instanceCount, packets.length)
        const laserHit = packets.findIndex((s) => s.pencil && s.aperture)
        assert.ok(laserHit >= 0)
        const pane = packets[laserHit].aperture!
        for (const [name, axis] of [
          ['paneRight', pane.right],
          ['paneUp', pane.up],
        ] as const) {
          const attr = mesh.geometry.getAttribute(name)
          near(new T.Vector3().fromBufferAttribute(attr, laserHit).distanceTo(axis), 0)
          near(
            attr.getW(laserHit),
            packets[laserHit].point.clone().sub(pane.center).dot(axis) / axis.lengthSq(),
          )
        }
        assert.equal(mesh.material.uniforms.extinction.value, airOf(b).extinction)
        const i = packets.findIndex((ray) => ray.depth === 1 && !ray.diffuse && ray.origin.z > 50)
        assert.ok(i > 0)
        near(mesh.geometry.getAttribute('fromPoint').getY(i), packets[i].origin.y)
        near(mesh.geometry.getAttribute('toPoint').getX(i), Math.fround(packets[i].point.x))
      },
    }
    volume.draw(gl as unknown as T.WebGLRenderer, new T.PerspectiveCamera(), sources, airOf(b), true)
    assert.deepEqual(detectorColor(b, diode, readings).toArray(), before)
  }
  assert.equal(calls, 6)
  volume.dispose()
  depth.dispose()
})

test('air extinction accumulates on both legs of a reflected laser and matches the electrical input', () => {
  for (const air of ['normal', 'clear', 'haze', 'fog'] as const) {
    const b = illuminationFixture(air)
    const laser = b.parts.find((p) => p.model === 'laser')!
    const diode = b.parts.find((p) => p.model === 'photodiode')!
    const hits = paths(b).segments(laser)
    const reflected = hits.find((h) => h.part === diode)!
    const expected = 0.45 * Math.exp(-airOf(b).extinction * (hits[0].distance + reflected.distance))
    near(reflected.startPower, 0.45 * Math.exp(-airOf(b).extinction * hits[0].distance))
    near(reflected.power, expected)
    near(
      devices(b)
        .find((d) => d.id === diode.id)!
        .optical!.links.find((l) => l.id === laser.id)!.weight,
      expected,
    )
  }
})

test('beam angle, source half-width and divergence affect actual sensor exposure', () => {
  assert.deepEqual(
    ['lamp', 'led', 'spotlight', 'laser'].map((model) => beamWidth({ ...lamp, model })),
    [360, 120, 42, 0],
  )
  const speaker = { ...lamp, id: 'speaker', model: 'speaker', x: 60, z: 48 }
  const direct = (source: Part, ...parts: Part[]) =>
    paths(board(source, receiver, ...parts))
      .routes(receiver, source.id)
      .filter((r) => r.points.length === 2)
      .reduce((sum, r) => sum + r.weight, 0)
  assert.equal(direct({ ...lamp, beamWidth: 30 }), 0)
  assert.ok(direct({ ...lamp, sourceSize: 0.1 }, speaker) < direct({ ...lamp, sourceSize: 0.1 }))
  const partial = direct({ ...lamp, sourceSize: 6 }, speaker)
  assert.ok(partial > 0 && partial < direct({ ...lamp, sourceSize: 6 }))
  const laser = { ...lamp, model: 'laser' }
  const divergent = { ...laser, beamWidth: 10 }
  near(direct(laser), 1)
  const explicit = { ...laser, sourceSize: 0.5 }
  assert.deepEqual(
    paths(board(explicit, receiver)).segments(explicit),
    paths(board(laser, receiver)).segments(laser),
  )
  const wideFace = { ...laser, sourceSize: 2 }
  const launched = paths(board(wideFace, receiver))
    .segments(wideFace)
    .filter((s) => !s.depth)
  assert.ok(launched.length > 1)
  near(
    launched.reduce((sum, r) => sum + r.startPower, 0),
    1,
  )
  const wide = paths(board(divergent, receiver))
  const weight = wide.receiver(receiver, 0)!.links[0].weight
  assert.ok(weight > 0 && weight < 1)
  near(
    wide
      .segments(divergent)
      .filter((s) => s.points.length === 2)
      .reduce((sum, s) => sum + s.power, 0),
    1,
  )
})

test('a clear board returns diffuse light above the plate and also transmits below it', () => {
  const rays = paths(board(lamp)).segments(lamp)
  assert.ok(rays.some((r) => r.diffuse && r.origin.y >= 0 && r.point.y > r.origin.y))
  assert.ok(rays.some((r) => !r.diffuse && r.origin.y === -2 && r.point.y < -2))
  const opaque = paths({ ...board(lamp), plateOpacity: 1 }).segments(lamp)
  assert.ok(!opaque.some((r) => r.origin.y === -2 && r.point.y < -2))
})

test('only rays that intersect the finite mirror reflect, including a grazing beam', () => {
  for (const b of [mirrorFixture(), mirrorFixture(5, 0, 16)]) {
    const guide = paths(b),
      source = b.parts[7]
    const rays = guide.segments(source)
    const primary = rays.filter((r) => !r.depth)
    near(
      primary.reduce((sum, r) => sum + r.startPower, 0),
      guide.source(source)!.flux,
    )
    const reflected = new Map(rays.filter((r) => r.depth === 1 && !r.diffuse).map((r) => [r.origin, r]))
    const hits = primary.filter((r) => r.aperture?.part === b.parts[8])
    assert.ok(hits.length > 20 && hits.length < primary.length)
    assert.ok(primary.some((r) => !r.surface && !reflected.has(r.point)))
    for (const hit of hits) {
      const outgoing = reflected.get(hit.point)!
      near(outgoing.startPower, hit.power * 0.92)
      const expected = hit.point.clone().sub(hit.origin).normalize().reflect(hit.normal!)
      near(expected.dot(outgoing.point.clone().sub(outgoing.origin).normalize()), 1)
    }
  }
})

test('voltage changes actual ray energy, sensor reading and display by component', async () => {
  const solver = await createSolver()
  async function measure(v: number) {
    const b = illuminationFixture('normal', v)
    solver.configure(devices(b))
    const readings = await solver.solve({})
    const levels = Object.fromEntries(activeSources(b, readings).map((s) => [s.part.model, s.gain]))
    const sensor = b.parts.find((p) => p.id === 'receiver')!
    const light = readings.receiver.light!
    near(detectorColor(b, sensor, readings).r, light)
    near(light, paths(b).background(sensor) + 0.45 * levels.laser)
    return levels
  }
  const low = await measure(2.5),
    full = await measure(5)
  for (const model of ['lamp', 'spotlight']) near(low[model] / full[model], 0.25)
  near(low.led_green / full.led_green, 0.5)
  assert.ok(low.laser / full.laser < 0.4 && low.laser > 0)
  near(drive('lamp_3v', { voltage: 1.5, current: 0.05 }), 0.25)
  near(drive('lamp_6v', { voltage: -3, current: -0.05 }), 0.25)
  near(drive('rgb', { voltage: -3, current: -0.01 }), 0)
  near(drive('laser', { voltage: 0.88, current: 0.004 }), 0)
})

test('only powered rays get the extra display exposure, even with reflected daylight', () => {
  const readings = { lamp: { voltage: 5, current: 0.1 } }
  const samples = [0, 0.5, 1].map((ambient) => {
    const b = { ...sunFixture('photo'), ambient }
    b.parts = [...b.parts, { ...lamp, x: 0 }]
    const [lit] = activeSources(b, readings)
    const frame = new LightingEncoder().encode(b, readings)!
    const offset = lit.segments.length * stride
    const sky = ambient ? paths(b).daylight() : []
    if (ambient) assert.ok(sky.length > 0)
    assert.equal(frame.volume.length, offset + sky.length * stride)
    near(frame.volume[6], Math.fround(lit.segments[0].startPower * lit.gain * lit.segments[0].color[0] * 3.2))
    for (const [i, ray] of sky.entries())
      near(frame.volume[offset + i * stride + 6], Math.fround(ray.startPower * ray.color[0] * ambient * 1.6))
    return frame.volume.slice(0, offset)
  })
  assert.deepEqual(samples[0], samples[1])
  assert.deepEqual(samples[1], samples[2])
})

test('a shaded solar panel receives redirected daylight only when sunlight reaches the mirror', () => {
  const b = mirrorFixture()
  const mirror = b.parts[8]
  const panel = { ...receiver, model: 'solar_panel', x: 60, z: 60, control: 1 }
  const shade = { ...panel, id: 'shade', z: 24, y: 10 }
  const scene = (...parts: Part[]) => paths({ ...b, sun: [0, 0.3, -1], parts: [panel, shade, ...parts] })
  near(scene().solar(panel), 0)
  const g = scene(mirror)
  assert.ok(g.daylight().some((s) => s.part === panel && s.depth === 1))
  assert.ok(g.solar(panel) > 0.03)
  near(scene(mirror, { ...shade, id: 'shutter', x: 24, y: 20 }).solar(panel), 0)
})

test('reflected sunlight drives the detector surface and both electrical sensor types', async () => {
  const solver = await createSolver()
  for (const model of ['photo', 'photodiode']) {
    const b = sunFixture(model)
    validate(b)
    const t = b.parts[1]
    const guide = paths(b)
    const light = guide.background(t)
    assert.ok(light > 0.3 && light < 0.4)
    near(detectorColor(b, t, {}).r, light)
    assert.ok(overlay(b, {}, 'light').some((mark) => mark.kind === 'ray'))
    solver.configure(devices(b))
    near((await solver.solve({})).target.light!, light)
    near(paths({ ...b, ambient: 0 }).background(t), 0)
    near(paths({ ...b, parts: [t] }).background(t), 0)
  }
})

test('parallel rays from a wide laser divide one diffuse sampling budget', () => {
  const laser = { ...lamp, model: 'laser', sourceSize: 2, control: 0 }
  const packets = paths(board(laser)).segments(laser)
  const diffuse = packets.filter((r) => r.depth === 1 && r.diffuse)
  assert.ok(diffuse.length > 0 && diffuse.length <= 128)
})

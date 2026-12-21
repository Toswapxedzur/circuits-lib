import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { invalidPlacementIndex, devices } from '../src/board'
import { airOf } from '../src/illumination'
import { paths, beamWidth } from '../src/lightPaths'
import { Lights } from '../src/render/lights'
import { Volume } from '../src/render/volume'
import { detectorColor } from '../src/render/optics'
import { createSolver } from '../src/sim/spice'
import { validate } from '../src/worlds'
import type { Board, Part } from '../src/types'
import { illuminationFixture } from './illuminationFixture'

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
  const lights = new Lights()
  lights.update(b, readings)
  assert.equal(lights.count.value, 4)
  const primary = lights.volumes.filter((l) => !l.depth)
  assert.deepEqual(primary.map((l) => l.kind).sort(), ['bulb', 'led', 'spot'])
  assert.ok(lights.volumes.some((l) => l.depth && l.kind === 'spot' && l.slot > 0))
  assert.ok(lights.volumes.every((l) => l.slot > 0 && lights.casters[l.slot - 1]))
  const laser = b.parts.find((p) => p.model === 'laser')!
  const diode = b.parts.find((p) => p.model === 'photodiode')!
  const transport = paths(b)
  const before = detectorColor(b, diode, readings).toArray()
  assert.ok(before[0] > 0.3)
  assert.equal(transport.segments(laser).length, 3)
  const depth = new T.DepthTexture(1, 1)
  const volume = new Volume(depth, { value: null })
  const steps: number[] = []
  for (const quality of ['Fast', 'Balanced', 'Fine'] as const) {
    const gl = {
      render(mesh: T.InstancedMesh<T.BoxGeometry, T.ShaderMaterial>) {
        assert.equal(mesh.count, lights.volumes.length)
        assert.equal(mesh.material.uniforms.extinction.value, airOf(b).extinction)
        steps.push(mesh.material.uniforms.steps.value)
      },
    }
    volume.draw(
      gl as unknown as T.WebGLRenderer,
      new T.PerspectiveCamera(),
      lights.volumes,
      airOf(b),
      quality,
    )
    assert.deepEqual(detectorColor(b, diode, readings).toArray(), before)
  }
  assert.deepEqual(steps, [10, 18, 32])
  volume.dispose()
  depth.dispose()
  lights.grid.value.dispose()
  lights.directions.value.dispose()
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

test('beam angle, source radius and divergence affect actual sensor exposure', () => {
  assert.deepEqual(
    ['lamp', 'led', 'spotlight', 'laser'].map((model) => beamWidth({ ...lamp, model })),
    [360, 120, 42, 0],
  )
  const speaker = { ...lamp, id: 'speaker', model: 'speaker', x: 60, z: 48 }
  const direct = (source: Part, ...parts: Part[]) =>
    paths(board(source, receiver, ...parts))
      .routes(receiver, source.id)
      .find((r) => r.points.length === 2)?.weight ?? 0
  assert.equal(direct({ ...lamp, beamWidth: 30 }), 0)
  assert.equal(direct({ ...lamp, sourceSize: 0.1 }, speaker), 0)
  const partial = direct({ ...lamp, sourceSize: 6 }, speaker)
  assert.ok(partial > 0 && partial < direct(lamp))
  const laser = { ...lamp, model: 'laser' }
  const divergent = { ...laser, beamWidth: 10 }
  near(direct(laser), 1)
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
  const lights = paths(board(lamp)).lights(lamp)
  const returns = lights.filter((l) => l.kind === 'bounce')
  assert.ok(returns.some((l) => l.pose.elements[13] > 0 && l.pose.elements[9] > 0.9))
  assert.ok(returns.some((l) => l.pose.elements[13] < -2 && l.pose.elements[9] < -0.9))
  const opaque = paths({ ...board(lamp), plateOpacity: 1 }).lights(lamp)
  assert.ok(!opaque.some((l) => l.pose.elements[13] < -2))
})

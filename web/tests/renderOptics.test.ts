import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { paths } from '../src/lightPaths'
import { overlay } from '../src/lab/layers'
import { activeSources } from '../src/render/lights'
import { detectorColor, detectorMask, Optics } from '../src/render/optics'
import { drive } from '../src/emitterPower'
import type { Board, Part } from '../src/types'

const part = (model: string, x: number, z: number, id = model): Part => ({ id, model, x, y: 0, z, turn: 0 })
const board = (...parts: Part[]): Board => ({ title: 'Optical paths', mode: '3d', cols: 60, rows: 32, parts })
const power = { current: 0.1, voltage: 5 }
const close = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-5, a + ' != ' + b)
const mirror = part('mirror', 48, 48)
const detector: Part = { ...part('photodiode', 108, 48), control: 0, filter: 'blue' }

test('a blue projector and an ordinary lamp light the mirror and detector through their shared paths', () => {
  for (const model of ['spotlight', 'lamp']) {
    const emitter: Part = { ...part(model, 48, 24), tint: 'blue', brightness: 0.75 }
    const b = board(emitter, mirror, detector)
    const guide = paths(b)
    const readings = { [model]: power }
    const [lit] = activeSources(b, readings)
    assert.equal(lit.segments, guide.segments(emitter))
    const route = guide.routes(detector, emitter.id).find((r) => r.points.length === 3)!
    const ray = lit.segments.find((h) => h.points === route.points)!
    assert.equal(ray.part, detector)
    close(ray.power, route.weight)
    assert.deepEqual(ray.color, [0, 0, 1])
    assert.ok(ray.origin.distanceTo(route.points[1]) < 0.0001)
    const marks = overlay(b, readings, 'light')
    for (let j = 1; j < route.points.length; j++) {
      assert.ok(
        marks.some(
          (mark) =>
            mark.kind === 'ray' &&
            mark.color === 'rgb(0,0,255)' &&
            route.points[j - 1].equals(new T.Vector3(...mark.at)) &&
            route.points[j].equals(new T.Vector3(...mark.to)),
        ),
      )
    }
    const rgb = detectorColor(b, detector, readings)
    close(rgb.b, guide.receiver(detector, 0)!.links[0].weight)
    close(rgb.r + rgb.g, 0)
    const red: Part = { ...detector, filter: 'red' }
    assert.deepEqual(detectorColor(board(emitter, mirror, red), red, readings).toArray(), [0, 0, 0])
  }
})

test('a moving blocker controls the detector even beyond the shadow atlas budget', () => {
  const distant = Array.from({ length: 25 }, (_, i) => part('spotlight', 240 + i * 36, 24, 'spot' + i))
  const source: Part = { ...part('spotlight', 48, 24), tint: 'blue' }
  const target = { ...detector, x: 48, z: 72 }
  const blocker = { ...part('speaker', 48, 48), loose: true }
  const b = board(...distant, source, target, blocker)
  const snapshot = (x: number): Board => ({
    ...b,
    runtime: {
      rotors: {},
      reeds: {},
      bodies: {
        speaker: { position: [x, 0, 48], rotation: [0, 0, 0, 1], velocity: [0, 0, 0], angular: [0, 0, 0] },
      },
    },
  })
  const readings = Object.fromEntries([...distant, source].map((s) => [s.id, power]))

  const clear = snapshot(132),
    blocked = snapshot(48)
  assert.ok(
    activeSources(clear, readings)
      .find((l) => l.part === source)!
      .segments.some((ray) => ray.part === target),
  )
  assert.ok(detectorColor(clear, target, readings).b > 0.5)
  assert.equal(detectorColor(blocked, target, readings).b, 0)
  assert.equal(detectorColor(clear, target, {}).b, 0)
})

test('laser rays carry their own RGB and power, and a dark source leaves no halo', () => {
  const source: Part = { ...part('laser', 48, 24), tint: 'blue', brightness: 0.5 }
  const b = board(source, mirror, detector)
  const scene = new T.Scene(),
    quad = new T.BufferGeometry()
  const optics = new Optics(scene, quad)
  const readings = { laser: { ...power, current: 0.01 } }
  optics.update(b, readings)
  const beams = scene.children.find((m) => m instanceof T.InstancedMesh && m.count === 2) as T.InstancedMesh
  const material = beams.material as T.ShaderMaterial
  assert.equal(material.blendSrc, T.OneFactor)
  assert.equal(material.blendDst, T.OneFactor)
  close(beams.instanceColor!.getZ(1), 0.5 * 0.92 * drive('laser', readings.laser))
  close(beams.instanceColor!.getX(1), 0)
  assert.equal(overlay(b, readings, 'light').length, 2)
  const tripped = { ...b, runtime: { bodies: {}, reeds: {}, rotors: {}, tripped: { laser: true as const } } }
  optics.update(tripped, readings)
  assert.ok(scene.children.every((mesh) => !mesh.visible))
  optics.update(b, readings)
  optics.update(board({ ...source, brightness: 0 }), readings)
  assert.ok(scene.children.every((mesh) => !mesh.visible))
  optics.dispose()
  quad.dispose()
})

test('sensor lighting is confined to the active face and leaves mounting hardware alone', () => {
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute([0, 13, 0, 12, 5, 0, 3.5, 8, 0], 3))
  detectorMask(geometry, 'photodiode')
  const mask = geometry.getAttribute('sensor')
  assert.deepEqual([...mask.array], [1, 0, 0])
  detectorMask(geometry, 'photodiode')
  assert.equal(geometry.getAttribute('sensor'), mask)
  geometry.dispose()
})

test('changing a lens retraces rays while electrical gain reuses geometry', () => {
  const source = part('lamp', 48, 24)

  const scene = (focalLength: number) => board(source, { ...part('lens', 48, 48), focalLength })
  const b = scene(24)
  const [lit] = activeSources(b, { lamp: power })
  const [dim] = activeSources(b, { lamp: { ...power, current: 0.016 } })
  assert.equal(lit.segments, dim.segments)
  close(dim.gain, 0.16)
  const defocused = activeSources(scene(120), { lamp: power })[0]
  const through = (s: typeof lit) =>
    s.segments.filter((h) => h.depth === 1 && !h.diffuse && Math.abs(h.origin.z - 48) < 0.001)
  const first = through(lit),
    second = through(defocused)
  assert.ok(first.length > 1 && first[0].point.distanceTo(second[0].point) > 0)
  assert.deepEqual(activeSources(b, {}), [])
})

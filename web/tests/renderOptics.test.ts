import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { paths } from '../src/lightPaths'
import { overlay } from '../src/lab/layers'
import { Lights, profile, shadowSlots } from '../src/render/lights'
import { detectorColor, detectorMask, Optics } from '../src/render/optics'
import { Volume } from '../src/render/volume'
import type { Board, Part } from '../src/types'

const part = (model: string, x: number, z: number, id = model): Part => ({ id, model, x, y: 0, z, turn: 0 })
const board = (...parts: Part[]): Board => ({ title: 'Optical paths', mode: '3d', cols: 60, rows: 32, parts })
const power = { current: 0.01, voltage: 3 }
const close = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-5, a + ' != ' + b)
const mirror = part('mirror', 48, 48)
const detector: Part = { ...part('photodiode', 108, 48), control: 0, filter: 'blue' }

test('a blue projector and an ordinary lamp light the mirror and detector through their shared paths', () => {
  for (const model of ['spotlight', 'lamp']) {
    const emitter: Part = { ...part(model, 48, 24), tint: 'blue', brightness: 0.75 }
    const b = board(emitter, mirror, detector)
    const guide = paths(b)
    const readings = { [model]: power }
    const lights = new Lights()
    lights.update(b, readings)
    const transported = guide.lights(emitter)
    assert.equal(lights.lightCount.value, transported.length)
    assert.ok(transported.some((l) => l.kind === 'bounce'))
    const bounced = transported.find((l) => l.kind === 'spot' && l.depth === 1)!
    const i = lights.spots.findIndex((l) => l.pose === bounced.pose)
    assert.ok(i >= 0)
    assert.equal(lights.profiles.value[4 * i], profile.spot)
    close(lights.profiles.value[4 * i + 1], bounced.inner)
    close(lights.profiles.value[4 * i + 2], bounced.outer)
    close(lights.posRange.value[4 * i + 3], bounced.range)
    close(lights.color.value[3 * i + 2], bounced.power)
    assert.equal(lights.color.value[3 * i], 0)

    const volume = new Volume(new T.DepthTexture(1, 1), { value: null })
    let drawn = false
    const renderer = {
      render(mesh: T.InstancedMesh) {
        drawn = true
        const m = new T.Matrix4()
        mesh.getMatrixAt(i, m)
        close(m.elements[15], bounced.range)
        close(m.elements[11], bounced.outer)
        close(mesh.instanceColor!.getZ(i), bounced.power)
        close(mesh.instanceColor!.getX(i), 0)
      },
    }
    volume.draw(renderer as unknown as T.WebGLRenderer, new T.PerspectiveCamera(), lights.spots)
    assert.ok(drawn)
    volume.dispose()

    const route = guide.routes(detector, emitter.id).find((r) => r.points.length === 3)!
    assert.ok(route.weight > 0)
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
    lights.grid.value.dispose()
    lights.directions.value.dispose()
  }
})

test('a moving blocker controls the detector even beyond the shadow atlas budget', () => {
  const distant = Array.from({ length: shadowSlots + 1 }, (_, i) =>
    part('spotlight', 240 + i * 36, 24, 'spot' + i),
  )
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
  const lights = new Lights()
  const clear = snapshot(132),
    blocked = snapshot(48)
  lights.update(clear, readings)
  assert.equal(lights.spots.find((l) => l.part === source)!.slot, 0)
  assert.ok(detectorColor(clear, target, readings).b > 0.5)
  assert.equal(detectorColor(blocked, target, readings).b, 0)
  assert.equal(detectorColor(clear, target, {}).b, 0)
  lights.grid.value.dispose()
  lights.directions.value.dispose()
})

test('laser rays carry their own RGB and power, and a dark source leaves no halo', () => {
  const source: Part = { ...part('laser', 48, 24), tint: 'blue', brightness: 0.5 }
  const b = board(source, mirror, detector)
  const scene = new T.Scene(),
    quad = new T.BufferGeometry()
  const optics = new Optics(scene, quad)
  const readings = { laser: power }
  optics.update(b, readings)
  const beams = scene.children.find((m) => m instanceof T.InstancedMesh && m.count === 2) as T.InstancedMesh
  close(beams.instanceColor!.getZ(1), 0.5 * 0.92)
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

test('changing a lens updates the cone while current changes above the power threshold reuse it', () => {
  const source = part('lamp', 48, 24)
  const lights = new Lights()
  const scene = (focalLength: number) => board(source, { ...part('lens', 48, 48), focalLength })
  const b = scene(24)
  lights.update(b, { lamp: power })
  const refracted = lights.spots[0]
  assert.equal(refracted.depth, 1)
  lights.update(b, { lamp: { ...power, current: 0.016 } })
  assert.equal(lights.spots[0], refracted)
  const defocused = scene(120)
  lights.update(defocused, { lamp: power })
  assert.ok(lights.spots[0].outer < refracted.outer)
  const projection = paths(defocused)
    .lights(source)
    .find((l) => l.kind === 'spot')!
  close(lights.profiles.value[2], projection.outer)
  close(lights.axes.value[1], projection.pose.elements[9])
  lights.update(defocused, {})
  assert.equal(lights.spots.length + lights.casters.length + lights.lightCount.value, 0)
  lights.grid.value.dispose()
  lights.directions.value.dispose()
})

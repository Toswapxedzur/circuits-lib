import assert from 'node:assert/strict'
import test from 'node:test'
import { Vector3 } from 'three'
import { LightGeometry } from '../src/lightGeometry'
import {
  branches,
  diffuseResponse,
  interfaceRays,
  plateSurface,
  solidSurface,
  surfaceOf,
  transmissive,
} from '../src/opticalMaterials'
import type { Board, Part } from '../src/types'

const board = (...parts: Part[]): Board => ({ cols: 4, rows: 4, mode: '3d', title: 'Materials', parts })
const part = (model: string): Part => ({ model, id: model, x: 12, y: 8, z: 12, turn: 0 })
const white = [1, 1, 1]
const down = new Vector3(0, -1, 0)
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-7, a + ' != ' + b)

test('the plate and studs transmit through two exterior faces in either direction', () => {
  const scene = new LightGeometry(board())
  near(scene.plate.opacity, 77 / 255)
  for (const x of [0, 6, 36]) {
    for (const axis of [down, down.clone().negate()]) {
      const top = x === 6 ? 0 : 1
      const origin = new Vector3(x, axis.y < 0 ? 4 : -4, 0)
      const entry = scene.trace(origin, axis, 10)
      assert.ok(transmissive(scene, entry))
      assert.equal(entry.exiting, false)
      near(entry.point.y, axis.y < 0 ? top : -2)
      near(entry.normal!.dot(axis), -1)
      const [inside] = interfaceRays(scene, entry, axis, white)
      near(inside.efficiency, (1 - 0.35) * (1 - 77 / 255))
      const exit = scene.trace(entry.point.clone().addScaledVector(inside.axis, 0.003), inside.axis, 10)
      assert.equal(exit.exiting, true)
      near(exit.point.y, axis.y < 0 ? -2 : top)
      near(exit.normal!.dot(axis), -1)
      const [through] = interfaceRays(scene, exit, inside.axis, white)
      near(through.efficiency, 0.96)
      assert.equal(
        scene.trace(exit.point.clone().addScaledVector(through.axis, 0.003), through.axis, 10).surface,
        false,
      )
    }
  }
})

test('a colored solid plate stops the ray and reflects a filtered diffuse patch unless overridden', () => {
  const red: Board = { ...board(), finish: 'red' }
  const scene = new LightGeometry(red)
  const hit = scene.trace(new Vector3(6, 4, 0), down, 10)
  assert.equal(transmissive(scene, hit), false)
  assert.deepEqual(interfaceRays(scene, hit, down, white), [])
  const patch = diffuseResponse(scene, hit, white)
  assert.ok(patch.color[0] > patch.color[1] && patch.color[0] > patch.color[2])
  const polished = new LightGeometry({
    ...red,
    plateOpacity: 0.5,
    plateReflectivity: 0.8,
    plateFilter: '#00ff00',
    plateRoughness: 0.25,
    plateAbsorption: 0.1,
  })
  const point = polished.trace(new Vector3(6, 4, 0), down, 10)
  const [through, reflected] = interfaceRays(polished, point, down, white)
  near(through.efficiency, (0.9 * 0.2 * 0.5) / 3)
  near(reflected.efficiency, (0.9 * 0.8 * 0.75) / 3)
  near(diffuseResponse(polished, point, white).efficiency, (0.9 * 0.8 * 0.25) / 3)
  assert.deepEqual(through.color, [0, 1, 0])
  assert.deepEqual(reflected.color, through.color)
  assert.equal(plateSurface(red).opacity, 1)
})

test('the plate index bends an oblique ray and traps a ray above the critical angle', () => {
  const scene = new LightGeometry({ ...board(), plateIndex: 2 })
  const direction = new Vector3(1, -1, 0).normalize()
  const entry = scene.trace(new Vector3(6, 3, 6), direction, 10)
  const [inside] = interfaceRays(scene, entry, direction, white)
  near(inside.axis.x * 2, direction.x)
  const exit = scene.trace(new Vector3(6, -1, 6), direction, 10)
  const rays = interfaceRays(scene, exit, direction, white)
  assert.equal(rays.length, 1)
  near(rays[0].efficiency, 1)
  near(rays[0].axis.y, -direction.y)
})

test('a customized plastic part filters once across multiple contiguous model boxes', () => {
  const wire = {
    ...part('wire_2'),
    opacity: 0.25,
    color: '#804000',
    reflectivity: 0.2,
    roughness: 0,
    absorption: 0.5,
    refractiveIndex: 1,
  }
  const scene = new LightGeometry(board(wire))
  const entry = scene.trace(new Vector3(12, 15, 12), down, 20)
  near(entry.point.y, 12)
  const [inside] = interfaceRays(scene, entry, down, white)
  near(inside.efficiency, (0.5 * 0.8 * 0.75 * (128 + 64)) / (3 * 255))
  assert.deepEqual(inside.color, [1, 0.5, 0])
  const exit = scene.trace(entry.point.clone().addScaledVector(down, 0.003), down, 20)
  near(exit.point.y, 8)
  const [out] = interfaceRays(scene, exit, down, inside.color!)
  assert.deepEqual(out.color, inside.color)
  near(out.efficiency, 1)
})

test('roughness partitions reflection without changing transmitted power or opening the mount', () => {
  const panel = { ...part('panel_h_12'), reflectivity: 0.6, roughness: 0.25, absorption: 0.2 }
  const scene = new LightGeometry(board(panel))
  const axis = new Vector3(0, 0, 1)
  const hit = scene.trace(new Vector3(12, 19.5, 0), axis, 24)
  const [reflected, through] = branches(hit.aperture!, hit.point, axis, white)
  const diffuse = diffuseResponse(scene, hit, white)
  near(reflected.efficiency, 0.8 * 0.6 * 0.75)
  near(through.efficiency, 0.8 * 0.4)
  near(reflected.efficiency + through.efficiency + diffuse.efficiency, 0.8)
  assert.equal(surfaceOf(panel).opacity, 0)
  assert.equal(solidSurface(panel).opacity, 1)
})

test('shadow clipping accounts for the depth of each mounted window', () => {
  for (const [model, expected] of [
    ['mirror', 0.5],
    ['lens', 2.5],
    ['splitter', 0.5],
    ['panel_h_12', 0.5],
    ['tube_6', 4.5],
    ['tube_24', 18],
    ['collimator', 3],
  ] as const) {
    const geometry = new LightGeometry(board(part(model)))
    const [aperture] = geometry.apertures.around(new Vector3(12, 8, 12), 32)
    near(aperture.halfDepth, expected)
  }
})

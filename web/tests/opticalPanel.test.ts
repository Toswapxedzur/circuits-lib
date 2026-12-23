import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Euler, Quaternion, Ray, Vector3 } from 'three'
import { LightGeometry } from '../src/lightGeometry'
import { paths } from '../src/lightPaths'
import { diffuseResponse, plateSurface, solidSurface, transmissive } from '../src/opticalMaterials'
import { opticalPanel } from '../src/opticalPanel'
import type { Panel } from '../src/panels'
import type { Board, Part } from '../src/types'

const board = (...parts: Part[]): Board => ({
  title: 'Panel',
  mode: '3d',
  cols: 8,
  rows: 8,
  noBase: true,
  parts,
})
const plate = (panel: Partial<Panel> = {}): Part => ({
  id: 'sheet',
  model: 'baseboard',
  x: 0,
  y: 0,
  z: 0,
  turn: 0,
  panel: { cols: 4, rows: 4, finish: 'red', fixed: true, faces: 1, ...panel },
})
const down = new Vector3(0, -1, 0)

test('removing the floor removes its optical slab and studs, including in the laser path cache', () => {
  const laser = { id: 'laser', model: 'laser', x: 12, y: 0, z: 36, turn: 1, control: 4 / 65 }
  const empty = board(laser)
  const floor = { ...empty, noBase: undefined }
  const origin = new Vector3(0, 5, 0)
  assert.equal(new LightGeometry(floor).trace(origin, down, 10).point.y, 1)
  assert.ok(paths(floor).beam(laser)?.surface)
  assert.equal(new LightGeometry(empty).trace(origin, down, 10).surface, false)
  assert.equal(paths(empty).beam(laser)?.surface, false)
  const p = plate({ cols: 8, rows: 8 })
  assert.equal(paths(board(laser, p)).beam(laser)?.part, p)
  assert.equal(
    paths(board(laser, plate({ cols: 8, rows: 8, holes: [24, 25, 26, 27, 28, 29, 30, 31] }))).beam(laser)
      ?.surface,
    false,
  )
})

test('row, column and individual cutouts omit both plastic and metal studs', () => {
  const holes = [1, 4, 5, 6, 7, 9, 13, 15]
  const p = plate({ holes })
  const scene = new LightGeometry(board(p))
  for (let i = 0; i < 16; i++)
    for (const dx of [0, 4]) {
      const hit = scene.trace(new Vector3(12 * (i % 4) + dx, 5, 12 * Math.floor(i / 4)), down, 10)
      assert.equal(hit.surface, !holes.includes(i))
      if (!hit.surface) continue
      assert.equal(hit.part, p)
      assert.equal(hit.point.y, dx ? 0 : 1)
      assert.equal(transmissive(scene, hit), false)
      const { color } = diffuseResponse(scene, hit, [1, 1, 1])
      assert.ok(color[0] > color[1] && color[0] > color[2])
    }
})

test('loose clear panels transform both stud faces, normals and cutouts with the live body', () => {
  const p = { ...plate({ faces: 2, fixed: false, holes: [1], finish: 'clear' }), loose: true, y: 6 }
  const rotation = new Quaternion().setFromEuler(new Euler(0.4, 0.2, -0.9))
  const position = new Vector3(-15, 42, 8)
  const scene = new LightGeometry({
    ...board(p),
    runtime: {
      rotors: {},
      reeds: {},
      bodies: {
        sheet: {
          position: position.toArray(),
          rotation: rotation.toArray(),
          velocity: [0, 0, 0],
          angular: [0, 0, 0],
        },
      },
    },
  })
  const point = (x: number, y: number) => new Vector3(x, y, 0).applyQuaternion(rotation).add(position)
  for (const sign of [-1, 1]) {
    const axis = new Vector3(0, -sign, 0).applyQuaternion(rotation)
    const start = -1 + sign * 7
    const entry = scene.trace(point(0, start), axis, 14)
    assert.equal(entry.part, p)
    assert.equal(entry.exiting, false)
    assert.ok(transmissive(scene, entry))
    assert.ok(entry.normal!.dot(axis) < -0.999999)
    assert.ok(entry.point.distanceTo(point(0, -1 + sign * 2)) < 1e-6)
    const exit = scene.trace(entry.point.clone().addScaledVector(axis, 0.003), axis, 14)
    assert.equal(exit.exiting, true)
    assert.ok(exit.point.distanceTo(point(0, -1 - sign * 2)) < 1e-6)
    assert.equal(scene.trace(point(12, start), axis, 14).surface, false)
  }
})

test('clear sheet seams transmit once and the next cut edge is an exit interface', () => {
  const p = {
    ...plate({ holes: [2, 7] }),
    opacity: 0.2,
    reflectivity: 0.05,
    color: '#ff9966',
    refractiveIndex: 1.7,
    roughness: 0.12,
    absorption: 0.09,
  }
  const scene = new LightGeometry(board(p))
  assert.deepEqual(
    solidSurface(p),
    plateSurface({
      ...board(),
      finish: 'red',
      plateOpacity: 0.2,
      plateReflectivity: 0.05,
      plateFilter: '#ff9966',
      plateIndex: 1.7,
      plateRoughness: 0.12,
      plateAbsorption: 0.09,
    }),
  )
  const axis = new Vector3(0, 0, 1)
  const hit = scene.trace(new Vector3(36, -1, -10), axis, 60)
  assert.equal(hit.point.z, -6)
  const exit = scene.trace(new Vector3(36, -1, -5), axis, 60)
  assert.equal(exit.exiting, true)
  assert.equal(exit.point.z, 6)
  const joined = scene.trace(new Vector3(0, -1, -5), axis, 60)
  assert.equal(joined.exiting, true)
  assert.ok(Math.abs(joined.point.z - 42) < 1e-6)
})

test('crossing a large perforated plate vertically visits only the local slab and posts', () => {
  const p = plate({ cols: 4096, rows: 24, faces: 2, fixed: false, holes: [1] })
  const sheet = opticalPanel(p.panel!)
  let tested = 0
  sheet.visit(new Ray(new Vector3(0, 10, 0), down), 20, new Vector3(), new Box3(), () => tested++)
  assert.equal(tested, 3)
})

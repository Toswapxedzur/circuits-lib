import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import * as T from 'three'
import { plateColors, updatePlate } from '../src/render/baseboard'
import { Instances } from '../src/render/instances'
import { decodeModels } from '../src/render/models'
import type { Board, Part } from '../src/types'

const generated = new URL('../public/generated/', import.meta.url)
const models = decodeModels(
  JSON.parse(readFileSync(new URL('parts.json', generated), 'utf8')),
  new Uint8Array(readFileSync(new URL('parts.bin', generated))).buffer,
)
const board = (...parts: Part[]): Board => ({ mode: '3d', title: 'Surface', cols: 12, rows: 10, parts })
const wire: Part = { id: 'a', model: 'wire_2', x: 24, y: 0, z: 24, turn: 0 }

function material() {
  return new T.ShaderMaterial({
    uniforms: {
      sun: { value: new T.Vector3() },
      tint: { value: new T.Color() },
      optical: { value: new T.Vector4(0, 0, 0, 0) },
      rim: { value: [] },
      face: { value: [] },
    },
  })
}

test('plate changes remap coverage, preserve the original moulding and reset its optics', () => {
  const plate = material()
  const u = plate.uniforms
  updatePlate(plate, board(), '#ffffff')
  assert.deepEqual(u.rim.value, plateColors('clear').rim)
  updatePlate(
    plate,
    { ...board(), finish: 'red', plateOpacity: 0.25, plateRoughness: 0.4, plateFilter: '#00ffff' },
    '#000000',
  )
  assert.equal(u.face.value[0].w, 0.25)
  assert.equal(u.optical.value.y, 0.4)
  assert.deepEqual(u.tint.value.toArray(), [0, 1, 1])
  updatePlate(plate, board(), '#ff0000')
  assert.equal(u.optical.value.w, 0)
  assert.deepEqual(u.tint.value.toArray(), [1, 0, 0])
  assert.deepEqual(u.face.value, plateColors('clear').face)
  plate.dispose()
})

test('edited solids share lighting and material, leave defaults intact, and release unused variants', () => {
  const solid = material()
  const scene = new Instances(models, solid, material(), material())
  const b = {
    ...wire,
    x: 48,
    id: 'b',
    opacity: 0.3,
    color: '#00ff00',
    roughness: 0.4,
    reflectivity: 0.2,
    absorption: 0.1,
    refractiveIndex: 2,
  }
  scene.update(board(wire, b, { ...b, x: 72, id: 'c' }), {}, null, 0)
  const batches = scene.scene.children.filter(
    (m) => m instanceof T.InstancedMesh && m.geometry === models.get(wire.model)!.solid,
  ) as T.InstancedMesh<T.BufferGeometry, T.ShaderMaterial>[]
  assert.equal(batches.length, 2)
  const batch = batches.find((m) => m.material !== solid)!
  assert.equal(batch.count, 2)
  assert.equal(batch.renderOrder, 2)
  assert.equal(batch.material.depthWrite, false)
  assert.equal(batch.material.transparent, true)
  const u = batch.material.uniforms
  assert.equal(u.sun, solid.uniforms.sun)
  assert.deepEqual(u.tint.value.toArray(), [0, 1, 0])
  assert.deepEqual(u.optical.value.toArray(), [0.2, 0.4, 0.1, 2])
  let disposed = 0
  batch.material.addEventListener('dispose', () => disposed++)
  scene.update(board(b), {}, null, 0)
  assert.equal(disposed, 0)
  scene.update(board(wire), {}, null, 0)
  scene.dispose()
  assert.equal(disposed, 1)
})

test('mounted optical changes affect the insert without tinting the stand', () => {
  const solid = material()
  const scene = new Instances(models, solid, material(), material())
  scene.update(board({ ...wire, model: 'tube_6', color: '#ff0000', opacity: 1 }), {}, null, 0)
  const insert = models.get('tube_insert_6_2')!
  const find = (g: T.BufferGeometry) =>
    scene.scene.children.find((m) => m instanceof T.InstancedMesh && m.geometry === g) as T.InstancedMesh<
      T.BufferGeometry,
      T.ShaderMaterial
    >
  assert.equal(find(insert.solid!).material, solid)
  const glass = find(insert.glass!)
  assert.ok(glass.layers.isEnabled(1))
  assert.equal(glass.material.uniforms.windowCoverage.value, 1)
  assert.deepEqual(glass.material.uniforms.tint.value.toArray(), [1, 0, 0])
  scene.dispose()
})

test('interchangeable inserts have their own hit target and preserve an opaque mirror frame', () => {
  const solid = material()
  const scene = new Instances(models, solid, material(), material())
  const find = (g: T.BufferGeometry) =>
    scene.scene.children.find((m) => m instanceof T.InstancedMesh && m.geometry === g) as T.InstancedMesh<
      T.BufferGeometry,
      T.ShaderMaterial
    >
  const base = { ...wire, model: 'optic_base' }
  const mirror = {
    ...wire,
    id: 'pane',
    model: 'mirror_insert',
    mount: { host: base.id, port: 'insert' },
    control: 0.5,
    color: '#00ff00',
    opacity: 0.25,
    reflectivity: 0.2,
  }
  scene.update(board(base, mirror), {}, null, 0)
  const head = models.get('mirror_insert')!
  assert.equal(find(head.solid!).material, solid)
  const glass = find(head.glass!)
  assert.ok(Math.abs(glass.material.uniforms.opacity.value - 0.4) < 1e-7)
  assert.deepEqual(glass.material.uniforms.tint.value.toArray(), [0, 1, 0])
  const pick = (y: number) => scene.pick(new T.Raycaster(new T.Vector3(24, y, 50), new T.Vector3(0, 0, -1)))
  assert.equal(pick(11)?.id, mirror.id)
  assert.equal(pick(11)?.channel, 'yaw')
  const stand = { ...base, model: 'panel_dual_16', empty: true }
  const tube = { ...mirror, model: 'tube_insert', power: -2 }
  scene.update(board(stand, tube), {}, null, 0)
  assert.ok(find(models.get('tube_insert_16_-2')!.glass!))
  assert.ok(!find(models.get('panel_insert_16')!.glass!))
  assert.equal(pick(21.5)?.id, tube.id)
  assert.equal(pick(21.5)?.channel, 'standInsert')
  scene.dispose()
})

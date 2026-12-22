import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import test from 'node:test'
import * as T from 'three'
import { FieldOverlay, fieldGlyphs } from '../src/render/fieldOverlay'
import { Instances } from '../src/render/instances'
import { bind, decodeModels } from '../src/render/models'
import { previewBoard } from '../src/thumbnails/queue'
import type { Board, Part } from '../src/types'
import { poseOf, reconcile } from '../src/worldModel'
import { world } from '../src/worlds'

const web = fileURLToPath(new URL('../', import.meta.url))
const generated = web + 'public/generated/'
if (!existsSync(generated + 'parts.json')) execFileSync(process.execPath, [web + 'scripts/assets.mjs'])
const models = decodeModels(
  JSON.parse(readFileSync(generated + 'parts.json', 'utf8')),
  new Uint8Array(readFileSync(generated + 'parts.bin')).buffer,
)
const part = (model: string, overrides: Partial<Part> = {}): Part => ({
  id: model,
  model,
  x: 24,
  y: 0,
  z: 24,
  turn: 0,
  ...overrides,
})
function board(...parts: Part[]) {
  const design: Board = { title: 'Motion', cols: 12, rows: 10, mode: '3d', parts }
  return { ...design, runtime: reconcile(design) }
}
function stage() {
  const scene = new Instances(
    models,
    new T.MeshBasicMaterial(),
    new T.MeshBasicMaterial(),
    new T.MeshBasicMaterial(),
  )
  function mesh(model: string, kind: 'solid' | 'glass' = 'solid') {
    const batch = scene.scene.children.find(
      (m) => m instanceof T.InstancedMesh && m.geometry === models.get(model)![kind],
    )
    assert.ok(batch instanceof T.InstancedMesh)
    return batch
  }
  const pick = (x: number, z: number) =>
    scene.pick(new T.Raycaster(new T.Vector3(x, 100, z), new T.Vector3(0, -1, 0)))
  return { scene, mesh, pick }
}

test('a snapshot moves the selected part and handle without rebatching fixed parts', () => {
  const knob = part('switch', { loose: true })
  const a = board(knob, part('switch', { id: 'fixed', x: 120 }), part('wire_2', { z: 96 }))
  const { scene, mesh, pick } = stage()
  scene.update(a, {}, knob.id, 0.1)
  assert.equal(pick(22.5, 24.5)?.channel, 'slide')
  const wires = mesh('wire_2').instanceMatrix
  const version = wires.version
  const switches = mesh('switch')
  switches.instanceMatrix.clearUpdateRanges() // Simulate completion of the initial GPU upload.
  const b = { ...a, runtime: structuredClone(a.runtime) }
  b.runtime.bodies.switch.position = [60, 18, 48]
  b.runtime.bodies.switch.rotation = new T.Quaternion()
    .setFromAxisAngle(new T.Vector3(0, 1, 0), Math.PI / 2)
    .toArray()
  assert.ok(scene.update(b, {}, knob.id, 0.1, false))
  assert.equal(pick(22.5, 24.5), null)
  assert.equal(pick(60.5, 49.5)?.channel, 'slide')
  assert.equal(pick(118.5, 24.5)?.id, 'fixed')
  const selection = scene.silhouette({ id: knob.id, channel: 'slide' })
  assert.ok(selection.length)
  assert.ok(selection[0].pose.elements[12] > 55)
  assert.ok(!scene.scene.children.some((m) => m instanceof T.Box3Helper))
  assert.equal(mesh('wire_2').instanceMatrix, wires)
  assert.equal(wires.version, version)
  assert.equal(mesh('switch'), switches)
  assert.deepEqual(switches.instanceMatrix.updateRanges, [{ start: 0, count: 16 }])
  assert.equal(scene.update(b, {}, knob.id, 0.1), false)
  for (let x = 600; x <= 900; x += 100) {
    const far = { ...a, runtime: structuredClone(a.runtime) }
    far.runtime.bodies.switch.position[0] = x
    scene.update(far, {}, null, 0.1)
    assert.ok(scene.bounds.max.x > x)
    assert.ok(switches.instanceMatrix.updateRanges.length <= switches.count)
    assert.equal(pick(x - 1.5, 24.5)?.channel, 'slide')
  }
  scene.update({ ...a, runtime: undefined }, {}, null, 0.1)
  assert.ok(scene.bounds.max.x < 200)
  assert.equal(pick(22.5, 24.5)?.channel, 'slide')
  scene.dispose()
})

test('glass and opaque copies share geometry but pick and cast shadows from their own batches', () => {
  const opaque = new T.MeshBasicMaterial()
  const clear = new T.MeshBasicMaterial({ transparent: true, opacity: 0.32 })
  const scene = new Instances(models, opaque, new T.MeshBasicMaterial(), new T.MeshBasicMaterial(), clear)
  const a = board(part('wire_2'), part('wire_2', { id: 'transparent', material: 'glass', x: 80 }))
  scene.update(a, {}, null, 0)
  const copies = scene.scene.children.filter(
    (m) => m instanceof T.InstancedMesh && m.geometry === models.get('wire_2')!.solid,
  )
  assert.equal(copies.length, 2)
  assert.ok(copies.every((m) => m.layers.isEnabled(1)))
  assert.ok(copies.some((m) => m instanceof T.InstancedMesh && m.material === clear && m.renderOrder === 2))
  const pick = (x: number) => scene.pick(new T.Raycaster(new T.Vector3(x, 100, 24), new T.Vector3(0, -1, 0)))
  assert.equal(pick(24)?.id, 'wire_2')
  assert.equal(pick(80)?.id, 'transparent')
  scene.dispose()
})

test('motor blades use the exact solver angle on glass and solid, including zero, while the body moves independently', () => {
  const motor = part('motor', { motor: true, loose: true })
  const a = board(motor)
  const { scene, mesh } = stage()
  const readings = { motor: { voltage: 5, current: 0.05 } }
  const binding = models.get('motor')!.movables[0]
  for (const angle of [0, -0.82, 3.75]) {
    const next = { ...a, runtime: structuredClone(a.runtime) }
    next.runtime.rotors.motor.angle = angle
    next.runtime.bodies.motor.position[0] += angle
    scene.update(next, readings, null, 0.1)
    assert.equal(scene.update(next, readings, null, 0.1), false)
    const expected = bind(new T.Matrix4(), poseOf(next, motor), binding, angle / (2 * Math.PI))
    for (const kind of ['solid', 'glass'] as const) {
      const actual = new T.Matrix4()
      mesh(binding.part, kind).getMatrixAt(0, actual)
      assert.ok(actual.elements.every((v, i) => Math.abs(v - expected.elements[i]) < 1e-5))
    }
  }
  scene.dispose()
})

test('thumbnail remapping keeps driven parts and loose cells at their saved poses', () => {
  const source = part('battery', { ejected: true })
  const a = board(
    source,
    part('fan', { motor: true }),
    part('wire_2', { joint: 'gear', driver: 'fan', x: 84 }),
  )
  a.runtime.bodies.battery.position = [100, 25, 100]
  a.runtime.rotors.wire_2.angle = Math.PI / 2
  const { runtime, ...design } = a
  const preview = previewBoard({ ...world(design), runtime }, 'a_')
  assert.equal(preview.parts[2].driver, 'a_fan')
  const { scene, mesh, pick } = stage()
  scene.update(preview, {}, null, 0.1, false)
  assert.equal(pick(100, 100)?.channel, 'ejected')
  assert.equal(pick(100, 100)?.id, 'a_battery')
  const actual = new T.Matrix4()
  mesh('wire_2').getMatrixAt(0, actual)
  assert.ok(Math.abs(actual.elements[2] + 1) < 1e-5)
  const moved = { ...preview, runtime: structuredClone(preview.runtime!) }
  moved.runtime.bodies.a_battery.position = [48, 8, 100]
  scene.update(moved, {}, null, 0.1, false)
  assert.equal(pick(100, 100), null)
  assert.equal(pick(48, 100)?.channel, 'ejected')
  assert.deepEqual(runtime.bodies.battery.position, [100, 25, 100])
  scene.dispose()
})

test('a fan without a stored rotor follows the signed airflow and stops on pause', () => {
  const { scene, mesh } = stage()
  const a = board(part('fan'))
  delete a.runtime.rotors.fan // Library preview from an earlier save.
  const readings = { fan: { voltage: -1, current: -0.01 } }
  scene.update(a, readings, null, 0.1)
  const pose = new T.Matrix4()
  mesh('$fan').getMatrixAt(0, pose)
  assert.ok(Math.abs(pose.elements[2] - Math.sin(0.09 * 2 * Math.PI)) < 1e-5)
  assert.equal(scene.update(a, readings, null, 0.1, false), false)
  scene.dispose()
})

test('field vectors distinguish water and air, reverse with fan rotation and magnetic polarity, and track spring endpoints', () => {
  const air = board()
  const currents: Board = { ...air, showFields: true, wind: [12, 0, 0], flow: [0, 0, -8], waterLevel: 10 }
  const glyphs = fieldGlyphs(currents, {})
  assert.equal(glyphs[0].kind, 'surface')
  assert.deepEqual(glyphs[0].origin.toArray(), [-6, 10, -6])
  assert.deepEqual(glyphs[0].span.toArray(), [144, 0, 120])
  assert.ok(glyphs.some((g) => g.origin.y > 10 && g.span.x > 0))
  assert.ok(glyphs.some((g) => g.origin.y < 10 && g.span.z < 0))
  const fan = board(part('fan', { motor: true }))
  for (const sign of [-1, 1]) {
    fan.runtime.rotors.fan.speed = 8 * sign
    const jets = fieldGlyphs({ ...fan, showFields: true }, {})
    assert.equal(jets.length, 6)
    assert.ok(jets.every((g) => g.span.y * sign > 0))
  }
  const poles = (magnetic: number) =>
    fieldGlyphs({ ...board(part('wire_2', { magnetic })), showFields: true }, {})
  const north = poles(1)
  const south = poles(-1)
  // Reversing the pole also reverses the local sampling basis. Compare
  // vectors at equal world positions, independent of iteration order.
  const center = (g: (typeof north)[number]) => g.origin.clone().addScaledVector(g.span, 0.5)
  assert.ok(
    north.length &&
      north.every((g) => south.some((h) => center(g).distanceTo(center(h)) < 1e-5 && h.span.dot(g.span) < 0)),
  )
  const spring = board(part('battery_cell', { loose: true, joint: 'spring' }))
  spring.runtime.bodies.battery_cell.position = [38, 18, 24]
  const link = fieldGlyphs({ ...spring, showFields: true }, {})[0]
  assert.equal(link.kind, 'spring')
  assert.deepEqual(link.origin.clone().add(link.span).toArray(), [38, 18, 24])
  assert.deepEqual(fieldGlyphs(spring, {}), [])
})

test('all field marks reuse one non-shadow batch that can be hidden and disposed', () => {
  const scene = new T.Scene()
  const overlay = new FieldOverlay(scene, models.get('$light')!.solid!)
  const a: Board = { ...board(), showFields: true, wind: [10, 0, 0], waterLevel: 5 }
  overlay.update(a, {})
  const mesh = scene.children[0]
  assert.ok(mesh instanceof T.InstancedMesh && mesh.count > 1 && !mesh.layers.isEnabled(1))
  overlay.update({ ...a, showFields: false }, {})
  assert.equal(mesh.visible, false)
  overlay.update(a, {})
  assert.equal(scene.children.length, 1)
  assert.equal(mesh.visible, true)
  overlay.dispose()
  assert.equal(scene.children.length, 0)
})
test('the flush water sensing pad is independently pickable from body and terminals', () => {
  const { scene, pick } = stage()
  scene.update(board(part('wet')), {}, null, 0)
  assert.equal(pick(24, 24)?.channel, 'pad')
  assert.equal(pick(36, 24)?.channel, undefined)
  assert.ok(scene.silhouette({ id: 'wet', channel: 'pad' }).every((p) => p.pad))
  scene.dispose()
})

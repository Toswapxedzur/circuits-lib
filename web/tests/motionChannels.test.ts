import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import test from 'node:test'
import * as T from 'three'
import { reactToContacts } from '../src/constraints'
import { interfaces } from '../src/interfaces'
import { kitRotor, sliderTravel, sliderRatio } from '../src/driveKit'
import { bindings } from '../src/geometry/colliders'
import { LightGeometry } from '../src/lightGeometry'
import kit from '../src/motionKit.json'
import { Instances } from '../src/render/instances'
import { decodeModels } from '../src/render/models'
import { BoardPhysics, loadJolt } from '../src/render/physics'
import { SnapshotMotion } from '../src/render/snapshotMotion'
import type { Board, Part } from '../src/types'
import { poseBoxes } from '../src/shaftContacts'
import { poseOf } from '../src/worldModel'

const web = fileURLToPath(new URL('../', import.meta.url))
const generated = web + 'public/generated/'
if (!existsSync(generated + 'parts.json')) execFileSync(process.execPath, [web + 'scripts/assets.mjs'])
const models = decodeModels(
  JSON.parse(readFileSync(generated + 'parts.json', 'utf8')),
  new Uint8Array(readFileSync(generated + 'parts.bin')).buffer,
)
const part = (model: string): Part => ({ id: model, model, x: 0, y: 0, z: 0, turn: 0 })
const board = (parts: Part[], angle = 0, pose = 0): Board => ({
  mode: '3d',
  cols: 12,
  rows: 8,
  title: 'kit',
  noBase: true,
  parts,
  runtime: {
    bodies: {},
    reeds: {},
    rotors: Object.fromEntries(
      parts.filter((p) => kitRotor(p.model)).map((p) => [p.id, { angle, speed: 0, torque: 0 }]),
    ),
    instruments: Object.fromEntries(parts.map((p) => [p.id, { pose }])),
  },
})
const close = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-6, a + ' vs ' + b)
function instances() {
  const solid = new T.MeshBasicMaterial()
  return new Instances(models, solid, new T.ShaderMaterial({ transparent: true }), solid)
}

test('baked kit heads rotate around their declared pivots in the housing frame', () => {
  const scene = instances()
  const parts = Object.keys(kit)
    .filter((id) => bindings(id).some((m) => m.channel === 'spin'))
    .map(part)
  assert.ok(parts.length >= 20)
  const sample = board(parts, Math.PI / 2)
  scene.update(sample, {}, null, 0)
  for (const p of parts) {
    const head = bindings(p.model).find((m) => m.channel === 'spin')!
    assert.ok(poseOf(sample, p).equals(new T.Matrix4()), p.id)
    const pivot = new T.Vector3(...head.pivot!)
    const pose = scene.silhouette({ id: p.id, channel: 'spin' })[0].pose
    close(pivot.clone().applyMatrix4(pose).distanceTo(pivot), 0)
    close(new T.Quaternion().setFromRotationMatrix(pose).angleTo(new T.Quaternion()), Math.PI / 2)
  }
  scene.dispose()
})

test('clutch output and both brake pads can move independently of their input shafts', () => {
  const scene = instances()
  const [brake, clutch] = ['motion_shaft2', 'motion_5'].map(part)
  const parts = [brake, clutch]
  const output = () => scene.silhouette({ id: clutch.id, channel: 'clutchOut' })[0].pose
  scene.update(board(parts, Math.PI, 0), {}, null, 0)
  assert.ok(output().equals(new T.Matrix4()))
  scene.update(board(parts, Math.PI, 1), {}, null, 0.05)
  close(output().elements[0], -1)
  const pads = scene.silhouette({ id: brake.id, channel: 'brake' })
  assert.deepEqual(
    pads.map((p) => p.pose.elements[14]),
    [1, -1],
  )
  scene.dispose()
})

test('rack travel is in pixels, not wrapped revolutions, and piston strokes interpolate at the same time', () => {
  const parts = ['motion_3', 'motion_slide', 'motion_39', 'motion_27', 'motion_42', 'motion_34'].map(part)
  const motion = new SnapshotMotion()
  const a = board(parts),
    b = board(parts, 16, 1)
  motion.frame(a, 0, 1, true, 0)
  motion.frame(b, 1, 1, true, 0.05)
  const mid = motion.frame(b, 1, 1, true, 0.025)
  const scene = instances()
  scene.update(mid, {}, null, 0)
  for (const p of parts.slice(0, 2))
    close(scene.silhouette({ id: p.id, channel: 'travel' })[0].pose.elements[12], 8)
  for (const p of parts.slice(2)) close(mid.runtime!.instruments![p.id].pose, 0.5)
  const rod = scene.silhouette({ id: 'motion_39', channel: 'telescope' })[0].pose
  close(new T.Vector3(8, 12, -6).applyMatrix4(rod).x, 8)
  close(new T.Vector3(20, 12, -6).applyMatrix4(rod).x, 14)
  close(new T.Vector3().setFromMatrixScale(rod).y, 1)
  const collider = poseBoxes(mid, parts[2], 0).find((c) => c.piece.binding?.channel === 'telescope')!
  close(collider.box.center.x, 11)
  close(collider.box.halfSize.x, 3)
  close(collider.box.halfSize.y, 2)
  close(scene.silhouette({ id: 'motion_39', channel: 'extend' })[0].pose.elements[12], -6)
  scene.dispose()
})

test('kinematic and optical actuator shapes survive full retraction and extension', async () => {
  const world = new BoardPhysics(await loadJolt())
  const parts = [part('motion_39')]
  for (const pose of [0, 0.5, 1, 0.5, 0]) {
    const sample = board(parts, 0, pose)
    world.advance(sample, 1 / 60)
    const light = new LightGeometry(sample)
    const hit = light.trace(new T.Vector3(25, 30, -6), new T.Vector3(0, -1, 0), 40)
    assert.equal(hit.part === parts[0], pose === 0)
    assert.ok(Number.isFinite(hit.distance))
  }
  world.dispose()
})

test('a bearing-mounted crank uses the low shaft center for the arm and the attached rod', () => {
  const scene = instances()
  const bearing = part('motion_bearing')
  const crank = { ...part('motion_crank'), mount: { host: bearing.id, port: 'arm' } }
  const rod = { ...part('motion_rod'), mount: { host: crank.id, port: 'crank' } }
  const parts = [bearing, crank, rod]
  scene.update(board(parts), {}, null, 0)
  const original = scene.silhouette(rod)[0].pose.clone()
  const sample = board(parts, Math.PI / 2)
  scene.update(sample, {}, null, 0.05)
  const arm = scene.silhouette({ ...crank, channel: 'spin' })[0].pose
  const pin = new T.Vector3(8, 16, 6).applyMatrix4(arm)
  const eye = new T.Vector3(0, 20, 0).applyMatrix4(scene.silhouette(rod)[0].pose)
  close(pin.distanceTo(eye), 0)
  assert.ok(!original.equals(scene.silhouette(rod)[0].pose))
  scene.dispose()
})

test('a turnout starts in the selected route but its mechanical lock takes priority', () => {
  const scene = instances()
  const turnout = { ...part('motion_42'), control: 1 }
  const sample = board([turnout])
  const position = () => scene.silhouette({ ...turnout, channel: 'extend' })[0].pose.elements[14]
  scene.update({ ...sample, runtime: undefined }, {}, null, 0)
  close(position(), -6)
  scene.update(sample, {}, null, 0.05)
  close(position(), 0)
  scene.dispose()
})

test('a pre-simulation slide seats on the rod and an impulse reflects through the instantaneous crank arm', () => {
  const bearing = part('motion_bearing')
  const crank = { ...part('motion_crank'), mount: { host: bearing.id, port: 'arm' } }
  const rod = { ...part('motion_rod'), mount: { host: crank.id, port: 'crank' } }
  const slide = { ...part('motion_slide'), x: 36, z: 12 }
  const sample = board([bearing, crank, rod, slide])
  const design = { ...sample, runtime: undefined }
  const shape = poseBoxes(design, slide).find((s) => s.translate)!
  close(shape.pose.elements[12], 36 + sliderTravel(0))
  const spins = sample.runtime!.rotors
  spins[crank.id].angle = Math.PI / 2
  spins[slide.id].angle = sliderTravel(Math.PI / 2)
  reactToContacts(interfaces(sample.parts), spins, new Map([[slide, 0.00001]]))
  assert.ok(spins[crank.id].speed < 0)
  close(spins[slide.id].speed, sliderRatio(Math.PI / 2) * spins[crank.id].speed)
  close(spins[crank.id].angle, Math.PI / 2)
})

test('loose body impacts on linear heads feed back along the local travel axis', async () => {
  const engine = await loadJolt()
  for (const [model, start, y] of [
    ['motion_3', 30, 16],
    ['motion_slide', 12, 14],
  ] as const) {
    const world = new BoardPhysics(engine)
    const p = part(model)
    const projectile: Part = { ...part('wire_1'), loose: true, free: true, x: start, y, impulse: [-30, 0, 0] }
    const sample = board([p, projectile])
    sample.gravity = 0
    const impulses = new Map<Part, number>()
    for (let step = 0; step < 10; step++) world.advance(sample, 1 / 60, {}, impulses)
    assert.ok((impulses.get(p) ?? 0) < 0, model)
    world.dispose()
  }
})

test('caster fork and spinning tire swivel together around the fixed board mount', () => {
  const scene = instances()
  const p = part('motion_29')
  const parts = [p]
  const a = board(parts, Math.PI / 2),
    b = board(parts, Math.PI / 2)
  a.runtime!.instruments![p.id].swivel = 0
  b.runtime!.instruments![p.id].swivel = Math.PI / 2
  scene.update(a, {}, null, 0)
  const tire = () => scene.silhouette({ id: p.id, channel: 'spin' })[0].pose
  const hub = new T.Vector3(5, -14, 0)
  close(hub.clone().applyMatrix4(tire()).distanceTo(hub), 0)
  scene.update(b, {}, null, 0.05)
  const fork = scene.silhouette({ id: p.id, channel: 'swivel' })[0].pose
  const moved = new T.Vector3(0, -14, -5)
  close(hub.clone().applyMatrix4(tire()).distanceTo(moved), 0)
  close(hub.clone().applyMatrix4(fork).distanceTo(moved), 0)
  assert.ok(poseOf(b, p).equals(new T.Matrix4()))
  scene.dispose()
})

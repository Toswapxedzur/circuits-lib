import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test, { type TestContext } from 'node:test'
import * as T from 'three'
import { cablePieces, onStud, rotateEnd } from '../src/cables'
import { CameraMotion } from '../src/cameraMotion'
import { EditMotion } from '../src/render/editMotion'
import { mountAnchor } from '../src/mounts'
import { decodeModels } from '../src/render/models'
import { Previews } from '../src/render/previews'
import { poseOf } from '../src/worldModel'
import type { Board, Part } from '../src/types'

const generated = new URL('../public/generated/', import.meta.url)
const models = decodeModels(
  JSON.parse(readFileSync(new URL('parts.json', generated), 'utf8')),
  new Uint8Array(readFileSync(new URL('parts.bin', generated))).buffer,
)
const part = (model: string, x = 48): Part => ({ id: model, model, x, y: 0, z: 48, turn: 0 })
const board = (...parts: Part[]): Board => ({ mode: '3d', title: '', cols: 16, rows: 16, parts })
function close(a: T.Matrix4, b: T.Matrix4) {
  a.elements.forEach((v, i) => assert.ok(Math.abs(v - b.elements[i]) < 1e-7, v + ' vs ' + b.elements[i]))
}

// Capture actual model matrices before the depth and translucent passes.
function setup(ctx: TestContext, b: Board = board()) {
  let meshes: T.Mesh[] = []
  const gl = {
    clearDepth() {},
    render(scene: T.Scene) {
      scene.updateMatrixWorld()
      meshes = scene.children as T.Mesh[]
    },
  } as unknown as T.WebGLRenderer
  const atlas = new T.Texture()
  const previews = new Previews(gl, models, atlas, { value: 0 })
  ctx.after(() => {
    previews.dispose()
    atlas.dispose()
  })
  const camera = new T.Camera()
  return {
    release: (parts: Part[]) => previews.release(parts),
    grab(model: string, assembly?: Part[]) {
      return previews.grab(model, true, new T.Vector2(), assembly)!
    },
    draw(p: Part | null, dt = 1 / 60, pivot?: T.Vector3, group?: Part[]) {
      previews.ghost(camera, p, true, dt, b, group, pivot)
    },
    pose(name: string) {
      const model = models.get(name)!
      const mesh = meshes.find((m) => m.geometry === (model.solid ?? model.glass))
      assert.ok(mesh, name)
      return mesh.matrixWorld.clone()
    },
  }
}

test('the grab follows the same smooth path at 30 and 120 Hz through a quarter turn', (ctx) => {
  const a = part('led')
  const b = { ...a, x: 60, z: 36, turn: 1 }
  const grip = new T.Vector3(12, 3, 0)
  const pivot = new T.Vector3(0, 3, -12)
  const frames = [30, 120].map((hz) => {
    const preview = setup(ctx, board(a))
    for (let i = 0; i < hz / 30; i++) preview.draw(b, 1 / hz, pivot)
    const during = preview.pose(a.model)
    assert.ok(during.elements[0] > 0 && during.elements[0] < 1)
    const point = grip.clone().applyMatrix4(during)
    assert.ok(Math.abs(point.x - 60) < 1e-7 && Math.abs(point.y - 3) < 1e-7)
    assert.ok(point.z < 48 && point.z > 24)
    for (let i = 0; i < hz; i++) preview.draw(b, 1 / hz, pivot)
    close(preview.pose(a.model), poseOf(board(), b))
    return during
  })
  close(frames[0], frames[1])
  assert.deepEqual(pivot.toArray(), [0, 3, -12])
})

test('reduced motion immediately shows the exact drop pose', (ctx) => {
  const media = Object.getOwnPropertyDescriptor(globalThis, 'matchMedia')
  Object.defineProperty(globalThis, 'matchMedia', { configurable: true, value: () => ({ matches: true }) })
  ctx.after(() => {
    if (media) Object.defineProperty(globalThis, 'matchMedia', media)
    else Reflect.deleteProperty(globalThis, 'matchMedia')
  })
  const led = part('led')
  const preview = setup(ctx, board(led))
  const next = { ...led, turn: 1, x: 84 }
  preview.draw(next)
  close(preview.pose(led.model), poseOf(board(), next))
})

test('inventory picks the empty case floor while saved loaded cases retain their cells', (ctx) => {
  const preview = setup(ctx)
  for (const model of ['battery', 'battery_3v']) {
    assert.ok(Math.abs(preview.grab(model).y - 4) < 1e-7)
    assert.ok(Math.abs(preview.grab(model, [part(model)]).y - 10) < 1e-7)
  }
})

test('rolling a mounted hook keeps its off-center throat on the rod, including across the angle seam', (ctx) => {
  const probe = part('probe')
  const hook = { ...part('hooks'), mount: { host: probe.id, port: 'rod', u: 5, twist: 6.1 } }
  const rolled = { ...hook, mount: { ...hook.mount, twist: 0.6 } }
  const b = board(probe, hook)
  const preview = setup(ctx, b)
  const initial = poseOf(b, hook)
  const anchor = mountAnchor(b, hook)!
  const throat = anchor.clone().applyMatrix4(initial.clone().invert())
  preview.draw(rolled)
  const mid = preview.pose(hook.model)
  assert.ok(throat.applyMatrix4(mid).distanceTo(anchor) < 1e-7)
  const delta = new T.Quaternion()
    .setFromRotationMatrix(initial)
    .angleTo(new T.Quaternion().setFromRotationMatrix(mid))
  assert.ok(delta > 0 && delta < 0.5)
  for (let i = 0; i < 30; i++) preview.draw(rolled)
  close(preview.pose(hook.model), poseOf(b, rolled))
})

test('a clamped holder stays rigid in a turning assembly, then clears between tools', (ctx) => {
  const led = part('led')
  const clamp = { ...part('holder'), mount: { host: led.id, port: 'optic' } }
  const b = board(led, clamp)
  const next = { ...led, x: 96, turn: 1 }
  const preview = setup(ctx, b)
  preview.draw(next, 1 / 60, undefined, [next, clamp])
  const root = preview.pose(led.model)
  assert.ok(root.elements[12] > led.x && root.elements[12] < next.x)
  close(root.invert().multiply(preview.pose(clamp.model)), poseOf(b, led).invert().multiply(poseOf(b, clamp)))
  preview.draw(null)
  const start = { ...clamp, id: 'new', mount: undefined, x: 120 }
  preview.draw(start)
  close(preview.pose(clamp.model), poseOf(board(), start))
})

test('a single moving clip turns while the opposite clip stays put', (ctx) => {
  const wire = part('wire')
  wire.lead = { ends: [onStud(wire, 36, 48), onStud(wire, 60, 48)] }
  const next = rotateEnd(wire, 0)
  next.lead.ends[0] = { ...onStud(next, 36, 36), turn: 1 }
  const b = board(wire)
  const preview = setup(ctx, b)
  const [start, fixed] = cablePieces(b, wire, true)
  const [end] = cablePieces(b, next, true)
  preview.draw(next)
  const mid = preview.pose(start.name)
  assert.ok(mid.elements[0] > 0 && mid.elements[0] < 1)
  close(preview.pose(fixed.name), fixed.pose)
  for (let i = 0; i < 30; i++) preview.draw(next)
  close(preview.pose(start.name), end.pose)
})

test('battery ghosts use the open case and opposite seated cell orientations', (ctx) => {
  const holder = { ...part('battery'), caseCells: true }
  const cell = { ...part('battery_cell'), mount: { host: holder.id, port: 'cellA' } }
  const other = { ...cell, mount: { ...cell.mount, port: 'cellB' } }
  const b = board(holder)
  const preview = setup(ctx, b)
  preview.draw(holder)
  close(preview.pose('$emptyCase'), poseOf(b, holder))
  preview.draw(cell)
  close(preview.pose('$seatedCell'), poseOf(b, cell))
  preview.draw(other)
  const mid = preview.pose('$seatedCell')
  assert.ok(Math.abs(mid.elements[0]) < 1 && Math.abs(mid.elements[14] - holder.z) < 3.5)
  for (let i = 0; i < 30; i++) preview.draw(other)
  close(preview.pose('$seatedCell'), poseOf(b, other))
})

test('translation finishes before a turn and pointer-up continues from the last displayed assembly', (ctx) => {
  const led = part('led')
  const holder = { ...part('holder'), mount: { host: led.id, port: 'optic' } }
  const preview = setup(ctx)
  preview.draw(led, 0, undefined, [led, holder])
  const next = { ...led, x: 72, turn: 1 }
  preview.draw(next, 0.065, undefined, [next, holder])
  const root = preview.pose(led.model)
  assert.equal(root.elements[12], next.x)
  assert.ok(root.elements[0] > 0 && root.elements[0] < 1)
  const fitting = preview.pose(holder.model)
  const committed = { ...next, id: 'fresh', x: 84 }
  const child = { ...holder, id: 'child', mount: { ...holder.mount, host: committed.id } }
  const dropped = board(committed, child)
  const edits = new EditMotion()
  edits.frame(board(), 0)
  assert.equal(edits.frame(dropped, 0, preview.release(dropped.parts)), dropped)
  close(edits.poses.get(committed.id)!, root)
  close(edits.poses.get(child.id)!, fitting)
  edits.frame(dropped, 0.045)
  const mid = edits.poses.get(committed.id)!
  assert.ok(mid.elements[12] > next.x && mid.elements[12] < committed.x)
  close(mid.clone().invert().multiply(edits.poses.get(child.id)!), root.invert().multiply(fitting))
  edits.frame(dropped, 0.045)
  assert.equal(edits.poses.size, 0)
  assert.equal(dropped.parts[0].x, 84)
})

test('interrupting a committed selection turn preserves every visible pose and the rigid spacing', () => {
  const edits = new EditMotion()
  const a = part('led')
  const b = part('lamp', 72)
  const initial = board(a, b)
  edits.frame(initial, 0)
  const once = board({ ...a, turn: 1 }, { ...b, x: 48, z: 24, turn: 1 })
  edits.frame(once, 0.04)
  const left = edits.poses.get(a.id)!
  const right = edits.poses.get(b.id)!
  const twice = board({ ...a, turn: 2 }, { ...b, x: 24, turn: 2 })
  edits.frame(twice, 0)
  close(edits.poses.get(a.id)!, left)
  close(edits.poses.get(b.id)!, right)
  edits.frame(twice, 0.065)
  close(
    edits.poses.get(a.id)!.clone().invert().multiply(edits.poses.get(b.id)!),
    new T.Matrix4().makeTranslation(24, 0, 0),
  )
  edits.frame(twice, 0.065)
  assert.equal(edits.poses.size, 0)
})

test('WASD ramps integrate the same distance across refresh rates and stop on reset or reduced motion', () => {
  for (const hz of [30, 60, 120]) {
    const travel = new CameraMotion()
    let distance = 0
    for (let i = 0; i < hz / 10; i++) distance += travel.advance(1, 0, 1 / hz, false).x
    assert.ok(Math.abs(distance - 0.05) < 1e-9)
    for (let i = 0; i < hz / 10; i++) distance += travel.advance(0, 0, 1 / hz, false).x
    assert.ok(Math.abs(distance - 0.1) < 1e-9)
    assert.equal(travel.advance(0, -1, 1 / hz, true).z, -1 / hz)
    assert.equal(travel.advance(0, 0, 1 / hz, true).z, 0)
    travel.advance(1, 0, 1 / hz, false)
    travel.reset()
    assert.equal(travel.advance(0, 0, 1 / hz, false).length(), 0)
  }
})

test('mount turns keep the throat fixed and enabling reduced motion cancels an active transition', (ctx) => {
  const media = Object.getOwnPropertyDescriptor(globalThis, 'matchMedia')
  const query = { matches: false }
  Object.defineProperty(globalThis, 'matchMedia', { configurable: true, value: () => query })
  ctx.after(() => {
    if (media) Object.defineProperty(globalThis, 'matchMedia', media)
    else Reflect.deleteProperty(globalThis, 'matchMedia')
  })
  const probe = part('probe')
  const hook = { ...part('hooks'), mount: { host: probe.id, port: 'rod', u: 5, twist: 0 } }
  const next = { ...hook, mount: { ...hook.mount, twist: 1 } }
  const initial = board(probe, hook)
  const rolled = board(probe, next)
  const anchor = mountAnchor(initial, hook)!
  const throat = anchor.clone().applyMatrix4(poseOf(initial, hook).invert())
  const edits = new EditMotion()
  edits.frame(initial, 0)
  edits.frame(rolled, 0.04)
  const mid = edits.poses.get(hook.id)!
  assert.ok(throat.applyMatrix4(mid).distanceTo(anchor) < 1e-7)
  query.matches = true
  assert.equal(edits.frame(rolled, 0.01), rolled)
  assert.equal(edits.poses.size, 0)
  query.matches = false
  edits.frame(rolled, 0.01)
  assert.equal(edits.poses.size, 0)
})

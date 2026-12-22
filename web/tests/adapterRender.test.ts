import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import test from 'node:test'
import * as T from 'three'
import { endOf, fibreRoute } from '../src/fibre'
import { Fibres } from '../src/render/fibre'
import { Instances } from '../src/render/instances'
import { decodeModels } from '../src/render/models'
import { Previews } from '../src/render/previews'
import type { Board, Part } from '../src/types'

const web = fileURLToPath(new URL('../', import.meta.url))
const generated = web + 'public/generated/'
if (!existsSync(generated + 'parts.json')) execFileSync(process.execPath, [web + 'scripts/assets.mjs'])
const models = decodeModels(
  JSON.parse(readFileSync(generated + 'parts.json', 'utf8')),
  new Uint8Array(readFileSync(generated + 'parts.bin')).buffer,
)
const laser: Part = {
  id: 'a',
  model: 'laser',
  x: 24,
  y: 0,
  z: 24,
  turn: 0,
  fibre: { target: 'b', width: 3, links: 20 },
}
const tube: Part = { id: 'b', model: 'tube_12', x: 60, y: 0, z: 108, turn: 0 }
const fitting = (p: Part): Part => ({
  id: p.id + '-adapter',
  model: 'adapters',
  x: 0,
  y: 0,
  z: 0,
  turn: 0,
  mount: { host: p.id, port: 'optic' },
})
const board = (...parts: Part[]): Board => ({ title: '', mode: '3d', cols: 16, rows: 16, parts })

test('a fitted adapter is a single pickable piece following a live tube, with no duplicate cable fitting', () => {
  const glass = new T.ShaderMaterial({ transparent: true })
  const solid = new T.MeshBasicMaterial()
  const stage = new Instances(models, solid, glass, solid)
  const fibres = new Fibres(stage.scene, models, glass)
  const a = fitting(laser),
    b = fitting(tube)
  const design = board(laser, tube, a, b)
  for (const pan of [0, 20, -20, undefined]) {
    const state =
      pan === undefined
        ? design
        : {
            ...design,
            runtime: { instruments: { b: { pan } }, bodies: {}, rotors: {}, reeds: {} },
          }
    stage.update(state, {}, null, 0, false)
    fibres.update(state)
    const meshes = stage.scene.children as T.InstancedMesh[]
    assert.equal(meshes.find((m) => m.geometry === models.get('$fibrePlug')!.glass)?.count, 2)
    for (const host of [laser, tube]) {
      const end = endOf(state, host)
      const art = models.get(end.adapter!)!.glass!
      const pieces = stage.silhouette(fitting(host))
      assert.equal(pieces.length, 1)
      assert.equal(pieces[0].geometry, art)
      assert.ok(pieces[0].pose.equals(end.pose))
      assert.deepEqual(
        meshes.filter((m) => m.geometry === art).map((m) => m.count),
        [1],
      )
      const ray = new T.Raycaster(new T.Vector3(3, 0, 10).applyMatrix4(end.pose), end.axis.clone().negate())
      assert.equal(stage.pick(ray)?.id, fitting(host).id)
    }
  }
  const old = { ...a, mount: undefined }
  stage.update(board(old), {}, null, 0)
  assert.deepEqual(
    stage.silhouette(old).map((s) => s.geometry.id),
    [models.get('adapters')!.solid!.id, models.get('adapters')!.glass!.id],
  )
  fibres.dispose()
  stage.dispose()
  solid.dispose()
  glass.dispose()
})

test('mounted hooks move with a released probe and reset without a body of their own', () => {
  const probe: Part = { id: 'probe', model: 'probe', x: 12, y: 24, z: 36, turn: 0, loose: true, free: true }
  const hooks = { ...fitting(probe), model: 'hooks', mount: { host: probe.id, port: 'rod', u: 5 } }
  const design = board(probe, hooks)
  const solid = new T.MeshBasicMaterial()
  const stage = new Instances(models, solid, solid, solid)
  stage.update(design, {}, null, 0)
  const initial = stage.silhouette(hooks)[0].pose.clone()
  const moved: Board = {
    ...design,
    runtime: {
      bodies: {
        probe: { position: [30, 24, 36], rotation: [0, 1, 0, 0], velocity: [0, 0, 0], angular: [0, 0, 0] },
      },
      rotors: {},
      reeds: {},
    },
  }
  stage.update(moved, {}, null, 0)
  const expected = new T.Matrix4()
    .makeRotationY(Math.PI)
    .setPosition(30, 24, 36)
    .multiply(new T.Matrix4().makeTranslation(-12, -24, -36))
    .multiply(initial)
  const actual = stage.silhouette(hooks)[0].pose
  actual.elements.forEach((n, i) => assert.ok(Math.abs(n - expected.elements[i]) < 1e-8))
  stage.update(design, {}, null, 0)
  assert.ok(stage.silhouette(hooks)[0].pose.equals(initial))
  stage.dispose()
  solid.dispose()
})

test('a grouped placement ghost uses the preview host, even when a previous host pose exists', () => {
  const moved = { ...tube, x: 90, turn: 1, tilt: 20 }
  const b = fitting(moved)
  const layout = board(moved, b)
  const end = endOf(layout, moved)
  let captured = false
  const gl = {
    clearDepth() {},
    render(scene: T.Scene) {
      scene.updateMatrixWorld()
      const ghost = scene.children.find((m) => (m as T.Mesh).geometry === models.get(end.adapter!)!.glass)
      assert.ok(ghost)
      ghost.matrixWorld.elements.forEach((n, i) => assert.ok(Math.abs(n - end.pose.elements[i]) < 1e-8))
      captured = true
    },
  } as unknown as T.WebGLRenderer
  const atlas = new T.Texture()
  const previews = new Previews(gl, models, atlas, { value: 0 })
  previews.ghost(new T.Camera(), b, true, 0, board(tube), [moved, b])
  assert.ok(captured)
  previews.dispose()
  atlas.dispose()
})

test('the hotbar grab point is on the mounted socket of a turned laser assembly', () => {
  const host = { ...laser, fibre: undefined, turn: 2 }
  const assembly = board(host, fitting(host))
  const atlas = new T.Texture()
  const previews = new Previews({} as T.WebGLRenderer, models, atlas, { value: 0 })
  const grab = previews.grab(host.model, true, new T.Vector2(-0.5, -0.1), assembly.parts)
  assert.ok(grab)
  const local = grab
    .add(new T.Vector3(host.x, host.y, host.z))
    .applyMatrix4(endOf(assembly, host).pose.invert())
  assert.ok(Math.abs(local.z - 6) < 1e-6)
  assert.ok(Math.abs(local.y) > 2.5 && Math.abs(local.y) <= 3.5)
  previews.dispose()
  atlas.dispose()
})

test('gravity alone lowers the paused jacket without changing length, seats, bend limits or clearance', () => {
  const design = board(laser, tube)
  const scene = new T.Scene()
  const glass = new T.ShaderMaterial()
  const fibres = new Fibres(scene, models, glass)
  let y = Infinity
  for (const gravity of [0, 0.25, 1, 4]) {
    const current = { ...design, gravity }
    const route = fibreRoute(current, laser)!
    assert.equal(route.status, 'connected')
    const points = route.points
    assert.equal(points.length, 21)
    assert.ok(points[10].y < y)
    y = points[10].y
    const dirs = points.slice(1).map((p, i) => p.clone().sub(points[i]))
    for (const [i, d] of dirs.entries()) {
      assert.ok(Math.abs(d.length() - 4) < 1e-6)
      if (i) assert.ok(d.angleTo(dirs[i - 1]) < T.MathUtils.degToRad(35))
      assert.ok(points[i].y > 1 + (2 * Math.SQRT2) / Math.cos(T.MathUtils.degToRad(17.5)))
      for (const p of points.slice(i + 2)) assert.ok(points[i].distanceTo(p) > 4 * Math.SQRT2)
    }
    for (const [i, end] of route.ends.entries())
      assert.ok(points[i * 20].distanceTo(end.at.clone().addScaledVector(end.axis, 12)) < 1e-6)
    fibres.update(current)
    const links = (scene.children as T.InstancedMesh[]).find((m) => m.geometry.hasAttribute('endRing'))!
    const mid = new T.Matrix4()
    links.getMatrixAt(10, mid)
    assert.ok(Math.abs(mid.elements[13] - y) < 1e-5)
  }
  fibres.dispose()
  glass.dispose()
})

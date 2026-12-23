import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test, { type TestContext } from 'node:test'
import * as T from 'three'
import type { Board, Part } from '../src/types'
import { poseOf } from '../src/worldModel'
import { Instances } from '../src/render/instances'
import { decodeModels } from '../src/render/models'
import { Previews } from '../src/render/previews'
import { panelSkin, plateColors } from '../src/render/baseboard'

const generated = new URL('../public/generated/', import.meta.url)
const models = decodeModels(
  JSON.parse(readFileSync(new URL('parts.json', generated), 'utf8')),
  new Uint8Array(readFileSync(new URL('parts.bin', generated))).buffer,
)
const sheet: Part = {
  id: 'plate',
  model: 'baseboard',
  x: 12,
  y: 16,
  z: 36,
  turn: 1,
  panel: { cols: 3, rows: 2, faces: 2, fixed: false, finish: 'teal', holes: [1] },
}
const board = (...parts: Part[]): Board => ({ mode: '3d', cols: 8, rows: 9, title: '', parts })

function stage(ctx: TestContext, board: Board) {
  const m = new T.MeshBasicMaterial()
  const instances = new Instances(models, m, m, m)
  ctx.after(() => {
    instances.dispose()
    m.dispose()
  })
  instances.update(board, {}, null, 0)
  return instances
}
function down(x: number, z: number, fromBelow = false) {
  return new T.Raycaster(new T.Vector3(x, fromBelow ? -100 : 100, z), new T.Vector3(0, fromBelow ? 1 : -1, 0))
}

test('the original board is selectable with a contour and can be removed without leaving a pick or shadow', (ctx) => {
  const b = board()
  const s = stage(ctx, b)
  const ray = down(12, 12)
  assert.equal(s.pick(ray), null)
  assert.equal(s.pick(ray, undefined, 0, true)?.id, '$base')
  const outline = s.silhouette({ id: '$base' })
  assert.equal(outline[0].geometry, models.get('$cell')!.solid)
  assert.equal(outline[1].batch?.count, b.cols * b.rows)
  assert.ok(s.update({ ...b, noBase: true }, {}, null, 0))
  assert.equal(s.pick(ray, undefined, 0, true), null)
  assert.equal(s.silhouette({ id: '$base' }).length, 0)
  assert.equal(s.scene.children.length, 0)
  assert.ok(!s.shadowBounds.isEmpty())
})

test('two sided boards show the real rotation, cutouts, underside studs and layered cursor picks', (ctx) => {
  const b = board(sheet)
  const s = stage(ctx, b)
  const outline = s.silhouette({ id: sheet.id })
  assert.equal(outline[0].batch?.count, 3)
  assert.equal(outline[1].batch?.count, 10)
  assert.equal(s.pick(down(12, 24)), null)
  assert.equal(s.pick(down(12, 24), undefined, 0, true)?.id, '$base')
  assert.equal(s.pick(down(12, 36), undefined, 0, true)?.id, 'plate')
  assert.equal(s.pick(down(12, 36), undefined, 1, true)?.id, '$base')
  assert.equal(s.pick(down(12, 36, true))?.point.y, 13)
  assert.equal(s.pick(down(12, 36))?.point.y, 17)
  assert.equal(s.pick(down(16, 36))?.point.y, 16)
  const local = s.pick(down(24, 24))?.local
  assert.ok(local && local.distanceTo(new T.Vector3(12, 1, 12)) < 1e-6)
  // From within the empty cell, a horizontal ray must hit its inner wall.
  const side = new T.Raycaster(new T.Vector3(12, 15, 24), new T.Vector3(1, 0, 0))
  assert.equal(s.pick(side)?.point.x, 18)
  assert.equal(s.update(b, {}, null, 0), false)
  const camera = new T.OrthographicCamera(-50, 50, 50, -50, 0.1, 200)
  camera.position.set(12, 100, 24)
  camera.up.set(0, 0, -1)
  camera.lookAt(12, 0, 24)
  camera.updateMatrixWorld()
  const marquee = (x: number) => s.touching(camera, new T.Vector2(-0.03, -0.03), new T.Vector2(x, 0.03))
  assert.deepEqual(marquee(0.03), [])
  assert.deepEqual(marquee(0.13), [sheet.id])
})

test('a moving board and a reverse-face part follow the same rigid frame without regenerating batches', (ctx) => {
  const panel = { ...sheet, loose: true }
  const part: Part = {
    id: 'res',
    model: 'resistor',
    x: 24,
    y: 0,
    z: 24,
    turn: 1,
    under: true,
    boardId: panel.id,
  }
  const snapshot = (x: number): Board => ({
    ...b,
    noBase: true,
    runtime: {
      rotors: {},
      reeds: {},
      bodies: {
        plate: {
          position: [x, 4, 0],
          rotation: [0, 0, 0, 1],
          angular: [0, 0, 0],
          velocity: [0, 0, 0],
        },
      },
    },
  })
  const b = board(panel, part)
  const s = stage(ctx, snapshot(0))
  const batch = s.silhouette({ id: panel.id })[1].batch!
  const next = snapshot(72)
  assert.ok(s.update(next, {}, null, 0))
  assert.equal(s.silhouette({ id: panel.id })[1].batch, batch)
  assert.equal(s.pick(down(0, 0)), null)
  assert.equal(s.pick(down(72, 0))?.id, panel.id)
  assert.ok(s.silhouette({ id: part.id })[0].pose.equals(poseOf(next, part)))
  const overrides = new Map([[panel.id, new T.Matrix4().makeTranslation(144, 0, 0)]])
  s.update(next, {}, null, 0, true, undefined, undefined, { poses: overrides })
  assert.equal(s.pick(down(144, 0))?.id, panel.id)
  s.update(next, {}, null, 0)
  assert.equal(s.pick(down(72, 0))?.id, panel.id)
})

test('placement ghost and card use panel settings, matching palette, physical cutouts and both faces', (ctx) => {
  let meshes: T.InstancedMesh[] = []
  const gl = {
    clearDepth() {},
    render(scene: T.Scene) {
      scene.updateMatrixWorld()
      meshes = scene.children as T.InstancedMesh[]
    },
  } as unknown as T.WebGLRenderer
  const atlas = new T.Texture()
  const stage = new Previews(gl, models, atlas, { value: 0 })
  ctx.after(() => {
    stage.dispose()
    atlas.dispose()
  })
  const cam = new T.Camera()
  const b = board()
  stage.ghost(cam, sheet, true, 0, b)
  assert.equal(meshes[1].count, 10)
  assert.equal(meshes[0].count, 3)
  assert.deepEqual((meshes[0].material as T.ShaderMaterial).uniforms.face.value, plateColors('teal').face)
  const expected = poseOf(b, sheet)
  meshes[0].matrixWorld.elements.forEach((v, i) => assert.ok(Math.abs(v - expected.elements[i]) < 1e-7))
  const firstBatch = meshes[1]
  const moved = { ...sheet, x: 36, loose: true }
  const child: Part = {
    id: 'res',
    model: 'resistor',
    turn: 1,
    x: 36,
    y: 0,
    z: 36,
    under: true,
    boardId: moved.id,
  }
  stage.ghost(cam, moved, true, 0, b, [moved, child])
  assert.equal(meshes[1], firstBatch)
  const attached = poseOf(board({ ...moved, loose: false }, child), child)
  meshes[2].matrixWorld.elements.forEach((v, i) => assert.ok(Math.abs(v - attached.elements[i]) < 1e-7))
  assert.ok(stage.grab('baseboard', true, new T.Vector2()))
  const hollow = { ...sheet, panel: { ...sheet.panel!, rows: 3, holes: [4] } }
  assert.equal(stage.grab('baseboard', true, new T.Vector2(), [hollow]), undefined)
  const template = new T.ShaderMaterial({ uniforms: { sun: { value: new T.Vector3() } } })
  const skin = panelSkin(b, { ...sheet, opacity: 0.4 }, template) as T.ShaderMaterial
  assert.equal(skin.uniforms.sun, template.uniforms.sun)
  assert.equal(skin.uniforms.face.value[0].w, 0.4)
  assert.deepEqual(skin.uniforms.sheetSize.value.toArray(), [36, 24])
  skin.dispose()
  template.dispose()
})

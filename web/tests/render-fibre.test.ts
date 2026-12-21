import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import test from 'node:test'
import * as T from 'three'
import { LightGeometry } from '../src/lightGeometry'
import { Fibres } from '../src/render/fibre'
import { decodeModels } from '../src/render/models'
import type { Board, Part } from '../src/types'

const web = fileURLToPath(new URL('../', import.meta.url))
const generated = web + 'public/generated/'
if (!existsSync(generated + 'parts.json')) execFileSync(process.execPath, [web + 'scripts/assets.mjs'])
const models = decodeModels(
  JSON.parse(readFileSync(generated + 'parts.json', 'utf8')),
  new Uint8Array(readFileSync(generated + 'parts.bin')).buffer,
)
const board = (...parts: Part[]): Board => ({ title: '', mode: '3d', cols: 16, rows: 16, parts })

test('clear C fittings and four jacket widths retain the ribbing, greyscale alpha and seams', () => {
  const art = JSON.parse(readFileSync(web + 'art/fibre-models.json', 'utf8'))
  const sprites: Record<string, string[]> = JSON.parse(readFileSync(web + 'art/fibre-sprites.json', 'utf8'))
  for (const id of Object.keys(art)) {
    assert.ok(models.get(id)?.glass, id)
    assert.equal(models.get(id)?.solid, undefined)
  }
  for (const rows of Object.values(sprites)) {
    for (const pixel of rows.join('').match(/.{8}/g)!) {
      const [r, g, b, a] = Buffer.from(pixel, 'hex')
      assert.ok(r === g && g === b && a > 0 && a < 255)
    }
  }
  const grip = art.$fibrePlug.elements
  assert.deepEqual(
    grip.map((b: { to: number[] }) => b.to[0] * 2),
    [5, 6, 5, 6, 5, 6, 5],
  )
  assert.deepEqual(grip[6].from, [-2.5, -2.5, 6])
  assert.deepEqual(grip[6].to, [2.5, 2.5, 8])
  for (const w of [1, 2, 3, 4]) {
    const id = '$fibreLink' + w
    const link = models.get(id)!.glass!
    assert.deepEqual(link.boundingBox!.getSize(new T.Vector3()).toArray(), [w, w, 4])
    assert.equal(link.getAttribute('position').count, 16)
    const top = art[id].quads[0]
    const face = 'ECECEC66'.repeat(w)
    assert.deepEqual(sprites[top.sprite], [face, face, face, 'AAAAAA43'.repeat(w)])
  }
})

test('the collimator open end exposes the clear 5 × 5 window one pixel behind its rim', () => {
  const head: Part = { model: 'collimator', id: 'head', x: 0, y: 0, z: 0, turn: 0 }
  const geometry = new LightGeometry(board(head))
  const hit = geometry.trace(new T.Vector3(0, 4.5, 32), new T.Vector3(0, 0, -1), 64)
  assert.equal(hit.aperture?.part, head)
  assert.deepEqual(hit.point.toArray(), [0, 4.5, 2])
})

test('a moving tube carries the seated plug and all twenty links share exact end poses', () => {
  const scene = new T.Scene()
  const glass = new T.ShaderMaterial({ transparent: true, depthWrite: false })
  const fibres = new Fibres(scene, models, glass)
  const laser: Part = {
    id: 'a',
    model: 'laser',
    x: -18,
    y: 0,
    z: -42,
    turn: 0,
    fibre: { target: 'b', width: 3, links: 20 },
  }
  const tube: Part = { id: 'b', model: 'tube_12', x: 18, y: 0, z: 42, turn: 0 }
  const design = board(laser, tube)
  let previous: T.InstancedMesh | undefined
  for (const pan of [-20, 0, 20]) {
    const pose = {
      ...design,
      runtime: { instruments: { b: { pan } }, bodies: {}, rotors: {}, reeds: {} },
    }
    fibres.update(pose)
    const meshes = scene.children as T.InstancedMesh[]
    const links = meshes.find((m) => m.geometry.hasAttribute('endRing'))!
    const plugs = meshes.find((m) => m.geometry === models.get('$fibrePlug')!.glass)!
    assert.equal(links.count, 20)
    assert.equal(plugs.count, 2)
    assert.equal(meshes.length, 4)
    if (previous) assert.equal(previous, links)
    previous = links
    const ends = links.geometry.getAttribute('endRing').array
    const starts = links.instanceMatrix.array
    assert.deepEqual(ends.slice(0, 19 * 16), starts.slice(16, 20 * 16))
    const last = new T.Vector3().fromArray(ends, 19 * 16 + 12)
    const angle = T.MathUtils.degToRad(pan)
    const axis = new T.Vector3(-Math.sin(angle), 0, -Math.cos(angle))
    const center = new T.Vector3(18, 17.5, 42)
    assert.ok(last.distanceTo(center.clone().addScaledVector(axis, 21)) < 1e-5)
    const plug = new T.Matrix4()
    plugs.getMatrixAt(1, plug)
    assert.ok(last.distanceTo(new T.Vector3().setFromMatrixPosition(plug)) < 1e-5)
    const tip = new T.Vector3(0, 0, 8).applyMatrix4(plug)
    assert.ok(tip.distanceTo(center.addScaledVector(axis, 13)) < 1e-5)
    const version = links.instanceMatrix.version
    fibres.update(pose)
    assert.equal(links.instanceMatrix.version, version)
  }
  fibres.update(board(laser, { ...tube, z: 200 }))
  assert.equal(scene.children.length, 0)
  fibres.dispose()
  glass.dispose()
})

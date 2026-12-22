import { drive } from '../src/emitterPower'
import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { devices, invalidPlacementIndex, snap } from '../src/board'
import { beamRange, paths } from '../src/lightPaths'
import { Optics } from '../src/render/optics'
import { createSolver } from '../src/sim/spice'
import type { Board, Part } from '../src/types'
import { exported, imported, validate, world } from '../src/worlds'

const part = (model: string, x: number, z: number, id = model): Part => ({ id, model, x, y: 0, z, turn: 0 })
const board = (...parts: Part[]): Board => ({ title: 'Light', mode: '3d', cols: 24, rows: 24, parts })
const laser = part('laser', 48, 24)
const mirror = part('mirror', 48, 48)
const lens = part('lens', 48, 48)
const splitter = { ...part('splitter', 48, 48), splitRatio: 0.2 }
const right = { ...part('photodiode', 108, 48, 'right'), control: 0 }
const ahead = { ...part('photodiode', 48, 108, 'ahead'), control: 0 }
const weight = (p: Part, ...others: Part[]) =>
  devices(board(p, laser, ...others))[0].optical?.links[0]?.weight ?? 0
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-6, a + ' != ' + b)

test('a movable mirror aims both ways, while a hit on its rim is absorbed', () => {
  const b = board(laser, right)
  const snapped = snap(b, 'mirror', 48, 48, 0, 0)
  assert.ok(snapped.valid)
  assert.equal(weight(right, snapped.part), 0.92)
  assert.equal(weight(right, { ...mirror, turn: 1 }), 0)
  assert.equal(weight(right, { ...mirror, control: 0.75 }), 0)
  assert.equal(weight({ ...right, x: 12 }, { ...mirror, control: 0.75 }), 0.92)
  const grazes = { ...laser, control: (25 + (Math.atan2(6, 24) * 180) / Math.PI) / 65 }
  const hits = paths(board(grazes, mirror)).segments(grazes)
  assert.equal(hits.filter((h) => h.pencil).length, 1)
  assert.ok(hits.some((h) => h.diffuse))
  assert.equal(hits[0].part, mirror)
  assert.equal(hits[0].aperture, undefined)
})

test('a focusing lens changes slope with focal length and a post blocks the refracted ray', () => {
  const cell = { ...part('photo', 48, 144), control: 0 }
  assert.equal(weight(cell), 0)
  assert.equal(weight(cell, lens), 0.94)
  assert.equal(weight(cell, { ...lens, focalLength: 120 }), 0)
  assert.equal(weight(cell, lens, part('speaker', 48, 96)), 0)
  const hit = paths(board(laser, { ...lens, focalLength: 72 / 5.25 })).segments(laser)[1]
  assert.equal(hit.surface, true)
  assert.equal(hit.part, undefined)
  near(hit.point.y, 1)
})

test('branch powers reach separate solver inputs and only the blocked path goes dark', async () => {
  const wire = (x: number) => ({ ...part('wire_3', x, 12, 'wire' + x), turn: 3, y: 5 })
  const b = board(laser, part('battery', 48, 6), wire(36), wire(60), splitter, right, ahead)
  assert.equal(invalidPlacementIndex(b), -1)
  assert.deepEqual(imported(JSON.parse(exported(world(b)))).board, b)
  const solver = await createSolver()
  solver.configure(devices(b))
  const lit = await solver.solve({})
  assert.ok(Math.abs(lit.laser.current) > 0.001)
  near(lit.right.light!, 0.18 * drive('laser', lit.laser))
  near(lit.ahead.light!, 0.72 * drive('laser', lit.laser))
  const blocked = board(...b.parts, part('speaker', 48, 72))
  assert.equal(invalidPlacementIndex(blocked), -1)
  solver.configure(devices(blocked))
  const dark = await solver.solve({})
  near(dark.right.light!, 0.18 * drive('laser', dark.laser))
  near(dark.ahead.light ?? 0, 0)
  assert.equal(weight(ahead, { ...splitter, splitRatio: 1 }), 0)
  assert.equal(weight(right, { ...splitter, splitRatio: 0 }), 0)
})

test('recombined branches use a single sensor link and never reset travel range', () => {
  const a = part('mirror', 48, 96, 'a')
  const b = part('mirror', 96, 48, 'b')
  const join = part('splitter', 96, 96, 'join')
  const target = { ...right, x: 156, z: 96 }
  const system = board(target, laser, splitter, a, b, join)
  const links = devices(system)[0].optical!.links
  assert.equal(links.length, 1)
  near(links[0].weight, 0.9 * 0.92 * 0.45)
  const segments = paths(board(laser, mirror)).segments(laser)
  near(
    segments.reduce((sum, s) => sum + s.distance, 0),
    beamRange,
  )
  const feedback = paths(board(laser, splitter, { ...b, control: 1 }, { ...a, control: 0.5 }))
  const loop = feedback.segments(laser).filter((h) => h.pencil)
  assert.ok(loop.length > 5 && loop.length <= 64)
  assert.ok(loop.every((s) => s.distance > 0 && s.power > 0 && s.power <= 1))
})

test('light quads share the electrical path positions, lengths and attenuation', () => {
  const scene = new T.Scene()
  const quad = new T.BufferGeometry()
  const optics = new Optics(scene, quad)
  const b = board(laser, splitter, right, ahead)
  optics.update(b, { laser: { current: 0.02, voltage: 4.4 } })
  const beams = scene.children.find((mesh) => mesh instanceof T.InstancedMesh && mesh.count === 3)
  assert.ok(beams instanceof T.InstancedMesh)
  for (const [i, hit] of paths(b).segments(laser).entries()) {
    const m = new T.Matrix4()
    beams.getMatrixAt(i, m)
    const start = new T.Vector3().setFromMatrixPosition(m)
    near(start.distanceTo(hit.origin), 0)
    near(start.add(new T.Vector3().setFromMatrixColumn(m, 2)).distanceTo(hit.point), 0)
    near(beams.instanceColor!.getX(i), hit.power)
  }
  optics.update(b, {})
  assert.ok(scene.children.every((mesh) => !mesh.visible))
  optics.dispose()
  quad.dispose()
})

test('3D ambient scales background only, and imports enforce optical parameter ranges', () => {
  const [photo, diode, solar] = devices({
    ...board(
      { ...part('photo', 192, 192), control: 0.6 },
      { ...right, control: 0.6 },
      part('solar_panel', 216, 72),
      laser,
      mirror,
    ),
    ambient: 0.5,
  })
  near(photo.params[0], 100 + 99900 * 0.7)
  near(diode.params[0], 0.003)
  near(diode.optical!.base, 0.3)
  near(diode.optical!.links[0].weight, 0.92)
  near(solar.params[0], 0.5)
  for (const p of [
    { ...mirror, splitRatio: 0 },
    { ...lens, focalLength: 11 },
    { ...lens, focalLength: 121 },
    { ...splitter, splitRatio: 1.001 },
  ])
    assert.throws(() => validate(board(p)))
})

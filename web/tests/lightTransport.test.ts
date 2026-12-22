import test from 'node:test'
import assert from 'node:assert/strict'
import { Matrix4, Vector3 } from 'three'
import { devices } from '../src/board'
import { paths, sourcePose } from '../src/lightPaths'
import type { Board, Part, PhysicalState, V3 } from '../src/types'

const part = (model: string, x: number, z: number, y = 0): Part => ({ id: model, model, x, z, y, turn: 0 })
const board = (...parts: Part[]): Board => ({
  mode: '3d',
  title: 'Optics',
  cols: 20,
  rows: 20,
  parts,
  ambient: 0,
})
const laser = part('laser', 48, 24)
const ahead = part('photodiode', 48, 84)
const mirror = part('mirror', 48, 48)
const right = part('photodiode', 84, 48)
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-7, a + ' != ' + b)
const weight = (b: Board) => devices(b)[0].optical?.links[0]?.weight ?? 0
const spinning = (id: string, angle: number): PhysicalState => ({
  rotors: { [id]: { angle, speed: 0, torque: 0 } },
  bodies: {},
  reeds: {},
})
const moving = (id: string, position: V3): PhysicalState => ({
  rotors: {},
  reeds: {},
  bodies: {
    [id]: {
      position,
      rotation: [0, 0, 0, 1],
      angular: [0, 0, 0],
      velocity: [0, 0, 0],
    },
  },
})

test('normalized channel responses partition incident power and follow the source gain', () => {
  const white: Part = { ...laser, tint: 'white', brightness: 0.6 }
  const channels = ['red', 'green', 'blue'] as const
  const total = weight(board(ahead, white))
  near(total, 0.6)
  const filtered = channels.map((filter) => weight(board({ ...ahead, filter }, white)))
  near(
    filtered.reduce((a, b) => a + b),
    total,
  )
  for (const value of filtered) near(value, 0.2)
  const red: Part = { ...white, tint: 'red' }
  near(weight(board({ ...ahead, filter: 'blue' }, red)), 0)
  near(weight(board({ ...ahead, filter: 'red' }, red)), 0.6)
  const off = { ...laser, brightness: 0 }
  assert.equal(paths(board(off)).segments(off).length, 0)
  assert.equal(weight(board(ahead, off)), 0)
  assert.equal(
    weight({
      ...board(ahead, red),
      runtime: { bodies: {}, rotors: {}, reeds: {}, tripped: { laser: true } },
    }),
    0,
  )
  assert.deepEqual(paths(board(red)).segments(red)[0].color, [1, 0, 0])
})

test('lamps, LEDs and spotlights retain each reflected ray through an aperture', () => {
  for (const model of ['lamp', 'led', 'spotlight']) {
    const source = part(model, 48, 24)
    const b = board(right, source, mirror)
    const optical = paths(b)
    const rays = optical.segments(source)
    const routes = optical.routes(right, source.id).filter((r) => r.points.length === 3)
    assert.ok(routes.length > 1, model)
    for (const route of routes) {
      const exit = rays.find((ray) => ray.points === route.points)!
      assert.equal(exit.part, right)
      assert.equal(exit.origin, route.points[1])
      assert.deepEqual(route.color, exit.color)
      near(exit.power, route.weight)
      assert.ok(exit.travelled + exit.distance <= optical.source(source)!.range + 1e-6)
    }
    const blocked = paths(board(right, source, mirror, part('speaker', 72, 48)))
    assert.ok(
      !blocked
        .routes(right, source.id)
        .some(
          (r) =>
            r.points.length === 3 && Math.abs(r.points[1].z - 48) < 5 && Math.abs(r.points[1].x - 48) < 5,
        ),
    )
  }
})

test('a spotlight follows two mirrors and the route changes when a mirror turns', () => {
  const spot = part('spotlight', 48, 24)
  const second = { ...part('mirror', 72, 48), id: 'two' }
  const receiver = part('photodiode', 72, 72)
  const b = board(receiver, spot, mirror, second)
  const routes = paths(b)
    .segments(spot)
    .filter((r) => r.part === receiver && r.points.length === 4 && !r.diffuse)
  assert.ok(routes.reduce((sum, r) => sum + r.power, 0) > 0.1)
  for (const { points } of routes) {
    near(points[1].x - 48, points[1].z - 48)
    near(points[2].x - 72, points[2].z - 48)
  }
  assert.ok(weight(b) > 0.1)
  const turned = { ...b, runtime: spinning(second.id, Math.PI / 2) }
  assert.ok(weight(turned) < 0.01)
})

test('an ordinary opaque impact scatters light to a nearby off-axis receiver', () => {
  const down = { ...laser, control: 10 / 65 }
  const receiver = part('photo', 60, 72)
  const b = board(receiver, down)
  const scene = paths(b)
  const ray = scene.beam(down)!
  assert.ok(ray.surface && !ray.part)
  const patch = scene.segments(down).filter((r) => r.depth === 1 && r.diffuse)
  assert.ok(patch.length > 1 && patch.every((r) => r.origin === ray.point))
  const route = scene.routes(receiver, down.id)[0]
  assert.equal(route.points[1], ray.point)
  assert.ok(patch.some((r) => r.points === route.points))
  near(weight(b), route.weight)
  assert.ok(route.weight > 0 && route.weight < ray.power)
})

test('glass at oblique incidence follows Snell’s law, steel reflects, plastic absorbs the beam', () => {
  const plate: Part = { ...part('wire_2', 48, 48, 9), material: 'glass' }
  const b = { ...board(laser, plate), runtime: spinning(plate.id, -Math.PI / 4) }
  const [entry, inside, reflected, exit] = paths(b).segments(laser)
  assert.equal(entry.part, plate)
  assert.equal(inside.part, plate)
  const direction = inside.point.clone().sub(inside.origin).normalize()
  near(direction.cross(entry.normal!).length() * 1.5, Math.sin(Math.PI / 4))
  near(inside.power + reflected.power, 1)
  near(exit.point.x, exit.origin.x)
  assert.ok(exit.point.x < entry.point.x)
  const straight = paths({ ...b, parts: [laser, { ...plate, refractiveIndex: 1 }] }).segments(laser)
  near(straight[1].point.x, entry.point.x)
  const steel = paths({ ...b, parts: [laser, { ...plate, material: 'steel' }] }).segments(laser)
  near(steel[1].point.z, entry.point.z)
  assert.ok(steel[1].point.x > entry.point.x)
  assert.equal(
    paths({ ...b, parts: [laser, { ...plate, material: 'plastic' }] })
      .segments(laser)
      .filter((r) => r.pencil).length,
    1,
  )
})

test('lens index changes focal power for narrow beams and projected bundles', () => {
  const lens = part('lens', 48, 48)
  const spot = part('lamp', 48, 24)
  const transport = (source: Part, refractiveIndex: number) =>
    paths(board(source, { ...lens, refractiveIndex }))
  const lastY = (n: number) => transport(laser, n).segments(laser)[1].point.y
  near(lastY(1), 11.5)
  assert.ok(lastY(2) < lastY(1.5) && lastY(1.5) < lastY(1))
  const slopes = (n: number) =>
    transport(spot, n)
      .segments(spot)
      .filter((h) => h.depth === 1 && !h.diffuse && Math.abs(h.origin.z - 48) < 0.001 && h.origin.y > 12)
      .map((h) => (h.point.y - h.origin.y) / (h.point.z - h.origin.z))
  const flat = slopes(1),
    bent = slopes(1.5),
    strong = slopes(2)
  assert.ok(flat.length > 2)
  flat.forEach((v, i) => assert.ok(v > bent[i] && bent[i] > strong[i]))
})

test('moving bodies, the ejected cell, rotating emitters and solar samples use world poses', () => {
  const loose = { ...part('wire_2', 90, 0), loose: true }
  const holder = { ...part('battery', 90, 0), ejected: true }
  for (const blocker of [loose, holder]) {
    const b = board(ahead, laser, blocker)
    const blocked = { ...b, runtime: moving(blocker.id, [48, 9, 48]) }
    const clear = { ...b, runtime: moving(blocker.id, [72, 9, 48]) }
    assert.equal(paths(blocked).beam(laser)?.part, blocker)
    assert.ok(weight(blocked) < 0.01)
    near(weight(clear), 1)
  }
  const source = { ...laser, z: 48 }
  const turned = { ...board(right, source), runtime: spinning(source.id, Math.PI / 2) }
  const pose = sourcePose(source, new Matrix4(), turned)
  near(new Vector3().setFromMatrixPosition(pose).distanceTo(paths(turned).beam(source)!.origin), 0)
  near(weight(turned), 1)
  const panel = part('solar_panel', 48, 48)
  const cover = { ...part('solar_panel', 120, 120), loose: true, id: 'cover' }
  const b: Board = { ...board(panel, cover), ambient: 1, sun: [0, 1, 0] }
  for (const x of [48, 120]) {
    const scene = { ...b, runtime: moving(cover.id, [x, 24, 48]) }
    const lit = paths(scene).solar(panel)
    near(lit, x === 48 ? 0 : 1)
    near(devices(scene)[0].params[0], lit)
  }
})

test('three solar samples behind a glass strip lose power at its two exterior faces only', () => {
  const panel = part('solar_panel', 48, 48)
  const strip = part('wire_2', 48, 45, 24)
  const sunlight = (material: Part['material']) =>
    paths({
      ...board(panel, { ...strip, material }),
      sun: [0, 1, 0],
    }).solar(panel)
  near(sunlight('plastic'), 6 / 9)
  near(sunlight('glass'), (6 + 3 * 0.96 ** 2) / 9)
})

test('a spinning fan blocks a beam only while a blade crosses its path', () => {
  const fan = part('fan', 48, 48)
  const source = part('laser', 60, 24, 7)
  const sensor = part('photodiode', 60, 84, 7)
  const b = board(sensor, source, fan)
  const horizontal = { ...b, runtime: spinning(fan.id, 0) }
  const turned = { ...b, runtime: spinning(fan.id, Math.PI / 2) }
  assert.equal(paths(horizontal).beam(source)?.part, fan)
  near(weight(horizontal), 0)
  assert.equal(paths(turned).beam(source)?.part, sensor)
  near(weight(turned), 1)
})

test('a broad beam through solid glass keeps individual entry and exit intersections', () => {
  const spot = part('spotlight', 48, 24)
  const strip = part('wire_2', 48, 48, 13)
  const transmitted = board(ahead, spot, { ...strip, material: 'glass' })
  const guide = paths(transmitted)
  const through = guide
    .routes(ahead, spot.id)
    .filter(
      (r) =>
        r.points.length === 4 &&
        Math.abs(r.points[1].z - 43.5) < 0.001 &&
        Math.abs(r.points[2].z - 52.5) < 0.001,
    )
  assert.ok(through.length > 2)
  for (const r of through)
    assert.ok(guide.segments(spot).some((s) => s.points === r.points && s.power === r.weight))
  // The finite source can also illuminate the detector over the top edge.
  assert.ok(weight(transmitted) > weight(board(ahead, spot, strip)))
  assert.ok(
    !paths(board(ahead, spot, strip))
      .routes(ahead, spot.id)
      .some((r) => r.points.length === 4 && r.points[1].z === 43.5 && r.points[2].z === 52.5),
  )
})

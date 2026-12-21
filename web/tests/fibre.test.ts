import assert from 'node:assert/strict'
import test from 'node:test'
import { Vector3 } from 'three'
import { acceptsFibreBeam, fibreRoute, suggestedLinks, type FibreRoute } from '../src/fibre'
import { paths } from '../src/lightPaths'
import { standWidths } from '../src/stands'
import type { Board, Part } from '../src/types'

const board = (...parts: Part[]): Board => ({ title: 'Fibre', cols: 40, rows: 40, mode: '3d', parts })
const part = (model: string, x: number, z: number, y = 0): Part => ({ model, id: model, x, y, z, turn: 0 })
function connect(source: Part, target: Part, links?: number) {
  const b = board(source, target)
  source.fibre = { target: target.id, width: 3, links: links ?? suggestedLinks(b, source, target) }
  return b
}

function checkRoute(r: FibreRoute, links: number) {
  assert.equal(r.status, 'connected')
  const { points, ends } = r
  assert.equal(points.length, links + 1)
  const dirs = points.slice(1).map((p, i) => p.clone().sub(points[i]))
  for (const [i, d] of dirs.entries()) {
    assert.ok(Math.abs(d.length() - 4) < 1e-6)
    if (i) assert.ok(d.angleTo(dirs[i - 1]) < (35 * Math.PI) / 180)
    assert.ok(points[i].y > 1)
    for (const p of points.slice(i + 2)) assert.ok(points[i].distanceTo(p) > 4 * Math.SQRT2)
  }
  assert.ok(points[0].distanceTo(ends[0].at.clone().addScaledVector(ends[0].axis, 12)) < 1e-6)
  assert.ok(points[links].distanceTo(ends[1].at.clone().addScaledVector(ends[1].axis, 12)) < 1e-6)
  assert.ok(dirs[0].normalize().distanceTo(ends[0].axis) < 1e-6)
  assert.ok(dirs[links - 1].normalize().negate().distanceTo(ends[1].axis) < 1e-6)
}

test('the reference laser-to-H sweep keeps both plugs seated and all 20 links rigid', () => {
  const laser = part('laser', -18, -42)
  const lens = part('tube_12', 18, 42)
  const b = connect(laser, lens)
  assert.equal(laser.fibre!.links, 20)
  let previous: Vector3[] | undefined
  for (let i = 0; i < 48; i++) {
    const pan = 20 * Math.sin((i * Math.PI) / 24)
    b.runtime = { bodies: {}, rotors: {}, reeds: {}, instruments: { [lens.id]: { pan } } }
    const route = fibreRoute(b, laser)!
    checkRoute(route, 20)
    const axis = new Vector3(0, 0, 1).applyAxisAngle(new Vector3(0, 1, 0), (pan * Math.PI) / 180)
    assert.ok(route.points[0].distanceTo(new Vector3(-18, 11.5, -25.5)) < 1e-6)
    assert.ok(route.points[20].distanceTo(new Vector3(18, 17.5, 42).addScaledVector(axis, -21)) < 1e-6)
    assert.ok(new Vector3().setFromMatrixColumn(route.output!, 2).distanceTo(axis) < 1e-6)
    if (previous) for (const [k, p] of route.points.entries()) assert.ok(p.distanceTo(previous[k]) < 2)
    previous = route.points
  }
})

test('pitched light heads and all seven H tube sizes use their moving optical frames', () => {
  const spot = { ...part('spotlight', 24, 24), control: 35 / 65 }
  for (const width of standWidths) {
    const lens = { ...part('tube_' + width, 60, 132), pan: 12, tilt: -8 }
    const b = connect(spot, lens)
    const r = fibreRoute(b, spot)!
    checkRoute(r, spot.fibre!.links)
    assert.equal(r.ends[1].adapter, '$fibre_tube' + width)
    assert.ok(Math.abs(r.ends[0].axis.y - Math.sin(Math.PI / 18)) < 1e-6)
    const output = new Vector3().setFromMatrixPosition(r.output!)
    assert.ok(Math.abs(output.distanceTo(r.ends[1].at) - 1.5 * width) < 1e-6)
    assert.equal(fibreRoute(board(spot, { ...lens, empty: true }), spot), undefined)
  }
})

test('incompatible bends and overstretched links disconnect and recover without extending the jacket', () => {
  const input = { ...part('collimator', 24, 0), id: 'input', turn: 2 }
  const output = part('collimator', 24, 98)
  const b = connect(input, output, 20)
  checkRoute(fibreRoute(b, input)!, 20)
  output.z = 99
  const far = fibreRoute(b, input)!
  assert.equal(far.status, 'unreachable')
  assert.equal(far.efficiency, 0)
  assert.deepEqual(far.points, [])
  output.z = 20
  assert.equal(fibreRoute(b, input)?.status, 'bend')
  output.z = 98
  checkRoute(fibreRoute(b, input)!, 20)
})

test('coupled emitters illuminate a remote diode independently of jacket width and free-space range', () => {
  for (const model of ['laser', 'spotlight', 'lamp', 'led', 'rgb']) {
    const source = part(model, 24, 24)
    const target = part('photodiode', 84, 360)
    const b = connect(source, target)
    const weights = ([1, 2, 3, 4] as const).map((width) => {
      const fitted = { ...source, fibre: { ...source.fibre!, width } }
      const p = paths(board(fitted, target))
      assert.equal(p.beam(fitted)?.part, target)
      return p.receiver(target, 0)?.links[0].weight
    })
    assert.ok(weights.every((w) => w && w === weights[0]))
    assert.equal(
      paths({ ...b, parts: [{ ...source, fibre: undefined }, target] }).receiver(target, 0),
      undefined,
    )
  }
})

test('a matched free input accepts a beam through its front window only', () => {
  const laser = part('laser', 48, 24)
  const input = { ...part('collimator', 48, 72, 7), turn: 2 }
  const diode = part('photodiode', 84, 144)
  connect(input, diode)
  const b = board(laser, input, diode)
  const hit = new Vector3(48, 11.5, 70)
  assert.ok(acceptsFibreBeam(b, input, hit, new Vector3(0, 0, 1)))
  assert.ok(!acceptsFibreBeam(b, input, hit, new Vector3(0, 0, -1)))
  assert.ok(!acceptsFibreBeam(b, input, hit.clone().setX(51), new Vector3(0, 0, 1)))
  assert.deepEqual(
    paths(b)
      .segments(laser)
      .map((s) => s.part?.id),
    [input.id, diode.id],
  )
  assert.equal(paths(b).receiver(diode, 0)?.links[0].id, laser.id)
})

test('tube and free outputs project a new beam from the front, respecting downstream blockers', () => {
  for (const [model, height] of [
    ['tube_12', 0],
    ['collimator', 13],
  ] as const) {
    const laser = part('laser', 24, 24)
    const output = part(model, 72, 96, height)
    const diode = part('photodiode', 72, 180, 6)
    connect(laser, output)
    const p = paths(board(laser, output, diode))
    assert.equal(p.beam(laser)?.part, diode)
    assert.ok(p.receiver(diode, 0))
    const blocker = part('speaker', 72, 144, 6)
    assert.equal(paths(board(laser, output, blocker, diode)).beam(laser)?.part, blocker)
  }
})

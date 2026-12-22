import test from 'node:test'
import assert from 'node:assert/strict'
import { devices, snap } from '../src/board'
import { paths } from '../src/lightPaths'
import { LightGeometry } from '../src/lightGeometry'
import { Vector3 } from 'three'
import { activeSources } from '../src/render/lights'
import { validate } from '../src/worlds'
import type { Board, Part } from '../src/types'

function part(model: string, x: number, z: number, control = 0): Part {
  return { id: model, model, x, z, y: 0, turn: 0, control }
}
const board = (...parts: Part[]): Board => ({ cols: 20, rows: 20, title: 'Light paths', mode: '3d', parts })
const link = (target: Part, ...others: Part[]) =>
  devices(board(target, ...others))[0].optical?.links[0]?.weight ?? 0

test('the slab stops rays half a pitch beyond its end posts on all four edges', () => {
  const geometry = new LightGeometry({ ...board(), cols: 3, rows: 2 })
  const down = (x: number, z: number) => geometry.trace(new Vector3(x, 5, z), new Vector3(0, -1, 0), 10)
  assert.equal(down(0, 0).point.y, 1)
  assert.equal(down(24, 12).point.y, 1)
  for (const x of [-6, 30])
    for (const z of [-6, 18]) {
      assert.equal(down(x, z).point.y, 0)
      assert.equal(down(x + Math.sign(x) * 0.01, z).surface, false)
      assert.equal(down(x, z + Math.sign(z) * 0.01).surface, false)
    }
})

test('spotlight width, tilt, blocker and rotation control actual photodiode exposure', () => {
  const sensor = part('photodiode', 60, 72)
  const projector = part('spotlight', 48, 24, 25 / 65)
  assert.ok(link(sensor, projector) > 0.5)
  assert.equal(link(sensor, { ...projector, beamWidth: 16 }), 0)
  assert.equal(link(sensor, { ...projector, turn: 1 }), 0)
  assert.equal(link(sensor, { ...projector, control: 1 }), 0)
  assert.equal(link(sensor, projector, part('speaker', 48, 48)), 0)
  assert.ok(link(sensor, projector, part('wire_2', 48, 48)) > 0.5)
  validate(board(sensor, projector))
  assert.throws(() => validate(board({ ...sensor, beamWidth: 22 })))
  assert.throws(() => validate(board({ ...projector, beamWidth: 65 })))
  assert.equal(snap(board(), 'photo', 36, 72, 0, 0).part.control, 0)
})

test('a lamp illuminates a shaded solar panel and a photoresistor until a solid object intervenes', () => {
  const lamp = { ...part('lamp', 48, 24), y: 20 }
  const blocker = part('speaker', 48, 48)
  for (const kind of ['solar_panel', 'photo']) {
    const sensor = part(kind, 48, 84)
    assert.ok(link(sensor, lamp) > 0)
    assert.equal(link(sensor, lamp, blocker), 0)
    assert.equal(link({ ...sensor, control: 1 }, lamp), 0)
  }
})

test('laser terminates at the nearest surface, even when the receiver is behind it', () => {
  const laser = { ...part('laser', 12, 36, 25 / 65), turn: 1 }
  const sensor = part('photodiode', 96, 36)
  const stopper = { ...part('speaker', 48, 36), turn: 1 }
  assert.equal(link(sensor, laser), 1)
  const b = board(sensor, stopper, laser)
  assert.equal(paths(b).beam(laser)?.part, stopper)
  assert.equal(link(sensor, laser, stopper), 0)
  const down = { ...laser, control: 4 / 65 }
  const floor = paths(board(down)).beam(down)!
  assert.ok(floor.surface && !floor.part && Math.abs(floor.point.y) < 1e-5)
  const up = { ...laser, control: 1 }
  assert.equal(paths(board(up)).beam(up)?.surface, false)
})

test('only optical components cast local light, with a square beam even in crowded scenes', () => {
  const lamps = Array.from({ length: 20 }, (_, i) => ({ ...part('lamp', 12 * i, 0), id: 'lamp-' + i }))
  const spot = { ...part('spotlight', 84, 84, 25 / 65), beamWidth: 64, turn: 1 }
  const b = board(...lamps, spot, part('battery', 48, 48), part('resistor', 12, 36))
  const active = activeSources(
    b,
    Object.fromEntries(b.parts.map((p) => [p.id, { current: 0.02, voltage: 3 }])),
  )
  assert.equal(active.length, 21)
  const directed = active.filter((s) => s.kind === 'spot')
  assert.equal(directed.length, 1)
  const emitted = directed[0].segments.filter((s) => s.depth === 0)
  assert.ok(emitted.length >= 1024)
  assert.ok(
    emitted.every((s) => {
      const d = s.point.clone().sub(s.origin)
      return Math.max(Math.abs(d.y), Math.abs(d.z)) <= d.x * Math.tan((32 * Math.PI) / 180) + 1e-6
    }),
  )
})

test('the tree strands attenuate a crossing beam while the solid collar and raised posts block it', () => {
  const laser = part('laser', 36, 0, 26.5 / 65)
  const tree = part('tree', 36, 24)
  const diode = part('photodiode', 36, 48)
  assert.equal(link(diode, laser), 1)
  const crossing = board(laser, tree, diode)
  validate(crossing)
  assert.equal(paths(crossing).beam(laser)?.part, tree)
  const transmitted = link(diode, laser, tree)
  assert.ok(transmitted > 0 && transmitted < 1)
  const raised = { ...tree, y: 6 }
  assert.ok(paths(board(laser, raised, diode)).beam(laser)?.collar)
  assert.equal(link(diode, laser, raised), 0)
  const angled = { ...laser, control: (25 - (Math.atan2(10.5, 36) * 180) / Math.PI) / 65 }
  assert.ok(Math.abs(paths(board(angled)).beam(angled)!.point.y - 1) < 1e-5)
})

test('pressing a button clears a low beam and releasing it restores the shadow', () => {
  const laser = part('laser', 36, 0, 19.6 / 65)
  const press = part('press', 36, 48)
  const photo = part('photo', 36, 60)
  assert.equal(link(photo, laser), 1)
  const down = { ...press, control: 1 }
  assert.equal(link(photo, laser, down), 1)
  assert.equal(paths(board(photo, laser, down)).beam(laser)?.part, photo)
  assert.equal(paths(board(photo, laser, press)).beam(laser)?.part, press)
  // The top face still scatters some of the grazing incident power.
  assert.ok(link(photo, laser, press) < 0.01)
})

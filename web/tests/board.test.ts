import test from 'node:test'
import assert from 'node:assert/strict'
import { needsMount } from '../src/mounts'
import {
  catalog,
  anchorPoints,
  demo,
  devices,
  invalidPlacementIndex,
  rotateSnap,
  snap,
  terminals,
  validPlacement,
} from '../src/board'
import { collection, physical, schematic } from '../src/kit'
import { createSolver } from '../src/sim/spice'
import type { Board, Part } from '../src/types'

const board = (...parts: Part[]): Board => ({ title: '', cols: 11, rows: 9, mode: '3d', parts })
const part = (model: string, x = 0, z = 0, y = 0, turn = 0): Part => ({ id: model, model, x, z, y, turn })

test('all registered physical terminals can be pinned to a socket in every orientation', () => {
  assert.equal(schematic.length, 21)
  assert.equal(catalog.length, 220)
  assert.equal(new Set(physical).size, physical.length)
  assert.deepEqual([...physical].sort(), catalog.map((c) => c.model).sort())
  for (const { model } of catalog) {
    if (model.startsWith('motion_') && needsMount(model)) {
      assert.equal(snap(board(), model, 60, 48, 0, 0).valid, false, model)
      continue
    }
    if (model === 'baseboard') continue // Targets the ground, not a socket.
    const count = anchorPoints(part(model)).length / 2
    assert.ok(count >= 1)
    for (let i = 0; i < count; i++) {
      for (let turn = 0; turn < 4; turn++) {
        const result = snap({ ...board(), cols: 15, rows: 15 }, model, 85, 83, turn, i)
        assert.ok(result.valid, model)
        assert.deepEqual(anchorPoints(result.part).slice(i * 2, i * 2 + 2), [84, 84])
      }
    }
  }
  assert.deepEqual(terminals(part('battery')), [-12, -6, 12, -6])
  assert.deepEqual(terminals(part('battery_cell')), [-6, 0, 6, 0])
  assert.deepEqual(terminals(part('solar_panel')), [-12, 18, 12, 18])
  assert.equal(terminals(part('ic')).length, 12)
  assert.deepEqual(terminals(snap(board(), 'wire_2', 12, 12, -1, -1).part), [12, 0, 12, 12])
})

test('off-board, misaligned, and overlapping placements are blocked, unsupported placements are allowed', () => {
  assert.equal(snap(board(), 'resistor', 108, 0, 0, 0).valid, false)
  assert.equal(validPlacement(board(), part('wire_2', 8)), false)
  const left = part('resistor', 12)
  const right = part('switch', 48, 0, 0, 3)
  assert.equal(validPlacement(board(left), part('led', 36)), false)
  // A bridge above the resistor body clips it. A wire extending out
  // from its end stud still has room.
  assert.equal(validPlacement(board(left), part('wire_2', 18, 0, 5)), false)
  assert.equal(validPlacement(board(left), part('wire_2', 30, 0, 5)), true)
  assert.equal(snap(board(left), 'wire_2', 24, 0, 0, 0).valid, true)
  const stack = board(left, { ...right, z: 12 })
  const bridge = snap(stack, 'resistor', 24, 0, 0, 0)
  assert.ok(bridge.valid)
  assert.equal(bridge.part.y, 5)
  assert.equal(validPlacement(stack, { ...bridge.part, y: 10 }), true)
  assert.equal(snap(board(...stack.parts, bridge.part), 'resistor', 24, 0, 0, 0).part.y, 10)
  // The loose cell's dedicated collision data has a different top.
  assert.equal(snap(board(part('battery_cell', 6)), 'wire_2', 0, 0, 0, 0).part.y, 3)
})

test('moving ignores the original part and retains its electrical state', () => {
  const sw = { ...part('switch', 12), control: 0.75 }
  const moved = snap(board(sw), 'switch', 0, 0, 3, 0, sw.id)
  assert.ok(moved.valid)
  assert.deepEqual(moved.part, { ...sw, x: 0, z: 12, turn: 3 })
})

test('whole-board checks allow floating terminals after changes to lower plates', () => {
  const b = demo()
  assert.equal(invalidPlacementIndex(b), -1)
  b.parts = b.parts.filter((p) => p.model !== 'battery')
  const index = invalidPlacementIndex(b)
  assert.equal(
    index,
    b.parts.findIndex((p) => !validPlacement(b, p)),
  )
  assert.equal(index, -1)
})

test('device order, post coordinates and desktop control thresholds', () => {
  const bjt = part('transistor_npn', 36, 36, 5, 1)
  const plan = devices(
    board(
      bjt,
      { ...bjt, model: 'transistor_pnp', id: 'pnp' },
      part('speaker'),
      part('ic'),
      { ...part('switch'), control: 0.5 },
      { ...part('press'), control: 0.51 },
      { ...part('varres_bar'), control: 0.5 },
      { ...part('varres_clock'), control: 1 },
      { ...part('battery'), params: [9] },
    ),
  ).filter((device) => !device.id.includes('~')) // One primary reading per part
  for (const item of plan.slice(0, 2)) {
    assert.equal(item.kind, 'TRANSISTOR')
    assert.deepEqual(item.xz, [36, 48, 36, 24, 24, 36]) // collector, emitter, base
  }
  assert.deepEqual(
    plan.slice(2, 6).map((d) => d.kind),
    ['RESISTOR', 'RESISTOR', 'NONE', 'CONDUCTOR'],
  )
  assert.deepEqual(
    plan.slice(6).map((d) => d.params),
    [[505], [1000], [9, 0.01]],
  )
})

test('schematic pins override mesh positions, junctions preserve device indices', () => {
  const pins = [4, 8, 16, -2]
  const b = board({ ...part('wire_2'), pins }, part('junction', 4, 8), {
    ...part('solar_panel'),
    params: [0.3],
  })
  const plan = devices({ ...b, mode: '2d' })
  assert.deepEqual(plan[0].xz, pins)
  assert.deepEqual(plan[1], { id: 'junction', kind: 'NONE', xz: [4, 8], params: [] })
  assert.deepEqual(plan[2].params, [0.3])
})

test('solar samples react to sun direction and the full visible height of blockers', () => {
  const cell = part('solar_panel')
  assert.equal(devices(board(cell))[0].params[0], 1)
  const overhead = { ...part('solar_panel', 6, 6, 22), id: 'shade' }
  const b = board(cell, overhead)
  assert.ok(devices(b)[0].params[0] < 0.5)
  assert.equal(devices({ ...b, sun: [1, 1, 0] })[0].params[0], 3 / 9)
  assert.equal(devices({ ...b, sun: [-1, 1, -1] })[0].params[0], 8 / 9)
  // Speaker plate ends below the panel surface. Its grille still casts a shadow.
  assert.ok(devices(board(cell, part('speaker', 12, 12)))[0].params[0] < 1)
})

test('demo can be assembled in order and the switch powers both parallel branches', async () => {
  const b = demo()
  const placed: Board = { ...b, parts: [] }
  for (const p of b.parts) {
    assert.ok(validPlacement(b, p))
    const [x, z] = terminals(p)
    const target = snap(placed, p.model, x, z, p.turn, 0)
    assert.ok(target.valid)
    assert.equal(target.part.y, p.y)
    placed.parts.push(p)
  }
  const solver = await createSolver()
  const find = (model: string) => b.parts.find((p) => p.model === model)!
  solver.configure(devices(b))
  const on = await solver.solve({})
  const current = (name: string) => on[find(name).id].current
  assert.ok(Math.abs(current('led') - 0.01572) < 0.00001)
  assert.ok(Math.abs(current('motor') - 0.04402) < 0.00001)
  assert.ok(Math.abs(current('lamp') - current('led')) < 1e-9)
  find('switch').control = 0
  solver.configure(devices(b))
  const off = await solver.solve({})
  for (const { current } of Object.values(off)) assert.ok(Math.abs(current) < 1e-8)
})

test('placed parts can rotate on the post lattice even with a half-pitch centre', () => {
  for (const { model } of catalog) {
    if (model.startsWith('motion_') && needsMount(model)) continue
    const base = {
      ...board(),
      rows: 20,
      cols: 20,
      noBase: model === 'baseboard' ? (true as const) : undefined,
    }
    const { part: p } = snap(base, model, 120, 120, 0, 0)
    const rotated = rotateSnap({ ...base, parts: [p] }, p)
    assert.equal(rotated.parts[0].turn, 1, model)
    assert.equal(invalidPlacementIndex(rotated), -1, model)
  }
})

test('the original kit demo is placeable and solves with unconnected transistors', async () => {
  const b = collection()
  assert.deepEqual(
    b.parts.map((p) => p.model).sort(),
    physical.filter((m) => !m.startsWith('motion_')).sort(),
  )
  const i = invalidPlacementIndex(b)
  assert.equal(i, -1, b.parts[i]?.model)
  const solver = await createSolver()
  solver.configure(devices(b))
  const readings = await solver.solve({})
  assert.equal(readings.transistor_npn.current, 0)
  assert.equal(readings.transistor_pnp.current, 0)
})

test('the crank and fan require overhead clearance, including on import', () => {
  for (const p of [part('generator', 36, 42), part('fan', 36, 36)]) {
    const tree = part('tree', 48, 24)
    assert.equal(validPlacement(board(p), tree), false)
    assert.equal(validPlacement(board(tree), p), false)
    assert.notEqual(invalidPlacementIndex(board(p, tree)), -1)
    assert.ok(validPlacement(board(p), part('wire_1', 60, 36)))
    assert.ok(validPlacement(board(p), { ...tree, x: 84 }))
  }
})

test('long wires mount by their ends and conduct at intermediate studs', async () => {
  const rail = part('wire_7', 36, 24)
  const right = part('wire_1', 72, 48)
  const left = { ...part('wire_1', 0, 48), id: 'left' }
  const lower = { ...part('wire_7', 36, 48, 5), id: 'lower' }
  const b = board(rail, left, right, lower)
  assert.ok(validPlacement(b, lower))
  assert.equal(terminals(lower).length, 4)
  for (let n = 3; n <= 7; n++) {
    const wire = part('wire_' + n, (n - 1) * 6, 24)
    assert.equal(devices(board(wire))[0].xz.length, 2 * n)
    const mid = snap(board(wire), 'wire_1', 12, 24, 0, 0)
    assert.ok(mid.valid)
    assert.equal(mid.part.y, 5)
  }
  const solver = await createSolver()
  // Two rails and two loads. All taps are intermediate, endpoints are unused.
  solver.configure(
    devices(board(rail, { ...lower, y: 0 }, part('battery', 18, 36, 5, 1), part('resistor', 48, 36, 5, 1))),
  )
  assert.ok(Math.abs((await solver.solve({})).resistor.current) > 0.049)
})

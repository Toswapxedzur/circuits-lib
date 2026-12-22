import assert from 'node:assert/strict'
import test from 'node:test'
import { clientDevices, devices } from '../src/board'
import { caseVoltage } from '../src/cells'
import { createSolver } from '../src/sim/spice'
import type { Board, Part } from '../src/types'
import { validate } from '../src/worlds'

// The case rests on the rails, leaving the cover and both bays clear.
const holder: Part = { id: 'case', model: 'battery', x: 36, y: 10, z: 42, turn: 0, caseCells: true }
const cell = (port: string): Part => ({
  id: port,
  model: 'battery_cell',
  x: 36,
  y: 17,
  z: port === 'cellA' ? 45.5 : 38.5,
  turn: port === 'cellA' ? 0 : 2,
  mount: { host: 'case', port },
})
const cover: Part = {
  id: 'lid',
  model: 'cover',
  x: 36,
  y: 14,
  z: 42,
  turn: 0,
  mount: { host: 'case', port: 'tray' },
}
const board = (...parts: Part[]): Board => ({ title: 'Cells', mode: '3d', cols: 8, rows: 8, parts })

test('a pair of removable 1.5 V cells supplies only the case terminals, in either order', async () => {
  const solver = await createSolver()
  const a = cell('cellA'),
    b = cell('cellB')
  const loose = { ...a, mount: undefined, loose: true, free: true, x: 72 }
  for (const cells of [[], [loose], [a], [b], [b, a], [a, b, cover], [loose, b], []]) {
    const circuit = board(
      holder,
      ...cells,
      { id: 'load', model: 'resistor', x: 36, z: 12, y: 0, turn: 0 },
      { id: 'left', model: 'wire_3', x: 24, z: 24, y: 5, turn: 3 },
      { id: 'right', model: 'wire_3', x: 48, z: 24, y: 5, turn: 3 },
    )
    validate(circuit)
    const volts = 1.5 * Number(cells.includes(a)) + 1.5 * Number(cells.includes(b))
    assert.equal(caseVoltage(circuit, holder), volts)
    const plan = devices(circuit)
    assert.deepEqual(clientDevices(circuit), plan)
    for (const d of plan.slice(1, cells.length + 1))
      assert.deepEqual(d, { id: d.id, xz: [], kind: 'NONE', params: [] })
    assert.deepEqual(plan[0].params, volts ? [volts, 0.01] : [])
    assert.equal(plan[0].kind, volts ? 'BATTERY' : 'NONE')
    solver.configure(plan)
    const load = (await solver.solve({})).load
    assert.ok(Math.abs(Math.abs(load.current) - volts / 100.01) < 1e-7)
  }
})

test('case voltage ignores saved voltage overrides while old preset boards keep their ratings', () => {
  for (const model of ['battery', 'battery_3v']) {
    const loaded = { ...holder, model, params: [9, 0.04] }
    assert.deepEqual(devices(board(loaded, cell('cellA')))[0].params, [1.5, 0.04])
    assert.deepEqual(devices(board({ ...loaded, caseCells: undefined }))[0].params, [9, 0.04])
    assert.deepEqual(devices(board({ ...holder, model, caseCells: undefined }))[0].params, [
      model === 'battery' ? 5 : 3,
      0.01,
    ])
  }
  assert.equal(devices(board({ ...cell('cellA'), mount: undefined }))[0].kind, 'BATTERY')
})

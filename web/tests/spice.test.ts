import test from 'node:test'
import assert from 'node:assert/strict'
import { createSolver } from '../src/sim/spice'
import type { Device, Kind } from '../src/types'

const d = (id: string, kind: Kind, params: number[], xz = [0, 0, 12, 0]): Device => ({ id, xz, kind, params })
const near = (x: number, y: number, e = 1e-6) => assert.ok(Math.abs(x - y) < e, `${x} ≠ ${y}`)
const battery = d('bat', 'BATTERY', [5, 0.01])

test('ngspice runs repeatedly, isolated islands and N-terminal wires', async () => {
  const solver = await createSolver()
  solver.configure([
    battery,
    d('r', 'RESISTOR', [100], [0, 0, 36, 0]),
    d('tee', 'CONDUCTOR', [], [12, 0, 24, 0, 36, 0]),
    d('other', 'BATTERY', [12, 0.01], [0, 24, 24, 24]),
    d('second', 'RESISTOR', [200], [0, 24, 24, 24]),
  ])
  let out = await solver.solve({})
  near(out.r.current, 5 / 100.01)
  near(out.r.voltage, 500 / 100.01)
  near(out.second.current, 12 / 200.01)
  solver.configure([battery, d('r', 'RESISTOR', [100], [0, 0, 36, 0])])
  near((await solver.solve({})).r.current, 0)
  solver.configure([])
  assert.deepEqual(await solver.solve({}), {})
})

test('200 capacitor ticks retain charge and match the analytical curve', async () => {
  const solver = await createSolver()
  solver.configure([d('source', 'BATTERY', [10, 1e-9]), d('cap', 'CAPACITOR', [1, 1])])
  let cap = 0
  for (let i = 1; i <= 200; i++) {
    cap = (await solver.solve({ cap })).cap.charge!
    near(cap, 10 * (1 - Math.exp(-i * 0.05)), 0.002)
  }
})

test('directional LED, shaded photovoltaic and transistor circuits', async () => {
  const solver = await createSolver()
  solver.configure([battery, d('led', 'DIODE', [220, 1e6])])
  near((await solver.solve({})).led.current, 5 / 220.01)
  solver.configure([battery, d('led', 'DIODE', [220, 1e6], [12, 0, 0, 0])])
  near((await solver.solve({})).led.current, -5e-6)
  solver.configure([d('sun', 'SOLAR', [0.5]), d('load', 'RESISTOR', [10])])
  const solar = await solver.solve({})
  assert.ok(solar.load.current > 0.04 && solar.load.current < 0.05)
  solver.configure([
    battery,
    d('base', 'RESISTOR', [10000], [0, 0, 24, 0]),
    d('bjt', 'TRANSISTOR', [], [0, 0, 12, 0, 24, 0]),
  ])
  const bjt = await solver.solve({})
  near(bjt.bjt.current, -100 * bjt.base.current)
  assert.ok(Math.abs(bjt.bjt.current) > 0.01)
})

test(
  'an aborted ngspice solve cannot return stale data or hang on first run',
  { timeout: 5000 },
  async () => {
    const ideal = [d('a', 'BATTERY', [5, 0]), d('b', 'BATTERY', [6, 0])]
    for (const warm of [true, false]) {
      const solver = await createSolver()
      if (warm) {
        solver.configure([d('a', 'BATTERY', [5, 1]), d('b', 'BATTERY', [6, 1])])
        near((await solver.solve({})).a.voltage, 5.5)
      }
      solver.configure(ideal)
      await assert.rejects(solver.solve({}), /ngspice/)
    }
  },
)

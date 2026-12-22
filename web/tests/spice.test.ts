import test from 'node:test'
import assert from 'node:assert/strict'
import { compile, createSolver } from '../src/sim/spice'
import type { Device, Kind } from '../src/types'

const d = (id: string, kind: Kind, params: number[], xz = [0, 0, 12, 0]): Device => ({ id, xz, kind, params })
const near = (x: number, y: number, e = 1e-6) => assert.ok(Math.abs(x - y) < e, `${x} ≠ ${y}`)
const battery = d('bat', 'BATTERY', [5, 0.01])

test('light feedback samples powered sources, saturates and integrates only one capacitor tick', async () => {
  const solver = await createSolver()
  const photo: Device = {
    ...d('photo', 'RESISTOR', [100000]),
    optical: {
      kind: 'photo',
      base: 0,
      links: [
        { id: 'lamp', weight: 0.7 },
        { id: 'led', weight: 0.4 },
      ],
    },
  }
  const photodiode: Device = {
    ...d('diode', 'SOLAR', [0], [0, 24, 12, 24]),
    optical: { kind: 'photodiode', base: 0, links: [{ id: 'lamp', weight: 0.5 }] },
  }
  const panel: Device = {
    ...d('panel', 'SOLAR', [0.25], [0, 48, 12, 48]),
    optical: { kind: 'solar_panel', base: 0.25, links: [{ id: 'lamp', weight: 0.5 }] },
  }
  const devices = [
    d('supply', 'BATTERY', [5, 0]),
    d('cap', 'CAPACITOR', [1, 1]),
    photo,
    photodiode,
    d('small', 'RESISTOR', [10], photodiode.xz),
    panel,
    d('large', 'RESISTOR', [10], panel.xz),
    d('lamp', 'RESISTOR', [50], [12, 0, 0, 0]),
    d('led', 'DIODE', [220, 1e6]),
  ]
  solver.configure(devices)
  const first = await solver.solve({})
  near(first.lamp.current, -0.1)
  near(first.photo.light!, 1)
  near(first.photo.current, 0.05)
  near(first.diode.light!, 0.5)
  near(first.small.current, 0.0005 / 1.011)
  near(first.panel.light!, 0.75)
  near(first.large.current, 0.075 / 1.011)
  near(first.cap.charge!, 5 * (1 - Math.exp(-0.05)), 0.0001)
  const next = await solver.solve(
    { cap: first.cap.charge! },
    { photo: first.photo.light!, diode: first.diode.light!, panel: first.panel.light! },
  )
  near(next.cap.charge!, 5 * (1 - Math.exp(-0.1)), 0.0001)
  assert.deepEqual(photo.params, [100000])
  solver.configure([
    ...devices.slice(0, -2),
    d('lamp', 'RESISTOR', [50], [0, 60, 12, 60]),
    d('led', 'DIODE', [220, 1e6], [12, 0, 0, 0]),
  ])
  const dark = await solver.solve({})
  near(dark.photo.light!, 0)
  near(dark.photo.current, 0.00005)
  near(dark.diode.light!, 0)
  near(dark.panel.light!, 0.25)
  near(dark.cap.charge!, first.cap.charge!)
})

test('light input is bounded and corrections stop once illumination stabilizes', () => {
  const lamp = d('lamp', 'RESISTOR', [50])
  const build = (links: { id: string; weight: number }[]) =>
    compile([lamp, { ...d('p', 'RESISTOR', [100000]), optical: { kind: 'photo', base: 0, links } }])
  const link = { id: 'lamp', weight: 0.5 }
  for (const invalid of [[link, link], [{ id: 'missing', weight: 1 }], [{ id: 'lamp', weight: -1 }]])
    assert.throws(() => build(invalid))
  const plan = build([link])
  const lit = { lamp: { current: -0.001, voltage: -0.05 } }
  assert.equal(plan.illuminate(lit), true)
  assert.equal(plan.illuminate(lit), false)
  assert.equal(plan.illuminate({ lamp: { current: 1e-4, voltage: 0 } }), true)
  assert.equal(plan.illuminate({}), false)
})

test('a two-stage optical circuit uses only committed levels, including after a worker restart', async () => {
  const devices: Device[] = [
    battery,
    d('lamp', 'RESISTOR', [50]),
    {
      ...d('first', 'SOLAR', [0], [0, 24, 12, 24]),
      optical: { kind: 'photodiode', base: 0, links: [{ id: 'lamp', weight: 1 }] },
    },
    d('relay', 'RESISTOR', [50], [0, 24, 12, 24]),
    {
      ...d('second', 'RESISTOR', [100000]),
      optical: { kind: 'photo', base: 0, links: [{ id: 'relay', weight: 1 }] },
    },
  ]
  const solver = await createSolver()
  solver.configure(devices)
  const ignored = await solver.solve({})
  near(ignored.first.light!, Math.abs(ignored.lamp.voltage * ignored.lamp.current) / 0.5)
  near(ignored.second.light!, 0)
  const first = await solver.solve({})
  near(first.second.light!, 0)
  const committed = { first: first.first.light!, second: first.second.light! }
  const next = await solver.solve({}, committed)
  assert.ok(next.second.light! > 0)
  near(next.second.light!, Math.abs(first.relay.voltage * first.relay.current) / 0.5)
  near(next.second.current, next.second.voltage / (100 + 99900 * (1 - next.second.light!)))
  const restarted = await createSolver()
  restarted.configure(devices)
  const resumed = await restarted.solve({}, committed)
  near(resumed.second.light!, next.second.light!)
  near(resumed.second.current, next.second.current)
  await assert.rejects(restarted.solve({}, { first: 2 }), /stored light/)
})

test('a discharging lamp gradually dims a separate circuit without a board edit', async () => {
  const solver = await createSolver()
  const pins = [0, 24, 12, 24]
  solver.configure([
    battery,
    {
      ...d('sensor', 'RESISTOR', [100000]),
      optical: { kind: 'photo', base: 0, links: [{ id: 'lamp', weight: 1 }] },
    },
    d('lamp', 'RESISTOR', [50], pins),
    d('cap', 'CAPACITOR', [0.001, 1], pins),
  ])
  let cap = 0.005
  const lights: Record<string, number> = {}
  for (let tick = 1; tick <= 9; tick++) {
    const frame = await solver.solve({ cap }, lights)
    cap = frame.cap.charge!
    lights.sensor = frame.sensor.light!
    near(cap, 0.005 * Math.exp((-0.05 * tick) / 0.051), 1e-6)
    const light = Math.abs(frame.lamp.current * frame.lamp.voltage) / 0.5
    near(frame.sensor.light!, light)
    near(frame.sensor.current, 5 / (100.01 + 99900 * (1 - light)))
  }
})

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

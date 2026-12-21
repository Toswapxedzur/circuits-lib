import test from 'node:test'
import assert from 'node:assert/strict'
import { devices, invalidPlacementIndex, terminals } from '../src/board'
import { showcase } from '../src/showcase'
import { createSolver } from '../src/sim/spice'
import { exported, imported, world } from '../src/worlds'

test('Power lab round-trips with every raised terminal snapped to a stud below it', () => {
  const board = showcase()
  assert.equal(invalidPlacementIndex(board), -1)
  assert.deepEqual(imported(JSON.parse(exported(world(board)))).board, board)
  const studs = new Set<string>()
  for (const p of board.parts) {
    const pins = terminals(p)
    for (let i = 0; i < pins.length; i += 2) {
      const at = [pins[i], pins[i + 1]].join(',')
      if (p.y) assert.ok(studs.has(at + ',' + p.y), p.id)
      studs.add(at + ',' + (p.y + 5))
    }
  }
})

test('Power lab meters track independently switched solar, battery and generator loads', async () => {
  const solver = await createSolver()
  const board = showcase()
  const part = (model: string, col?: number, row?: number) =>
    board.parts.find(
      (p) => p.model === model && (col == null || p.x === 12 * col) && (row == null || p.z === 12 * row),
    )!
  async function measure() {
    solver.configure(devices(board))
    const readings = await solver.solve({})
    const read = (model: string) => readings[part(model).id]
    const amps = (model: string) => Math.abs(read(model).current)
    return { read, amps }
  }
  const { read, amps } = await measure()
  for (const load of ['motor', 'fan', 'led', 'led_green', 'lamp_6v', 'spotlight', 'rgb', 'laser'])
    assert.ok(amps(load) > 0.001, load)
  assert.ok(Math.abs(read('voltmeter').voltage - read('motor').voltage) < 1e-6)
  assert.ok(Math.abs(amps('ammeter') - amps('led') - amps('fan') - amps('lamp_6v')) < 1e-6)

  part('varres_clock', 4).control = 1
  part('switch', 8).control = 0
  const reduced = await measure()
  assert.ok(reduced.read('voltmeter').voltage < read('voltmeter').voltage / 2)
  assert.ok(reduced.amps('fan') < 1e-6)
  assert.ok(reduced.amps('lamp_6v') > 0.001)
  assert.ok(reduced.amps('ammeter') < amps('ammeter'))

  part('switch', 7, 1).control = 0
  part('generator').control = 0
  const stopped = await measure()
  for (const load of ['ammeter', 'lamp_6v', 'led', 'spotlight', 'rgb', 'laser'])
    assert.ok(stopped.amps(load) < 1e-6, load)
  assert.ok(stopped.amps('motor') > 0.001)
})

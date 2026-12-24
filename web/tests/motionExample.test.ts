import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { devices, invalidPlacementIndex } from '../src/board'
import { PhysicalWorld } from '../src/sim/physicalWorld'
import { createSolver } from '../src/sim/spice'
import { reconcile } from '../src/worldModel'
import { exported, imported, world } from '../src/worlds'
import { motionExample } from './motionExample'

test('the importable motor example drives two counter-rotating gears until switched off', async (t) => {
  const file = new URL('../public/examples/motion.circuitslib.json', import.meta.url)
  const example = JSON.parse(readFileSync(file, 'utf8'))
  assert.deepEqual(example, JSON.parse(exported(world(motionExample()))))
  const { board, running } = imported(example)
  assert.ok(running)
  assert.equal(invalidPlacementIndex(board), -1)
  const solver = await createSolver()
  const physics = new PhysicalWorld()
  t.after(() => physics.dispose())
  board.runtime = reconcile(board)
  async function tick() {
    solver.configure(devices(board))
    const readings = await solver.solve({})
    board.runtime = await physics.advance(board, board.runtime!, readings)
    return readings.motor.current
  }

  const start = await tick()
  for (let i = 0; i < 12; i++) await tick()
  const current = await tick()
  assert.ok(current > 0 && start > current)
  const { motor, adapter, shaft, drive, follower } = board.runtime.rotors
  assert.ok(motor.speed > 0 && Math.abs(drive.angle) > 1)
  assert.equal(adapter.speed, -motor.speed)
  assert.equal(shaft.speed, adapter.speed)
  assert.equal(drive.speed, shaft.speed)
  assert.equal(follower.speed, -drive.speed)

  board.parts.find((p) => p.id === 'switch')!.control = 0
  assert.ok(Math.abs(await tick()) < 1e-8)
  assert.ok(board.runtime.rotors.motor.speed < motor.speed)
})

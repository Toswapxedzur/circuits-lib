import { drive } from '../src/emitterPower'
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { sweep } from './motionFixture'
import { Live } from '../src/sim/live'
import { loadBullet } from '../src/render/physics'
import { PhysicalWorld } from '../src/sim/physicalWorld'
import { createSolver } from '../src/sim/spice'
import { reconcile, validateDynamics, validateRuntime } from '../src/worldModel'
import { paths } from '../src/lightPaths'
import { devices } from '../src/board'
import { insertModule } from '../src/modules'
import type { Board, Part } from '../src/types'

const bullet = loadBullet(
  readFileSync(new URL('../node_modules/ammojs3/dist/ammo.wasm.wasm', import.meta.url)),
)
const engine = await createSolver()
const live = new Live(engine, new PhysicalWorld(() => bullet))

test('the meter follows the same reflected beam on the same frame as the visible spot', async () => {
  const board = sweep()
  const laser = board.parts.find((p) => p.model === 'laser')!
  live.configure(board)
  for (let i = 0; i < 3; i++) {
    const { runtime, readings } = await live.solve({})
    const scene = { ...board, runtime }
    const trace = paths(scene).segments(laser)
    const link = devices(scene).find((d) => d.id === 'photodiode')!.optical!
    assert.equal(
      readings.photodiode.light,
      Math.min(1, (link.links[0]?.weight ?? 0) * drive(laser.model, readings.laser)),
    )
    assert.equal(readings.photodiode.voltage > 0, i === 0)
    assert.equal(trace.at(-1)!.point.x < 150, i === 0)
    assert.ok(runtime!.rotors.mirror.angle < 0)
    assert.equal(runtime!.reeds.reed, true)
  }
})
test('a latched current limit opens on the first tick, survives edits and clears on reset', async () => {
  const b = sweep()
  b.parts.find((p) => p.id === 'laser')!.tripCurrent = 0.01
  live.configure(b)
  const { readings, runtime } = await live.solve({})
  assert.equal(readings.laser, undefined)
  assert.equal(readings.photodiode.light, 0)
  assert.deepEqual(runtime?.tripped, { laser: true })
  assert.deepEqual(reconcile({ ...b, title: 'Edited' }, runtime, b).tripped, { laser: true })
  assert.equal(reconcile(b).tripped, undefined)
})
function part(model: string, x: number, z: number, extra: Partial<Part> = {}): Part {
  return { id: model, model, x, y: 0, z, turn: 0, ...extra }
}
test('paused falling bodies preserve the last measured coil current, including worker reconfiguration', async () => {
  const b: Board = {
    ...sweep(),
    parts: [
      part('resistor', 24, 24, { coil: 1000 }),
      part('reed', 24, 48),
      part('cover', 108, 84, { loose: true }),
    ],
  }
  live.configure(b, reconcile(b), { resistor: { voltage: 5, current: 0.05 } })
  const { runtime } = await live.physics()
  assert.equal(runtime.reeds.reed, true)
  assert.ok(runtime.bodies.cover.position[1] < 12)
  live.configure(b, runtime, {})
  assert.equal((await live.physics()).runtime.reeds.reed, false)
})
test('a maximum velocity launch leaves the plate and settles on the ground', async () => {
  const b: Board = {
    ...sweep(),
    cols: 12,
    rows: 8,
    parts: [part('cover', 132, 24, { loose: true, impulse: [120, 0, 0], area: 0 })],
  }
  live.configure(b)
  for (let i = 0; i < 600; i++) {
    const { runtime, moving } = await live.physics()
    if (!moving) {
      const [x, y] = runtime.bodies.cover.position
      assert.ok(x > 138)
      assert.ok(Math.abs(y + 3) < 0.01, 'cover base rests one unit above its model origin')
      return
    }
  }
  assert.fail('Motion never settled')
})
test('a moving holder cannot pull an ejected cell back to the launch point', () => {
  const b: Board = { ...sweep(), parts: [part('battery', 24, 6, { ejected: true })] }
  const runtime = reconcile(b)
  runtime.bodies.battery.position = [11, 12, 13]
  const next = reconcile({ ...b, parts: [{ ...b.parts[0], turn: 2, x: 96 }] }, runtime, b)
  assert.deepEqual(next.bodies.battery, runtime.bodies.battery)
})
test('mechanical link ids are remapped on insertion and invalid or cyclic states rejected', () => {
  const base = sweep()
  const blank = { ...base, parts: [] }
  const b = insertModule(blank, {
    kind: 'module',
    name: 'drive',
    id: 'fixture',
    mode: '3d',
    parts: base.parts,
  })
  const motor = b.parts.find((p) => p.model === 'slowmotor')!
  const mirror = b.parts.find((p) => p.model === 'mirror')!
  assert.notEqual(motor.id, 'slowmotor')
  assert.equal(mirror.driver, motor.id)
  validateDynamics(b)
  motor.driver = mirror.id
  assert.throws(() => validateDynamics(b))
  assert.throws(() => validateRuntime(base, { ...reconcile(base), tripped: { slowmotor: true } }))
})

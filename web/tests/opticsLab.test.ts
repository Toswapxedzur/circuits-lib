import test from 'node:test'
import assert from 'node:assert/strict'
import { Matrix4, Vector3 } from 'three'
import { devices, invalidPlacementIndex, snap, terminals } from '../src/board'
import { paths, sourcePose } from '../src/lightPaths'
import { opticsLab } from '../src/opticsLab'
import { createSolver } from '../src/sim/spice'
import type { Part } from '../src/types'
import { exported, imported, world } from '../src/worlds'

test('Optics lab round-trips and can be built by snapping each part in order', () => {
  const board = opticsLab()
  assert.deepEqual(imported(JSON.parse(exported(world(board)))).board, board)
  for (const [i, part] of board.parts.entries()) {
    const [x, z] = terminals(part)
    const placed = snap({ ...board, parts: board.parts.slice(0, i) }, part.model, x, z, part.turn, 0)
    assert.ok(placed.valid, part.id)
    assert.equal(placed.part.y, part.y, part.id)
  }
})

test('The laser targets the sensing surface and the spotlight lands on the board before the speaker', () => {
  const board = opticsLab()
  const part = (model: string) => board.parts.find((p) => p.model === model)!
  const photo = part('photo')
  const beam = paths(board).beam(part('laser'))!
  assert.equal(beam.part, photo)
  assert.ok(beam.point.distanceTo(new Vector3(photo.x, photo.y + 8, photo.z)) < 1e-6)

  const pose = sourcePose(part('spotlight'), new Matrix4())
  const at = new Vector3().setFromMatrixPosition(pose)
  const axis = new Vector3().setFromMatrixColumn(pose, 2)
  assert.ok(axis.y < 0)
  at.addScaledVector(axis, -at.y / axis.y)
  assert.ok(at.x > 0 && at.x < (board.cols - 1) * 12)
  assert.ok(at.z > part('spotlight').z && at.z < part('speaker').z)
})

test('Moving the speaker across the laser darkens the receiver while both emitters stay on', async () => {
  const board = opticsLab()
  const part = (model: string) => board.parts.find((p) => p.model === model)!
  const laser = part('laser')
  const sensor = part('photo')
  const speaker = part('speaker')
  const [laserSwitch, spotSwitch] = board.parts.filter((p) => p.model === 'switch')
  const solver = await createSolver()
  async function measure(change?: Part) {
    const parts = board.parts.map((p) => (change && p.id === change.id ? change : p))
    const scene = { ...board, parts }
    assert.equal(invalidPlacementIndex(scene), -1)
    const input = devices(scene)
    const links = input.find((d) => d.id === sensor.id)!.optical?.links ?? []
    solver.configure(input)
    const readings = await solver.solve({})
    const amps = (model: string) => Math.abs(readings[part(model).id].current)
    assert.ok(Math.abs(amps('ammeter') - amps('led_green')) < 1e-6)
    return { linked: links.some((link) => link.id === laser.id && link.weight > 0), amps }
  }
  assert.equal(sensor.control, 0)
  const lit = await measure()
  assert.ok(lit.linked)
  assert.ok(lit.amps('led_green') > 0.001)

  const blocked = await measure({ ...speaker, x: laser.x, z: (laser.z + sensor.z) / 2 })
  assert.ok(!blocked.linked)
  assert.ok(blocked.amps('laser') > 0.001)
  assert.ok(blocked.amps('spotlight') > 0.001)
  assert.ok(blocked.amps('led_green') < 1e-4)

  const laserOnly = await measure({ ...spotSwitch, control: 0 })
  assert.ok(laserOnly.amps('spotlight') < 1e-6)
  assert.ok(laserOnly.amps('led_green') > 0.001)

  const spotOnly = await measure({ ...laserSwitch, control: 0 })
  assert.ok(spotOnly.amps('spotlight') > 0.001)
  assert.ok(spotOnly.amps('laser') < 1e-6)
  assert.ok(spotOnly.amps('led_green') < 1e-4)
})

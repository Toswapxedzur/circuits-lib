import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import test from 'node:test'
import { colliders, massProp } from '../src/geometry/colliders'
import { BoardPhysics, loadBullet } from '../src/render/physics'
import type { Board, Part, V3 } from '../src/types'

const binary = readFileSync(createRequire(import.meta.url).resolve('ammojs3/dist/ammo.wasm.wasm'))
const bullet = await loadBullet(binary)
const tick = 1 / 60
const at = { x: 48, y: 12, z: 48, turn: 0 }
const board = (...parts: Part[]): Board => ({ mode: '3d', cols: 13, rows: 9, title: '', gravity: 0, parts })
function reading(device: Record<string, number>): Board['runtime'] {
  return { bodies: {}, reeds: {}, rotors: {}, instruments: { device } }
}

// The wire starts just outside a moving head. With zero gravity, only contact
// can displace it. Keep the parts array identical across instrument updates.
function touches(part: Part, [x, y, z]: V3, before: Board['runtime'], after: Board['runtime']) {
  const scene = new BoardPhysics(bullet)
  try {
    const probe: Part = { id: 'probe', model: 'wire_1', loose: true, turn: 0, x: at.x + x, y, z: at.z + z }
    const b = board(part, probe)
    const start = scene.advance({ ...b, runtime: before }, tick).probe
    assert.ok(start.position.every((v, i) => Math.abs(v - [probe.x, at.y + y, probe.z][i]) < 0.001))
    const end = scene.advance({ ...b, runtime: after }, 3 * tick).probe
    return end.position.some((v, i) => Math.abs(v - start.position[i]) > 0.001)
  } finally {
    scene.dispose()
  }
}

for (const loose of [false, true]) {
  const base = { ...at, id: 'device', loose, y: loose ? 0 : at.y }
  const mode = loose ? 'detached' : 'mounted'
  test(mode + ' solenoid re-extends on loss of power and the barrier rises into contact', () => {
    const active = reading({ pose: 1 })
    assert.ok(touches({ ...base, model: 'solenoid' }, [0, 19, 0], active, undefined))
    assert.ok(touches({ ...base, model: 'gate' }, [-5, 31, 2], undefined, active))
  })

  test(mode + ' servo rotates the arm a quarter turn around its offset shaft', () => {
    const rotors = { device: { angle: Math.PI / 2, speed: 0, torque: 0 } }
    const turned = { bodies: {}, reeds: {}, rotors }
    assert.ok(touches({ ...base, model: 'servo_b' }, [3, 18, -11], undefined, turned))
  })

  test(mode + ' pane turns on both axes while its empty frame leaves the opening clear', () => {
    const panel = { ...base, model: 'panel_dual_24' }
    const target: V3 = [-9, 22, 8]
    const aimed = reading({ pan: 90, tilt: 60 })
    assert.ok(touches(panel, target, undefined, aimed))
    assert.ok(!touches({ ...panel, empty: true }, target, undefined, aimed))
  })
}

test('removing a tube insert removes its contacts and inertia without relaunching a loose stand', () => {
  const scene = new BoardPhysics(bullet)
  try {
    const tube: Part = { ...at, id: 'device', model: 'tube_24' }
    assert.ok(massProp(tube.model, true).mass < massProp(tube.model).mass)
    assert.ok(massProp(tube.model, true).inertia[0] < massProp(tube.model).inertia[0])
    assert.ok(!colliders(tube.model, true).some((c) => c.binding?.channel === 'standInsert'))
    scene.advance(board(tube), tick)
    assert.equal(scene.bodyCount, 5)
    scene.advance(board({ ...tube, empty: true }), tick)
    assert.equal(scene.bodyCount, 4)
    const released: Part = { ...tube, loose: true, impulse: [6, 2, 1] }
    const state = scene.advance(board(released), 4 * tick).device
    for (const empty of [true, false, true]) {
      assert.deepEqual(scene.advance(board({ ...released, empty }), 0).device, state)
      assert.equal(scene.bodyCount, 3)
    }
  } finally {
    scene.dispose()
  }
})

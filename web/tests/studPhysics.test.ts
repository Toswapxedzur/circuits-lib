import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import test from 'node:test'
import { Vector3 } from 'three'
import type { Board, Part } from '../src/types'
import { BoardPhysics, loadBullet } from '../src/render/physics'
import { foreignStud, onStud, worldNodes } from '../src/cables'
import { defaultPanel } from '../src/panels'
import { faceMatrix } from '../src/panelPose'
import { panelMass } from '../src/panelPayload'
import { PhysicalWorld } from '../src/sim/physicalWorld'
import { poseOf, reconcile } from '../src/worldModel'

const binary = readFileSync(createRequire(import.meta.url).resolve('ammojs3/dist/ammo.wasm.wasm'))
const bullet = await loadBullet(binary)
const plate: Part = { id: 'a', model: 'baseboard', x: 0, y: 0, z: 0, turn: 0, panel: defaultPanel }
const mobile: Part = { ...plate, id: 'b', x: 60, loose: true, panel: { ...defaultPanel, fixed: false } }
const wire: Part = {
  id: 'link',
  boardId: 'a',
  model: 'wire_3',
  x: 48,
  y: 0,
  z: 12,
  turn: 0,
  studs: [
    { pin: 0, x: 36, y: 0, z: 12, boardId: 'a' },
    { pin: 1, x: 60, y: 0, z: 12, boardId: 'b' },
  ],
}
const scene = (...parts: Part[]): Board => ({
  mode: '3d',
  title: 'Pin joints',
  cols: 9,
  rows: 8,
  parts,
  noBase: true,
})

function error(b: Board, p: Part) {
  const root = poseOf(b, p)
  const normal = new Vector3(0, 1, 0).transformDirection(root)
  return Math.max(
    ...p.studs!.map((s) => {
      const socket = new Vector3(s.pin ? 12 : -12, 0, 0).applyMatrix4(root)
      const target = new Vector3(s.x, s.y, s.z)
      const axis = new Vector3(0, 1, 0)
      if (s.boardId) {
        const panel = b.parts.find((q) => q.id === s.boardId)!
        const face = faceMatrix(b, panel, s.under)
        target.applyMatrix4(face)
        axis.transformDirection(face)
      }
      return Math.max(socket.distanceTo(target), normal.distanceTo(axis))
    }),
  )
}

test('one stud locks pivot and tilt while leaving yaw free on the original base', () => {
  const p = { ...wire, boardId: undefined, studs: [{ ...wire.studs![0], boardId: undefined }] }
  const board = { ...scene(p), noBase: undefined }
  const physics = new BoardPhysics(bullet)
  try {
    let runtime = reconcile(board)
    let worst = 0
    for (let i = 0; i < 60; i++) {
      runtime = {
        ...runtime,
        bodies: physics.advance({ ...board, runtime }, 1 / 60, {
          link: { force: [0, 0, 0], torque: [80, 900, 80] },
        }),
      }
      worst = Math.max(worst, error({ ...board, runtime }, p))
    }
    assert.ok(worst < 0.00001, 'pivot drift ' + worst)
    assert.ok(Math.abs(runtime.bodies.link.position[2] - 12) > 1)
    physics.update({ ...board, parts: [] }, 0)
    assert.equal(physics.bodyCount, 2)
  } finally {
    physics.dispose()
  }
})

test('a dragged movable board hinges across a gap from a fixed board and detaches on deletion', async () => {
  const held = {
    ...mobile,
    grab: {
      local: [18, 0, 12] as [number, number, number],
      target: [72, 0, 31] as [number, number, number],
      turn: 0,
    },
  }
  const board = scene(plate, wire, held)
  const sim = new PhysicalWorld(async () => bullet)
  try {
    let runtime = reconcile(board)
    let worst = 0
    for (let i = 0; i < 45; i++) {
      runtime = await sim.advance(board, runtime, {})
      worst = Math.max(worst, error({ ...board, runtime }, wire))
    }
    assert.ok(worst < 0.00001, 'pivot drift ' + worst)
    assert.ok(Math.abs(runtime.bodies.b.position[2]) > 8)
    assert.deepEqual([plate.x, plate.y, plate.z], [0, 0, 0])
    const free = scene(plate, { ...mobile, grab: { ...held.grab, target: [100, 35, 20] } })
    runtime = reconcile(free, runtime, board)
    for (let i = 0; i < 30; i++) runtime = await sim.advance(free, runtime, {})
    assert.ok(!runtime.bodies.link)
    assert.ok(runtime.bodies.b.position[1] > 20)
  } finally {
    sim.dispose()
  }
})

test('a suspended linkage of two movable boards transmits forces independently of the primary panel', async () => {
  const left = { ...mobile, id: 'a', x: 0, y: 24, impulse: [-8, 0, 0] as [number, number, number] }
  const right = { ...mobile, y: 24, impulse: [6, 0, 0] as [number, number, number] }
  const board = { ...scene(left, wire, right), gravity: 0 }
  assert.equal(panelMass(board, left).mass, panelMass(scene(left), left).mass)
  const sim = new PhysicalWorld(async () => bullet)
  try {
    let runtime = reconcile(board)
    let worst = 0
    for (let i = 0; i < 30; i++) {
      runtime = await sim.advance(board, runtime, {})
      worst = Math.max(worst, error({ ...board, runtime }, wire))
    }
    assert.ok(worst < 0.00001, 'pivot drift ' + worst)
    assert.ok(Math.abs(runtime.bodies.b.velocity[0] - runtime.bodies.a.velocity[0]) < 0.5)
  } finally {
    sim.dispose()
  }
})

test('a restored fixed to fixed connection keeps both real sockets even under torque', async () => {
  const board = scene(plate, wire, { ...plate, id: 'b', x: 60 })
  const physics = new BoardPhysics(bullet)
  try {
    let runtime = reconcile(board)
    for (let i = 0; i < 40; i++) {
      runtime = {
        ...runtime,
        bodies: physics.advance({ ...board, runtime }, 1 / 60, {
          link: { force: [80, 90, -60], torque: [40, 90, -80] },
        }),
      }
      assert.ok(error({ ...board, runtime }, wire) < 0.00001)
      if (i === 20) runtime = JSON.parse(JSON.stringify(runtime))
    }
  } finally {
    physics.dispose()
  }
})

test('a hinge on an inverted face follows a tilted movable panel with a nonzero yaw', async () => {
  const bottom = { ...mobile, id: 'a', x: 0, y: 28, panel: { ...mobile.panel!, faces: 2 as const }, yaw: 0.3 }
  const part = { ...wire, under: true as const, studs: [{ ...wire.studs![0], under: true as const }] }
  const board = { ...scene(part, bottom), gravity: 0 }
  const physics = new BoardPhysics(bullet)
  try {
    let runtime = reconcile(board)
    let worst = 0
    for (let i = 0; i < 75; i++) {
      runtime = {
        ...runtime,
        bodies: physics.advance({ ...board, runtime }, 1 / 60, {
          a: { force: [0, 0, 0], torque: [220, 20, 10] },
        }),
      }
      worst = Math.max(worst, error({ ...board, runtime }, part))
    }
    assert.ok(worst < 0.00001, 'inverted post drift ' + worst)
    assert.ok(Math.abs(runtime.bodies.a.rotation[0]) > 0.05)
  } finally {
    physics.dispose()
  }
})

test('two panels on a flexible cable separate to full length without a stale rigid cable collider', async () => {
  const left = { ...mobile, id: 'a', x: 0, y: 24, impulse: [-8, 0, 0] as [number, number, number] }
  const right = { ...mobile, x: 48, y: 24, impulse: [6, 0, 0] as [number, number, number] }
  const lead: Part = { id: 'lead', model: 'wire', x: 24, y: 0, z: 12, turn: 0, boardId: 'a' }
  const board = { ...scene(left, right, lead), gravity: 0 }
  lead.lead = { ends: [onStud(lead, 12, 12), foreignStud(board, lead, { boardId: 'b', x: 48, z: 12 })] }
  assert.equal(panelMass(board, left).mass, panelMass(scene(left), left).mass)
  const sim = new PhysicalWorld(async () => bullet)
  try {
    let runtime = reconcile(board)
    for (let i = 0; i < 40; i++) runtime = await sim.advance(board, runtime, {})
    const [a, b] = worldNodes({ ...board, runtime }, lead)
    assert.ok(Math.abs(a.distanceTo(b) - 46) < 0.001)
  } finally {
    sim.dispose()
  }
})

test('two links form a four-bar mechanism and hold the far panel parallel', async () => {
  const held = {
    ...mobile,
    grab: {
      local: [18, 0, 12] as [number, number, number],
      target: [72, 0, 34] as [number, number, number],
      turn: 1,
    },
  }
  const links = [0, 24].map((z) => ({
    ...wire,
    id: 'link' + z,
    z,
    studs: wire.studs!.map((s) => ({ ...s, z })),
  }))
  const board = scene(plate, held, ...links)
  const sim = new PhysicalWorld(async () => bullet)
  try {
    let runtime = reconcile(board)
    let worst = 0
    for (let i = 0; i < 20; i++) {
      runtime = await sim.advance(board, runtime, {})
      for (const p of links) worst = Math.max(worst, error({ ...board, runtime }, p))
    }
    assert.ok(worst < 0.0001, 'closed linkage drift ' + worst)
    assert.ok(Math.abs(runtime.bodies.b.position[2]) > 10)
    assert.ok(Math.abs(runtime.bodies.b.rotation[1]) < 0.0001)
  } finally {
    sim.dispose()
  }
})

test('the solved second wire stays seated alongside the first while the simulated assembly moves', async () => {
  const { connectTerminal } = await import('../src/terminalEdit')
  const { drop } = await import('../src/construction')
  const a = 0.08
  const right = {
    ...mobile,
    yaw: a,
    panelOffset: [-12 * Math.sin(a), 12 * (1 - Math.cos(a))] as [number, number],
  }
  const extra = { ...wire, id: 'second', z: 24, studs: [{ ...wire.studs![0], z: 24 }] }
  const before = scene(plate, wire, right, extra)
  const fit = connectTerminal(before, extra, 1, { ...wire.studs![1], z: 24 })
  assert.ok(fit.valid && fit.adjusted)
  const b = drop(before, fit.group!)
  const physics = new BoardPhysics(bullet)
  try {
    let runtime = reconcile(b, reconcile(before), before)
    let worst = 0
    for (let i = 0; i < 90; i++) {
      runtime = {
        ...runtime,
        bodies: physics.advance({ ...b, runtime }, 1 / 60, { b: { force: [0, 0, 5], torque: [0, 1, 0] } }),
      }
      for (const p of b.parts) if (p.studs) worst = Math.max(worst, error({ ...b, runtime }, p))
    }
    assert.ok(worst < 0.001, 'worst gap ' + worst)
  } finally {
    physics.dispose()
  }
})

test('an upper socket pivots freely over a component post under torque', () => {
  const lower: Part = { id: 'post', model: 'wire_1', x: 36, y: 0, z: 36, turn: 0 }
  const upper: Part = { ...wire, boardId: undefined, y: 5, z: 36, studs: [{ pin: 0, x: 36, y: 5, z: 36 }] }
  const board = { ...scene(lower, upper), noBase: undefined }
  const sim = new BoardPhysics(bullet)
  try {
    let runtime = reconcile(board)
    let worst = 0
    for (let i = 0; i < 90; i++) {
      runtime = {
        ...runtime,
        bodies: sim.advance({ ...board, runtime }, 1 / 60, {
          link: { force: [0, 0, 0], torque: [0, 900, 0] },
        }),
      }
      worst = Math.max(worst, error({ ...board, runtime }, upper))
    }
    assert.ok(worst < 1e-5, 'gap ' + worst)
    assert.ok(Math.abs(runtime.bodies.link.position[2] - 36) > 1, JSON.stringify(runtime.bodies.link))
  } finally {
    sim.dispose()
  }
})

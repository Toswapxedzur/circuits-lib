import assert from 'node:assert/strict'
import test from 'node:test'
import { clientDevices, contacts, devices } from '../src/board'
import { topPinKey } from '../src/contactPlane'
import { connected, insertModule, moduleParts } from '../src/modules'
import { network } from '../src/net'
import { potentials, terminalAt, terminalInfo } from '../src/probes'
import { createSolver } from '../src/sim/spice'
import type { Part } from '../src/types'

import { twoPanels } from './studFixture'

test('a circuit between a fixed and a movable board uses each seat, including for probes and wire middles', async () => {
  const b = twoPanels()
  const [, , pack, load, left] = b.parts
  const plan = devices(b)
  assert.deepEqual(plan[4].nodes, ['a:top|0,0', 'a:top|0,12', '@left:2', 'b:top|0,36', 'b:top|0,48'])
  assert.ok(clientDevices(b).every((d) => !d.nodes))
  const solver = await createSolver()
  solver.configure(plan)
  const measured = await solver.solve({})
  assert.ok(Math.abs(measured.load.current - 5 / 100.01) < 1e-7)
  assert.match(terminalInfo(left, 4, b, potentials(b, measured)), /5.000 V · 1 connected/)
  assert.deepEqual(connected(b, new Set([pack.id])), new Set(['pack', 'load', 'left', 'right']))
  assert.match(network(plan, true)(load.id), /pack/)
  assert.match(network(plan, true)(left.id, 4, contacts(left, true)), /load/)

  // The vacant socket is still exactly over the other terminal. It must stay isolated.
  left.studs!.pop()
  solver.configure(devices(b))
  assert.ok(Math.abs((await solver.solve({})).load.current) < 1e-7)
  assert.equal(topPinKey(left, 4, b), '@left:4')
  assert.doesNotMatch(network(devices(b), true)(load.id), /pack/)
})

test('the two legs of a potentiometer share only the wiper across boards', async () => {
  const solver = await createSolver()
  solver.configure([
    { id: 'pack', kind: 'BATTERY', xz: [0, 0, 12, 0], nodes: ['a', 'b'], params: [5, 0.01] },
    { id: 'pot', kind: 'RESISTOR', xz: [0, 0, 24, 0, 12, 12], nodes: ['a', 'b', 'wiper'], params: [101] },
  ])
  const readings = await solver.solve({})
  assert.ok(Math.abs(readings.pot.voltage - (5 * 101) / 1010.01) < 1e-7)
})

test('an angled wire preserves exact node identities while the pivot moves', () => {
  const b = twoPanels()
  const wire: Part = {
    ...b.parts[4],
    model: 'wire_6',
    x: 18,
    z: 24,
    turn: 0,
    yaw: -Math.atan2(4, 3),
    studs: [
      { boardId: 'a', pin: 0, x: 0, y: 5, z: 0 },
      { boardId: 'b', pin: 1, x: 36, y: 5, z: 48 },
    ],
  }
  b.parts = [...b.parts.slice(0, 2), wire]
  const plan = devices(b)
  assert.equal(plan[2].nodes?.[5], 'b:top|36,48')
  assert.equal(plan[2].nodes?.[1], '@left:1')
  assert.equal(terminalAt(wire, { x: 36, y: 9, z: 48 }, b), 5)
  b.runtime = {
    reeds: {},
    rotors: {},
    bodies: {
      left: { position: [100, 25, 10], rotation: [0, 0, 0, 1], velocity: [0, 0, 0], angular: [0, 0, 0] },
    },
  }
  assert.equal(terminalAt(wire, { x: 130, y: 29, z: 10 }, b), 5)
  assert.deepEqual(devices(b)[2].nodes, plan[2].nodes)
})

test('branch expansion maps original relay terminals instead of branch offsets', () => {
  const b = twoPanels()
  b.parts[1].z = 24
  const relay: Part = { id: 'relay', model: 'relay', x: 12, y: 0, z: 18, turn: 0, boardId: 'b' }
  const xz = contacts(relay, false)
  relay.studs = Array.from({ length: xz.length / 2 }, (_, pin) => ({
    boardId: pin < 3 ? 'b' : 'a',
    pin,
    x: xz[2 * pin],
    y: 0,
    z: xz[2 * pin + 1],
  }))
  b.parts = [...b.parts.slice(0, 2), relay]
  const plan = devices(b).slice(2)
  assert.ok(plan.length > 1)
  for (const d of plan) {
    for (let i = 0; i < d.xz.length; i += 2) {
      const x = d.xz[i],
        z = d.xz[i + 1]
      assert.equal(d.nodes?.[i / 2], (z === 24 ? 'b' : 'a') + ':top|' + x + ',' + z)
    }
  }
})

test('copied modules reconnect to their own panels and move the joint locations', () => {
  const b = twoPanels()
  const parts = moduleParts(b, new Set(b.parts.map((p) => p.id)))
  const next = insertModule(b, { id: 'copy', name: 'copy', mode: '3d', kind: 'module', parts })
  const [a, b2, pack, load, left, right] = next.parts.slice(6)
  assert.notEqual(a.id, 'a')
  assert.deepEqual(
    left.studs!.map((s) => s.boardId),
    [a.id, b2.id],
  )
  assert.equal(left.studs![1].x, b2.x)
  assert.deepEqual(connected(next, new Set([load.id])), new Set([load.id, pack.id, left.id, right.id]))
})

test('an explicit cable reaches an unseated contact without shorting the post underneath', async () => {
  const b = twoPanels(),
    left = b.parts[4]
  left.studs!.pop()
  const cable: Part = {
    id: 'jumper',
    model: 'wire',
    x: 12,
    y: 0,
    z: 48,
    turn: 0,
    boardId: 'b',
    lead: {
      ends: [
        { at: [-12, 2, 0], target: left.id, pin: 4 },
        { at: [0, 2, 0], stud: true },
      ],
    },
  }
  b.parts.push(cable)
  const solver = await createSolver()
  const plan = devices(b)
  assert.deepEqual(plan.at(-1)!.nodes, ['@left:4', 'b:top|12,48'])
  solver.configure(plan)
  assert.ok(Math.abs((await solver.solve({})).load.current) < 1e-7)
  cable.lead!.ends[1] = { at: [-12, 2, 0], stud: true }
  solver.configure(devices(b))
  assert.ok(Math.abs((await solver.solve({})).load.current - 5 / 100.01) < 1e-7)
})

test('module insertion translates foreign cable clips and preserves independent electrical contact keys', () => {
  const b = twoPanels()
  b.parts = b.parts.slice(0, 2)
  b.parts.push({
    id: 'lead',
    model: 'wire',
    x: 12,
    y: 0,
    z: 12,
    turn: 0,
    boardId: 'a',
    lead: {
      ends: [
        { at: [-12, 2, 0], stud: true },
        { at: [12, 2, 24], stud: true, face: { boardId: 'b', x: 24, z: 36 } },
      ],
    },
  })
  const parts = moduleParts(b, new Set(['a', 'b', 'lead']))
  const next = insertModule(b, { id: 'copy', name: 'copy', mode: '3d', kind: 'module', parts })
  const [a, other, lead] = next.parts.slice(3)
  assert.deepEqual(lead.lead?.ends[1].face, { boardId: other.id, x: other.x + 24, z: other.z })
  assert.deepEqual(devices(next).at(-1)?.nodes, [
    a.id + ':top|' + a.x + ',' + (a.z + 12),
    other.id + ':top|' + (other.x + 24) + ',' + other.z,
  ])
})

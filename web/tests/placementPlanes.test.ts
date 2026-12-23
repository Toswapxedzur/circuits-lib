import assert from 'node:assert/strict'
import test from 'node:test'
import { devices, clientDevices } from '../src/board'
import { Vector3 } from 'three'
import {
  cableLayoutKey,
  cablePieces,
  fitsStuds,
  mountedCablePieces,
  seatClips,
  validLeads,
} from '../src/cables'
import { moduleParts, insertModule, neighbors, connected } from '../src/modules'
import { network } from '../src/net'
import { potentials, terminalAt, terminalInfo } from '../src/probes'
import { createSolver } from '../src/sim/spice'
import type { Board, Part } from '../src/types'
import { placementPlanesFixture } from './placementPlanesFixture'

test('coincident terminals stay isolated across faces in simulation, hover and probing', async () => {
  const board = placementPlanesFixture()
  const [plate, , , , load, back] = board.parts
  assert.ok(board.parts.every((p) => fitsStuds(board, p)))
  const plan = devices(board)
  assert.ok(clientDevices(board).every((d) => !('plane' in d)))
  assert.equal(plan[0].kind, 'NONE')
  assert.deepEqual(plan[0].xz, [])
  assert.deepEqual(plan[4].xz, plan[5].xz)
  assert.notEqual(plan[4].plane, plan[5].plane)
  assert.equal(network(plan, true)(back.id), back.id)
  assert.match(network(plan, true)(load.id), /pack/)
  const solver = await createSolver()
  solver.configure(plan)
  const readings = await solver.solve({})
  assert.ok(Math.abs(readings.load.current - 5 / 100.01) < 1e-7)
  assert.ok(Math.abs(readings.back.current) < 1e-7)
  const values = potentials(board, readings)
  assert.match(terminalInfo(load, 0, board, values), /5.000 V · 1 connected/)
  assert.match(terminalInfo(back, 0, board, values), /0.000 V · 0 connected/)
  assert.equal(terminalAt(back, { x: 0, y: plate.y - 6, z: 24 }, board), 0)
  assert.equal(terminalAt(load, { x: 0, y: plate.y - 6, z: 24 }, board), -1)
})

test('clip placement ignores coincident posts on another face and rejects stale references', () => {
  const board = placementPlanesFixture()
  const wire: Part = {
    id: 'w',
    model: 'wire',
    boardId: 'plate',
    under: true,
    x: 12,
    y: 0,
    z: 24,
    turn: 0,
    lead: { ends: [{ at: [-12, 2, 0] }, { at: [12, 2, 0] }] },
  }
  const seated = seatClips(board, wire)
  assert.deepEqual(
    seated.lead!.ends.map((e) => e.target),
    ['back', 'back'],
  )
  assert.equal(validLeads(board, [seated]), -1)
  seated.lead!.ends[1].target = 'load'
  assert.equal(validLeads(board, [seated]), 0)
  const other = { ...seated, boardId: 'other' }
  assert.equal(validLeads(board, [other]), 0)
  assert.ok(seatClips(board, other).lead!.ends.every((e) => e.stud))
})

test('settled links follow the live board and share the cutout mask without opposite-face obstacles', () => {
  const board = placementPlanesFixture()
  const [plate] = board.parts
  const wire: Part = {
    id: 'w',
    model: 'wire',
    boardId: 'plate',
    under: true,
    x: 12,
    y: 0,
    z: 24,
    turn: 0,
    lead: {
      ends: [
        { at: [-12, 2, 0], stud: true },
        { at: [12, 2, 0], stud: true },
      ],
    },
  }
  board.parts = [plate, wire]
  const local = cablePieces(board, wire)
  const moved: Board = {
    ...board,
    runtime: {
      bodies: {
        plate: {
          position: [80, 160, 40],
          rotation: [0, 0, Math.SQRT1_2, Math.SQRT1_2],
          angular: [0, 0, 0],
          velocity: [0, 0, 0],
        },
      },
      rotors: {},
      reeds: {},
    },
  }
  const world = mountedCablePieces(moved, wire)
  assert.equal(local, cablePieces(moved, wire))
  const at = (piece: (typeof local)[number]) => new Vector3().setFromMatrixPosition(piece.pose)
  for (const [i, piece] of local.entries()) {
    const { x, y, z } = at(piece)
    assert.ok(at(world[i]).distanceTo(new Vector3(82 + y, 160 + x, 88 - z)) < 1e-6)
  }
  const key = cableLayoutKey(board, wire)
  const load: Part = { id: 'lamp', model: 'lamp', boardId: 'plate', x: 12, y: 0, z: 24, turn: 0 }
  assert.equal(cableLayoutKey({ ...board, parts: [...board.parts, load] }, wire), key)
  assert.notEqual(cableLayoutKey({ ...board, parts: [...board.parts, { ...load, under: true }] }, wire), key)
  const cut = { ...plate, panel: { ...plate.panel!, holes: [10] } }
  const sliced = { ...board, parts: [cut, wire] }
  assert.notEqual(cableLayoutKey(sliced, wire), key)
  assert.equal(fitsStuds(sliced, wire), false)
})

test('a saved panel is the placement anchor and its copied children retain isolated faces', () => {
  const board = placementPlanesFixture()
  const plate = board.parts.shift()!
  board.parts.push(plate)
  const saved = moduleParts(board, new Set(board.parts.map((p) => p.id)))
  assert.equal(saved[0].id, plate.id)
  const next = insertModule(board, { kind: 'module', mode: '3d', id: 'sample', name: 'Copy', parts: saved })
  const [host, ...children] = next.parts.slice(board.parts.length)
  assert.notEqual(host.id, plate.id)
  assert.ok(children.every((p) => p.boardId === host.id))
  const back = children.find((p) => p.under)!
  assert.deepEqual(neighbors(next, back), [])
  assert.deepEqual(connected(next, new Set([back.id])), new Set([back.id]))
  assert.equal(board.parts.at(-1), plate)
})

test('a component saved without its board becomes a reusable part even at negative positions', () => {
  const board = placementPlanesFixture()
  const source = board.parts.at(-1)!
  board.parts = board.parts.map((p) => ({ ...p, x: p.x - 144, z: p.z - 144 }))
  const selected = board.parts.at(-1)!
  const [part] = moduleParts(board, new Set([source.id]))
  assert.equal(part.boardId, undefined)
  assert.equal(part.under, undefined)
  assert.equal(part.x, 12)
  assert.equal(part.z, 0)
  assert.equal(selected.boardId, 'plate')
  assert.equal(selected.under, true)
  assert.equal(selected.x, -132)
})

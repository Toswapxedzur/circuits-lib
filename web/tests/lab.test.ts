import assert from 'node:assert/strict'
import test from 'node:test'
import { terminals } from '../src/board'
import { loss, overlay } from '../src/lab/layers'
import { Recorder, rewindTarget, measurementsCSV, experimentJSON, measure } from '../src/lab/recorder'
import type { Part, Board } from '../src/types'
import { world } from '../src/worlds'

const part: Part = { id: 'r', model: 'resistor', x: 12, y: 0, z: 12, turn: 0 }
const board: Board = { mode: '3d', title: 'Measurements', rows: 10, cols: 10, parts: [part] }
const reading = { voltage: 1.5, current: 0.015 }
const initial = { ...world(board), room: 'never-export-room', running: false, connection: 'connected' }

function state(tick: number) {
  return { ...initial, tick, frame: { tick, ms: 1, readings: { r: reading } } }
}

test('history follows committed ticks, ignores empty edits, and keeps the stopped recording intact', () => {
  const lab = new Recorder()
  lab.capture(state(1))
  lab.start()
  lab.capture({ ...state(1), frame: { tick: 1, ms: 0, readings: {} } })
  lab.capture(state(2))
  lab.stop()
  for (let i = 3; i <= 605; ++i) lab.capture(state(i))
  assert.equal(lab.live.length, 600)
  assert.equal(lab.live[0].tick, 6)
  assert.deepEqual(
    lab.tape.map((m) => [m.tick, m.readings.r.voltage]),
    [
      [1, 1.5],
      [2, 1.5],
    ],
  )
  lab.capture(state(0))
  assert.deepEqual(
    lab.live.map((s) => s.tick),
    [0],
  )
  assert.equal(lab.tape.length, 2)
})

test('safety guards exclude running, disconnected, pending, server, unrelated and read-only worlds', () => {
  const lab = new Recorder()
  const pressed = { ...part, id: 'press', model: 'press', control: 1 }
  const capture = { ...state(3), charges: { c: 1 }, lights: { q: 0.4 } }
  lab.capture(capture)
  lab.capture({ ...state(4), board: { ...board, parts: [pressed] }, lights: { q: 0.4 } })
  const current = { ...state(8), saved: 99 }
  const [first, second] = lab.live
  const restore = rewindTarget(current, first, false, true)!
  assert.equal(restore.tick, 3)
  assert.equal(restore.running, false)
  assert.equal(restore.saved, 99)
  assert.equal(restore.room, undefined)
  assert.deepEqual(restore.lights, { q: 0.4 })
  assert.deepEqual(restore.charges, { c: 1 })
  const released = rewindTarget(current, second, false, true)!
  assert.equal(released.board.parts[0].control, 0)
  assert.equal(released.lights, undefined)
  assert.equal(pressed.control, 1)
  for (const change of [
    { id: 'other' },
    { running: true },
    { connection: 'lost' },
    { mode: 'shared' as const },
    { mode: 'cloud' as const },
    { tick: 2 },
    { tick: 3 },
  ])
    assert.equal(rewindTarget({ ...current, ...change }, first, false, true), undefined)
  assert.equal(rewindTarget(current, first, true, true), undefined)
  assert.equal(rewindTarget(current, first, false, false), undefined)
})

test('recording ends at the memory budget, a reset or disconnection', () => {
  const lab = new Recorder()
  lab.start()
  for (let i = 0; i <= 3600; ++i) lab.capture(state(i))
  assert.equal(lab.tape.length, 3600)
  assert.equal(lab.recording, false)
  assert.match(lab.ended, /full/)
  lab.start()
  lab.capture(state(0))
  assert.equal(lab.recording, false)
  assert.equal(lab.tape[0].tick, 3600)
  lab.start()
  lab.disconnect()
  assert.equal(lab.live.length, 0)
  assert.equal(lab.recording, false)
})

test('experiment export shares unchanged boards and excludes session identity, room and formula IDs', () => {
  const lab = new Recorder()
  lab.capture(state(3))
  lab.capture(state(4))
  lab.capture({
    ...state(5),
    board: { ...board, parts: [{ ...part, id: '-23' }] },
    frame: { tick: 5, ms: 1, readings: { '-23': reading } },
  })
  const json = experimentJSON(lab.live)
  assert.ok(!json.includes(initial.room) && !json.includes(initial.id))
  const value = JSON.parse(json)
  assert.equal(value.tickMs, 50)
  assert.equal(value.boards.length, 2)
  assert.deepEqual(
    value.frames.map((f: { board: number }) => f.board),
    [0, 0, 1],
  )
  assert.deepEqual(value.frames[0].readings.r, reading)
  const csv = measurementsCSV(lab.live)
  assert.match(csv, /3,0.15,"r","resistor",1.5,0.015,0.0225,,/)
  assert.match(csv, /"'-23"/)
  assert.ok(!csv.includes(initial.room))
})

test('scope distinguishes missing values from a true zero and uses consistent display units', () => {
  assert.equal(measure(reading, 'current'), 15)
  assert.equal(measure(reading, 'power'), 22.5)
  assert.equal(measure(reading, 'charge'), undefined)
  assert.equal(measure({ ...reading, charge: 0 }, 'charge'), 0)
  assert.equal(measure({ ...reading, light: 0.5 }, 'light'), 50)
  assert.equal(measure(undefined, 'voltage'), undefined)
})

test('arrows and magnetic markers reverse with signed branch current', () => {
  const readings = { r: reading }
  const reverse = { r: { ...reading, current: -reading.current } }
  const [a] = overlay(board, readings, 'current')
  const [b] = overlay(board, reverse, 'current')
  assert.ok(a.kind === 'arrow' && b.kind === 'arrow')
  assert.equal(a.at[0], terminals(part)[0])
  assert.deepEqual(a.at, b.to)
  assert.deepEqual(a.to, b.at)
  const [out, into] = overlay(board, readings, 'field')
  assert.equal(out.value, -into.value)
  assert.equal(out.value, -overlay(board, reverse, 'field')[0].value)
  assert.equal(overlay(board, readings, 'voltage')[0].value, 1.5)
  assert.deepEqual(overlay(board, {}, 'heat'), [])
})

test('heat estimates only dissipative losses on storage and source components', () => {
  assert.equal(loss(part, reading), 0.0225)
  assert.equal(
    loss({ ...part, model: 'capacitor_small', params: [0.1, 2] }, reading),
    reading.current ** 2 * 2,
  )
  assert.equal(loss({ ...part, model: 'battery', params: [1.5, 0] }, reading), 0)
})

test('light overlay uses actual energized rays and ends at the first blocker', () => {
  const laser = { ...part, id: 'laser', model: 'laser', x: 36, z: 12 }
  const scene = { ...board, parts: [laser, { ...part, model: 'speaker', x: 36, z: 60 }] }
  assert.deepEqual(overlay(scene, {}, 'light'), [])
  const [ray] = overlay(scene, { laser: reading }, 'light')
  assert.ok(ray.kind === 'ray' && ray.to[2] > laser.z && ray.to[2] < 60)
})

test('initial conditions follow paused edits and an unrelated project cannot retain the tape', () => {
  const lab = new Recorder()
  const empty = { tick: 0, ms: 0, readings: {} }
  lab.capture({ ...state(0), frame: empty })
  lab.start()
  const edited = { ...board, title: 'Updated' }
  lab.capture({ ...state(0), board: edited, frame: { ...empty } })
  assert.equal(lab.live.length, 1)
  assert.equal(lab.live[0].board.title, 'Updated')
  assert.equal(lab.tape[0].board, edited)
  lab.disconnect()
  lab.capture({ ...state(1), id: 'new-project' })
  assert.equal(lab.tape.length, 0)
  assert.equal(lab.live.length, 1)
})

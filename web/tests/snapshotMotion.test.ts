import test from 'node:test'
import assert from 'node:assert/strict'
import { SnapshotMotion } from '../src/render/snapshotMotion'
import type { Board, BodyState, PhysicalState, Part } from '../src/types'
import { poseOf } from '../src/worldModel'
import { PhysicalWorld } from '../src/sim/physicalWorld'
import { hybridFixture } from './hybridFixture'
import { reconcile } from '../src/worldModel'

const part = (model: string): Part => ({ id: model, model, turn: 0, x: 36, y: 0, z: 36 })
const parts = ['motor', 'wire_1', 'wire_2', 'gate', 'compass', 'panel_dual_12', 'relay'].map(part)
const scene = (state: Partial<PhysicalState> = {}): Board => ({
  mode: '3d',
  cols: 10,
  rows: 10,
  title: 'motion',
  parts,
  runtime: { rotors: {}, bodies: {}, reeds: {}, ...state },
})
const body = (y: number, v: number, q: BodyState['rotation'] = [0, 0, 0, 1]) =>
  scene({ bodies: { p: { position: [0, y, 0], velocity: [0, v, 0], rotation: q, angular: [0, 0, 0] } } })
const close = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-6, a + ' vs ' + b)
const shaft = (angle: number, speed = 1) => ({ angle, speed, torque: 0 })
test('falling bodies follow endpoint velocity, stop at impacts and never mutate solver frames', () => {
  const a = body(10, 0),
    b = body(9, -40, [0, -1, 0, 0])
  const original = JSON.stringify([a, b])
  const m = new SnapshotMotion()
  m.frame(a, 0, 1, true, 0)
  m.frame(b, 1, 1, true, 0.05)
  const mid = m.frame(b, 1, 1, true, 0.025).runtime!.bodies.p
  close(mid.position[1], 9.75)
  close(Math.abs(mid.rotation[1]), Math.SQRT1_2)
  assert.equal(m.frame(b, 1, 1, true, 0.025), b)
  assert.equal(JSON.stringify([a, b]), original)
  const c = body(8, 400)
  m.frame(c, 2, 1, true, 0)
  let last = 10
  for (let i = 0; i < 70; i++) {
    const y = m.frame(c, 2, 1, true, 0.002).runtime!.bodies.p.position[1]
    assert.ok(y <= last && y >= 8)
    last = y
  }
  assert.equal(last, 8)
})
test('interpolated shafts retain multi-turn motion, drive ratios and two-turn pinion wrap', () => {
  const turn = 4 * Math.PI
  const a = scene({ rotors: { motor: shaft(turn - 0.25, 10), wire_1: shaft(4), wire_2: shaft(-8) } })
  const b = scene({ rotors: { motor: shaft(0.25, 10), wire_1: shaft(16, 240), wire_2: shaft(-32, -480) } })
  const m = new SnapshotMotion()
  m.frame(a, 0, 1, true, 0)
  m.frame(b, 1, 1, true, 0.05)
  const r = m.frame(b, 1, 1, true, 0.025).runtime!.rotors
  close(r.motor.angle, turn)
  close(r.wire_1.angle, 10)
  close(r.wire_2.angle, -2 * r.wire_1.angle)
})
test('head angles use their own units and discrete contacts switch immediately', () => {
  const a = scene({
    instruments: {
      gate: { pose: 0 },
      compass: { heading: 179 },
      panel_dual_12: { pan: -90, tilt: 0 },
      relay: { pose: 0 },
    },
  })
  const b = scene({
    instruments: {
      gate: { pose: 1 },
      compass: { heading: -179 },
      panel_dual_12: { pan: 90, tilt: 60 },
      relay: { pose: 1 },
    },
  })
  const m = new SnapshotMotion()
  m.frame(a, 0, 1, true, 0)
  m.frame(b, 1, 1, true, 0.05)
  const r = m.frame(b, 1, 1, true, 0.025).runtime!.instruments!
  close(r.gate.pose, 0.5)
  close(r.compass.heading, 180)
  close(r.panel_dual_12.pan, 0)
  close(r.panel_dual_12.tilt, 30)
  assert.equal(r.relay.pose, 1)
})
test('pause, stepping, reset, edits, gaps, reduced motion, and thumbnails are exact', () => {
  for (const test of ['pause', 'step', 'reset', 'edit', 'skip', 'slow', 'reduce', 'stall']) {
    const m = new SnapshotMotion()
    const a = body(9, 0),
      b = body(8, -40)
    if (test === 'edit') b.parts = [{ ...parts[0], x: 48 }, ...parts.slice(1)]
    m.frame(a, 10, 1, test !== 'step', 0)
    const result = m.frame(
      b,
      test === 'reset' ? 0 : test === 'skip' ? 13 : 11,
      test === 'slow' ? 0.5 : 1,
      test !== 'pause' && test !== 'step',
      test === 'stall' ? 0.1 : 0.016,
      test === 'reduce',
    )
    assert.equal(result, b, test)
    assert.ok(m.reset, test)
  }
  const a = scene(),
    b = scene()
  const m = new SnapshotMotion()
  m.frame(a, 0, 1, true, 0)
  assert.equal(m.frame(b, 1, 1, true, 0.05), b)
})
test('bounded playback adapts to slow arrivals, then holds without prediction', () => {
  const m = new SnapshotMotion()
  let b = scene()
  m.frame(b, 0, 1, true, 0)
  for (let i = 1; i <= 12; i++) {
    for (let j = 0; j < 7; j++) m.frame(b, i - 1, 1, true, 0.016)
    b = body(100 - i, -20)
    m.frame(b, i, 1, true, 0.016)
  }
  for (let i = 0; i < 4; i++) m.frame(b, 12, 1, true, 0.016)
  assert.ok(m.alpha > 0.4 && m.alpha < 0.75)
  for (let i = 0; i < 6; i++) m.frame(b, 12, 1, true, 0.016)
  assert.equal(m.alpha, 1)
})
test('sampling a running keyed assembly at 144 Hz leaves the next simulation tick identical', async () => {
  const w = new PhysicalWorld()
  const b = hybridFixture(),
    m = new SnapshotMotion()
  const r = reconcile(b),
    readings = { drive: { current: 0.25, voltage: 3 } }
  const tick = await w.advance(b, r, readings)
  const expected = structuredClone(tick)
  const live = { ...b, runtime: tick }
  m.frame({ ...b, runtime: r }, 1, 1, true, 0)
  m.frame(live, 2, 1, true, 0.05)
  const angles = new Set<number>()
  for (let i = 0; i < 8; i++) {
    const display = m.frame(live, 2, 1, true, 1 / 144)
    const rotors = display.runtime!.rotors
    close(rotors.drive.angle, rotors.hub.angle)
    angles.add(poseOf(display, b.parts[4]).elements[0])
  }
  assert.ok(angles.size >= 6)
  assert.deepEqual(structuredClone(tick), expected)
  assert.deepEqual(await w.advance(b, tick, readings), await w.advance(b, expected, readings))
  w.dispose()
})

test('4x playback on 60 Hz never repeats a pose when solves outrun the display', () => {
  const motion = new SnapshotMotion()
  for (let i = 0; i < 24; i++) {
    const tick = Math.floor((4 * i) / 3)
    const frame = body(40 - tick, -20)
    assert.equal(motion.frame(frame, tick, 4, true, 1 / 60), frame)
  }
})

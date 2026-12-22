import test from 'node:test'
import assert from 'node:assert/strict'
import type { Board, Part } from '../src/types'
import { LightingEncoder, transfer } from '../src/render/lightingFrame'
import { LightMotion } from '../src/render/lightMotion'
import { beamStride } from '../src/render/optics'
import { stride } from '../src/render/volume'
import { installBatch, traceBatch } from '../src/sim/sourceBatch'

const scene = (...parts: Part[]): Board => ({ title: 'Light', mode: '3d', cols: 32, rows: 24, parts })
const laser: Part = { id: 'laser', model: 'laser', x: 48, y: 0, z: 24, turn: 0 }
const mirror: Part = { ...laser, id: 'mirror', model: 'mirror', z: 48 }
const lamp: Part = { ...laser, id: 'lamp', model: 'lamp', x: 120 }
const power = { voltage: 5, current: 0.02 }
const close = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-5, a + ' != ' + b)
function packet(board: Board, current = 0.02) {
  const frame = new LightingEncoder().encode(board, { laser: { ...power, current }, other: power })!
  return structuredClone(frame, { transfer: transfer(frame) })
}

test('beam legs and impact follow the same display pose while laser pulses stay sharp', () => {
  const motion = new LightMotion()
  const a = packet(scene(laser, mirror))
  const b = packet(scene({ ...laser, x: 50 }, { ...mirror, z: 50 }), 0.012)
  const original = structuredClone(b)
  assert.equal(motion.frame(a, 0, false, 1), a)
  const half = motion.frame(b, 0.5, false, 2)!
  assert.equal(half.beams.length, beamStride * 2)
  close(half.beams[12], 49)
  close(half.beams[beamStride + 12], 49)
  close(half.beams[beamStride + 14], half.beams[14] + half.beams[10])
  close(half.volume[3], half.beams[beamStride + 12])
  close(half.volume[5], half.beams[beamStride + 14])
  close(half.beams[16], 0.5)
  assert.equal(half.volume[6], b.volume[6])
  assert.equal(half.detectors, b.detectors)
  assert.deepEqual(b, original)
  // Packet reuse on the next solve must not replay a stale interpolation.
  assert.equal(motion.frame(b, 0.1, false, 3), b)
})

test('new occlusions, equal-size route replacements, edits and power cuts are immediate', () => {
  const motion = new LightMotion()
  const free = packet(scene(laser))
  const hit = packet(scene(laser, mirror))
  const other = packet(scene(laser, { ...mirror, id: 'second', z: 60 }))
  const swapped = packet(scene({ ...laser, id: 'other' }, mirror))
  const off = packet(scene(laser), 0)
  assert.equal(hit.beams.length, other.beams.length)
  for (const f of [free, hit, other, swapped, off, hit]) assert.equal(motion.frame(f, 0.25, false), f)
  const moved = packet(scene({ ...laser, x: 50 }, mirror))
  assert.equal(motion.frame(moved, 0.25, true), moved)
  assert.equal(motion.frame(moved, 0.5, false), moved)
  assert.equal(motion.frame(undefined, 0, false), undefined)
  assert.equal(motion.frame(hit, 0.1, false), hit)
})

for (const parallel of [false, true])
  test('lamp gain and flux blend without altering solved rays or other sources, parallel=' + parallel, () => {
    const b = scene(lamp, { ...lamp, id: 'steady', x: 180 })
    if (parallel) installBatch(b, traceBatch(b, ['lamp', 'steady']))
    const encoder = new LightingEncoder()
    const a = encoder.encode(b, { lamp: power, steady: power })!
    const bright = { lamp: { ...power, current: 0.08 }, steady: power }
    const c = encoder.encode(b, bright)!
    const original = c.volume.slice()
    const motion = new LightMotion()
    motion.frame(a, 1, false)
    const half = motion.frame(c, 0.5, false)!
    close(half.gains.get('lamp')!, 0.5)
    close(half.gains.get('steady')!, 0.2)
    const end = c.spans.get('lamp')!.end * stride
    assert.ok(end > 0 && end < c.volume.length)
    for (let i = 0; i < end; i++) close(half.volume[i], (a.volume[i] + c.volume[i]) / 2)
    assert.deepEqual(half.volume.subarray(end), c.volume.subarray(end))
    assert.deepEqual(c.volume, original)
    assert.equal(motion.frame(c, 1, false), c)
    assert.equal(encoder.encode(b, bright), undefined)
    const dark = encoder.encode(b, {})!
    assert.equal(motion.frame(dark, 0, false), dark)
  })

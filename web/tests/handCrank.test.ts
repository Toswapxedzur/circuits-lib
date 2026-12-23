import test from 'node:test'
import assert from 'node:assert/strict'
import { devices, released } from '../src/board'
import { carryParts } from '../src/construction'
import { HandCrank } from '../src/handCrank'
import { configured } from '../src/inventory'
import { stepRotors } from '../src/mechanics'
import type { Board, Part } from '../src/types'
import { validate } from '../src/worlds'

const generator: Part = { id: 'g', model: 'generator', x: 36, y: 0, z: 30, turn: 0 }
const board: Board = { title: 'Generator', mode: '3d', cols: 8, rows: 8, parts: [generator] }

test('short strokes follow tap cadence, a hold settles at 90 rpm, and release stops it', () => {
  const rates: number[] = []
  const crank = new HandCrank((id, rate) => {
    assert.equal(id, 'g')
    rates.push(rate)
  })
  crank.press('g', 0, 4, 5)
  crank.release(40)
  assert.equal(crank.repeat(60, 5, 7), 'g')
  assert.equal(crank.repeat(60, 40, 5), undefined)
  crank.sample(240)
  assert.deepEqual(rates, [0.75])
  crank.sample(250)
  assert.deepEqual(rates, [0.75, 0])
  crank.press('g', 500, 4, 5)
  crank.release(550)
  crank.press('g', 650, 4, 5)
  assert.deepEqual(rates, [0.75, 0, 0.375, 1])
  crank.sample(860)
  crank.sample(1200)
  crank.release(1300)
  crank.cancel()
  assert.deepEqual(rates, [0.75, 0, 0.375, 1, 0.75, 0])
  assert.equal(crank.repeat(1350, 4, 5), undefined)
})

test('cancellation and switching between cranks immediately end pending strokes', () => {
  const events: [string, number][] = []
  const crank = new HandCrank((id, rate) => events.push([id, rate]))
  crank.press('one', 0, 5, 5)
  crank.release(10)
  crank.press('two', 100, 5, 5)
  crank.cancel()
  crank.sample(500)
  assert.deepEqual(events, [
    ['one', 0.75],
    ['one', 0],
    ['two', 0.75],
    ['two', 0],
  ])
})

test('crank rate drives rotation and voltage, but only legacy setpoints persist', () => {
  for (const control of [0.375, 0.75, 1]) {
    const part = { ...generator, control, cranking: true as const }
    const active = { ...board, parts: [part] }
    validate(active)
    assert.deepEqual(devices(active)[0].params, [6 * control, 1])
    assert.equal(stepRotors(active, {}, 1 / 60, {}).g.speed, 4 * Math.PI * control)
    const rest = released(active)
    assert.equal(devices(rest)[0].params[0], 0)
    for (const p of [rest.parts[0], configured(generator, part), carryParts([part], false).parts[0]]) {
      assert.equal(p.cranking, undefined)
      assert.equal(p.control, 0)
    }
    assert.throws(() => validate({ ...board, parts: [{ ...part, control: 0 }] }))
    const preset = { ...board, parts: [{ ...generator, control }] }
    assert.equal(released(preset), preset)
  }
})

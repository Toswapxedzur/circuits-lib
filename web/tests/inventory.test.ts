import test from 'node:test'
import assert from 'node:assert/strict'
import { searchParts } from '../src/partNames'
import { physical, physicsKit } from '../src/kit'
import { saveTemplates, templates, type Templates } from '../src/slotDrag'
import { hasPlacementStats } from '../src/placementStats'
import { configured, slots, slotFor, starter } from '../src/inventory'
import { anchorPoints, invalidPlacementIndex, snap } from '../src/board'
import { wireRun, drop, transform, carryParts, placement } from '../src/construction'
import { potentials, terminalAt, terminalInfo } from '../src/probes'
import { mirrorFixture } from './illuminationFixture'
import type { Board } from '../src/types'

const board: Board = { mode: '3d', title: 'test', cols: 24, rows: 24, parts: [] }
test('quick search ranks pinyin, units, names and model IDs without switching language', () => {
  for (const [name, model] of Object.entries({
    jgd: 'spotlight',
    聚光灯: 'spotlight',
    juguangdeng: 'spotlight',
    spot: 'spotlight',
    fsj: 'mirror',
    fanshejing: 'mirror',
    '10k': 'resistor_10k',
    dianzu: 'resistor',
    kg: 'switch',
    diandongji: 'motor',
    gear: 'motion_gear',
    chilun: 'motion_gear',
    zhoucheng: 'motion_bearing',
    'turnout motor': 'motion_27',
    zhuanzheji: 'motion_27',
  }))
    assert.equal(searchParts(physical, name)[0], model, name)
})
test('cursor occupies zero with nine configurable slots, including gaps', () => {
  assert.deepEqual(slots(starter), starter)
  assert.equal(slotFor('0'), 0)
  assert.equal(slotFor('1'), 1)
  assert.equal(slotFor('Enter'), 0)
  assert.deepEqual(slots(['', 'mirror', 'invalid', 'lamp']).slice(0, 4), ['', 'mirror', '', 'lamp'])
})
test('pick block keeps component tuning and never clones an external link or identity', () => {
  const p = mirrorFixture().parts[7]
  const next = configured(
    { ...p, id: 'new', x: 60 },
    { ...p, locked: true, brightness: 1.4, beamWidth: 47, driver: 'x' },
  )
  assert.equal(next.id, 'new')
  assert.equal(next.driver, undefined)
  assert.equal(next.locked, undefined)
  assert.equal(next.x, 60)
  const q = configured(snap(board, p.model, 24, 24, 0, 0).part, { ...p, brightness: 1.4, beamWidth: 47 })
  assert.equal(q.beamWidth, 47)
  assert.equal(q.brightness, 1.4)
})
test('wire drags assemble supported runs and bridges in either axis and direction', () => {
  for (const [x, z] of [
    [0, 0],
    [0, 180],
    [180, 0],
    [180, 180],
    [108, 120],
    [120, 108],
  ]) {
    const run = wireRun(board, 120, 120, x, z)!
    assert.ok(run.valid)
    const next = drop(board, run.group!)
    assert.equal(invalidPlacementIndex(next), -1)
    if (Math.max(Math.abs(120 - x), Math.abs(120 - z)) > 72) assert.ok(next.parts.some((q) => q.y === 5))
  }
  const supports = [0, 36].map((x) => snap(board, 'wire_1', x, 0, 0, 0).part)
  const run = wireRun({ ...board, parts: supports }, 0, 0, 36, 0)!
  assert.equal(run.part.model, 'wire_4')
  assert.equal(run.part.y, 5)
  assert.ok(run.valid)
})
test('placement never reorients to match nearby contacts', () => {
  const parts = [0, 24].map((z) => snap(board, 'wire_1', 0, z, 0, 0).part)
  const b = { ...board, parts }
  assert.equal(placement(b, 'lamp', 0, 0, 2, 0).valid, false)
  const chosen = placement(b, 'lamp', 0, 0, 0, 0)
  assert.equal(chosen.valid, true)
  assert.equal(chosen.part.turn, 0)
  assert.deepEqual(anchorPoints(chosen.part), [0, 0, 24, 0])
})
test('multi-part copies rotate together on a post, preserving only internal links', () => {
  const base = wireRun(board, 0, 0, 180, 0)!.group!
  base[0].driver = base[1].id
  base[1].driver = 'unselected'
  const { parts } = carryParts(base, false)
  assert.notEqual(parts[0].id, base[0].id)
  assert.equal(parts[0].driver, parts[1].id)
  assert.equal(parts[1].driver, undefined)
  const next = transform(parts, 12, 24, 3)
  assert.equal(invalidPlacementIndex(drop(board, next)), -1)
  assert.deepEqual(anchorPoints(next[0]).slice(0, 2), [12, 24])
})
test('terminal probe follows conductors, with voltage referenced to the supply return', () => {
  const b = mirrorFixture(),
    battery = b.parts[4],
    lamp = b.parts[7]
  const values = potentials(b, {
    [battery.id]: { voltage: 5, current: -0.1 },
    [lamp.id]: { voltage: 5, current: 0.1 },
  })
  const [x, z] = anchorPoints(lamp)
  assert.equal(terminalAt(lamp, { x, z, y: lamp.y + 5 }), 0)
  assert.equal(values.get(x + ',' + z), 5)
  assert.match(terminalInfo(lamp, 0, b, values), /5.000 V/)
  assert.equal(terminalAt(lamp, { x: lamp.x, z, y: lamp.y + 5 }), -1)
})
test('bridge spacing remains valid on long runs between raised endpoints', () => {
  for (let n = 1; n <= 22; n++) {
    const supports = [0, 12 * n].map((x) => snap(board, 'wire_1', x, 0, 0, 0).part)
    for (const dir of [0, 1]) {
      const run = wireRun({ ...board, parts: supports }, dir * 12 * n, 0, (1 - dir) * 12 * n, 0)!
      assert.ok(run.valid, 'length ' + n + ' direction ' + dir)
    }
  }
})

test('physics parts fit every quickbar slot and retain placement presets on reload', () => {
  for (const query of ['Physics kit', '物理套件']) assert.deepEqual(searchParts(physical, query), physicsKit)
  for (const model of physicsKit) {
    const deck = ['', ...Array(9).fill(model)]
    assert.deepEqual(slots(deck), deck)
  }
  const old = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  const data = new Map<string, string>()
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: data.get.bind(data), setItem: data.set.bind(data) },
  })
  try {
    const seed = { id: 'preset', x: 0, y: 0, z: 0, turn: 0 }
    const presets: Templates = {
      1: [{ ...seed, model: 'motion_73', program: 'line', out1: -0.5, out2: 0.75 }],
      2: [{ ...seed, model: 'motion_79', control: 0.75 }],
      3: [{ ...seed, model: 'motion_42', control: 1 }],
    }
    for (const [p] of Object.values(presets)) assert.ok(hasPlacementStats(p.model), p.model)
    assert.ok(saveTemplates({ ...presets, 4: [{ ...seed, model: 'motion_42', control: 2 }] }))
    const loaded = templates()
    assert.deepEqual(loaded, presets)
    const source = loaded[1][0]
    const result = placement(board, source.model, 120, 120, 0, 0, source)
    assert.ok(result.valid)
    assert.equal(result.part.program, 'line')
    assert.equal(result.part.out1, -0.5)
    assert.equal(result.part.out2, 0.75)
  } finally {
    if (old) Object.defineProperty(globalThis, 'localStorage', old)
    else Reflect.deleteProperty(globalThis, 'localStorage')
  }
})

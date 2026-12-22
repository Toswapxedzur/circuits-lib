import assert from 'node:assert/strict'
import test from 'node:test'
import { invalidPlacementIndex } from '../src/board'
import { partAt, wire } from '../src/flat/circuit'
import {
  collectionModels,
  connected,
  insertModule,
  moduleParts,
  neighbors,
  removeItem,
  shelf,
  storeItem,
  type SavedItem,
} from '../src/modules'
import type { Board, Part } from '../src/types'

function board(parts: Part[] = [], mode: Board['mode'] = '3d'): Board {
  return { title: 'Workspace', mode, parts, cols: 10, rows: 6 }
}
const moduleOf = (b: Board) => ({
  id: 'module',
  name: 'Saved',
  mode: b.mode,
  kind: 'module' as const,
  parts: moduleParts(b, new Set(b.parts.map((p) => p.id))),
})

test('save a stack only with its supports, then insert a detached copy without changing its wiring', () => {
  const base = { id: 'a', model: 'wire_3', x: 24, y: 0, z: 24, turn: 0 }
  const cap = { id: 'b', model: 'wire_2', x: 30, y: 5, z: 24, turn: 0 }
  const b = board([cap, base])
  assert.throws(() => moduleParts(b, new Set(['b'])), /supporting/)
  assert.throws(() => moduleParts(b, new Set(['deleted'])), /changed/)
  assert.throws(() => moduleParts(b, new Set()), /Select/)
  assert.deepEqual(connected(b, new Set(['a'])), new Set(['a', 'b']))
  const saved = moduleOf(b)
  const result = insertModule(b, saved)
  assert.equal(result.parts.length, 4)
  assert.deepEqual(b.parts, saved.parts)
  assert.equal(new Set(result.parts.map((p) => p.id)).size, 4)
  assert.equal(invalidPlacementIndex(result), -1)
  const [, , top, lower] = result.parts
  assert.deepEqual(neighbors(result, top), [lower])
  assert.equal(top.x - lower.x, 6)
  assert.equal(top.y, 5)
  assert.throws(() => insertModule({ ...board(), cols: 2 }, saved), /No clear space/)
  assert.throws(() => insertModule(board([], '2d'), saved), /board type/)
})

test('intermediate studs connect even when the endpoint sockets do not meet', () => {
  const bridge = { id: 'a', model: 'wire_5', x: 24, y: 0, z: 24, turn: 0 }
  const switchPart = { id: 'b', model: 'switch', x: 24, y: 5, z: 24, turn: 0 }
  const b = board([bridge, switchPart])
  assert.deepEqual(neighbors(b, bridge), [switchPart])
  const result = insertModule(b, moduleOf(b))
  assert.equal(connected(result, new Set(['a'])).size, 2)
  assert.equal(invalidPlacementIndex(result), -1)
})

test('an occupied board rejects an insertion without moving or replacing any parts', () => {
  const part = { id: 'a', model: 'resistor', x: 12, y: 0, z: 0, turn: 0, locked: true, params: [123] }
  const b = { ...board([part]), cols: 3, rows: 1 }
  const saved = moduleOf(b)
  assert.throws(() => insertModule(b, saved), /No clear space/)
  assert.deepEqual(b.parts, [part])
  const placed = insertModule(board(), saved)
  assert.equal(placed.parts[0].locked, true)
  placed.parts[0].params![0] = 111
  assert.deepEqual(saved.parts[0].params, [123])
  assert.deepEqual(part.params, [123])
})

test('schematic translation preserves wire joints, pivot, controls and locks while releasing momentary presses', () => {
  const b = board(
    [
      { ...partAt('s', 'press', [0, 0]), control: 1 },
      { ...wire('a', [8, 0], [18, 0]), pivot: [13, 0] as [number, number] },
      { ...partAt('l', 'lamp', [26, 0]), locked: true },
      partAt('j', 'junction', [8, 0]),
    ],
    '2d',
  )
  const saved = moduleOf(b)
  assert.equal(saved.parts[0].control, 0)
  assert.equal(b.parts[0].control, 1)
  const next = insertModule(b, saved)
  const [button, lead, lamp, joint] = next.parts.slice(4)
  assert.deepEqual(lead.pivot, [lead.x, lead.z])
  assert.equal(lamp.locked, true)
  assert.deepEqual(button.pins!.slice(2), joint.pins)
  assert.deepEqual(connected(next, new Set([button.id])), new Set([button.id, lead.id, lamp.id, joint.id]))
})

test('collections preserve order, filter incompatible models and keep damaged records isolated', () => {
  const models = ['', 'invalid', 'resistor', 'junction', 'resistor', 'mirror', 'press']
  assert.deepEqual(collectionModels('3d', models), ['resistor', 'mirror', 'press'])
  assert.deepEqual(collectionModels('2d', models), ['resistor', 'junction', 'press'])
  const old = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  const data: Record<string, string> = {}
  Object.defineProperties(data, {
    setItem: {
      value: (k: string, v: string) => {
        data[k] = v
      },
    },
    removeItem: {
      value: (k: string) => {
        delete data[k]
      },
    },
    getItem: { value: (k: string) => data[k] },
  })
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: data })
  try {
    const item: SavedItem = {
      id: 'collection',
      name: 'My hand',
      mode: '3d',
      kind: 'collection',
      models: ['lamp', 'mirror'],
    }
    storeItem(item)
    const key = Object.keys(data)[0]
    data[key + 'other'] = '{'
    assert.deepEqual(shelf('3d'), [item])
    assert.deepEqual(shelf('2d'), [])
    const layout = ['', 'lamp', '', '', '', '', '', '', '', 'mirror', 'mirror']
    storeItem({ ...item, layout })
    assert.deepEqual(shelf('3d'), [{ ...item, layout }])
    storeItem({ ...item, layout: ['', 'deleted'] })
    assert.deepEqual(shelf('3d'), [item])
    removeItem(item.id)
    assert.deepEqual(shelf('3d'), [])
    assert.equal(Object.keys(data).length, 1)
  } finally {
    if (old) Object.defineProperty(globalThis, 'localStorage', old)
    else Reflect.deleteProperty(globalThis, 'localStorage')
  }
})

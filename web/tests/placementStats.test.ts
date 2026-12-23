import test from 'node:test'
import assert from 'node:assert/strict'
import { catalog, snap } from '../src/board'
import { ledModels } from '../src/ledColors'
import { isInsert } from '../src/opticalParts'
import { hasPlacementStats, placementStats } from '../src/placementStats'
import type { Board, Part } from '../src/types'
import { validate } from '../src/worlds'

const scene: Board = { title: 'Placement', mode: '3d', cols: 15, rows: 15, parts: [] }
const part = (model: string): Part => ({ id: 'item', model, x: 72, y: 0, z: 72, turn: 0 })

test('placement field defaults and limits produce valid saved parts, including mounted optics', () => {
  const stand = { ...snap(scene, 'panel_dual_12', 72, 72, 0, 0).part, empty: true }
  for (const { model } of catalog) {
    if (!placementStats(part(model)).length) continue
    assert.ok(hasPlacementStats(model), model)
    const insert = isInsert(model)
    const p: Part = insert
      ? { ...part(model), x: stand.x, y: stand.y, z: stand.z, mount: { host: stand.id, port: 'insert' } }
      : snap(scene, model, 72, 72, 0, 0).part
    const rows = placementStats(p)
    for (const row of rows) {
      const key = model + ' ' + row.label
      assert.ok(row.value >= row.min && row.value <= row.max, key)
      for (const n of [row.min, row.value, row.max]) {
        const next = { ...p, ...row.patch(n) }
        assert.equal(placementStats(next).find((r) => r.label === row.label)?.value, n, key)
        assert.doesNotThrow(() => validate({ ...scene, parts: insert ? [stand, next] : [next] }), key)
      }
    }
  }
})

test('only show applicable pre-placement controls', () => {
  for (const model of ledModels) {
    assert.equal(hasPlacementStats(model), true)
    assert.deepEqual(placementStats(part(model)), [])
  }
  for (const model of ['generator', 'battery', 'battery_cell', 'optic_base', 'baseboard'])
    assert.equal(hasPlacementStats(model), false)
  assert.deepEqual(
    placementStats({ ...part('tube_8'), empty: true }).map((r) => r.patch(r.value)),
    [{ pan: 0 }, { tilt: 0 }],
  )
  const patch = (model: string, key: string, n: number) =>
    placementStats(part(model))
      .find((r) => key in r.patch(r.value))
      ?.patch(n)
  assert.deepEqual(patch('magnet', 'magnetic', -2), { magnetic: -2 })
  assert.deepEqual(patch('mirror_insert', 'opacity', 75), { opacity: 0.25 })
  assert.deepEqual(patch('splitter_insert', 'splitRatio', 40), { splitRatio: 0.4 })
  assert.deepEqual(patch('tube_insert', 'power', -3), { power: -3 })
  assert.deepEqual(patch('lens_insert', 'focalLength', 60), { focalLength: 60 })
})

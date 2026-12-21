import test from 'node:test'
import assert from 'node:assert/strict'
import { finishes, isBoardFinish, validSize } from '../src/baseboard'
import { plateColors } from '../src/render/baseboard'

test('all fifteen BC3b plastics and the clear moulding have distinct seven-step palettes', () => {
  const colors = finishes.map(plateColors)
  assert.equal(new Set(colors.map(({ rim }) => rim[3].toArray().join(','))).size, 16)
  for (const finish of finishes) {
    const { rim, face } = plateColors(finish)
    assert.equal(rim.length, 7)
    for (const v of [...rim, ...face]) assert.ok(v.toArray().every((n) => n >= 0 && n <= 1))
    assert.ok(face.every((c) => c.w === (finish === 'clear' ? 77 / 255 : 1)))
    if (finish === 'clear') assert.ok(rim[6].w > face[0].w)
  }
  for (const id of ['__proto__', 'constructor', 'black', null, 1]) assert.equal(isBoardFinish(id), false)
})
test('board presets and custom dimensions share the imported circuit limits', () => {
  assert.ok(validSize(1, 1))
  assert.ok(validSize(4096, 1))
  assert.ok(validSize(400, 250))
  for (const [x, y] of [
    [1.5, 1],
    [0, 1],
    [1, 4097],
    [400, 251],
    [NaN, 1],
  ])
    assert.equal(validSize(x, y), false)
})

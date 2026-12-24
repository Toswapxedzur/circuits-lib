import { strict as assert } from 'node:assert'
import test from 'node:test'
import { motionHint } from '../src/motionCatalog'
import { physical } from '../src/kit'
import { drawerName, matchesPart, partName } from '../src/partNames'

test('each physical and schematic model has a searchable Simplified Chinese name and English fallback', () => {
  assert.equal(physical.length, 220)
  for (const model of [...physical, 'junction']) {
    const chinese = partName(model, 'zh-CN')
    assert.match(chinese, /\p{Script=Han}/u, model)
    assert.ok(matchesPart(model, chinese, false), model)
    for (const locale of ['en', 'zh-CN'] as const) {
      assert.ok(matchesPart(model, drawerName(model, locale), false), model)
    }
  }
  assert.equal(partName('', 'zh-CN'), '指针')
  assert.equal(partName('scope', 'zh-CN'), '示波器')
  assert.equal(partName('scope', 'en'), 'Oscilloscope')
  assert.equal(partName('unknown_component', 'zh-CN'), 'unknown_component')
})

test('part lookup accepts Chinese aliases, English spellings, hardware IDs and alternate unit symbols', () => {
  for (const name of ['Fibre', 'optical fiber', '透明光纤', '光纤', '转接头']) {
    assert.equal(matchesPart('led', name, false), true)
    assert.equal(matchesPart('led', name, true), false)
  }
  assert.ok(matchesPart('resistor_5k1', '电阻 5.1 kΩ', false))
  assert.ok(matchesPart('capacitor_small_10', '１０μＦ', false))
  assert.ok(matchesPart('scope', 'Oscillo', false))
  assert.ok(matchesPart('servo_f', 'servo_f', false))
  assert.ok(matchesPart('led_green', '发光二极管', false))
  assert.equal(matchesPart('relay', '电压表', false), false)
})

test('motion designs have bilingual fitting hints', () => {
  for (const id of physical.filter((m) => m.startsWith('motion_'))) {
    assert.match(motionHint(id, 'zh-CN') ?? '', /\p{Script=Han}/u, id)
    assert.match(motionHint(id, 'en') ?? '', /[A-Z]/, id)
  }
})

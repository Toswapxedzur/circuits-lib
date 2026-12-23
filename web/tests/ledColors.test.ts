import test from 'node:test'
import assert from 'node:assert/strict'
import { finishes } from '../src/baseboard'
import { devices } from '../src/board'
import { beamWidthRange } from '../src/dynamics'
import { drive } from '../src/emitterPower'
import { isFibreSource } from '../src/fibre'
import { ledColor, ledFinish, ledModels, ledRGB } from '../src/ledColors'
import { emission, paths } from '../src/lightPaths'
import { physical } from '../src/kit'
import { matchesPart } from '../src/partNames'
import { appearance } from '../src/render/optics'
import type { Board, Part } from '../src/types'
import { validate } from '../src/worlds'

const part = (model: string): Part => ({ model, id: model, x: 48, y: 0, z: 24, turn: 0 })
const scene = (...parts: Part[]): Board => ({
  title: 'Lenses',
  mode: '3d',
  cols: 10,
  rows: 12,
  parts,
  ambient: 0,
})
const rated = { current: 0.02, voltage: 5 }

test('one LED per board hue and white uses the legacy LED footprint and current response', () => {
  assert.deepEqual(
    ledModels.map(ledFinish),
    finishes.filter((c) => !['clear', 'lgray', 'dgray'].includes(c)),
  )
  assert.equal(new Set(ledModels.map(ledColor)).size, ledModels.length)
  for (const model of ledModels) {
    assert.equal(physical.filter((m) => m === model).length, 1)
    const source = part(model)
    const board = scene(source)
    validate(board)
    const [component] = devices(board)
    assert.equal(component.kind, 'DIODE')
    assert.equal(component.emitter, model)
    assert.deepEqual(component.xz, [36, 24, 60, 24])
    assert.equal(drive(model, rated), 1)
    assert.deepEqual(beamWidthRange(model), [1, 180])
    assert.ok(isFibreSource(model))
    assert.ok(matchesPart(model, '发光二极管', false))
    assert.equal(appearance(source), model)
    assert.equal(appearance(source, rated), 'lit_' + model)
    assert.deepEqual(emission(source), ledRGB(model))
    const path = paths(board)
    assert.deepEqual(path.source(source)?.color, ledRGB(model))
    assert.ok(path.segments(source).length > 0)
  }
  assert.ok(matchesPart('led_azure', 'tianlanse', false))
  assert.ok(matchesPart('led_lime', 'qingninglv', false))
  const legacy = { ...part('led'), tint: 'blue' as const }
  assert.equal(appearance(legacy, rated), 'lit_led_blue')
  assert.deepEqual(emission(legacy), [0, 0, 1])
})

test('both lens frames preserve mould shading and alpha and are visually distinct', async () => {
  const { art, pixels } = await import(new URL('../scripts/catalog.mjs', import.meta.url).href)
  for (const prefix of ['', 'lit_']) {
    const lenses = new Set<string>()
    for (const model of ledModels) {
      const asset = art[prefix + model]
      const face = pixels[asset.elements[17].faces.up].join('')
      lenses.add(face)
      const glass = face.match(/.{8}/g) as string[]
      assert.ok(glass.every((p) => p.endsWith('72')))
      assert.ok(new Set(glass).size > 1)
      const channels = [0, 2, 4].map((i) => glass.reduce((s, p) => s + parseInt(p.slice(i, i + 2), 16), 0))
      const colors = ledRGB(model)
      for (let i = 0; i < 3; i++)
        for (let j = i + 1; j < 3; j++)
          assert.equal(Math.sign(channels[i] - channels[j]), Math.sign(colors[i] - colors[j]), model)
    }
    assert.equal(lenses.size, ledModels.length)
  }
})

test('colored LED drives mounted optics and its sensor response follows its spectrum', () => {
  function gain(model: string, filter: 'blue' | 'red') {
    const source = part(model)
    const holder = { ...part('holder'), mount: { host: model, port: 'optic' } }
    const tree = { ...part('tree'), mount: { host: 'holder', port: 'crown' } }
    const sensor = { ...part('photo'), z: 48, filter }
    const board = scene(source, holder, tree, sensor)
    const path = paths(board)
    const rgb = path.accessoryColor(tree, { [model]: rated })
    assert.ok(rgb[0] + rgb[1] + rgb[2] > 0)
    return path.receiver(sensor, 0)!.links[0].weight
  }
  assert.ok(gain('led_blue', 'blue') > gain('led_blue', 'red') * 5)
  assert.ok(gain('led_orange', 'red') > gain('led_orange', 'blue') * 5)
})

import assert from 'node:assert/strict'
import test from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { terminals } from '../src/board'
import { DeviceControls, PinMap, deviceAdjustment, toggleLabel } from '../src/DeviceInspector'
import { pinLabels } from '../src/expansion'
import { FibreControls, resizedStand, StandControls } from '../src/OpticsInspector'
import { PhysicsInspector } from '../src/PhysicsInspector'
import type { Board, Part } from '../src/types'

const part = (model: string, props: Partial<Part> = {}): Part => ({
  model,
  id: model,
  x: 48,
  y: 0,
  z: 54,
  turn: 0,
  ...props,
})
const board = (...parts: Part[]): Board => ({ title: 'Controls', mode: '3d', cols: 14, rows: 14, parts })
const edit = () => true
const notice = () => {}
const render = renderToStaticMarkup

function device(model: string, state: Record<string, number> = {}, props: Partial<Part> = {}) {
  const p = part(model, props)
  const scene = board(p)
  scene.runtime = { bodies: {}, rotors: {}, reeds: {}, instruments: { [p.id]: state } }
  return render(createElement(DeviceControls, { p, scene, update: edit, notice }))
}

test('controls match manual input ranges and switch positions', () => {
  assert.equal(deviceAdjustment(part('wave'))?.text, 'Square wave · 0.25 Hz')
  assert.equal(deviceAdjustment(part('trim', { control: 0.5 }))?.text, 'Capacitance · 550 µF')
  assert.equal(deviceAdjustment(part('range'))?.text, 'Target distance · 10 posts')
  assert.equal(toggleLabel('selector', false), 'A1 ↔ A2')
  assert.equal(toggleLabel('selector', true), 'B1 ↔ B2')
  assert.equal(toggleLabel('switch', true), 'Closed · on')
})

test('instruments display solved state, with separate manual reset and replacement actions', () => {
  const scope = device('scope', { a: -1.5, b: 0.002 })
  assert.match(scope, /-1.5 V/)
  assert.match(scope, /2 mV/)
  assert.match(scope, /voltage history/)
  assert.match(device('signal', { amber: 0.35 }), /amber.*35%/)
  assert.match(device('counter', { count: 7 }), /7 pulses.*Reset count/)
  assert.match(device('servo_f', { pose: 0.5 }), /45°/)
  assert.match(device('compass', { heading: -90 }), /-90°/)
  assert.match(device('relay', { pose: 1 }), /COM ↔ NO/)
  assert.match(device('breaker', { tripped: 1 }), /Reset breaker/)
  assert.match(device('fuse', { tripped: 1 }), /Replace fuse/)
  assert.doesNotMatch(device('fuse'), /Replace fuse/)
  assert.match(device('fuse'), /value="0.25"/)
  assert.doesNotMatch(device('fuse', { tripped: 1 }, { reset: true }), /Replace fuse/)
  assert.match(device('counter', { count: 9 }, { reset: true }), /0 pulses/)
})

test('top-view pin diagrams follow the rotated terminals', () => {
  const p = part('relay', { x: 54, z: 48, turn: 1 })
  const html = render(createElement(PinMap, { p, labels: pinLabels(p.model)! }))
  assert.match(html, /grid-column:2;grid-row:3">NC<small>5, 5/)
  assert.match(html, /grid-column:2;grid-row:1">NO<small>5, 3/)
  assert.match(html, /grid-column:1;grid-row:1">Coil−<small>4, 3/)
})

test('changing the stand footprint holds one supply pin in place and checks the opposite edge', () => {
  const p = part('tube_12', { pan: 30, power: -2 })
  const wide = resizedStand(board(p), p, 24)!
  assert.equal(wide.model, 'tube_24')
  assert.equal(wide.power, -2)
  assert.equal(wide.pan, 30)
  assert.deepEqual(terminals(wide).slice(0, 2), terminals(p).slice(0, 2))
  const edge = { ...p, x: 12 }
  const fallback = resizedStand(board(edge), edge, 16)!
  assert.deepEqual(terminals(fallback).slice(2, 4), terminals(edge).slice(2, 4))
  assert.equal(resizedStand({ ...board(edge), cols: 3 }, edge, 16), undefined)
  assert.equal(resizedStand(board(p), { ...p, locked: true }, 16), undefined)
})

test('stand controls distinguish axes and inserts across the seven sizes', () => {
  const stand = (p: Part) => render(createElement(StandControls, { p, scene: board(p), edit, notice }))
  const glass = stand(part('panel_h_6', { reflectivity: 0.5, opacity: 0.3 }))
  assert.equal(glass.match(/role="option"/g)?.length, 7)
  assert.match(glass, /Pan · 0°/)
  assert.match(glass, /Transmission before tint · 35%/)
  assert.match(stand(part('panel_h_6', { absorption: 0.25 })), /Transmission before tint · 75%/)
  assert.doesNotMatch(glass, /Tilt|Lens power/)
  assert.doesNotMatch(stand(part('panel_v_12')), /Pan ·/)
  assert.match(stand(part('tube_12')), /Lens power · \+2.*Focal length · 48 px/)
  assert.match(stand(part('tube_12', { refractiveIndex: 2 })), /Focal length · 24 px/)
  assert.match(stand(part('tube_12', { refractiveIndex: 1 })), /No focus/)
  assert.match(stand(part('tube_12', { power: 0 })), /Flat glass/)
  assert.match(stand(part('tube_20', { power: -3 })), /Focal length · -32 px/)
  const empty = stand(part('panel_dual_12', { empty: true }))
  assert.match(empty, /Insert glass/)
  assert.doesNotMatch(empty, /Reflectivity|Opacity/)
})

test('fibre fittings can be edited at either end and occupy both sockets', () => {
  const source = part('laser', { x: 18, z: 18, fibre: { target: 'tube_12', links: 20, width: 3 } })
  const target = part('tube_12', { x: 54, z: 102 })
  const free = part('collimator')
  const fibre = (p: Part) =>
    render(createElement(FibreControls, { p, scene: board(source, target, free), edit, notice }))
  for (const end of [source, target]) {
    const html = fibre(end)
    assert.match(html, /Coupling · 90%/)
    assert.match(html, /20 links · 80 px/)
    assert.match(html, /Detach fibre/)
    assert.equal(html.match(/role="option"/g)?.length, 4)
  }
  assert.doesNotMatch(fibre(free), /value="laser"|value="tube_12"/)
  target.empty = true
  assert.match(fibre(source), /Insert the lens tube to reconnect/)
  assert.match(fibre(target), /Detach fibre/)
  source.fibre = undefined
  assert.match(fibre(free), /value="laser"/)
  assert.doesNotMatch(fibre(free), /value="tube_12"/)
})

test('permanent shafts expose load and inertia, coils start at their physical defaults', () => {
  const physics = (p: Part) =>
    render(createElement(PhysicsInspector, { p, editor: { board: board(p), notice }, update: edit }))
  for (const model of ['servo_b', 'servo_f', 'winch']) {
    const html = physics(part(model))
    assert.match(html, /Load.*Inertia/)
    assert.doesNotMatch(html, /Motor physics|>Axis</)
  }
  assert.match(physics(part('electromagnet')), /aria-label="Coil turns"[^>]*value="300"/)
})

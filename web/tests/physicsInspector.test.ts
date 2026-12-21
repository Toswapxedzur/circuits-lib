import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { drivers, PhysicsInspector } from '../src/PhysicsInspector'
import { VectorInput } from '../src/PhysicsInputs'
import { reconcile } from '../src/worldModel'
import type { Board, Part } from '../src/types'

const drive: Part = { model: 'motor', id: 'motor1', x: 12, y: 0, z: 0, turn: 0 }
const gear: Part = { ...drive, id: 'gear1', model: 'rotor', joint: 'gear', driver: drive.id, z: 48 }

function inspect(p: Part, others: Part[] = []) {
  const board: Board = { mode: '3d', cols: 16, rows: 16, title: 'Workshop', parts: [p, ...others] }
  const runtime = reconcile(board)
  if (runtime.rotors[p.id]) runtime.rotors[p.id] = { angle: Math.PI / 2, speed: 2 * Math.PI, torque: 0.025 }
  const editor = { board, runtime, notice: () => {} }
  return renderToStaticMarkup(createElement(PhysicsInspector, { p, editor, update: () => true }))
}

test('the driver picker omits the selected part and every dependent in a branched train', () => {
  const extra = { ...drive, id: 'second' }
  const parts = [drive, gear, { ...gear, id: 'spring', driver: gear.id }, { ...gear, id: 'idler' }, extra]
  assert.deepEqual(drivers(parts, drive.id), [extra])
  assert.deepEqual(
    drivers(parts, gear.id).map((p) => p.id),
    [drive.id, 'idler', 'second'],
  )
  const html = inspect(gear, [drive, extra])
  assert.match(html, /value="motor1" selected/)
  assert.match(html, /Speed × \(reversed\)/)
  assert.match(html, /60 rpm/)
  assert.match(html, /25 mN·m/)
  assert.match(html, /90°/)
  assert.match(inspect(drive, [gear]), /Motor physics · linked/)
})

test('rotary drives and spring anchors expose different editable quantities', () => {
  for (const model of ['motor', 'slowmotor', 'fan', 'generator']) {
    const part = { ...drive, model }
    assert.doesNotMatch(inspect(part), /Torque/)
    assert.match(inspect({ ...part, motor: true }), /Torque/)
  }
  const spring = inspect({ ...gear, joint: 'spring' }, [drive])
  assert.match(spring, /Starting position/)
  assert.match(spring, /Spring stiffness/)
  assert.doesNotMatch(spring, /Inertia|Torque/)
})

test('release is unavailable with an ejected cell, and loose bodies can always return', () => {
  const holder = { ...drive, model: 'battery' }
  assert.match(inspect({ ...holder, ejected: true }), /disabled=""[^>]*>Release part/)
  const loose = inspect({ ...holder, loose: true })
  assert.match(loose, /Return to board/)
  assert.doesNotMatch(loose, /Release part|Launch velocity/)
  assert.match(inspect({ ...drive, model: 'battery_cell' }), /Body · steel/)
})

test('light and material controls follow each part’s optical role', () => {
  const optic = (model: string) => inspect({ ...drive, model })
  assert.match(optic('laser'), /Light tint/)
  assert.match(optic('spotlight'), /Brightness/)
  assert.match(optic('lens'), /Refractive index/)
  assert.match(inspect({ ...drive, material: 'glass' }), /Refractive index/)
  for (const model of ['photo', 'solar_panel', 'photodiode']) {
    assert.match(optic(model), /Color filter/)
    assert.doesNotMatch(optic(model), /Light tint|Brightness/)
  }
})

test('current and launch velocity inputs keep signed XYZ values and separate bounds', () => {
  for (const name of ['flow', 'wind', 'impulse'] as const) {
    const html = renderToStaticMarkup(
      createElement(VectorInput, {
        label: 'Vector',
        name,
        value: [-5, 0, 9],
        notice: () => {},
        change: () => {},
      }),
    )
    const max = name === 'impulse' ? 120 : 100
    for (const [axis, value] of [
      ['X', -5],
      ['Y', 0],
      ['Z', 9],
    ]) {
      assert.match(
        html,
        new RegExp(`aria-label="Vector ${axis}"[^>]*min="-${max}" max="${max}"[^>]*value="${value}"`),
      )
    }
  }
})

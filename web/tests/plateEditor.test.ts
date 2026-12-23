import assert from 'node:assert/strict'
import test from 'node:test'
import { Ray, Vector3 } from 'three'
import { initialPlate, panelOf, validPanel, hasPost, panelRects } from '../src/panels'
import { cutPanel, resizePanel, reshape, materialize, panelAlongRay } from '../src/panelPlacement'
import { compare, createProject, sanitizeProject, working, validateProject } from '../src/history'
import { world, validate } from '../src/worlds'
import { reconcile } from '../src/worldModel'
import { invalidPlacementIndex } from '../src/board'
import { carryParts } from '../src/construction'
import { descendants, settleMounts } from '../src/mounts'
import { templates, saveTemplates } from '../src/slotDrag'
import type { Board, Part } from '../src/types'

const light: Part = { model: 'led_pink', id: 'lamp', x: 12, y: 0, z: 0, turn: 0 }
const b: Board = { title: 'Shop', mode: '3d', cols: 5, rows: 4, parts: [light] }
const converted = materialize(b, 'host')
const [plate, child] = converted.parts
const panel = panelOf(plate)

test('cutting a row, column and single cell removes solid material and studs', () => {
  const row = cutPanel(panel, 5, 'row'),
    col = cutPanel(row, 3, 'column'),
    s = cutPanel(col, 12, 'cell')
  assert.equal(s.holes?.length, 9)
  assert.equal(
    panelRects(s).reduce((n, r) => n + r.rows * r.cols, 0),
    11,
  )
  assert.equal(hasPost({ ...plate, panel: s }, 24, 24), false)
  assert.equal(hasPost({ ...plate, panel: s }, 24, 36), true)
  assert.deepEqual(resizePanel(s, 3, 3).holes, [3, 4, 5, 8])
  assert.equal(validPanel({ ...s, faces: 2 }), false)
  assert.equal(validPanel({ ...s, faces: 2, fixed: false }), true)
  assert.equal(
    invalidPlacementIndex({ ...converted, parts: [{ ...plate, panel: cutPanel(panel, 0, 'cell') }, child] }),
    1,
  )
  assert.equal(invalidPlacementIndex({ ...converted, parts: [{ ...plate, panel: s }, child] }), -1)
})
test('board settings, holes and face membership survive project clean, validation and diff', () => {
  const host = reshape(plate, { ...panel, fixed: false, faces: 2, finish: 'purple', holes: [7] })
  const next: Board = { ...converted, parts: [host, { ...child, under: true }] }
  const project = JSON.parse(JSON.stringify(sanitizeProject(createProject(world(next)))))
  validateProject(project)
  assert.deepEqual(working(project).board.parts[0].panel, host.panel)
  assert.equal(working(project).board.parts[1].under, true)
  for (const change of [
    { holes: [9] },
    { cols: 6 },
    { rows: 6 },
    { finish: 'yellow' as const },
    { faces: 1 as const },
  ]) {
    assert.equal(
      compare(next, { ...next, parts: [{ ...host, panel: { ...host.panel!, ...change } }, next.parts[1]] })
        .length,
      1,
    )
  }
  assert.equal(compare(next, { ...next, parts: [host, child] }).length, 1)
})
test('rotating a populated plate keeps its copied components on the new host', () => {
  const parts = carryParts(descendants(converted, [plate]), false).parts
  const ray = (x: number) => new Ray(new Vector3(x, 40, 12), new Vector3(0, -1, 0))
  const result = panelAlongRay(converted, parts, ray(108), 1)!
  assert.equal(result.valid, true)
  const [other, copy] = result.group!
  assert.notEqual(other.id, plate.id)
  assert.equal(copy.boardId, other.id)
  assert.equal(copy.turn, 1)
  assert.equal(hasPost(other, copy.x, copy.z), true)
  assert.equal(panelAlongRay(converted, parts, ray(24), 0)?.valid, false)
})
test('loose objects keep a reservation and release on the moving face', () => {
  const released = materialize({ ...b, parts: [{ ...light, loose: true }] }, 'host')
  validate(released)
  assert.equal(invalidPlacementIndex(released), -1)
  const host = reshape({ ...plate, y: 50 }, { ...panel, faces: 2, fixed: false })
  const under = { ...child, under: true as const }
  const before = { ...converted, parts: [host, under] }
  const runtime = reconcile(before)
  runtime.bodies.host.position[0] += 80
  const after = { ...converted, parts: [host, { ...under, loose: true }] }
  validate(after)
  const launched = reconcile(after, runtime, before)
  assert.equal(launched.bodies.lamp.position[0], 92)
  assert.ok(launched.bodies.lamp.position[1] < 48)
  const motor = { ...under, model: 'slowmotor', z: 12 }
  const rotor = {
    ...light,
    model: 'rotor',
    id: 'rotor',
    y: 12,
    z: 12,
    mount: { host: motor.id, port: 'shaft' },
  }
  const mounted = settleMounts({ ...before, parts: [host, motor, rotor], runtime })
  assert.equal(mounted.parts[2].y, 12)
  validate({ ...mounted, runtime: undefined })
})
test('individual inserts and boards reload as hotbar presets', () => {
  const values = new Map<string, string>()
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: (k: string) => values.get(k), setItem: (k: string, v: string) => values.set(k, v) },
  })
  try {
    const slots = {
      1: [{ ...light, model: 'tube_insert', power: 2 }],
      2: [{ ...initialPlate(b), id: 'base' }],
      3: [{ ...light, model: 'lens_insert', focalLength: 28 }],
    }
    assert.ok(saveTemplates(slots))
    assert.deepEqual(templates(), JSON.parse(JSON.stringify(slots)))
  } finally {
    Reflect.deleteProperty(globalThis, 'localStorage')
  }
})

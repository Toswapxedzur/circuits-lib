import assert from 'node:assert/strict'
import test from 'node:test'
import { PerspectiveCamera, Vector3 } from 'three'
import { devices } from '../src/board'
import type { Renderer } from '../src/render'
import { compile, createSolver } from '../src/sim/spice'
import type { Board, Device } from '../src/types'
import { viewport, type SceneProps } from '../src/viewport'
import {
  camerasKey,
  defaults,
  graphicsKey,
  loadBookmarks,
  loadGraphics,
  saveGraphics,
  pixelRatio,
  sunAngles,
  sunDirection,
} from '../src/viewSettings'
import { exported, imported, validate, world } from '../src/worlds'

const board: Board = { title: 'Conditions', mode: '3d', cols: 10, rows: 8, parts: [] }

test('conditions round-trip as world data, with bounded inputs and a positive sun height', () => {
  const sun = sunDirection(235, 28)
  const angles = sunAngles(sun)
  assert.ok(Math.abs(angles.azimuth - 235) < 1e-8)
  assert.ok(Math.abs(angles.altitude - 28) < 1e-8)
  const scene = { ...board, temperature: -40, ambient: 0.15, gravity: 4, sun }
  assert.deepEqual(imported(JSON.parse(exported(world(scene)))).board, scene)
  for (const patch of [
    { gravity: NaN },
    { gravity: 4.5 },
    { gravity: -1 },
    { temperature: -41 },
    { temperature: 126 },
    { ambient: -0.5 },
    { ambient: 1.5 },
    { sun: sunDirection(0, 0) },
  ])
    assert.throws(() => validate({ ...board, ...patch }))
  for (const [model, expected] of [
    ['photo', 75025],
    ['photodiode', 0.0025],
    ['solar_panel', 0.25],
  ] as const) {
    const part = { id: 'p', x: 24, y: 0, z: 24, turn: 0, model, control: 0.5 }
    assert.equal(devices({ ...board, parts: [part], ambient: 0.5 })[0].params[0], expected)
  }
})

test('ngspice applies temperature to series resistances, including sensor correction and restart', async () => {
  const xz = [0, 0, 12, 0]
  const plan: Device[] = [
    { id: 'b', kind: 'BATTERY', xz, params: [5, 0] },
    { id: 'lamp', kind: 'RESISTOR', xz, params: [50] },
    {
      id: 'p',
      kind: 'RESISTOR',
      xz,
      params: [75025],
      optical: { kind: 'photo', base: 0.25, links: [{ id: 'lamp', weight: 0.75 }] },
    },
  ]
  for (const temp of [-45, 200, NaN]) assert.throws(() => compile(plan, temp))
  const solver = await createSolver()
  for (const temp of [125, -40, undefined]) {
    solver.configure(plan, temp)
    const gain = 1 / (1 + 0.0001 * ((temp ?? 27) - 27))
    const light = Math.min(1, 0.25 + 0.75 * gain)
    const adjusted = (5 * gain) / (100 + 99900 * (1 - light))
    for (const feedback of [undefined, { p: 1 }]) {
      const readings = await solver.solve({}, feedback)
      assert.ok(Math.abs(readings.p.current - adjusted) < 1e-7)
      assert.ok(Math.abs(readings.lamp.current - gain * 0.1) < 1e-7)
    }
  }
})

test('old default backdrops brighten while explicit colors survive reloads', (t) => {
  const old = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  const data = new Map<string, string>()
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => data.get(key),
      setItem: (key: string, value: string) => data.set(key, value),
    },
  })
  t.after(() => {
    if (old) Object.defineProperty(globalThis, 'localStorage', old)
    else Reflect.deleteProperty(globalThis, 'localStorage')
  })
  const options = { ...defaults, plate: '#ff0088', contact: false }
  const previous = { ...options, background: '#1c202a' }
  data.set(graphicsKey, JSON.stringify(previous))
  assert.deepEqual(loadGraphics(), options)
  assert.notEqual(loadGraphics().background, previous.background)
  const custom = { ...options, background: '#24293a' }
  data.set(graphicsKey, JSON.stringify(custom))
  assert.deepEqual(loadGraphics(), custom)
  saveGraphics(previous)
  assert.deepEqual(loadGraphics(), previous)
})

test('local graphics and named camera recall preserve fit offset and project in CSS pixels', (t) => {
  const entries = new Map<string, string>()
  let frame: FrameRequestCallback
  const globals = {
    window: new EventTarget(),
    document: { createElement: () => ({ remove() {} }) },
    requestAnimationFrame: (next: FrameRequestCallback) => {
      frame = next
      return 1
    },
    cancelAnimationFrame() {},
    localStorage: { getItem: (key: string) => entries.get(key) },
  }
  for (const [key, value] of Object.entries(globals)) {
    const old = Object.getOwnPropertyDescriptor(globalThis, key)
    Object.defineProperty(globalThis, key, { value, configurable: true })
    t.after(() => {
      if (old) Object.defineProperty(globalThis, key, old)
      else Reflect.deleteProperty(globalThis, key)
    })
  }
  const options = { ...defaults, quality: 'Fast', plate: '#dd9955', contact: false }
  entries.set(graphicsKey, JSON.stringify(options))
  assert.ok(pixelRatio('Fast', 1) < pixelRatio('Balanced', 1))
  assert.ok(pixelRatio('Balanced', 2) < pixelRatio('Fine', 2))
  const canvas = Object.assign(new EventTarget(), {
    parentElement: { append() {} },
    clientHeight: 600,
    clientWidth: 800,
    getBoundingClientRect: () => ({ width: 800, height: 600, left: 20, top: 40 }),
  }) as unknown as HTMLCanvasElement
  const camera = new PerspectiveCamera()
  const renderer = {
    camera,
    dispose() {},
    draw() {},
    setOptions({ graphics }: { graphics?: unknown }) {
      if (graphics) assert.deepEqual(graphics, options)
    },
  } as unknown as Renderer
  let current = board
  const viewport3D = viewport(canvas, renderer, () => ({ board: current, resetView: 0 }) as SceneProps)
  frame!(performance.now())
  const saved = viewport3D.capture()!
  const screen = viewport3D.projectPoint(54, 2, 42)!
  const ndc = new Vector3(54, 2, 42).project(camera)
  assert.deepEqual(screen, [420 + ndc.x * 400, 340 - ndc.y * 300])
  assert.equal(viewport3D.projectPoint(54, 2, 50000), null)
  entries.set(
    camerasKey('a'),
    JSON.stringify([
      { ...saved, name: 'Front' },
      { ...saved, name: 'Bad', distance: 0 },
    ]),
  )
  assert.equal(loadBookmarks('a').length, 1)
  assert.deepEqual(loadBookmarks('b'), [])
  viewport3D.view('top')
  assert.notDeepEqual(viewport3D.capture(), saved)
  viewport3D.restore(loadBookmarks('a')[0])
  assert.deepEqual(viewport3D.capture(), saved)
  assert.deepEqual(viewport3D.projectPoint(54, 2, 42), screen)
  // A finish-only edit keeps the current camera. Resizing, including
  // undo and redo, fits the new plate even without an explicit reset.
  viewport3D.view('closer')
  const close = viewport3D.capture()
  current = { ...board, finish: 'red' }
  frame!(performance.now())
  assert.deepEqual(viewport3D.capture(), close)
  const large = { ...board, cols: 24, rows: 14 }
  for (current of [large, board, large]) {
    frame!(performance.now())
    assert.deepEqual(viewport3D.capture()!.target, [(current.cols - 1) * 6, 2, (current.rows - 1) * 6])
    for (const x of [-6, current.cols * 12 - 6])
      for (const z of [-6, current.rows * 12 - 6]) assert.ok(viewport3D.projectPoint(x, -2, z))
  }
  current = { ...board, cols: 1, rows: 1, parts: [{ model: 'cover', id: 'p', x: 0, y: 0, z: 0, turn: 0 }] }
  frame!(performance.now())
  for (const x of [-10.5, 10.5]) for (const z of [-8.5, 8.5]) assert.ok(viewport3D.projectPoint(x, 7, z))
  entries.set(graphicsKey, '{')
  assert.deepEqual(loadGraphics(), defaults)
  viewport3D.dispose()
})

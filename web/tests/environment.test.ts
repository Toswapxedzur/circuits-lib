import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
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
  displaySun,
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
  const visual = { ...options, scenery: 'snow' as const, cover: 0, groundOpacity: 1.75, weatherPaused: true }
  saveGraphics(visual)
  assert.deepEqual(loadGraphics(), visual)
  data.set(
    graphicsKey,
    JSON.stringify({ ...options, scenery: 'constructor', cover: -2, groundOpacity: 2, weatherPaused: 'no' }),
  )
  assert.deepEqual(loadGraphics(), options)
  const legacy = { ...custom, scenery: undefined }
  data.set(graphicsKey, JSON.stringify(legacy))
  assert.equal(loadGraphics().scenery, 'plain')
  saveGraphics(previous)
  assert.deepEqual(loadGraphics(), previous)
})

test('local graphics and named camera recall preserve fit offset and project in CSS pixels', (t) => {
  const entries = new Map<string, string>()
  let frame: FrameRequestCallback
  const globals = {
    window: new EventTarget(),
    Element: class {},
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
  let blocked = false
  const viewport3D = viewport(
    canvas,
    renderer,
    () => ({ board: current, resetView: 0, blocked }) as SceneProps,
  )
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
  const key = (type: string, modifiers = {}) => {
    window.dispatchEvent(Object.assign(new Event(type), { code: 'KeyZ', key: 'z', ...modifiers }))
    frame!(performance.now())
  }
  key('keydown', { metaKey: true })
  key('keydown', { ctrlKey: true })
  assert.equal(camera.zoom, 1)
  key('keydown')
  key('keydown', { repeat: true })
  assert.equal(camera.zoom, 2)
  const magnified = viewport3D.projectPoint(54, 2, 42)!
  assert.ok(Math.abs(magnified[0] - 420 - 2 * (screen[0] - 420)) < 1e-6)
  assert.ok(Math.abs(magnified[1] - 340 - 2 * (screen[1] - 340)) < 1e-6)
  for (const ctrlKey of [true, false]) {
    canvas.dispatchEvent(Object.assign(new Event('wheel'), { deltaY: -120, ctrlKey }))
    frame!(performance.now())
    assert.equal(camera.zoom, 2)
    assert.deepEqual(viewport3D.capture(), saved)
  }
  key('keyup')
  assert.equal(camera.zoom, 1)
  assert.deepEqual(viewport3D.projectPoint(54, 2, 42), screen)
  key('keydown', { key: 'y', code: 'KeyZ' })
  assert.equal(camera.zoom, 1)
  key('keyup', { key: 'y', code: 'KeyZ' })
  key('keydown', { key: 'Z', code: 'KeyY' })
  assert.equal(camera.zoom, 2)
  key('keyup', { key: 'y', code: 'KeyY' })
  assert.equal(camera.zoom, 1)
  key('keydown')
  key('blur')
  assert.equal(camera.zoom, 1)
  key('keydown')
  blocked = true
  frame!(performance.now())
  blocked = false
  frame!(performance.now())
  assert.equal(camera.zoom, 1)
  assert.deepEqual(viewport3D.capture(), saved)
  // A finish-only edit keeps the current camera. Resizing, including
  // undo and redo, fits the new plate even without an explicit reset.
  viewport3D.view('top')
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
  current = {
    ...board,
    parts: [{ id: 'p', model: 'battery_cell', turn: 0, x: 24, y: 1, z: 24, free: true, loose: true }],
    runtime: {
      bodies: {
        p: { position: [-330, 4, 121], rotation: [0, 0, 0, 1], velocity: [0, 0, 0], angular: [0, 0, 0] },
      },
      rotors: {},
      reeds: {},
    },
  }
  for (const view of ['fit', 'top', 'horizon'] as const) {
    viewport3D.view(view)
    assert.ok(viewport3D.projectPoint(-330, 4, 121))
    assert.ok(viewport3D.projectPoint(108, 0, 84))
  }
  assert.ok(Math.abs(viewport3D.capture()!.elevation - (8.6 * Math.PI) / 180) < 1e-6)
  entries.set(graphicsKey, '{')
  assert.deepEqual(loadGraphics(), defaults)
  viewport3D.dispose()
})

test('fixed-eye look and vertical controls keep placement, pan and selection separate', (t) => {
  let frame: FrameRequestCallback
  const root = new EventTarget()
  const globals = {
    window: root,
    Element: class {},
    HTMLElement: class {},
    document: { createElement: () => ({ remove() {}, style: {} }), elementFromPoint: () => null },
    requestAnimationFrame: (next: FrameRequestCallback) => {
      frame = next
      return 1
    },
    cancelAnimationFrame() {},
  }
  for (const [key, value] of Object.entries(globals)) {
    const old = Object.getOwnPropertyDescriptor(globalThis, key)
    Object.defineProperty(globalThis, key, { value, configurable: true })
    t.after(() => {
      if (old) Object.defineProperty(globalThis, key, old)
      else Reflect.deleteProperty(globalThis, key)
    })
  }
  const canvas = Object.assign(new EventTarget(), {
    parentElement: { append() {} },
    setPointerCapture() {},
    clientWidth: 800,
    clientHeight: 600,
    getBoundingClientRect: () => ({ width: 800, height: 600, left: 0, top: 0 }),
  }) as unknown as HTMLCanvasElement
  let edits = 0,
    boxes = 0,
    onHandle = false
  const props = {
    board,
    tool: '',
    turn: 0,
    terminal: 0,
    select() {},
    change() {
      edits++
    },
    selectMany() {
      boxes++
    },
    notice() {},
  } as unknown as SceneProps
  const camera = new PerspectiveCamera()
  const controller = viewport(
    canvas,
    {
      camera,
      dispose() {},
      draw() {},
      setOptions() {},
      touching() {
        return []
      },
      pick() {
        return onHandle ? { id: 'gen', channel: 'crank', point: new Vector3() } : null
      },
    } as unknown as Renderer,
    () => props,
  )
  let now = performance.now()
  const tick = (dt = 40) => {
    frame((now += dt))
    return controller.capture()!
  }
  const initial = tick()
  const eye = camera.position.clone()
  function key(code: string, held: boolean) {
    const e = Object.assign(new Event(held ? 'keydown' : 'keyup', { cancelable: true }), { code })
    root.dispatchEvent(e)
    return e.defaultPrevented
  }
  function drag(modifiers: Record<string, unknown> = {}, move = true) {
    for (const type of move ? ['pointerdown', 'pointermove', 'pointerup'] : ['pointerdown', 'pointerup']) {
      canvas.dispatchEvent(
        Object.assign(new Event(type), {
          pointerId: 1,
          button: 0,
          clientX: type === 'pointerdown' ? 400 : 440,
          clientY: 300,
          ...modifiers,
        }),
      )
    }
  }
  drag()
  const orbit = tick()
  assert.notEqual(orbit.yaw, initial.yaw)
  assert.deepEqual(camera.position, eye)
  assert.equal(boxes, 0)
  drag({ button: 2 })
  assert.equal(tick().yaw, orbit.yaw)
  drag({ metaKey: true })
  drag({ ctrlKey: true })
  assert.equal(boxes, 2)
  assert.equal(tick().yaw, orbit.yaw)
  key('ShiftRight', true)
  const down = tick(500)
  assert.ok(down.target[1] < orbit.target[1])
  key('ShiftRight', false)
  drag({ altKey: true })
  const pan = tick()
  assert.notDeepEqual(pan.target, down.target)
  assert.ok(key('Space', true))
  const high = tick()
  assert.ok(high.target[1] > pan.target[1])
  key('Space', false)
  key('ShiftLeft', true)
  const low = tick()
  assert.ok(low.target[1] < high.target[1])
  root.dispatchEvent(new Event('blur'))
  assert.deepEqual(tick().target, low.target)
  controller.restore(initial)
  const start = camera.position.clone()
  for (const [type, clientY] of [
    ['pointerdown', 100],
    ['pointermove', 550],
    ['pointerup', 550],
  ] as const)
    canvas.dispatchEvent(Object.assign(new Event(type), { pointerId: 2, button: 0, clientX: 400, clientY }))
  const inverted = tick()
  assert.ok(inverted.elevation > Math.PI / 2)
  assert.deepEqual(camera.position, start)
  const look = camera.getWorldDirection(new Vector3())
  controller.restore(inverted)
  assert.ok(camera.position.distanceTo(start) < 1e-8)
  assert.ok(camera.getWorldDirection(new Vector3()).distanceTo(look) < 1e-8)
  controller.restore(initial)
  props.tool = 'lamp'
  drag()
  assert.notEqual(controller.capture()!.yaw, initial.yaw)
  assert.equal(edits, 0)
  drag({}, false)
  assert.equal(edits, 1)

  // Pressing the crank never enters move or camera drag mode. A cancelled
  // pointer, loss of focus, and disposing the scene all release the drive.
  const rates: number[] = []
  props.tool = ''
  props.board = { ...board, parts: [{ id: 'gen', model: 'generator', x: 36, z: 30, y: 0, turn: 0 }] }
  props.crank = (_id, rate) => rates.push(rate)
  const pointer = (type: string, clientX = 400) =>
    canvas.dispatchEvent(Object.assign(new Event(type), { pointerId: 4, button: 0, clientX, clientY: 300 }))
  const before = tick()
  onHandle = true
  pointer('pointerdown')
  pointer('pointermove', 435)
  assert.equal(tick().yaw, before.yaw)
  pointer('pointercancel')
  pointer('pointerdown')
  root.dispatchEvent(new Event('blur'))
  pointer('pointerdown')
  pointer('lostpointercapture')
  pointer('pointerdown')
  controller.dispose()
  assert.deepEqual(rates, [0.75, 0, 0.75, 0, 0.75, 0, 0.75, 0])
  assert.equal(edits, 1)
})

test('adding the temporary cursor preserves customized shortcut letters', async (t) => {
  const { readKeys } = await import('../src/Shortcuts')
  const old = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  const prior = { parts: 'q', rotate: 'r', fit: 'f', lab: 'i', history: 'b', present: 'p' }
  Object.defineProperty(globalThis, 'localStorage', {
    value: { getItem: () => JSON.stringify(prior) },
    configurable: true,
  })
  t.after(() => {
    if (old) Object.defineProperty(globalThis, 'localStorage', old)
    else Reflect.deleteProperty(globalThis, 'localStorage')
  })
  const { cursor, zoom, ...other } = readKeys()
  assert.equal(zoom, 'z')
  assert.deepEqual(other, prior)
  assert.equal(cursor, 'v')
  prior.rotate = 'z'
  assert.equal(readKeys().rotate, 'z')
  assert.equal(readKeys().zoom, 'c')
})

import { bayYaw, glassOrigin, presets, supportHeight, groundY } from '../src/scenery'

test('Open Bay surrounds a full turn and places the sun and moon above the passes', () => {
  const read: (bytes: Buffer) => { data: Buffer; width: number; height: number } = createRequire(
    import.meta.url,
  )('pngjs').PNG.sync.read
  const map = read(readFileSync(new URL('../src/render/bay/relief.png', import.meta.url)))
  assert.deepEqual([map.width, map.height], [2048, 96])
  const crest = Array.from({ length: map.width }, (_, x) => {
    let y = 0
    while (map.data[4 * (y * map.width + x)]) y++
    assert.ok(y >= 12 && y < map.height, `incomplete ridge at column ${x}`)
    return y
  })
  for (const turn of [0, map.width / 2])
    assert.ok(Math.abs(crest[turn] - crest[(turn + map.width - 1) % map.width]) <= 1)
  const step = (2 * Math.PI) / map.width
  for (const name of ['morning', 'sunset', 'night', 'snow'] as const) {
    const [x, y, z] = displaySun(undefined, name)
    const bearing = Math.atan2(x, -z) + bayYaw
    const elevation = Math.atan2(y, Math.hypot(x, z))
    assert.ok(Math.abs(bearing - presets[name].x) < 1e-8)
    assert.ok(Math.abs(elevation - presets[name].y) < 1e-8)
    const col = (map.width + Math.floor(bearing / step)) % map.width
    assert.ok(elevation - 0.035 > crest[col] * step, name)
  }
})

test('Open Bay direction, slab edges and glass phase are stable in world coordinates', () => {
  for (const name of Object.keys(presets) as (keyof typeof presets)[]) {
    const direction = displaySun(undefined, name)
    assert.ok(direction[1] > 0)
    assert.deepEqual(displaySun([1, 1, 1], name), [1, 1, 1])
  }
  assert.notDeepEqual(displaySun(undefined, 'morning'), displaySun(undefined, 'sunset'))
  assert.equal(supportHeight(board, -6, 0), 0)
  assert.equal(supportHeight(board, -6.01, 0), groundY)
  assert.equal(supportHeight(board, 0, board.rows * 12 - 5), groundY)
  for (const n of [-1, 1]) assert.equal(glassOrigin(n * (672 * 1e6 + 12.25)), n * 12.25)
})

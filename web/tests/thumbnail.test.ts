import test from 'node:test'
import assert from 'node:assert/strict'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { Box3, PerspectiveCamera, Vector3 } from 'three'
import { devices } from '../src/board'
import { createSolver } from '../src/sim/spice'
import { flatDemo, partAt, wire } from '../src/flat/circuit'
import { fitThumbnail } from '../src/thumbnails/fit'
import { layout, Schematic } from '../src/thumbnails/Schematic'
import { preview } from '../src/thumbnails/queue'
import { world } from '../src/worlds'
import type { Readings } from '../src/types'

test('full thumbnail fit keeps the slab, tall parts and swept handles centered during hover and resize', () => {
  const camera = new PerspectiveCamera()
  for (const [w, h, d] of [
    [180, 33, 120],
    [60, 440, 96],
    [50000, 10, 60],
    [60, 10, 50000],
  ]) {
    const bounds = new Box3(new Vector3(-18, -2, -18), new Vector3(w, h, d))
    for (const aspect of [0.5, 1, 1.6, 3.2]) {
      for (const seconds of [0, 2, 5]) {
        fitThumbnail(camera, bounds, aspect, seconds)
        const box = new Box3()
        for (const x of [bounds.min.x, bounds.max.x])
          for (const y of [bounds.min.y, bounds.max.y])
            for (const z of [bounds.min.z, bounds.max.z])
              box.expandByPoint(new Vector3(x, y, z).project(camera))
        assert.ok(box.min.z > -1 && box.max.z < 1)
        assert.ok(Math.abs(box.min.x + box.max.x) < 1e-6)
        assert.ok(Math.abs(box.min.y + box.max.y) < 1e-6)
        assert.ok(Math.abs(Math.max(box.max.x, box.max.y) - 0.91) < 1e-6)
      }
    }
  }
})

test('schematics show real symbols, junctions, simulated light and animated wire current only when live', async () => {
  const board = flatDemo()
  const solver = await createSolver()
  solver.configure(devices(board))
  const readings = await solver.solve({})
  const image = (live: boolean) => renderToStaticMarkup(createElement(Schematic, { board, readings, live }))
  assert.equal(layout(board).pins.length, 2)
  assert.match(image(false), /#ffe081/)
  assert.match(image(false), /animation-play-state:paused/)
  assert.match(image(true), /animation-play-state:running/)
  assert.match(image(true), /data-id="w11".*flat-flow/)
  const empty = { ...board, parts: [] }
  assert.doesNotMatch(layout(empty).viewBox, /Infinity|NaN/)
  const wide = { ...board, parts: [wire('a', [-100, 20], [57, 20]), partAt('b', 'lamp', [65, 20])] }
  assert.equal(layout(wide).viewBox, '-104 10 181 20')
})

test('live simulations are isolated, queued one at a time and rewound from cache on pointer exit', async () => {
  const saved = world({ ...flatDemo(), temperature: 35 })
  saved.charges = { cap: 7 }
  const initial = structuredClone(saved)
  const frames: Readings[] = []
  const calls: { version: number; charges: { cap: number }; temperature: number }[] = []
  const ticks: FrameRequestCallback[] = []
  class Solver {
    onmessage!: (event: { data: { version: number; readings: Readings } }) => void
    postMessage(data: (typeof calls)[number]) {
      calls.push(data)
      this.onmessage({
        data: {
          version: data.version,
          readings: { cap: { current: 0, voltage: 0, charge: data.charges.cap + 1 } },
        },
      })
    }
    terminate() {}
  }
  const browser = {
    Worker: Solver,
    requestAnimationFrame: (f: FrameRequestCallback) => ticks.push(f),
    window: { clearTimeout, setTimeout: (f: () => void, ms: number) => setTimeout(f, ms).unref() },
  }
  const old = Object.getOwnPropertyDescriptors(globalThis)
  Object.assign(globalThis, browser)
  try {
    const target = {
      world: saved,
      live: true,
      canvas: null,
      failed: () => assert.fail('unexpected preview failure'),
      schematic: (r: Readings) => frames.push(r),
    }
    const stop = preview(target)
    const cancel = preview({ ...target, live: false, world: world(flatDemo()) })
    cancel()
    assert.equal(ticks.length, 1)
    await ticks.shift()!(100)
    await ticks.shift()!(151)
    assert.deepEqual(
      calls.map((c) => c.charges.cap),
      [7, 8],
    )
    assert.equal(calls[0].temperature, 35)
    assert.equal(calls[0].version, calls[1].version)
    stop()
    const restore = preview({ ...target, live: false })
    await ticks.shift()!(220)
    restore()
    assert.deepEqual(
      frames.map((f) => f.cap.charge),
      [8, 9, 8],
    )
    assert.equal(ticks.length, 0)
    assert.deepEqual(saved, initial)
  } finally {
    for (const key of Object.keys(browser)) {
      if (old[key]) Object.defineProperty(globalThis, key, old[key])
      else Reflect.deleteProperty(globalThis, key)
    }
  }
})

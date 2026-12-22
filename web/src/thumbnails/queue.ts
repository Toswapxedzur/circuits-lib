import type { Box3 } from 'three'
import { devices } from '../board'
import { createRenderer, type Renderer } from '../render'
import type { Board, Readings } from '../types'
import { feedbackOf, type World } from '../worlds'
import { fitThumbnail } from './fit'

interface Target {
  world: World
  live: boolean
  canvas: HTMLCanvasElement | null
  schematic: (readings: Readings) => void
  failed: () => void
}
interface Job extends Target {
  version: number
  due: number
  started: number
  board?: Board
  steady?: Readings
  feedback: Pick<World, 'charges' | 'lights'>
}

const queue = new Set<Job>()
let nextVersion = 0
let worker: Worker | undefined
let configured = -1
let cancelStep: (() => void) | undefined
let stage: HTMLCanvasElement | undefined
let renderer: Promise<Renderer> | undefined
let seconds = 0
const size = {
  width: 1,
  height: 1,
  pixelRatio: 1,
  fit(camera: Renderer['camera'], bounds: Box3) {
    fitThumbnail(camera, bounds, size.width / size.height, seconds)
  },
}

// One worker owns one configured circuit at a time. No sessions, network
// rooms or storage writes. Never commit preview feedback to the input world.
async function solve(job: Job): Promise<Readings> {
  if (job.steady) return job.steady
  if (!job.world.board.parts.length) return {}
  const engine = (worker ??= new Worker(new URL('../sim/worker.ts', import.meta.url), { type: 'module' }))
  const { version, feedback } = job
  const circuit =
    configured === version ? undefined : devices({ ...job.world.board, runtime: job.world.runtime })
  return new Promise((resolve, reject) => {
    const done = () => {
      engine.onmessage = engine.onerror = null
      cancelStep = undefined
      clearTimeout(watch)
    }
    const fail = () => {
      done()
      engine.terminate()
      worker = undefined
      configured = -1
      reject(Error('Preview simulation unavailable'))
    }
    const watch = window.setTimeout(fail, 10000)
    cancelStep = engine.onerror = fail
    engine.onmessage = ({ data }) => {
      if (data.error || data.version !== version) return fail()
      done()
      configured = version
      resolve(data.readings)
    }
    try {
      engine.postMessage({ version, devices: circuit, temperature: job.world.board.temperature, ...feedback })
    } catch {
      fail()
    }
  })
}

function copy(target: HTMLCanvasElement, source: HTMLCanvasElement) {
  target.getContext('2d')!.drawImage(source, 0, 0, target.width, target.height)
}

// Different designs (especially copies) can share part IDs. Keep their
// bindings, drive links and saved poses together in the shared renderer.
export function previewBoard({ board, runtime }: World, prefix: string): Board {
  function renamed<V>(entries: Record<string, V>) {
    return Object.fromEntries(Object.entries(entries).map(([id, value]) => [prefix + id, value]))
  }
  return {
    ...board,
    parts: board.parts.map((p) => ({
      ...p,
      id: prefix + p.id,
      ...(p.lead && {
        lead: {
          ...p.lead,
          ends: p.lead.ends.map((e) => (e.target ? { ...e, target: prefix + e.target } : e)),
        },
      }),
      driver: p.driver && prefix + p.driver,
      ...(p.mount && { mount: { ...p.mount, host: prefix + p.mount.host } }),
      ...(p.fibre && { fibre: { ...p.fibre, target: prefix + p.fibre.target } }),
    })),
    runtime: runtime && {
      bodies: renamed(runtime.bodies),
      ...(runtime.cords && { cords: renamed(runtime.cords) }),
      rotors: renamed(runtime.rotors),
      reeds: renamed(runtime.reeds),
      ...(runtime.instruments && { instruments: renamed(runtime.instruments) }),
      ...(runtime.tripped && { tripped: renamed(runtime.tripped) }),
    },
  }
}

function draw(job: Job, view: Renderer, readings: Readings, now: number) {
  const target = job.canvas!
  const prefix = job.version + '_'
  job.board ??= previewBoard(job.world, prefix)
  const lights: Readings = {}
  for (const [id, value] of Object.entries(readings)) lights[prefix + id] = value
  size.width = target.width
  size.height = target.height
  seconds = job.started ? (now - job.started) / 1000 : 0
  view.draw(job.board, lights, null, false, null, 0.05, job.live && !!job.started)
  copy(target, stage!)
}

// Keep a small LRU of first frames for scrolling, filtering and hover exit.
// A new immutable world snapshot always gets a fresh solve.
const stills = new Map<World, { image?: HTMLCanvasElement; readings: Readings }>()
function remember(job: Job, readings: Readings) {
  const image = job.canvas?.cloneNode() as HTMLCanvasElement | undefined
  if (image) copy(image, job.canvas!)
  stills.delete(job.world)
  stills.set(job.world, { image, readings })
  if (stills.size > 24) stills.delete(stills.keys().next().value!)
}

let pending = false
let lastLive = false
function schedule() {
  if (!pending && queue.size) {
    pending = true
    requestAnimationFrame(pump)
  }
}

async function pump(now: number) {
  const ready = [...queue].filter((job) => job.due <= now)
  // Alternate under load so one slow live preview cannot starve the gallery.
  const job = ready.find((item) => item.live !== lastLive) ?? ready[0]
  try {
    if (!job) return
    lastLive = job.live
    if (job.canvas && !renderer) {
      stage = document.createElement('canvas')
      renderer = createRenderer(stage, size)
    }
    const [readings, view] = await Promise.all([
      solve(job).catch(() => {
        // A broken circuit should still have an unpowered preview.
        job.live = false
        return {}
      }),
      job.canvas ? renderer?.catch(() => null) : undefined,
    ])
    if (!queue.delete(job)) return
    if (view === null) {
      job.failed()
      return
    }
    if (view) draw(job, view, readings, now)
    else job.schematic(readings)
    if (!job.started) remember(job, readings)
    if (job.live) {
      job.feedback = feedbackOf({ readings, tick: 0, ms: 0 })
      // The solver only carries capacitor charge and optical feedback
      // between ticks. Steady circuits still have spinning shafts and CSS flow.
      if (!job.feedback.lights && !Object.keys(job.feedback.charges).length) {
        if (!job.canvas) return
        job.steady = readings
      }
      job.started ||= now
      job.due = now + 50
      queue.add(job)
    }
  } catch {
    if (job) {
      queue.delete(job)
      job.failed()
    }
  } finally {
    pending = false
    schedule()
  }
}

let clients = 0
let idle = 0
export function preview(target: Target) {
  const { world, canvas, live } = target
  window.clearTimeout(idle)
  clients++
  const job: Job = {
    ...target,
    version: ++nextVersion,
    started: 0,
    due: 0,
    feedback: { charges: world.charges, lights: world.lights },
  }
  const still = stills.get(world)
  if (
    !live &&
    still &&
    (!canvas || (canvas.width === still.image?.width && canvas.height === still.image.height))
  ) {
    stills.delete(world)
    stills.set(world, still)
    if (canvas) copy(canvas, still.image!)
    else target.schematic(still.readings)
  } else {
    queue.add(job)
    schedule()
  }
  let stopped = false
  return () => {
    if (stopped) return
    stopped = true
    queue.delete(job)
    if (--clients === 0) {
      idle = window.setTimeout(() => {
        cancelStep?.()
        worker?.terminate()
        worker = undefined
        configured = -1
        const canvas = stage
        void renderer?.then(
          (view) => {
            view.dispose()
            canvas?.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext()
          },
          () => {},
        )
        renderer = stage = undefined
        stills.clear()
      }, 1000)
    }
  }
}

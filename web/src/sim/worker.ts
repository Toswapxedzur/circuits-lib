import { LightingEncoder, transfer } from '../render/lightingFrame'
import { TracePool } from './tracePool'
import { createSolver } from './spice'
import { cableUpdates } from '../cables'
import { Live } from './live'
import type { Board, Device, Charges, PhysicalState, Readings } from '../types'
import type { LightLevels } from '../worlds'

type Step = {
  board?: Board
  runtime?: PhysicalState
  readings?: Readings
  physics?: boolean
  render?: boolean
  devices?: Device[]
  charges: Charges
  lights?: LightLevels
  version: number
  temperature?: number
}
const pool = new TracePool()
const ready = createSolver()
let board: Board | undefined, clocks: PhysicalState['cords']
let lastVersion = -1
let lighting: LightingEncoder | undefined
let live: Live | undefined
// Main thread sends at most one request at a time, even during rapid edits.
self.onmessage = async ({ data }: { data: Step }) => {
  try {
    const engine = await ready
    const start = performance.now()
    if (data.version !== lastVersion) {
      if (data.board) {
        live ??= new Live(engine, undefined, (board, readings) => pool.prepare(board, readings))
        board = data.board
        lighting = data.render && board.mode === '3d' ? new LightingEncoder() : undefined
        clocks = data.runtime?.cords
        live.configure(data.board, data.runtime, data.readings)
      } else if (data.devices) {
        // Static library previews send a precomputed circuit.
        engine.configure(data.devices, data.temperature)
      } else throw Error('Missing circuit')
      lastVersion = data.version
    }
    const result = live
      ? data.physics
        ? await live.physics()
        : await live.solve(data.charges, data.lights)
      : { readings: await engine.solve(data.charges, data.lights) }
    if ('released' in result && result.released) board = result.released
    const runtime = 'runtime' in result ? result.runtime : undefined
    const cables = board && runtime ? cableUpdates({ ...board, runtime }, clocks) : []
    clocks = runtime?.cords
    const light =
      lighting && board && 'readings' in result && result.readings
        ? lighting.encode({ ...board, runtime }, result.readings)
        : undefined
    self.postMessage(
      {
        light,
        ...result,
        cables,
        ms: performance.now() - start,
        version: lastVersion,
        info: engine.info,
      },
      { transfer: light ? transfer(light) : [] },
    )
  } catch (e) {
    self.postMessage({ error: e instanceof Error ? e.message : 'Solver failed', version: data.version })
  }
}

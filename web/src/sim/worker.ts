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
  devices?: Device[]
  charges: Charges
  lights?: LightLevels
  version: number
  temperature?: number
}
const ready = createSolver()
let board: Board | undefined, clocks: PhysicalState['cords']
let lastVersion = -1
let live: Live | undefined
// Main thread sends at most one request at a time, even during rapid edits.
self.onmessage = async ({ data }: { data: Step }) => {
  try {
    const engine = await ready
    const start = performance.now()
    if (data.version !== lastVersion) {
      if (data.board) {
        live ??= new Live(engine)
        board = data.board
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
    const runtime = 'runtime' in result ? result.runtime : undefined
    const cables = board && runtime ? cableUpdates({ ...board, runtime }, clocks) : []
    clocks = runtime?.cords
    self.postMessage({
      ...result,
      cables,
      ms: performance.now() - start,
      version: lastVersion,
      info: engine.info,
    })
  } catch (e) {
    self.postMessage({ error: e instanceof Error ? e.message : 'Solver failed', version: data.version })
  }
}

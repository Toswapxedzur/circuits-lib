import { createSolver } from './spice'
import type { Device, Charges } from '../types'

const ready = createSolver()
let lastVersion = -1
// Main thread sends at most one request at a time, even during rapid edits.
self.onmessage = async ({ data }: { data: { devices?: Device[]; charges: Charges; version: number } }) => {
  try {
    const engine = await ready
    const start = performance.now()
    if (data.version !== lastVersion) {
      if (!data.devices) throw Error('Missing circuit')
      engine.configure(data.devices)
      lastVersion = data.version
    }
    const readings = await engine.solve(data.charges)
    self.postMessage({ readings, ms: performance.now() - start, version: lastVersion, info: engine.info })
  } catch (e) {
    self.postMessage({ error: e instanceof Error ? e.message : 'Solver failed', version: data.version })
  }
}

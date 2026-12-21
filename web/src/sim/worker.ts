import { createSolver } from './spice'
import type { Device, Charges } from '../types'
import type { LightLevels } from '../worlds'

type Step = { devices?: Device[]; charges: Charges; lights?: LightLevels; version: number; temperature?: number }
const ready = createSolver()
let lastVersion = -1
// Main thread sends at most one request at a time, even during rapid edits.
self.onmessage = async ({ data }: { data: Step }) => {
  try {
    const engine = await ready
    const start = performance.now()
    if (data.version !== lastVersion) {
      if (!data.devices) throw Error('Missing circuit')
      engine.configure(data.devices, data.temperature)
      lastVersion = data.version
    }
    const readings = await engine.solve(data.charges, data.lights)
    self.postMessage({ readings, ms: performance.now() - start, version: lastVersion, info: engine.info })
  } catch (e) {
    self.postMessage({ error: e instanceof Error ? e.message : 'Solver failed', version: data.version })
  }
}

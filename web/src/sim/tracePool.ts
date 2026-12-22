import { drive } from '../emitterPower'
import type { Board, Readings } from '../types'
import { brightness, emission, paths } from '../lightPaths'
import { installBatch, type traceBatch } from './sourceBatch'

export class TracePool {
  private workers: Worker[] = []
  private failed = false
  private prepared = new WeakSet<ReturnType<typeof paths>>()
  async prepare(board: Board, readings: Readings) {
    if (this.failed || typeof Worker === 'undefined' || !board.runtime) return
    const cores = Math.min(4, navigator.hardwareConcurrency - 2)
    if (cores < 2) return
    // Beam relays, narrow lasers and aspect-dependent signals use the
    // ordinary single-worker path. Static optics already have cached rays.
    if (!board.parts.some((p) => p.driver && board.runtime!.rotors[p.id])) return
    if (board.parts.some((p) => p.fibre || p.model === 'signal' || p.model === 'laser')) return
    const ids = board.parts
      .filter((p) => !p.loose && !board.runtime!.tripped?.[p.id] && brightness(p) && emission(p, board))
      .map((p) => p.id)
    if (ids.length < 3 || ids.length > 32) return
    const guide = paths(board)
    if (this.prepared.has(guide)) return
    // A sensor may receive drive in the correction solve. Otherwise avoid
    // scheduling dark lamps and let final drive select the ordinary path.
    if (
      !board.parts.some((p) => ['photo', 'photodiode', 'solar_panel', 'color_sensor'].includes(p.model)) &&
      ids.some((id) => drive(guide.model(id), readings[id]) <= 1e-8)
    )
      return
    this.prepared.add(guide)
    const groups = Array.from({ length: Math.min(cores, ids.length) }, () => [] as string[])
    ids.forEach((id, i) => groups[i % groups.length].push(id))
    try {
      const tasks = groups.map(
        (ids, i) =>
          new Promise<ReturnType<typeof traceBatch>>((resolve, reject) => {
            const worker = (this.workers[i] ??= new Worker(new URL('./sourceWorker.ts', import.meta.url), {
              type: 'module',
            }))
            worker.onmessage = (e) => resolve(e.data)
            worker.onerror = worker.onmessageerror = reject
            worker.postMessage({ board, ids })
          }),
      )
      if (board.ambient !== 0) guide.daylight()
      installBatch(board, (await Promise.all(tasks)).flat())
    } catch {
      // Some browsers disallow nested workers. The same solve can continue
      // locally as no partial results have been committed.
      this.failed = true
      for (const worker of this.workers) worker.terminate()
      this.workers = []
    }
  }
}

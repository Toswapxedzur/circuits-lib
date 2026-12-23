import type { Board, Readings } from '../types'
import { drive } from '../emitterPower'
import { brightness, emission, lightSourceId, paths, type Light, type Segment } from '../lightPaths'

// Display exposure only. Electrical drive, ray power and detector readings
// stay in simulation units, including after reflections and fibre transport.
export const exposure = 1.6
export const emittedExposure = 2 * exposure
export const ambientResponse = 0.47
export type RadiantSource = Light & { gain: number; segments: Segment[] }

const cache = new WeakMap<Board, RadiantSource[]>()
// Transport is linear in source power. Reuse path geometry, never the old
// electrical multiplier, when only the current or voltage changes.
export function activeSources(board: Board, readings: Readings) {
  const previous = cache.get(board)
  const result: RadiantSource[] = []
  for (const p of board.parts) {
    if (p.loose || board.runtime?.tripped?.[p.id] || !brightness(p) || !emission(p, board)) continue
    const gain = drive(p.model, readings[lightSourceId(board, p)])
    if (gain <= 1e-8) continue
    const old = previous?.[result.length]
    if (old?.part === p && old.gain === gain) {
      result.push(old)
      continue
    }
    const guide = paths(board),
      light = guide.source(p)
    if (light) result.push({ ...light, gain, segments: guide.segments(p) })
  }
  if (previous && previous.length === result.length && previous.every((v, i) => v === result[i]))
    return previous
  cache.set(board, result)
  return result
}

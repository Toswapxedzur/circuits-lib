import { batchFrame, batchSources } from '../sim/sourceBatch'
import { lightSourceId, paths } from '../lightPaths'
import type { Board, Readings } from '../types'
import { activeSources, type RadiantSource } from './lights'
import { detectorColor, packBeams, type LightSpan } from './optics'
import { packVolume, stride } from './volume'

export type LightingFrame = {
  volume: Float32Array
  beams: Float32Array
  detectors: Map<string, number[]>
  gains: Map<string, number>
  spans: Map<string, LightSpan>
  count: number
}
export function transfer(frame: LightingFrame) {
  return [frame.volume.buffer, frame.beams.buffer] as ArrayBuffer[]
}

// Reuse the solver's guide. A static circuit needs only one upload, even
// though every solve has a new readings object. Don't retain sent buffers.
export class LightingEncoder {
  private priorBatch?: { guide: ReturnType<typeof paths>; gains: number[]; ids: string[] }
  private last?: { sources: Pick<RadiantSource, 'gain' | 'segments'>[]; detectors: Map<string, number[]> }
  encode(board: Board, readings: Readings, force = false): LightingFrame | undefined {
    const batch = batchSources(board, readings)
    if (batch) {
      const guide = paths(board)
      const gains = batch.map((s) => s.gain)
      const prior = this.priorBatch
      // The same indexed drive vector and guide also imply identical sensor colors.
      if (
        !force &&
        prior?.guide === guide &&
        batch.length === prior.gains.length &&
        batch.every((s, i) => s.gain === prior.gains[i] && s.id === prior.ids[i])
      )
        return
      this.priorBatch = { guide, gains, ids: batch.map((s) => s.id) }
    } else this.priorBatch = undefined
    const detectors = new Map<string, number[]>()
    if (board.parts.some((p) => p.fibre))
      for (const [id, rgb] of paths(board).cableColors(readings)) detectors.set('fibre:' + id, rgb)
    for (const p of board.parts)
      if (p.model === 'photo' || p.model === 'photodiode' || p.model === 'solar_panel')
        detectors.set(p.id, detectorColor(board, p, readings).toArray())
      else if (p.mount && (p.model === 'tree' || p.model === 'guide'))
        detectors.set(p.id, paths(board).accessoryColor(p, readings))
    if (batch) {
      this.last = undefined
      const spans = new Map<string, LightSpan>()
      const gains = new Map<string, number>()
      let end = 0
      for (const s of batch) {
        const start = end
        end += s.volume.length / stride
        spans.set(s.id, { start, end, firstBeam: 0, hits: [] })
        gains.set(s.id, s.gain)
      }
      return { ...batchFrame(board, batch), detectors, gains, spans }
    }
    const active = activeSources(board, readings)
    const gain = board.ambient ?? 1
    const sky = gain && board.parts.length ? paths(board).daylight() : []
    const sources = sky.length ? [...active, { gain, segments: sky, daylight: true }] : active
    const last = this.last
    if (
      !force &&
      last &&
      last.sources.length === sources.length &&
      sources.every((s, i) => s.gain === last.sources[i].gain && s.segments === last.sources[i].segments) &&
      last.detectors.size === detectors.size &&
      [...detectors].every(([id, c]) => c.every((v, i) => last.detectors.get(id)?.[i] === v))
    )
      return
    this.last = { sources, detectors }
    const layout: LightSpan[] = []
    const beams = packBeams(active, layout)
    const gains = new Map<string, number>()
    const spans = new Map<string, LightSpan>()
    active.forEach((s, i) => {
      const id = lightSourceId(board, s.part)
      gains.set(id, s.gain)
      spans.set(id, layout[i])
    })
    return { volume: packVolume(sources), beams, detectors, count: sources.length, gains, spans }
  }
}

import type { LightingFrame } from './lightingFrame'
import { beamStride, type LightSpan } from './optics'
import { stride } from './volume'

// Matching by array length alone could sweep a laser through a new blocker
// or join two unrelated branches when a mirror enters or leaves the path.
function samePath(a: LightSpan, b: LightSpan) {
  return (
    a.hits.length === b.hits.length &&
    b.hits.every((hit, i) => {
      const old = a.hits[i]
      return (
        old.part === hit.part &&
        old.pane === hit.pane &&
        old.depth === hit.depth &&
        (old.impact === -1) === (hit.impact === -1)
      )
    })
  )
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t

// Only operate on the renderer's packed snapshots. The solver, detector
// readings, and the next pair of ticks always see the original buffers.
export class LightMotion {
  private previous?: LightingFrame
  private latest?: LightingFrame
  private tick?: number

  frame(current: LightingFrame | undefined, alpha: number, reset: boolean, tick?: number) {
    if (reset || current !== this.latest || tick !== this.tick) {
      // An unchanged source reuses its packet across many solved ticks.
      this.previous = reset || current === this.latest ? undefined : this.latest
      this.latest = current
      this.tick = tick
    }
    if (!current || alpha >= 1) this.previous = undefined
    const before = this.previous
    if (!before || !current) return current

    let { gains, beams, volume } = current
    for (const [id, span] of current.spans) {
      const old = before.spans.get(id)
      if (!old) continue
      const a = before.gains.get(id)!,
        b = current.gains.get(id)!
      // Only powered sources have a span. New, switched-off and pulsed
      // sources keep their instantaneous drive even while their pose moves.
      if (a !== b && !span.laser) {
        if (gains === current.gains) gains = new Map(gains)
        const value = mix(a, b, alpha)
        gains.set(id, value)
        const scale = value / b
        // Scale the current paths, never cross-fade an occluded old ray.
        if (span.end > span.start) {
          if (volume === current.volume) volume = volume.slice()
          for (let i = span.start * stride + 6; i < span.end * stride; i += stride) {
            volume[i] *= scale
            volume[i + 1] *= scale
            volume[i + 2] *= scale
          }
        }
        if (span.hits.length) {
          if (beams === current.beams) beams = beams.slice()
          for (let j = 0; j < span.hits.length; j++) {
            const i = (span.firstBeam + j) * beamStride + 16
            beams[i] *= scale
            beams[i + 1] *= scale
            beams[i + 2] *= scale
          }
        }
      }
      if (!span.hits.length || !samePath(old, span)) continue
      for (let j = 0; j < span.hits.length; j++) {
        const from = (old.firstBeam + j) * beamStride
        const to = (span.firstBeam + j) * beamStride
        // Matrix columns 2 and 3 encode the displacement and origin.
        // Keep surface flags, radius and optical power at the current tick.
        let moved = false
        for (let k = 8; k < 15; k++) {
          if (before.beams[from + k] === beams[to + k]) continue
          if (beams === current.beams) beams = beams.slice()
          beams[to + k] = mix(before.beams[from + k], beams[to + k], alpha)
          moved = true
        }
        const impact = span.hits[j].impact
        if (!moved || impact < 0) continue
        if (volume === current.volume) volume = volume.slice()
        // Move the receiving footprint with its beam, including clipping
        // coordinates on a moving transparent pane. Leave energy untouched.
        const src = old.hits[j].impact * stride,
          dst = impact * stride
        for (let k = 0; k < stride; k++)
          if (k < 6 || k >= 12) volume[dst + k] = mix(before.volume[src + k], volume[dst + k], alpha)
      }
    }
    if (gains === current.gains && beams === current.beams) return current
    return { ...current, gains, beams, volume }
  }
}

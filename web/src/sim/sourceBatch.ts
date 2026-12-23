import { Vector3 } from 'three'
import type { Board, Readings } from '../types'
import { paths, type Route } from '../lightPaths'
import { drive } from '../emitterPower'
import { packVolume, stride } from '../render/volume'

type Batch = {
  id: string
  volume: Float32Array
  routes: Map<string, Route[]>
  glow?: number[]
  cables?: Map<string, number[]>
}[]
const batches = new WeakMap<ReturnType<typeof paths>, Batch>()

// Keep the entire scene and full launch budget in each worker. Partition
// only by source so a ray can still cross any number of component groups.
export function traceBatch(board: Board, ids: string[]): Batch {
  const guide = paths(board)
  const detectors = board.parts.filter((p) =>
    ['photo', 'solar_panel', 'photodiode', 'color_sensor'].includes(p.model),
  )
  return board.parts
    .filter((p) => ids.includes(p.id))
    .map((p) => {
      const segments = guide.segments(p)
      const volume = packVolume([{ segments, gain: 1 }])
      const routes = new Map<string, Route[]>()
      for (const part of detectors) {
        const hits = guide.measureSource(part, p)
        if (hits.length) routes.set(part.id, hits)
      }
      return { id: p.id, volume, routes, glow: guide.sourceGlow(p), cables: guide.sourceCables(p) }
    })
}

export function installBatch(board: Board, batch: Batch) {
  const guide = paths(board)
  const byId = new Map(batch.map((s) => [s.id, s]))
  const ordered: Batch = []
  for (const p of board.parts) {
    const s = byId.get(p.id)
    if (!s) continue
    for (const list of s.routes.values())
      for (const r of list) r.points = r.points.map((q) => new Vector3(q.x, q.y, q.z))
    guide.prime(p.id, s.routes, s.glow, s.cables)
    ordered.push(s)
  }
  batches.set(guide, ordered)
}

export function batchSources(board: Board, readings: Readings) {
  const guide = paths(board)
  const sources = batches.get(guide)
  if (!sources) return
  return sources
    .map((s) => ({ ...s, gain: drive(guide.model(s.id), readings[s.id]) }))
    .filter((s) => s.gain > 1e-8)
}

export function batchFrame(board: Board, active: NonNullable<ReturnType<typeof batchSources>>) {
  const guide = paths(board)
  const gain = board.ambient ?? 1
  const daylight = gain ? guide.daylight() : []
  const sky = packVolume([{ segments: daylight, gain, daylight: true }])
  const volume = new Float32Array(active.reduce((n, s) => n + s.volume.length, sky.length))
  let offset = 0
  for (const s of active) {
    volume.set(s.volume, offset)
    const end = offset + s.volume.length
    // The final circuit solve sets emission. Geometry stays at unit drive.
    if (s.gain !== 1)
      for (let i = offset + 6; i < end; i += stride) {
        volume[i] *= s.gain
        volume[i + 1] *= s.gain
        volume[i + 2] *= s.gain
      }
    offset = end
  }
  volume.set(sky, offset)
  return { volume, beams: new Float32Array(), count: active.length + Number(daylight.length > 0) }
}

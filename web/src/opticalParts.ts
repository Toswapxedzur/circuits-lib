import type { Part } from './types'
import { standSpec } from './stands'

export const insertModels = ['mirror_insert', 'lens_insert', 'splitter_insert', 'glass_insert', 'tube_insert']
export const isInsert = (model: string) => insertModels.includes(model)
export const isLens = (model: string) => model === 'lens' || model === 'lens_insert'
export const isSplitter = (model: string) => model === 'splitter' || model === 'splitter_insert'
export const isTube = (model: string) => model === 'tube_insert' || !!standSpec(model)?.tube

export function isOptic(model: string) {
  return model === 'mirror' || model === 'lens' || model === 'splitter' || isInsert(model)
}

// The host supplies the width and available axes. A tube needs the tall
// bearings, while a flat insert can use the lower panel frame.
export function insertFrame(host: Part, model: string) {
  if (!isInsert(model) || host.loose) return
  if (host.model === 'optic_base')
    return model === 'tube_insert' || model === 'glass_insert' ? undefined : host.model
  const spec = standSpec(host.model)
  if (!spec || !host.empty) return
  if (model === 'tube_insert') return 'tube_' + spec.width
  return spec.tube ? 'panel_dual_' + spec.width : host.model
}

// Yaw is relative to the socket turn, measured about +Y. The default
// reflector sends a +Z laser toward +X, and a lens faces straight ahead.
export const opticYaw = (p: Part) => (p.control ?? (isLens(p.model) ? 0.5 : 0.25)) * 180 - 90
// Keep +2 at the existing lens's 48-pixel focus. Relative power is
// proportional to curvature, so a flat window has infinite focal length.
export const focalLength = (p: Part) => (isTube(p.model) ? 96 / (p.power ?? 2) : (p.focalLength ?? 48))
export const splitRatio = (p: Part) => p.splitRatio ?? 0.5

export function filterLight(
  p: Pick<Part, 'reflectivity' | 'opacity' | 'color' | 'absorption'>,
  incoming: number[],
) {
  const available = 1 - (p.absorption ?? 0)
  const reflect = available * (p.reflectivity ?? 0)
  const transmit = (available - reflect) * (1 - (p.opacity ?? 0))
  if (!p.color || p.color.toLowerCase() === '#ffffff') return { color: incoming, reflect, transmit }
  // Tint changes the spectrum and the total flux. Keep the peak channel
  // normalized for display, since the light power already includes losses.
  const rgb = parseInt(p.color.slice(1), 16)
  const spectrum = incoming.map((c, i) => c * (((rgb >> (16 - i * 8)) & 255) / 255))
  const peak = Math.max(...spectrum)
  const total = (c: number[]) => c[0] + c[1] + c[2]
  const fraction = peak ? total(spectrum) / total(incoming) : 0
  const color = peak ? spectrum.map((c) => c / peak) : spectrum
  return { color, reflect: reflect * fraction, transmit: transmit * fraction }
}

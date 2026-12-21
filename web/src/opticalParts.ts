import type { Part } from './types'
import { standSpec } from './stands'

export function isOptic(model: string) {
  return model === 'mirror' || model === 'lens' || model === 'splitter'
}

// Yaw is relative to the socket turn, measured about +Y. The default
// reflector sends a +Z laser toward +X, and a lens faces straight ahead.
export const opticYaw = (p: Part) => (p.control ?? (p.model === 'lens' ? 0.5 : 0.25)) * 180 - 90
// Keep +2 at the existing lens's 48-pixel focus. Relative power is
// proportional to curvature, so a flat window has infinite focal length.
export const focalLength = (p: Part) =>
  standSpec(p.model)?.tube ? 96 / (p.power ?? 2) : (p.focalLength ?? 48)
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

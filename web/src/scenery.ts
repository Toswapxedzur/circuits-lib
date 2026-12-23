import { hasPost, panelBounds } from './panels'
import type { Part } from './types'

// The underside of the two-pixel baseboard rests on the sea glass.
export const groundY = -2
export type Slab = { cols: number; rows: number; noBase?: boolean; parts?: Part[] }
const fixedPanels = new WeakMap<Part[], Part[]>()
export function supportHeight(slab: Slab | undefined, x: number, z: number) {
  if (!slab) return 0
  if (!slab.noBase && x >= -6 && x <= slab.cols * 12 - 6 && z >= -6 && z <= slab.rows * 12 - 6) return 0
  // Ropes, wheel traction and placement rays share the same static supports.
  // A free board is a moving body and must not leave a floor at its old pose.
  const parts = slab.parts
  if (!parts) return groundY
  let panels = fixedPanels.get(parts)
  if (!panels) fixedPanels.set(parts, (panels = parts.filter((p) => p.panel?.fixed)))
  for (const p of panels) {
    const [left, , back, right, , front] = panelBounds(p)
    if (x < left || x > right || z < back || z > front) continue
    const col = Math.min(right - 6, Math.round(x / 12) * 12)
    const row = Math.min(front - 6, Math.round(z / 12) * 12)
    if (hasPost(p, col, row)) return 0
  }
  return groundY
}
export const presets = {
  morning: { mood: 0, clouds: 0.55, x: -0.333, y: 0.151 },
  sunset: { mood: 1, clouds: 0.42, x: 0.3, y: 0.105 },
  mist: { mood: 2, clouds: 0.97, x: -0.34, y: 0.151 },
  night: { mood: 3, clouds: 0.24, x: -0.33, y: 0.148 },
  rain: { mood: 4, clouds: 0.96, x: 0.26, y: 0.112 },
  snow: { mood: 5, clouds: 0.72, x: -0.285, y: 0.14 },
} as const
export type Scenery = keyof typeof presets | 'plain'

export const bayYaw = Math.asin(0.48)
export function baySun({ x, y }: (typeof presets)[keyof typeof presets]): [number, number, number] {
  // Design specifies bearing from the opening view and elevation, both in radians.
  return [Math.sin(x - bayYaw), Math.tan(y), -Math.cos(x - bayYaw)]
}
export function glassOrigin(value: number) {
  // Preserve phase before converting to single precision on the GPU.
  return value % 672
}

import type { Part } from './types'

export function isOptic(model: string) {
  return model === 'mirror' || model === 'lens' || model === 'splitter'
}

// Yaw is relative to the socket turn, measured about +Y. The default
// reflector sends a +Z laser toward +X, and a lens faces straight ahead.
export const opticYaw = (p: Part) => (p.control ?? (p.model === 'lens' ? 0.5 : 0.25)) * 180 - 90
export const focalLength = (p: Part) => p.focalLength ?? 48
export const splitRatio = (p: Part) => p.splitRatio ?? 0.5

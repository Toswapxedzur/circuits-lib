import type { Board, Part } from './types'

// Normal air is the calibration point of existing designs. The extra extinction
// of suspended particles is per model unit and accumulates across path legs.
const media = {
  clear: { scattering: 0.001, extinction: 0 },
  normal: { scattering: 0.007, extinction: 0 },
  haze: { scattering: 0.015, extinction: 0.006 },
  fog: { scattering: 0.032, extinction: 0.021 },
}
export const airOf = (board: Pick<Board, 'air'>) => media[board.air ?? 'normal']
export const beamWidth = (p: Part) =>
  p.beamWidth ??
  (p.model.startsWith('lamp') ? 360 : p.model === 'spotlight' ? 42 : p.model === 'laser' ? 0 : 120)
export const sourceSize = (p: Part) =>
  p.sourceSize ??
  (p.model.startsWith('lamp') ? 3.6 : p.model === 'spotlight' ? 3 : p.model === 'laser' ? 0.5 : 1.65)
export const attenuation = { distance: 28, ledFloor: 0.76 } as const

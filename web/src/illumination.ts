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
// Dimensions of the moving heads in geometry/optical.json. The rim
// projects farther forward on the left and right of the spotlight.
export const heads = {
  spotlight: { height: 15.5, front: 6.5, half: 4.5, rim: [3, 2] },
  laser: { height: 11.5, front: 3.5, half: 2.5, rim: [1, 1] },
} as const

// Half-width of the emitting face, in the artwork's local axes. Older
// worlds can specify larger values. Keep their data, clip to the opening.
export function apertureLimit(model: string) {
  if (model === 'spotlight' || model === 'laser') return heads[model].half
  if (model.startsWith('lamp')) return 3.5
  if (model === 'rgb') return 1.5
  return 2.5
}
export const sourceSize = (p: Part) =>
  Math.min(apertureLimit(p.model), p.sourceSize ?? (p.model === 'laser' ? 0.5 : apertureLimit(p.model)))

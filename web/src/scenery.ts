// The underside of the two-pixel baseboard rests on the sea glass.
export const groundY = -2
export type Slab = { cols: number; rows: number }
export function supportHeight(slab: Slab | undefined, x: number, z: number) {
  if (!slab) return 0
  return x >= -6 && x <= slab.cols * 12 - 6 && z >= -6 && z <= slab.rows * 12 - 6 ? 0 : groundY
}
export const presets = {
  morning: { mood: 0, clouds: 0.55, x: -0.34, y: 0.151 },
  sunset: { mood: 1, clouds: 0.42, x: 0.32, y: 0.098 },
  mist: { mood: 2, clouds: 0.97, x: -0.34, y: 0.151 },
  night: { mood: 3, clouds: 0.24, x: -0.33, y: 0.145 },
  rain: { mood: 4, clouds: 0.96, x: 0.26, y: 0.112 },
  snow: { mood: 5, clouds: 0.72, x: -0.29, y: 0.116 },
} as const
export type Scenery = keyof typeof presets | 'plain'

export const bayYaw = Math.asin(0.48)
export function baySun({ x, y }: (typeof presets)[keyof typeof presets]): [number, number, number] {
  const side = Math.sin(bayYaw),
    forward = Math.cos(bayYaw)
  return [forward * x - side, y, -forward - side * x]
}
export function glassOrigin(value: number) {
  // Preserve phase before converting to single precision on the GPU.
  return value % 672
}

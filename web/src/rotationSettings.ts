export const rotationSpeeds = [0.25, 0.5, 1, 2] as const
export type RotationSettings = { speed: (typeof rotationSpeeds)[number]; snap: boolean }
const storageKey = 'circuitslib:rotation'
export function readRotation(): RotationSettings {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? 'null')
    if (rotationSpeeds.includes(saved?.speed) && typeof saved.snap === 'boolean')
      return { speed: saved.speed, snap: saved.snap }
  } catch {}
  return { speed: 1, snap: true }
}
export function saveRotation(settings: RotationSettings) {
  localStorage.setItem(storageKey, JSON.stringify(settings))
}

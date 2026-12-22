import { baySun, presets, type Scenery } from './scenery'
import type { Board } from './types'

export type Graphics = {
  quality: 'Fast' | 'Balanced' | 'Fine'
  scenery: Scenery
  cover?: number
  groundOpacity: number
  weatherPaused: boolean
  background: string
  plate: string
  contact: boolean
  reflections: boolean
  volumes: boolean
}
export const defaults: Graphics = {
  quality: 'Fine',
  background: '#404a5d',
  scenery: 'morning',
  groundOpacity: 1,
  weatherPaused: false,
  plate: '#ffffff',
  contact: true,
  reflections: true,
  volumes: true,
}

export function pixelRatio(quality: Graphics['quality'], density: number) {
  const scale = quality === 'Fast' ? 0.6 : quality === 'Balanced' ? 0.8 : 1
  return Math.min(2, density) * scale
}

export type CameraPosition = {
  target: [number, number, number]
  distance: number
  yaw: number
  elevation: number
  offset: [number, number]
}
export type Bookmark = CameraPosition & { name: string }
export const graphicsKey = 'circuitslib:graphics'
export const camerasKey = (world: string) => 'circuitslib:cameras:' + world

function read(key: string) {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null')
  } catch {
    return null
  }
}
export function saveGraphics(options: Graphics) {
  localStorage.setItem(graphicsKey, JSON.stringify({ ...options, version: 2 }))
}
export function loadGraphics(): Graphics {
  const raw = read(graphicsKey)
  const color = (value: unknown) => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)
  if (
    raw &&
    ['Fast', 'Balanced', 'Fine'].includes(raw.quality) &&
    color(raw.background) &&
    color(raw.plate) &&
    [raw.contact, raw.reflections, raw.volumes].every((v) => typeof v === 'boolean')
  ) {
    // Older clients saved the previous default even when only quality changed.
    // A deliberate selection of that same shade in the new editor must stick.
    const { version, ...settings } = raw
    if (version === undefined && settings.background === '#1c202a') settings.background = defaults.background
    if (!Object.hasOwn(presets, settings.scenery) && settings.scenery !== 'plain')
      settings.scenery = settings.background === defaults.background ? defaults.scenery : 'plain'
    const ratio = (v: unknown, max: number) => typeof v === 'number' && v >= 0 && v <= max
    if (!ratio(settings.cover, 1)) delete settings.cover
    if (!ratio(settings.groundOpacity, 1.75)) settings.groundOpacity = defaults.groundOpacity
    settings.weatherPaused = settings.weatherPaused === true
    return settings
  }
  return defaults
}

export function loadBookmarks(world: string): Bookmark[] {
  const raw = read(camerasKey(world))
  const valid = (v: number) => Number.isFinite(v) && Math.abs(v) < 1e8
  return Array.isArray(raw)
    ? raw.filter(
        (v) =>
          typeof v?.name === 'string' &&
          v.name.length > 0 &&
          v.name.length <= 48 &&
          Array.isArray(v.target) &&
          v.target.length === 3 &&
          v.target.every(valid) &&
          Array.isArray(v.offset) &&
          v.offset.length === 2 &&
          v.offset.every(valid) &&
          valid(v.distance) &&
          v.distance > 0 &&
          valid(v.yaw) &&
          valid(v.elevation),
      )
    : []
}

export const defaultSun: NonNullable<Board['sun']> = [0.5, 0.7071, 0.5]
export function displaySun(sun: Board['sun'], scenery: Scenery = defaults.scenery) {
  return sun ?? (scenery === 'plain' ? defaultSun : baySun(presets[scenery]))
}
const rad = Math.PI / 180
export function sunAngles([x, y, z] = defaultSun) {
  return {
    azimuth: (Math.atan2(z, x) / rad + 360) % 360,
    altitude: Math.atan2(y, Math.hypot(x, z)) / rad,
  }
}
export function sunDirection(azimuth: number, altitude: number): NonNullable<Board['sun']> {
  const horizon = Math.cos(altitude * rad)
  return [Math.cos(azimuth * rad) * horizon, Math.sin(altitude * rad), Math.sin(azimuth * rad) * horizon]
}

// On dense displays, shed supersampling before dropping animation frames.
// Work in sustained windows so startup, single edits and tab changes cannot
// trigger a resize. Never reduce the optical sample count or change CSS pixels.
export class RenderScale {
  private viewport = ''
  private ratio = 1
  private elapsed = 0
  private frames = 0
  private slow = 0
  private cooldown = 0
  next(width: number, height: number, requested: number, dt: number) {
    const key = [width, height, requested].join('/')
    if (key !== this.viewport) {
      this.viewport = key
      this.ratio = requested
      this.elapsed = this.frames = this.slow = 0
      this.cooldown = 0.45
    }
    if (requested <= 1 || dt <= 0) return this.ratio
    dt = Math.min(dt, 0.1)
    if (this.cooldown > 0) {
      this.cooldown -= dt
      return this.ratio
    }
    this.elapsed += dt
    this.frames++
    if (dt > 0.022) this.slow++
    if (this.elapsed >= 0.7) {
      if (this.slow > this.frames * 0.2 && this.ratio > 1) {
        this.ratio = Math.max(1, this.ratio * 0.8)
        this.cooldown = 0.22
      }
      this.frames = this.elapsed = this.slow = 0
    }
    return this.ratio
  }
}

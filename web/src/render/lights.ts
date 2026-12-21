import * as T from 'three'
import type { Board, Part, Readings } from '../types'
import { brightness, emission, sourceSize, lightSourceId, paths, powered, type Light } from '../lightPaths'

// Camera exposure is applied in the display shaders only. Transport, source
// thresholds, detector readings and light selection all use unscaled power.
export const exposure = 1.6
export const ambientResponse = 0.47
export const shadowSlots = 24
export const nearPlane = { package: 4, surface: 0.05 }
export const profile = { bulb: 0, led: 1, spot: 2, bounce: 3, laser: 4 }
export type Caster = { origin: T.Vector3; near: number; axis: T.Vector3; outer: number }
export type Projector = Light & { slot: number }
export const direct = 16
export const local = 32
const stride = local * 8

// Optical energy changes at the solver's power threshold. Reuse the
// packed arrays and quads across changes in current on the same snapshot.
const cache = new WeakMap<Board, { emitters: Part[]; active: Light[][] }>()
export function activeSources(board: Board, readings: Readings) {
  let entry = cache.get(board)
  if (!entry) {
    const emitters = board.parts.filter(
      (p) => !p.loose && !board.runtime?.tripped?.[p.id] && brightness(p) > 0 && emission(p, board),
    )
    entry = { emitters, active: [] }
    cache.set(board, entry)
  }
  const lit = entry.emitters.filter((p) => powered(readings[lightSourceId(board, p)]))
  if (lit.length !== entry.active.length || lit.some((p, i) => entry.active[i][0].part !== p)) {
    entry.active = lit.map((p) => paths(board).lights(p))
  }
  return entry.active
}

// Small circuits use uniform arrays exactly like the desktop shader. For larger
// scenes the CPU bins lights by their range, so distant LEDs do not compete for
// a global budget. Each XZ cell's contiguous list contains pairs of RGBA texels.
export class Lights {
  readonly axes = { value: new Float32Array(direct * 4) }
  readonly directions = { value: new T.DataTexture(new Float32Array(4), 1, 1, T.RGBAFormat, T.FloatType) }
  readonly casters: Caster[] = []
  readonly volumes: Projector[] = []
  readonly spots: Projector[] = []
  readonly profiles = { value: new Float32Array(direct * 4) }
  readonly posRange = { value: new Float32Array(direct * 4) }
  readonly color = { value: new Float32Array(direct * 3) }
  // Keep the public emitter count independent of how many paths they generate.
  readonly count = { value: 0 }
  readonly lightCount = { value: 0 }
  readonly cellSize = { value: 36 }
  readonly grid = { value: new T.DataTexture(new Float32Array(4), 1, 1, T.RGBAFormat, T.FloatType) }
  private data = new Float32Array(0)
  private sources = new Float32Array(0)
  private weights = new Float32Array(0)
  private sizes = new Uint8Array(0)
  private previous?: Light[][]
  private cols = 0
  private rows = 0

  constructor() {
    this.grid.value.needsUpdate = true
    this.directions.value.needsUpdate = true
  }

  update(board: Board, readings: Readings) {
    const active = activeSources(board, readings)
    if (active === this.previous) return
    this.previous = active
    const projectors: Light[] = [],
      bulbs: Light[] = [],
      bounces: Light[] = []
    this.count.value = active.length
    for (const lights of active) {
      for (const light of lights) {
        if (light.kind === 'spot') projectors.push(light)
        else if (light.kind === 'bounce') bounces.push(light)
        else bulbs.push(light)
      }
    }
    // Reserve shadow maps first for directional paths. Keep faint diffuse
    // bounces behind direct sources when the whole board is lit.
    const all = projectors.concat(bulbs, bounces)
    // Allocate slots separately from array packing: every powered emitter
    // precedes secondary images, then use remaining maps on the brightest.
    const slots = new Map<Light, number>()
    const ranked = all
      .filter((l) => l.kind !== 'laser')
      .sort(
        (a, b) =>
          Number(a.kind === 'bounce') - Number(b.kind === 'bounce') || a.depth - b.depth || b.power - a.power,
      )
    for (const [i, l] of ranked.slice(0, shadowSlots).entries()) slots.set(l, i + 1)
    const n = (this.lightCount.value = all.length)
    if (this.sources.length < n * 8) this.sources = new Float32Array(n * 8)
    this.volumes.length = this.casters.length = this.spots.length = 0
    if (n > direct) {
      const rows = Math.ceil(n / 256)
      if (this.directions.value.image.height !== rows || this.directions.value.image.width !== 512) {
        this.directions.value.dispose()
        this.directions.value = new T.DataTexture(
          new Float32Array(rows * 512 * 4),
          512,
          rows,
          T.RGBAFormat,
          T.FloatType,
        )
      }
    }
    const attributes = this.directions.value.image.data as Float32Array
    for (const [i, light] of all.entries()) {
      const { pose, kind, power, color, inner, outer, range, depth } = light
      const pos = pose.elements
      const offset = i * 8
      this.sources.set(
        [pos[12], pos[13], pos[14], range, power * color[0], power * color[1], power * color[2], i],
        offset,
      )
      // Skip the filament and LED package only for direct emitters. Secondary
      // sources start on surfaces and must see obstructions right beside them.
      const near = light.clipNear ?? (depth > 0 || kind === 'spot' ? nearPlane.surface : nearPlane.package)
      const col = kind === 'led' || kind === 'bulb' ? 4 : 8
      const slot = slots.get(light) ?? 0
      if (slot) {
        this.casters[slot - 1] = {
          origin: new T.Vector3().setFromMatrixPosition(pose),
          near,
          axis: new T.Vector3().setFromMatrixColumn(pose, col / 4),
          outer: kind === 'spot' ? outer : kind === 'bounce' ? 0 : -1,
        }
        this.volumes.push({ ...light, slot })
      }
      if (kind === 'spot') this.spots.push({ ...light, slot })
      const axis = [pos[col], pos[col + 1], pos[col + 2], slot]
      const shape = [profile[kind], inner, outer, depth ? -near : sourceSize(light.part)]
      if (n <= direct) {
        this.axes.value.set(axis, 4 * i)
        this.profiles.value.set(shape, 4 * i)
        this.posRange.value.set(this.sources.subarray(offset, offset + 4), i * 4)
        this.color.value.set(this.sources.subarray(offset + 4, offset + 7), i * 3)
      } else {
        attributes.set(axis, offset)
        attributes.set(shape, offset + 4)
      }
    }
    if (n > direct) {
      this.directions.value.needsUpdate = true
      this.bin(board)
    }
  }

  private bin(board: Board) {
    // Bound the texture to 2048 pixels in either direction even for a huge board.
    const size = (this.cellSize.value = Math.max(36, Math.ceil((Math.max(board.cols, board.rows) * 12) / 32)))
    const cols = Math.ceil((board.cols * 12) / size),
      rows = Math.ceil((board.rows * 12) / size)
    if (this.cols !== cols || this.rows !== rows) {
      this.cols = cols
      this.rows = rows
      this.data = new Float32Array(cols * rows * stride)
      this.weights = new Float32Array(cols * rows * local)
      this.sizes = new Uint8Array(cols * rows)
      this.grid.value.dispose()
      this.grid.value = new T.DataTexture(this.data, cols * local * 2, rows, T.RGBAFormat, T.FloatType)
    }
    this.sizes.fill(0)
    const s = this.sources
    for (let i = 0; i < this.lightCount.value * 8; i += 8) {
      const x = s[i],
        z = s[i + 2],
        r = s[i + 3]
      const minX = Math.max(0, Math.floor((x - r) / size)),
        maxX = Math.min(cols - 1, Math.floor((x + r) / size))
      const minZ = Math.max(0, Math.floor((z - r) / size)),
        maxZ = Math.min(rows - 1, Math.floor((z + r) / size))
      for (let a = minX; a <= maxX; a++)
        for (let b = minZ; b <= maxZ; b++) {
          const cell = b * cols + a
          const distance2 = ((a + 0.5) * size - x) ** 2 + ((b + 0.5) * size - z) ** 2
          const weight = Math.max(s[i + 4], s[i + 5], s[i + 6]) / (1 + distance2 / (r * r))
          const start = cell * local
          let j = start + this.sizes[cell]
          if (j === start + local) {
            // Overcrowded cell. Replace its weakest candidate if this one is stronger.
            j = start
            for (let k = start + 1; k < start + local; k++) if (this.weights[k] < this.weights[j]) j = k
            if (weight <= this.weights[j]) continue
          } else this.sizes[cell]++
          this.weights[j] = weight
          for (let k = 0; k < 8; k++) this.data[j * 8 + k] = s[i + k]
        }
    }
    // A radius of zero terminates the shader loop, including on a shrinking list.
    for (let i = 0; i < this.sizes.length; i++)
      if (this.sizes[i] < local) this.data[i * stride + this.sizes[i] * 8 + 3] = 0
    this.grid.value.needsUpdate = true
  }
}

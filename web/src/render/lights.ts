import * as T from 'three'
import type { Board, Readings } from '../types'
import { cone, emission, lightRange, powered, sourcePose } from '../lightPaths'

export const shadowSlots = 4
export const direct = 16
export const local = 32
const stride = local * 8

// Small circuits use uniform arrays exactly like the desktop shader. For larger
// scenes the CPU bins lights by their range, so distant LEDs do not compete for
// a global budget. Each XZ cell's contiguous list contains pairs of RGBA texels.
export class Lights {
  readonly axes = { value: new Float32Array(direct * 4) }
  readonly directions = { value: new T.DataTexture(new Float32Array(4), 1, 1, T.RGBAFormat, T.FloatType) }
  readonly casters: T.Vector3[] = []
  readonly spots: { pose: T.Matrix4; slot: number; inner: number; outer: number }[] = []
  private attributes = new Float32Array(direct * 4)
  readonly posRange = { value: new Float32Array(direct * 4) }
  readonly color = { value: new Float32Array(direct * 3) }
  readonly count = { value: 0 }
  readonly cellSize = { value: 36 }
  readonly grid = { value: new T.DataTexture(new Float32Array(4), 1, 1, T.RGBAFormat, T.FloatType) }
  private data = new Float32Array(0)
  private sources = new Float32Array(0)
  private weights = new Float32Array(0)
  private sizes = new Uint8Array(0)
  private pose = new T.Matrix4()
  private cols = 0
  private rows = 0

  constructor() {
    this.grid.value.needsUpdate = true
    this.directions.value.needsUpdate = true
  }

  update(board: Board, readings: Readings) {
    if (this.sources.length < board.parts.length * 8) this.sources = new Float32Array(board.parts.length * 8)
    if (this.attributes.length < board.parts.length * 4)
      this.attributes = new Float32Array(board.parts.length * 4)
    let n = 0
    this.casters.length = this.spots.length = 0
    // Prioritize directional projectors for the limited shadow atlas.
    for (const spot of [true, false])
      for (const p of board.parts) {
        if ((p.model === 'spotlight') !== spot) continue
        const c = emission(p)
        if (!c || !powered(readings[p.id])) continue
        const amps = Math.abs(readings[p.id].current)
        const gain = Math.min(1, 0.9 + 4 * amps)
        const laser = p.model === 'laser'
        const radius = lightRange(p)
        const i = n * 8
        const s = this.sources
        const pos = sourcePose(p, this.pose).elements
        s[i] = pos[12]
        s[i + 1] = pos[13]
        s[i + 2] = pos[14]
        s[i + 3] = radius
        s[i + 4] = gain * c[0]
        s[i + 5] = gain * c[1]
        s[i + 6] = gain * c[2]
        s[i + 7] = n
        const slot =
          !laser && this.casters.length < shadowSlots
            ? this.casters.push(new T.Vector3().setFromMatrixPosition(this.pose))
            : 0
        const limits = spot ? cone(p) : null
        if (limits) this.spots.push({ pose: this.pose.clone(), slot, ...limits })
        // Pack cone cosine into the axis length. LEDs use .5 and bulbs zero.
        this.attributes.set(
          limits
            ? [pos[8] * limits.outer, pos[9] * limits.outer, pos[10] * limits.outer, slot]
            : [0, laser || p.model.startsWith('lamp') ? 0 : 0.5, 0, slot],
          4 * n,
        )
        if (n < direct) {
          this.axes.value.set(this.attributes.subarray(4 * n, 4 * n + 4), 4 * n)
          this.posRange.value.set(s.subarray(i, i + 4), n * 4)
          this.color.value.set(s.subarray(i + 4, i + 7), n * 3)
        }
        n++
      }
    this.count.value = n
    if (n > direct) {
      const rows = Math.ceil(n / 256)
      if (this.directions.value.image.height !== rows || this.directions.value.image.width !== 256) {
        this.directions.value.dispose()
        this.directions.value = new T.DataTexture(
          new Float32Array(rows * 256 * 4),
          256,
          rows,
          T.RGBAFormat,
          T.FloatType,
        )
      }
      const attributes = this.directions.value.image.data as Float32Array
      attributes.set(this.attributes.subarray(0, n * 4))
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
    for (let i = 0; i < this.count.value * 8; i += 8) {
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

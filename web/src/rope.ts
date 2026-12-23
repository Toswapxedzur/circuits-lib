import { supportHeight, type Slab } from './scenery'
import { Matrix4, Vector3 as V } from 'three'

export const interval = 8
// The leftover length belongs at the tip. A very short folded span (e.g.
// the audio plug to the splitter) can require two shorter links to reach.
function segments(length: number, distance: number) {
  const links: number[] = []
  while (length >= interval) {
    links.push(interval)
    length -= interval
  }
  if (length > 1e-8) links.push(length)
  if (links.length === 1 || (links.length === 2 && links[0] - links[1] > distance)) {
    const half = links.reduce((s, v) => s + v, 0) / 2
    if (2 * half > distance + 1e-7) return [half, half]
  }
  return links
}

export type RopeSolid = { frame: Matrix4; inverse: Matrix4; boxes: number[][] }
export type RopeSupport = (Slab | { x: number; z: number; mask: string[]; ground: number }) & {
  solids?: RopeSolid[]
}
const testPoint = new V()

function collide(v: V, boxes: number[][], slab?: RopeSupport) {
  const floor =
    slab && 'mask' in slab
      ? slab.mask[Math.round(v.z / 12) - slab.z]?.[Math.round(v.x / 12) - slab.x] === '1'
        ? 0
        : slab.ground
      : supportHeight(slab, v.x, v.z)
  v.y = Math.max(floor + 0.65, v.y)
  for (const { frame, inverse, boxes: local } of slab?.solids ?? []) {
    const q = testPoint.copy(v).applyMatrix4(inverse)
    if (projectOut(q, local, -Infinity)) v.copy(q).applyMatrix4(frame)
  }
  projectOut(v, boxes, floor)
}
function projectOut(v: V, boxes: number[][], floor: number) {
  let moved = false
  for (const box of boxes) {
    const { x, y, z } = v
    if (x <= box[0] || y <= box[1] || z <= box[2] || x >= box[3] || y >= box[4] || z >= box[5]) continue
    moved = true
    const distances = [
      x - box[0],
      box[1] < floor + 0.55 ? Infinity : y - box[1],
      z - box[2],
      box[3] - x,
      box[4] - y,
      box[5] - z,
    ]
    const i = distances.indexOf(Math.min(...distances))
    v.setComponent(i % 3, box[i] + (i < 3 ? -0.05 : 0.05))
  }
  return moved
}

export class Rope {
  private path: V[]
  private rest: V[]
  private old: V[]
  private links: number[]
  private reach: { min: number; max: number }[]
  private step = 0
  private sample = new V()
  private delta = new V()
  private axis = new V()
  private taut: boolean
  constructor(
    a: V,
    b: V,
    length: number,
    private gravity: number,
    private metal: boolean,
    side: V,
    private obstacles: number[][],
    private preview = false,
    private slab?: RopeSupport,
  ) {
    const dist = a.distanceTo(b)
    this.taut = dist >= length - 1e-7
    this.links = segments(length, dist)
    const axis = this.axis.subVectors(b, a).normalize()
    const bow = side.clone().addScaledVector(axis, -axis.dot(side))
    if (bow.lengthSq() < 1e-5) bow.set(1, 0, 0).addScaledVector(axis, -axis.x)
    if (bow.lengthSq() < 1e-5) bow.set(0, 1, 0)
    bow.normalize().multiplyScalar(Math.sqrt(Math.max(0, length * length - dist * dist)) * 0.44)
    // Choose the unobstructed side of the chord before the first step.
    // Otherwise an already embedded loop can get trapped behind a plate.
    const shape = (sign: number) => {
      let total = 0
      const path = [a.clone()]
      for (const d of this.links) {
        const t = (total += d) / length
        path.push(new V().lerpVectors(a, b, t).addScaledVector(bow, sign * Math.sin(Math.PI * t)))
      }
      path[this.links.length] = b.clone()
      return path
    }
    const penalty = (path: V[]) => {
      let score = 0
      for (let j = 1; j < path.length; j++) {
        for (let t = 0.25; t <= 1; t += 0.25) {
          const v = this.sample.lerpVectors(path[j - 1], path[j], t)
          this.delta.copy(v)
          collide(v, obstacles, slab)
          score += v.distanceToSquared(this.delta)
        }
      }
      return score
    }
    this.path = shape(1)
    if (!this.taut) {
      const score = penalty(this.path)
      if (score > 0) {
        const other = shape(-1)
        if (penalty(other) < score) this.path = other
      }
    }
    this.reach = this.links.map((_, i) => {
      const tail = this.links.slice(i + 1)
      const max = tail.reduce((sum, x) => sum + x, 0)
      return { max, min: Math.max(0, 2 * Math.max(...tail) - max) }
    })
    this.rest = this.path.map((v) => v.clone())
    this.old = this.path.map((v) => v.clone())
  }

  // Project each joint onto its link sphere while keeping the fixed far end
  // reachable. The final joint lies on the intersection of both link spheres.
  private constrain() {
    const path = this.path,
      b = path.at(-1)!,
      axis = this.axis,
      v = this.delta
    for (let j = 1; j < path.length - 1; j++) {
      const a = path[j - 1],
        p = path[j],
        d = this.links[j - 1],
        { min, max } = this.reach[j - 1]
      v.subVectors(p, a)
      if (v.lengthSq() < 1e-14) v.set(0, 1, 0)
      p.copy(a).addScaledVector(v.normalize(), d)
      const r = p.distanceTo(b)
      if (r >= min && r <= max) continue
      const dist = axis.subVectors(b, a).length()
      if (dist < 1e-9) continue
      axis.divideScalar(dist)
      const target = Math.max(min, Math.min(max, r))
      const along = (dist * dist + d * d - target * target) / (2 * dist)
      const radius = Math.sqrt(Math.max(0, d * d - along * along))
      v.addScaledVector(axis, -axis.dot(v))
      if (v.lengthSq() < 1e-10) v.set(0, 1, 0).addScaledVector(axis, -axis.y)
      if (v.lengthSq() < 1e-10) v.set(1, 0, 0).addScaledVector(axis, -axis.x)
      p.copy(a).addScaledVector(axis, along).addScaledVector(v.normalize(), radius)
    }
  }
  private advance() {
    const path = this.path,
      n = this.links.length,
      delta = this.delta
    for (let j = 1; j < n; j++) {
      const v = path[j]
      delta.subVectors(v, this.old[j])
      this.old[j].copy(v)
      v.addScaledVector(delta, 0.86)
      v.y -= this.gravity / 30
      if (this.metal) v.lerp(this.rest[j], 0.34)
    }
    for (let pass = 0; pass < (this.preview ? 2 : 7); pass++) {
      for (let k = 0; k < n; k++) {
        const i = pass % 2 ? n - 1 - k : k,
          x = path[i],
          y = path[i + 1]
        delta.subVectors(y, x)
        const err = (1 - this.links[i] / Math.max(1e-9, delta.length())) / (i && i + 1 < n ? 2 : 1)
        if (i) x.addScaledVector(delta, err)
        if (i + 1 < n) y.addScaledVector(delta, -err)
      }
      // Resolve contacts between the more widely spaced joints too. Spread
      // the correction back to movable endpoints using their shape weights.
      if (this.obstacles.length || this.slab?.solids?.length) {
        const v = this.sample
        for (let i = 0; i < n; i++) {
          const a = path[i],
            b = path[i + 1]
          for (let t = 0.25; t < 1; t += 0.25) {
            v.lerpVectors(a, b, t)
            delta.copy(v)
            collide(v, this.obstacles, this.slab)
            if (v.equals(delta)) continue
            const left = i ? 1 - t : 0,
              right = i + 1 < n ? t : 0
            if (!(left || right)) continue
            delta.subVectors(v, delta).multiplyScalar(Math.min(2, 1 / (left * left + right * right)))
            if (left) a.addScaledVector(delta, left)
            if (right) b.addScaledVector(delta, right)
          }
        }
      }
      for (let j = 1; j < n; j++) collide(path[j], this.obstacles, this.slab)
    }
    this.constrain()
  }
  // Saved states contain the clock only. Seek backwards by replaying the
  // same fixed time steps, including for undo and cloud snapshots.
  at(step: number) {
    if (this.taut) return this.path
    if (step < this.step) {
      this.step = 0
      this.rest.forEach((v, i) => {
        this.path[i].copy(v)
        this.old[i].copy(v)
      })
    }
    while (this.step < step) {
      this.advance()
      this.step++
    }
    return this.path
  }
}

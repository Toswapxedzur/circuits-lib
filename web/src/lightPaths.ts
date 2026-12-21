import * as T from 'three'
import type { Board, Device, Part, Reading } from './types'
import { animate, bind, elevation, type Binding } from './render/models'
import { focalLength, splitRatio } from './opticalParts'
import geometry from './geometry/optical.json'

export const powered = (r?: Reading) => Math.abs(r?.current ?? 0) > 1e-4

const heights = new Map<string, number>([
  ['led', 10],
  ['led_green', 10],
  ['rgb', 10],
  ['lamp', 8],
  ['lamp_3v', 8],
  ['lamp_6v', 8],
  ['laser', 11.5],
  ['spotlight', 15.5],
])

export function sourcePose(p: Part, out: T.Matrix4) {
  const height = heights.get(p.model) ?? 0
  out.makeRotationY((p.turn * Math.PI) / 2).setPosition(p.x, p.y + height, p.z)
  if (p.model === 'laser' || p.model === 'spotlight') {
    out.multiply(tilt.makeRotationX((-elevation(p) * Math.PI) / 180))
    out.multiply(offset.makeTranslation(0, 0, p.model === 'laser' ? 3.5 : 6.5))
  }
  return out
}

const tilt = new T.Matrix4(),
  offset = new T.Matrix4()
const red = [1, 0.15, 0.1],
  green = [0.18, 1, 0.32],
  gold = [1, 0.72, 0.28]
const rgb = new T.Color()
export function emission(p: Part) {
  if (!heights.has(p.model)) return
  if (p.model === 'rgb') return rgb.setHSL(p.control ?? 0, 1, 0.55).toArray()
  if (p.model === 'led_green') return green
  if (p.model === 'laser' || p.model === 'led') return red
  return gold
}

// Distances are board units. The optical model is evaluated on edits, never
// from screen pixels, so a hidden tab and an orbiting camera agree.
export const beamRange = 240
export const spotRange = 120
export const lightRange = (p: Part) =>
  p.model === 'spotlight' ? spotRange : p.model === 'laser' ? 6 : p.model.startsWith('lamp') ? 100 : 68
export const beamWidth = (p: Part) => p.beamWidth ?? 42
export function cone(p: Part) {
  const half = (beamWidth(p) * Math.PI) / 360
  return { inner: Math.cos((half * 4) / 7), outer: Math.cos(half) }
}
type Shape = { boxes: number[][]; panes?: number[][]; movable: Binding[]; quads?: number[][][] }
const shapes = geometry as unknown as Record<string, Shape>
type Solid = { boxes: T.Box3[]; panes: T.Box3[]; quads: T.Vector3[][]; bounds: T.Box3 }
const solids = new Map<string, Solid>()
function solid(id: string) {
  const cached = solids.get(id)
  if (cached) return cached
  const boxOf = (b: number[]) => new T.Box3(vec().fromArray(b), vec().fromArray(b, 3))
  const boxes = shapes[id].boxes.map(boxOf)
  const panes = (shapes[id].panes ?? []).map(boxOf)
  const quads = (shapes[id].quads ?? []).map((q) => q.map((c) => new T.Vector3().fromArray(c)))
  const bounds = new T.Box3()
  for (const box of boxes) bounds.union(box)
  for (const pane of panes) bounds.union(pane)
  for (const quad of quads) for (const point of quad) bounds.expandByPoint(point)
  const shape = { boxes, panes, quads, bounds }
  solids.set(id, shape)
  return shape
}
type Aperture = { normal: T.Vector3; center: T.Vector3 }
type Body = { part: Part; bounds: T.Box3; inverse: T.Matrix4; shape: Solid; aperture?: Aperture }
type Source = { part: Part; origin: T.Vector3; axis: T.Vector3 }
export type Hit = { part?: Part; distance: number; point: T.Vector3; surface: boolean; aperture?: Aperture }
export type Segment = Hit & { origin: T.Vector3; power: number }
const size = 48
const cell = (n: number) => Math.floor(n / size)
const key = (x: number, z: number) => x * 65536 + z
const grid = (a: T.Vector3, b: T.Vector3, visit: (k: number) => void) => {
  for (let x = cell(Math.min(a.x, b.x)); x <= cell(Math.max(a.x, b.x)); x++)
    for (let z = cell(Math.min(a.z, b.z)); z <= cell(Math.max(a.z, b.z)); z++) visit(key(x, z))
}
const vec = () => new T.Vector3()

// The active area is the top of the detector, not the entire mounting strip.
function onDetector(part: Part, point: T.Vector3) {
  const q = point
    .clone()
    .sub(vec().set(part.x, part.y, part.z))
    .applyAxisAngle(up, (-part.turn * Math.PI) / 2)
  if (part.model === 'photo') return q.y >= 5.99 && Math.abs(q.x) <= 6.51 && Math.abs(q.z) <= 4.51
  if (part.model === 'photodiode') return q.y >= 7.99 && Math.abs(q.x) <= 2.51 && Math.abs(q.z) <= 2.51
  return q.y >= 4.99 && Math.abs(q.x) <= 12.51 && Math.abs(q.z + 3) <= 15.51
}
const up = new T.Vector3(0, 1, 0)
class Paths {
  private bodies = new Map<number, Body[]>()
  private sources = new Map<number, Source[]>()
  private beams = new Map<string, Segment[]>()
  private slab: T.Box3
  constructor(board: Board) {
    this.slab = new T.Box3(vec().set(-18, -2, -18), vec().set(board.cols * 12 + 6, 0, board.rows * 12 + 6))
    for (const part of board.parts) {
      const name = part.ejected ? '$openHolder' : part.model
      if (!shapes[name]) continue
      const root = new T.Matrix4()
        .makeRotationY((part.turn * Math.PI) / 2)
        .setPosition(part.x, part.y, part.z)
      const add = (id: string, pose: T.Matrix4) => {
        const shape = solid(id)
        const bounds = shape.bounds.clone()
        if (bounds.isEmpty()) return
        bounds.applyMatrix4(pose)
        const body: Body = { part, bounds, inverse: pose.clone().invert(), shape }
        if (shape.panes.length) {
          const glass = new T.Box3()
          for (const pane of shape.panes) glass.union(pane)
          body.aperture = {
            center: glass.getCenter(vec()).applyMatrix4(pose),
            normal: vec().setFromMatrixColumn(pose, 2),
          }
        }
        grid(bounds.min, bounds.max, (k) => {
          if (!this.bodies.has(k)) this.bodies.set(k, [])
          this.bodies.get(k)!.push(body)
        })
      }
      add(name, root)
      for (const binding of shapes[name].movable) {
        // Cosmetic spin and charge animation never advance the circuit clock.
        // A momentary button can also be released by the server on disconnect.
        // Use its resting envelope for both states to keep visibility stable.
        if (binding.channel === 'spin') continue
        const value = binding.channel === 'press' ? 0 : animate(0, part, undefined, 0)
        add(binding.part, bind(new T.Matrix4(), root, binding, value))
      }
      if (!heights.has(part.model)) continue
      const pose = sourcePose(part, new T.Matrix4())
      const origin = vec().setFromMatrixPosition(pose)
      const source = { part, origin, axis: vec().setFromMatrixColumn(pose, 2) }
      const k = key(cell(origin.x), cell(origin.z))
      if (!this.sources.has(k)) this.sources.set(k, [])
      this.sources.get(k)!.push(source)
    }
    for (const list of this.sources.values())
      for (const s of list) {
        if (s.part.model === 'laser') this.beams.set(s.part.id, this.propagate(s))
      }
  }

  beam(p: Part) {
    return this.beams.get(p.id)?.[0]
  }

  segments(p: Part): Segment[] {
    return this.beams.get(p.id) ?? []
  }

  private propagate(source: Source) {
    const segments: Segment[] = []
    const rays = [{ ...source, range: beamRange, power: 1 }]
    // Share the remaining travel budget after each hit. Keep both sides
    // of a splitter even when facing another splitter in a feedback loop.
    for (let i = 0; i < rays.length && i < 64; i++) {
      const s = rays[i]
      const hit = this.trace(s, s.axis, s.range)
      segments.push({ ...hit, origin: s.origin, power: s.power })
      const range = s.range - hit.distance
      if (!hit.part || !hit.aperture || range < 0.001) continue
      const part = hit.part
      const { normal, center } = hit.aperture
      function branch(axis: T.Vector3, efficiency: number) {
        const power = s.power * efficiency
        if (power >= 0.001) rays.push({ part, origin: hit.point, axis, range, power })
      }
      if (part.model === 'lens') {
        // Thin lens: subtract transverse offset / focal length from
        // the incoming slope, measured along the direction of travel.
        const offset = hit.point.clone().sub(center)
        const bend = Math.abs(s.axis.dot(normal)) / focalLength(part)
        branch(s.axis.clone().addScaledVector(offset, -bend).normalize(), 0.94)
      } else {
        const reflected = s.axis.clone().reflect(normal)
        if (part.model === 'mirror') branch(reflected, 0.92)
        else {
          const ratio = splitRatio(part)
          branch(reflected, 0.9 * ratio)
          branch(s.axis, 0.9 * (1 - ratio))
        }
      }
    }
    return segments
  }

  private trace(s: Source, direction: T.Vector3, range: number, ignore?: Part): Hit {
    const ray = new T.Ray(s.origin, direction)
    const point = ray.at(range, vec())
    const result: Hit = { distance: range, point, surface: false }
    const hit = vec(),
      local = new T.Ray()
    const record = (distance: number, part?: Part, aperture?: Aperture) => {
      if (distance < result.distance && distance > 0.001) {
        result.surface = true
        result.part = part
        result.aperture = aperture
        result.distance = distance
        ray.at(distance, point)
      }
    }
    if (ray.intersectBox(this.slab, hit)) record(hit.distanceTo(s.origin))
    // Posts rise one unit above the slab. Inspect only the small grid
    // rectangle through which this ray passes at post height.
    if (point.y <= 1 && direction.y < 0) {
      const a = ray.at((1 - s.origin.y) / direction.y, vec())
      const stud = new T.Box3()
      const x0 = Math.max(0, Math.ceil((Math.min(a.x, point.x) - 1.5) / 12))
      const z0 = Math.max(0, Math.ceil((Math.min(a.z, point.z) - 1.5) / 12))
      const x1 = Math.min(this.slab.max.x - 18, Math.max(a.x, point.x) + 1.5)
      const z1 = Math.min(this.slab.max.z - 18, Math.max(a.z, point.z) + 1.5)
      for (let x = 12 * x0; x <= x1; x += 12)
        for (let z = 12 * z0; z <= z1; z += 12) {
          stud.min.set(x - 1.5, 0, z - 1.5)
          stud.max.set(x + 1.5, 1, z + 1.5)
          if (ray.intersectBox(stud, hit)) record(hit.distanceTo(s.origin))
        }
    }
    const visited = new Set<Body>()
    grid(s.origin, point, (k) => {
      for (const b of this.bodies.get(k) ?? []) {
        if ((b.part === s.part && !b.aperture) || b.part === ignore || visited.has(b)) continue
        visited.add(b)
        if (!ray.intersectsBox(b.bounds)) continue
        local.copy(ray).applyMatrix4(b.inverse)
        for (const box of b.shape.boxes)
          if (local.intersectBox(box, hit)) record(hit.distanceTo(local.origin), b.part)
        if (b.aperture && Math.abs(local.direction.z) > 1e-8) {
          for (const pane of b.shape.panes)
            if (local.intersectBox(pane, hit)) record(hit.distanceTo(local.origin), b.part, b.aperture)
        }
        for (const [v0, v1, v2, v3] of b.shape.quads) {
          if (
            local.intersectTriangle(v0, v1, v2, false, hit) ||
            local.intersectTriangle(v0, v2, v3, false, hit)
          )
            record(hit.distanceTo(local.origin), b.part)
        }
      }
    })
    return result
  }

  receiver(part: Part, base: number): Device['optical'] {
    const kind = part.model
    if (base >= 1 || (kind !== 'photo' && kind !== 'photodiode' && kind !== 'solar_panel')) return
    const links: { id: string; weight: number }[] = []
    const center = vec().set(part.x, part.y + (kind === 'photo' ? 8 : kind === 'photodiode' ? 13 : 5), part.z)
    if (kind === 'solar_panel')
      center.add(
        vec()
          .set(0, 0, -3)
          .applyAxisAngle(up, (part.turn * Math.PI) / 2),
      )
    const span = beamRange + 24
    grid(center.clone().addScalar(-span), center.clone().addScalar(span), (k) => {
      for (const s of this.sources.get(k) ?? []) {
        const beam = this.beams.get(s.part.id)
        let weight: number
        if (beam) {
          // Recombined paths from one emitter share a single solver link.
          weight = 0
          for (const hit of beam) if (hit.part === part && onDetector(part, hit.point)) weight += hit.power
          if (kind === 'solar_panel') weight *= 0.03
        } else {
          const delta = center.clone().sub(s.origin)
          const d = delta.length()
          const spot = s.part.model === 'spotlight'
          const lamp = s.part.model.startsWith('lamp')
          const range = lightRange(s.part)
          if (d > range || d < 0.01) continue
          delta.normalize()
          const limits = cone(s.part)
          const intensity = spot ? T.MathUtils.smoothstep(delta.dot(s.axis), limits.outer, limits.inner) : 1
          if (!intensity || this.trace(s, delta, d, part).surface) continue
          // Normalized sensor response. A focused spot can saturate a detector.
          weight = spot
            ? intensity * 1.65 * (1 - (d / range) ** 2) ** 2
            : ((lamp ? 1 : 0.7 * (0.76 + 0.24 * T.MathUtils.smoothstep(delta.y, -1, 0.5))) *
                (1 - (d / range) ** 2) ** 2) /
              (1 + (d / 28) ** 2)
          if (kind === 'solar_panel') weight *= 0.3 * Math.max(0, -delta.y)
        }
        if (weight > 0.0001) links.push({ id: s.part.id, weight: Math.min(1, weight) })
      }
    })
    if (!links.length) return
    links.sort((a, b) => b.weight - a.weight)
    return { kind, base, links: links.slice(0, 32) }
  }
}

const cache = new WeakMap<Board, Paths>()
export function paths(board: Board) {
  if (!cache.has(board)) cache.set(board, new Paths(board))
  return cache.get(board)!
}

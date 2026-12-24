import { adapterModel } from './mounts'
import { flexible, mountedCablePieces } from './cables'
import * as T from 'three'
import type { Board, Part } from './types'
import { animate, bind, type Binding } from './render/models'
import { cellPose, poseOf, spinOf } from './worldModel'
import { modelOf, casterAngle, angleOf } from './partState'
import { bindStand, standBinding } from './stands'
import { plateSurface, solidSurface } from './opticalMaterials'
import { initialPlate, panelOf } from './panels'
import { OpticalPanel, opticalPanel } from './opticalPanel'
import geometry from './geometry/optical.json'

const vec = () => new T.Vector3()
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
  const quads = (shapes[id].quads ?? []).map((q) => q.map((c) => vec().fromArray(c)))
  const bounds = new T.Box3()
  for (const box of [...boxes, ...panes]) bounds.union(box)
  for (const quad of quads) for (const point of quad) bounds.expandByPoint(point)
  const shape = { boxes, panes, quads, bounds }
  solids.set(id, shape)
  return shape
}

export type Aperture = {
  part: Part
  center: T.Vector3
  normal: T.Vector3
  halfDepth: number
  right: T.Vector3
  up: T.Vector3
}
type Body = {
  sweep?: T.Box3
  visited?: number
  cell: boolean
  part: Part
  bounds: T.Box3
  pose: T.Matrix4
  inverse: T.Matrix4
  shape: Solid
  panel?: OpticalPanel
  aperture?: Aperture
}
export type Hit = {
  cell?: boolean
  collar?: boolean
  part?: Part
  distance: number
  point: T.Vector3
  surface: boolean
  aperture?: Aperture
  normal?: T.Vector3
  thin?: boolean
  exiting?: boolean
}
const size = 48
const cell = (n: number) => Math.floor(n / size)
const key = (x: number, z: number) => x * 65536 + z

export class Grid<V> {
  private cells = new Map<number, V[]>()
  insert(v: V, a: T.Vector3, b = a) {
    for (let x = cell(a.x); x <= cell(b.x); x++)
      for (let z = cell(a.z); z <= cell(b.z); z++) {
        const k = key(x, z)
        if (!this.cells.has(k)) this.cells.set(k, [])
        this.cells.get(k)!.push(v)
      }
  }
  around(center: T.Vector3, range: number) {
    const result: V[] = []
    for (let x = cell(center.x - range); x <= cell(center.x + range); x++)
      for (let z = cell(center.z - range); z <= cell(center.z + range); z++) {
        const bucket = this.cells.get(key(x, z))
        if (bucket) result.push(...bucket)
      }
    return result
  }

  // March just the crossed cells. A grazing sun on a large board can travel
  // hundreds of cells, while most component rays visit only one or two.
  along(ray: T.Ray, hit: Hit, visit: (v: V) => void) {
    let x = cell(ray.origin.x),
      z = cell(ray.origin.z)
    const dx = ray.direction.x,
      dz = ray.direction.z
    const sx = Math.sign(dx),
      sz = Math.sign(dz)
    let tx = dx ? ((x + (dx > 0 ? 1 : 0)) * size - ray.origin.x) / dx : Infinity
    let tz = dz ? ((z + (dz > 0 ? 1 : 0)) * size - ray.origin.z) / dz : Infinity

    const inspect = (bucket: V[]) => {
      for (const v of bucket) visit(v)
    }
    // A fallen loose body can be very far outside the board. Never walk
    // millions of empty cells just because it enlarged the world bounds.
    if (hit.distance * (Math.abs(dx) + Math.abs(dz)) > size * Math.max(32, this.cells.size * 4)) {
      for (const bucket of this.cells.values()) inspect(bucket)
      return
    }
    while (true) {
      const bucket = this.cells.get(key(x, z))
      if (bucket) inspect(bucket)
      if (Math.min(tx, tz) > hit.distance) break
      if (tx < tz) {
        x += sx
        tx += size / Math.abs(dx)
      } else {
        z += sz
        tz += size / Math.abs(dz)
      }
    }
  }
}

function side(v: number, low: number, high: number) {
  return Math.abs(v - low) < 1e-6 ? -1 : Math.abs(v - high) < 1e-6 ? 1 : 0
}

function boxNormal(box: T.Box3, point: T.Vector3, direction: T.Vector3) {
  // At an edge prefer a face the ray crosses over a parallel face.
  const x = side(point.x, box.min.x, box.max.x)
  const y = side(point.y, box.min.y, box.max.y)
  const z = side(point.z, box.min.z, box.max.z)
  const dx = Math.abs(x * direction.x),
    dy = Math.abs(y * direction.y),
    dz = Math.abs(z * direction.z)
  if (dx >= dy && dx >= dz) return vec().setX(x)
  return dy >= dz ? vec().setY(y) : vec().setZ(z)
}

// A board snapshot owns the exact transformed boxes, planes and double-sided
// quads used by every component ray, optical interaction and solar sample.
export class LightGeometry {
  // A spin envelope is included even when the current pose misses. This
  // also observes incoming sky rays, blocked paths and secondary bounces.
  crossesRotor = false
  private serial = 0
  // Scratch space never escapes the synchronous nearest-intersection query.
  private ray = new T.Ray()
  private local = new T.Ray()
  private hit = vec()
  private worldHit = vec()
  private stud = new T.Box3()
  private probe = vec()
  private testPoint = vec()
  private bodies = new Grid<Body>()
  private wide: Body[] = []
  private volumes = new Map<Part, Body[]>()
  readonly plate: ReturnType<typeof plateSurface>
  private slab?: OpticalPanel
  readonly panes: Aperture[] = []
  readonly apertures = new Grid<Aperture>()
  readonly bounds: T.Box3
  constructor(board: Board) {
    this.plate = plateSurface(board)
    if (!board.noBase) this.slab = new OpticalPanel(panelOf(initialPlate(board)))
    this.bounds = this.slab?.bounds.clone() ?? new T.Box3()
    for (const part of board.parts) {
      if (part.model === 'baseboard') {
        this.add(part, part.model, poseOf(board, part))
        continue
      }
      // Fitted optical caps are represented by the coupling in fibreRoute.
      // The legacy model is a pair of sleeves on a presentation tray.
      if (part.mount && part.model === 'adapters') continue
      if (flexible(part)) {
        for (const { name, pose } of mountedCablePieces(board, part)) this.add(part, name, pose)
        continue
      }
      const cell = cellPose(board, part)
      const name = adapterModel(board, part) ?? modelOf(board, part)
      if (!shapes[name]) continue
      const root = poseOf(board, part)
      this.add(part, name, root)
      if (cell) this.add(part, 'battery_cell', cell)
      for (const binding of shapes[name].movable) {
        if (standBinding(binding.channel)) {
          if (binding.channel !== 'standInsert' || !part.empty)
            this.add(part, binding.part, bindStand(new T.Matrix4(), root, binding, part, board))
          continue
        }
        const turns = binding.channel === 'spin' ? spinOf(board, part) : undefined
        const value = angleOf(board, part, binding.channel) ?? turns ?? animate(0, part, undefined, 0)
        let sweep: T.Box3 | undefined
        if (part.model === 'anemometer') {
          // The blades turn about local Z. Rays outside their full sweep
          // stay cached while the vane coasts or accelerates.
          const { min, max } = solid(binding.part).bounds
          const pivot = vec().fromArray(binding.pivot!)
          const radius = Math.hypot(
            Math.max(pivot.x - min.x, max.x - pivot.x),
            Math.max(pivot.y - min.y, max.y - pivot.y),
          )
          sweep = new T.Box3(
            vec().set(pivot.x - radius, pivot.y - radius, min.z),
            vec().set(pivot.x + radius, pivot.y + radius, max.z),
          )
            .applyMatrix4(root)
            .expandByScalar(0.001)
        } else if (turns !== undefined && binding.bindingType === 'rotate' && binding.axis?.[1] === 1) {
          const { min, max } = solid(binding.part).bounds
          const pivot = vec().fromArray(binding.pivot!)
          const radius = Math.hypot(
            Math.max(Math.abs(min.x - pivot.x), Math.abs(max.x - pivot.x)),
            Math.max(Math.abs(min.z - pivot.z), Math.abs(max.z - pivot.z)),
          )
          const center = vec().fromArray(binding.at)
          sweep = new T.Box3(
            vec()
              .set(pivot.x - radius, min.y, pivot.z - radius)
              .add(center),
            vec()
              .set(pivot.x + radius, max.y, pivot.z + radius)
              .add(center),
          )
            .applyMatrix4(root)
            .expandByScalar(0.001)
        }
        this.add(
          part,
          binding.part,
          bind(new T.Matrix4(), root, binding, value, casterAngle(board, part)),
          sweep,
        )
      }
    }
  }
  private add(part: Part, id: string, pose: T.Matrix4, sweep?: T.Box3) {
    const panel = id === 'baseboard' ? opticalPanel(panelOf(part)) : undefined
    const shape: Solid = panel ? { bounds: panel.bounds, boxes: [], panes: [], quads: [] } : solid(id)
    if (shape.bounds.isEmpty()) return
    const bounds = shape.bounds.clone().applyMatrix4(pose)
    this.bounds.union(bounds)
    const body: Body = {
      sweep,
      cell: id === 'battery_cell' && !!part.ejected,
      part,
      bounds,
      pose,
      inverse: pose.clone().invert(),
      shape,
      panel,
    }
    if (shape.panes.length) {
      const glass = new T.Box3()
      for (const pane of shape.panes) glass.union(pane)
      const span = glass.getSize(vec())
      const center = glass.getCenter(vec()).applyMatrix4(pose)
      body.aperture = {
        part,
        center,
        // The generated optical planes are flat. The rendered windows
        // still occupy a thickness when setting the shadow near plane.
        halfDepth: id.startsWith('tube_insert_')
          ? shape.bounds.max.z
          : id === '$lens' || id === 'lens_insert'
            ? 2.5
            : id === 'collimator'
              ? 3
              : 0.5,
        normal: vec().setFromMatrixColumn(pose, 2).normalize(),
        right: vec()
          .setFromMatrixColumn(pose, 0)
          .multiplyScalar(span.x / 2),
        up: vec()
          .setFromMatrixColumn(pose, 1)
          .multiplyScalar(span.y / 2),
      }
      this.apertures.insert(body.aperture, center)
      this.panes.push(body.aperture)
    }
    const region = sweep ?? bounds
    // A long narrow plate rotating diagonally can cover millions of empty
    // grid buckets. Check its world box once instead of indexing that area.
    const dx = cell(region.max.x) - cell(region.min.x) + 1
    const dz = cell(region.max.z) - cell(region.min.z) + 1
    if (panel && dx * dz > 1024) this.wide.push(body)
    else this.bodies.insert(body, region.min, region.max)
    if (!body.cell && solidSurface(part).opacity < 1) {
      if (!this.volumes.has(part)) this.volumes.set(part, [])
      this.volumes.get(part)!.push(body)
    }
  }
  inside(part: Part | undefined, point: T.Vector3) {
    if (!part) return this.slab?.contains(point) ?? false
    return (
      this.volumes.get(part)?.some((body) => {
        const local = point.clone().applyMatrix4(body.inverse)
        if (body.panel) return body.panel.contains(local)
        return body.shape.boxes.some((box) => box.containsPoint(local))
      }) ?? false
    )
  }

  trace(origin: T.Vector3, direction: T.Vector3, range: number, source?: Part, target?: Part): Hit {
    // Cross the internal seams of adjacent or overlapping boxes without
    // charging another optical interface or consuming a transport bounce.
    let offset = 0
    let start = origin
    for (;;) {
      const hit = this.nearest(start, direction, range - offset, source, target)
      hit.distance += offset
      if (
        !hit.surface ||
        hit.aperture ||
        hit.cell ||
        hit.thin ||
        (hit.part ? !this.volumes.has(hit.part) : this.plate.opacity === 1)
      )
        return hit
      const before = this.inside(hit.part, this.testPoint.copy(hit.point).addScaledVector(direction, -0.001))
      const after = this.inside(hit.part, this.testPoint.copy(hit.point).addScaledVector(direction, 0.001))
      if (before !== after) {
        hit.exiting = before
        return hit
      }
      offset = hit.distance + 0.001
      if (offset >= range)
        return { distance: range, point: origin.clone().addScaledVector(direction, range), surface: false }
      start = origin.clone().addScaledVector(direction, offset)
    }
  }

  private nearest(origin: T.Vector3, direction: T.Vector3, range: number, source?: Part, target?: Part): Hit {
    const ray = this.ray.set(origin, direction)
    const point = ray.at(range, vec())
    const result: Hit = { distance: range, point, surface: false }
    const { hit, worldHit, local } = this
    const record = (box?: T.Box3, body?: Body, aperture?: Aperture, quad?: T.Vector3[]) => {
      const distance = body
        ? worldHit.copy(hit).applyMatrix4(body.pose).distanceTo(origin)
        : hit.distanceTo(origin)
      if (distance < result.distance && distance > 0.001) {
        result.surface = true
        result.part = body?.part
        result.cell = body?.cell
        result.collar = body?.part.model === 'tree' && !!box && box.max.y <= 8
        result.aperture = aperture
        result.thin = !!quad
        result.distance = distance
        ray.at(distance, point)
        const normal = quad
          ? T.Triangle.getNormal(quad[0], quad[1], quad[2], vec())
          : boxNormal(box!, hit, body ? local.direction : direction)
        if (body) normal.transformDirection(body.pose)
        result.normal = normal.dot(direction) > 0 ? normal.negate() : normal
      }
    }
    this.slab?.visit(ray, result.distance, this.probe, this.stud, (box) => {
      if (ray.intersectBox(box, hit)) record(box)
    })
    // A body may span several grid cells. A stamp avoids allocating a
    // Set for every ray and is local to this synchronous nearest query.
    const serial = ++this.serial
    const visit = (b: Body) => {
      if (b.visited === serial) return
      b.visited = serial
      if (
        b.sweep &&
        !this.crossesRotor &&
        (b.sweep.containsPoint(origin) ||
          (ray.intersectBox(b.sweep, hit) && hit.distanceToSquared(origin) <= result.distance ** 2))
      )
        this.crossesRotor = true
      if (b.part === source || b.part === target) return
      const { min, max } = b.bounds
      if (
        (origin.y > max.y && point.y > max.y) ||
        (origin.y < min.y && point.y < min.y) ||
        (origin.x > max.x && point.x > max.x) ||
        (origin.x < min.x && point.x < min.x) ||
        (origin.z > max.z && point.z > max.z) ||
        (origin.z < min.z && point.z < min.z) ||
        !ray.intersectsBox(b.bounds)
      )
        return
      local.copy(ray).applyMatrix4(b.inverse)
      if (b.panel) {
        b.panel.visit(local, result.distance, this.probe, this.stud, (box) => {
          if (local.intersectBox(box, hit)) record(box, b)
        })
        return
      }
      for (const box of b.shape.boxes) if (local.intersectBox(box, hit)) record(box, b)
      if (b.aperture && Math.abs(local.direction.z) > 1e-8)
        for (const pane of b.shape.panes) if (local.intersectBox(pane, hit)) record(pane, b, b.aperture)
      for (const quad of b.shape.quads) {
        const [v0, v1, v2, v3] = quad
        if (
          local.intersectTriangle(v0, v1, v2, false, hit) ||
          local.intersectTriangle(v0, v2, v3, false, hit)
        )
          record(undefined, b, undefined, quad)
      }
    }
    for (const body of this.wide) visit(body)
    this.bodies.along(ray, result, visit)
    return result
  }
}

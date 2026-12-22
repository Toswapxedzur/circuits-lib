import { MathUtils, Matrix4, Quaternion, Ray, Vector3 } from 'three'

// Distances are in port-local model units. Steps start at min. Explicit detents
// replace the regular grid. A zero-length interval locks that degree of freedom.
export type MountAxis = { min: number; max: number; step?: number; detents?: readonly number[] }
export type MountCoords = { u?: number; v?: number; w?: number; twist?: number }
type Path = { kind: 'path'; points: readonly Vector3[]; u?: MountAxis }
export type MountShape = (
  | { kind: 'point' }
  | { kind: 'line'; u: MountAxis }
  | Path
  | { kind: 'plane'; u: MountAxis; v: MountAxis }
  | { kind: 'volume'; u: MountAxis; v: MountAxis; w: MountAxis }
) & { twist?: true | MountAxis } // radians about +Z, locked unless enabled

function stops(axis: MountAxis) {
  return axis.detents?.filter((d) => d >= axis.min && d <= axis.max).sort((a, b) => a - b)
}

function snap(axis: MountAxis, value = 0) {
  const { min, max, step } = axis
  const x = MathUtils.clamp(value, min, max)
  const ds = stops(axis)
  if (ds?.length) return ds.reduce((a, b) => (Math.abs(x - a) <= Math.abs(x - b) ? a : b))
  if (!step || step <= 0) return x
  const last = Math.floor((max - min) / step + 1e-10)
  return Math.min(max, min + Math.min(last, Math.round((x - min) / step)) * step)
}

function pathAxis({ points, u }: Path): MountAxis {
  let length = 0
  for (let i = 1; i < points.length; i++) length += points[i].distanceTo(points[i - 1])
  const min = MathUtils.clamp(u?.min ?? 0, 0, length)
  return { ...u, min, max: MathUtils.clamp(u?.max ?? length, min, length) }
}

export function constrainMount(shape: MountShape, coords: MountCoords): MountCoords {
  const result: MountCoords = {}
  if (shape.kind !== 'point') result.u = snap(shape.kind === 'path' ? pathAxis(shape) : shape.u, coords.u)
  if ('v' in shape) result.v = snap(shape.v, coords.v)
  if ('w' in shape) result.w = snap(shape.w, coords.w)
  if (shape.twist) result.twist = shape.twist === true ? (coords.twist ?? 0) : snap(shape.twist, coords.twist)
  return result
}

// Parallel transport keeps the insert's roll through bends. At an exact
// vertex use the incoming tangent, ignoring duplicate vertices.
function pathFrame({ points }: Path, u: number) {
  const rotation = new Quaternion()
  const tangent = new Vector3(0, 0, 1)
  for (let i = 1; i < points.length; i++) {
    const start = points[i - 1]
    const direction = points[i].clone().sub(start)
    const length = direction.length()
    if (!length) continue
    direction.normalize()
    rotation.premultiply(new Quaternion().setFromUnitVectors(tangent, direction))
    if (u <= length)
      return new Matrix4()
        .makeRotationFromQuaternion(rotation)
        .setPosition(start.clone().addScaledVector(direction, u))
    tangent.copy(direction)
    u -= length
  }
  return new Matrix4().makeRotationFromQuaternion(rotation).setPosition(points.at(-1) ?? new Vector3())
}

// Lines advance along +Z. Plane and volume coordinates follow X/Y/Z.
export function mountFrame(shape: MountShape, world: Matrix4, coords: MountCoords) {
  const { u = 0, v = 0, w = 0, twist = 0 } = constrainMount(shape, coords)
  const local =
    shape.kind === 'path'
      ? pathFrame(shape, u)
      : new Matrix4().makeTranslation(shape.kind === 'line' ? 0 : u, v, shape.kind === 'line' ? u : w)
  if (twist) local.multiply(new Matrix4().makeRotationZ(twist))
  return world.clone().multiply(local)
}

// Compare coordinates only within the same port. Path clearance follows the
// track's arc length, and twisting in place never frees an occupied seat.
export function mountDistance(a: MountCoords, b: MountCoords) {
  return Math.hypot((a.u ?? 0) - (b.u ?? 0), (a.v ?? 0) - (b.v ?? 0), (a.w ?? 0) - (b.w ?? 0))
}

type Hit = { coords: MountCoords; point: Vector3; depth: number; error: number }
const fixed: MountAxis = { min: 0, max: 0 }

// In a rectangular port the closest local position is the component-wise
// clamp/snap of a point on the ray. Between bounds and detent midpoints the
// squared error is quadratic. Test its minimum on each interval, including
// grazing rays and rays that miss the rectangle or box altogether.
function projectBox(
  shape: MountShape & { kind: 'plane' | 'volume' },
  world: Matrix4,
  ray: Ray,
  visit: (coords: MountCoords) => void,
) {
  const local = ray.clone().applyMatrix4(world.clone().invert())
  const axes = [shape.u, shape.v, shape.kind === 'volume' ? shape.w : fixed]
  const scales = new Vector3().setFromMatrixScale(world)
  const cuts = [0]
  axes.forEach((axis, i) => {
    const direction = local.direction.getComponent(i)
    if (!direction) return
    function cut(x: number) {
      const t = (x - local.origin.getComponent(i)) / direction
      if (t > 0) cuts.push(t)
    }
    const ds = stops(axis)
    if (ds?.length) {
      for (let k = 1; k < ds.length; k++) cut((ds[k - 1] + ds[k]) / 2)
    } else if (axis.step && axis.step > 0) {
      const count = Math.floor((axis.max - axis.min) / axis.step + 1e-10)
      for (let k = 0; k < count; k++) cut(axis.min + (k + 0.5) * axis.step)
    } else {
      cut(axis.min)
      cut(axis.max)
    }
  })
  cuts.sort((a, b) => a - b)
  for (let j = 0; j < cuts.length; j++) {
    const lo = cuts[j],
      hi = cuts[j + 1] ?? Infinity
    if (lo === hi) continue
    const sample = local.at(isFinite(hi) ? (lo + hi) / 2 : lo + 1, new Vector3())
    let numerator = 0,
      denominator = 0
    axes.forEach((axis, i) => {
      const x = sample.getComponent(i)
      if (!axis.step && !axis.detents?.length && x > axis.min && x < axis.max) return
      const d = local.direction.getComponent(i),
        weight = scales.getComponent(i) ** 2
      numerator += weight * d * (snap(axis, x) - local.origin.getComponent(i))
      denominator += weight * d * d
    })
    const t = denominator ? MathUtils.clamp(numerator / denominator, lo, hi) : lo
    const { x, y, z } = local.at(t, sample)
    visit({ u: x, v: y, w: z })
  }
}

export function projectMount(
  shape: MountShape,
  world: Matrix4,
  ray: Ray,
  initial: MountCoords = {},
): Hit | undefined {
  let best: Hit | undefined
  function consider(coords: MountCoords, point: Vector3) {
    const depth = point.clone().sub(ray.origin).dot(ray.direction)
    if (depth < -1e-9) return
    const error = ray.distanceToPoint(point)
    if (!best || error < best.error - 1e-9 || (Math.abs(error - best.error) <= 1e-9 && depth < best.depth))
      best = { coords, point, depth, error }
  }
  function visit(candidate: MountCoords) {
    const coords = constrainMount(shape, { ...candidate, twist: initial.twist })
    consider(coords, new Vector3(coords.u, coords.v, coords.w).applyMatrix4(world))
  }
  // Clip stops to this segment. A stop just around a corner may be nearer
  // in arc length while being farther from the ray than one on this side.
  function segment(a: Vector3, b: Vector3, start: number, end: number, axis: MountAxis) {
    let min = Math.max(start, axis.min),
      max = Math.min(end, axis.max)
    if (min > max) return
    const from = a.clone().applyMatrix4(world)
    const delta = b.clone().applyMatrix4(world).sub(from)
    if (!delta.lengthSq()) return
    const offset = from.clone().sub(ray.origin)
    const depth = offset.dot(ray.direction),
      change = delta.dot(ray.direction)
    if (change > 0) min = Math.max(min, start - (depth * (end - start)) / change)
    if (change < 0) max = Math.min(max, start - (depth * (end - start)) / change)
    if (min > max) return
    const detents = stops(axis)
    if (detents?.length) {
      if (!detents.some((x) => x >= min && x <= max)) return
    } else if (axis.step && axis.step > 0) {
      min = axis.min + Math.ceil((min - axis.min) / axis.step - 1e-10) * axis.step
      if (min > max + 1e-10) return
    }
    // Minimize perpendicular distance to the ray. An end-on view
    // leaves the entire segment tied, so select the nearest allowed seat.
    const across = delta.clone().addScaledVector(ray.direction, -change)
    const target =
      across.lengthSq() < 1e-20 * delta.lengthSq()
        ? change < 0
          ? max
          : min
        : start - ((end - start) * offset.dot(across)) / across.lengthSq()
    const u = snap({ ...axis, min, max }, target)
    const point = from.addScaledVector(delta, (u - start) / (end - start))
    consider(shape.twist ? { u, twist } : { u }, point)
  }
  const twist = constrainMount(shape, initial).twist
  if (shape.kind === 'point') visit({})
  else if (shape.kind === 'line') {
    const { min, max } = shape.u
    if (min === max) consider(constrainMount(shape, initial), new Vector3(0, 0, min).applyMatrix4(world))
    else segment(new Vector3(0, 0, min), new Vector3(0, 0, max), min, max, shape.u)
  } else if (shape.kind === 'path') {
    let u = 0
    const points = shape.points,
      axis = pathAxis(shape)
    for (let i = 1; i < points.length; i++) {
      const next = u + points[i].distanceTo(points[i - 1])
      segment(points[i - 1], points[i], u, next, axis)
      u = next
    }
    if (!u && points.length) consider(constrainMount(shape, initial), points[0].clone().applyMatrix4(world))
  } else projectBox(shape, world, ray, visit)
  return best
}

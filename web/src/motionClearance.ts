import { Box3, Matrix3, Triangle, Vector3 } from 'three'
import type { OBB } from 'three/examples/jsm/math/OBB.js'
import type { Board, Part } from './types'
import { poseOf } from './worldModel'
import { placementEpsilon } from './studTypes'

// Mesh vertices are exported as float32. Two adjacent track ends transformed
// into the same world frame may differ by a few ulps at the 100px scale.
const tolerance = Math.max(placementEpsilon, 2e-5)

function cut(points: Vector3[], normal: Vector3, origin: Vector3, direction: Vector3) {
  const offset = normal.dot(origin)
  const d = points.map((p) => normal.dot(p) - offset)
  if (Math.min(...d) >= -tolerance || Math.max(...d) <= tolerance) return
  let lo = Infinity,
    hi = -Infinity
  for (let i = 0; i < points.length; i++) {
    const j = (i + 1) % points.length
    if (d[i] * d[j] > 0 || d[i] === d[j]) continue
    const x = points[i].dot(direction)
    const t = x + ((points[j].dot(direction) - x) * d[i]) / (d[i] - d[j])
    lo = Math.min(lo, t)
    hi = Math.max(hi, t)
  }
  return { lo, hi }
}

// A sheet must cross the other sheet's open interior. Sharing an edge or
// touching the same plane is allowed. Split warped quads as the renderer does.
function cross(a: Vector3[], b: Vector3[]) {
  const n = Triangle.getNormal(a[0], a[1], a[2], new Vector3())
  const m = Triangle.getNormal(b[0], b[1], b[2], new Vector3())
  const axis = new Vector3().crossVectors(n, m)
  if (axis.lengthSq() < 1e-16) return false
  axis.normalize()
  const x = cut(a, m, b[0], axis),
    y = x && cut(b, n, a[0], axis)
  return !!x && !!y && Math.min(x.hi, y.hi) - Math.max(x.lo, y.lo) > tolerance
}
function triangles(q: Vector3[]) {
  const n = Triangle.getNormal(q[0], q[1], q[2], new Vector3())
  return n.lengthSq() && Math.abs(n.dot(q[3]) - n.dot(q[0])) <= tolerance
    ? [q]
    : [
        [q[0], q[1], q[2]],
        [q[0], q[2], q[3]],
      ]
}

function faceInBox(q: Vector3[], box: OBB) {
  const inv = new Matrix3().copy(box.rotation).transpose()
  const [a, b, c, d] = q.map((p) => p.clone().sub(box.center).applyMatrix3(inv))
  const h = box.halfSize
  const local = new Box3(h.clone().negate(), h)
  return local.intersectsTriangle(new Triangle(a, b, c)) || local.intersectsTriangle(new Triangle(a, c, d))
}

export function intersectsPiece(a: OBB, b: OBB, u?: Vector3[], v?: Vector3[]) {
  if (u && v) {
    const right = triangles(v)
    return triangles(u).some((x) => right.some((y) => cross(x, y)))
  }
  if (u) return faceInBox(u, b)
  if (v) return faceInBox(v, a)
  return a.intersectsOBB(b)
}

const tracks = new Set([
  'motion_railway0',
  'motion_41',
  'motion_42',
  'motion_43',
  'motion_44',
  'motion_28',
  'motion_48',
])
export function rollingContact(board: Board, wheel: Part, track: Part) {
  if (wheel.model !== 'motion_rail' || !tracks.has(track.model)) return false
  const frame = poseOf(board, track).invert().multiply(poseOf(board, wheel))
  const center = new Vector3(0, 20, 0).applyMatrix4(frame)
  const s = 24 / 108,
    c = Math.sqrt(1 - s * s)
  const hub =
    track.model === 'motion_48' || track.model === 'motion_28'
      ? 66
      : track.model === 'motion_44'
        ? 17 + (22 + center.x * s) / c
        : 26
  // Allow the corners of the polygonal tread at the nominal rolling height.
  return center.y >= hub - 1.1 && Math.abs(frame.elements[6]) < 0.01
}

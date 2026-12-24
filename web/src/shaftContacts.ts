import { Box3, Matrix3, Matrix4, Vector3 } from 'three'
import { OBB } from 'three/examples/jsm/math/OBB.js'
import { isExpansion, visualBounds } from './board'
import { flexible } from './cables'
import { adapterModel } from './mounts'
import { colliders, skin } from './geometry/colliders'
import { alignSlides, kitContact, sliderTravel } from './driveKit'
import type { Rig, Train } from './interfaces'
import { enabled, servo, stoppedTorques } from './mechanics'
import { casterAngle, angleOf, modelOf } from './partState'
import { animate, bind, type Binding } from './render/models'
import { bindStand, standBinding } from './stands'
import type { Board, Part, RotorState, Readings } from './types'
import { builtIn, poseOf, spinOf } from './worldModel'

// Jolt does not resolve two kinematic objects. Sweep the rotating shapes
// against nearby mounted geometry before passing the pose to Jolt.
type Piece = ReturnType<typeof colliders>[number]
const localBoxes = new WeakMap<Piece, OBB>()
function localBox(piece: Piece) {
  const cached = localBoxes.get(piece)
  if (cached) return cached
  const { center, half, points } = piece
  const box = new OBB(center.clone(), half.clone())
  if (points) {
    // A rotor blade is built from angled quads. A model-aligned bounding
    // rectangle would stop it before the blade ever touched the obstacle.
    const x = points[1].clone().sub(points[0]).normalize()
    const z = x.clone().cross(points[3].clone().sub(points[0])).normalize()
    if (z.lengthSq() > 0) {
      const y = z.clone().cross(x)
      box.rotation.setFromMatrix4(new Matrix4().makeBasis(x, y, z))
      const extent = (axis: Vector3) => Math.max(...points.map((v) => Math.abs(v.dot(axis))))
      box.halfSize.set(extent(x), extent(y), skin)
    }
  }
  box.halfSize.max(new Vector3(skin, skin, skin))
  localBoxes.set(piece, box)
  return box
}
const axis = (p: Part) =>
  p.axis === 'x' ? new Vector3(1, 0, 0) : p.axis === 'z' ? new Vector3(0, 0, 1) : new Vector3(0, 1, 0)
export function poseBoxes(board: Board, p: Part, inset = 0.001) {
  const root = poseOf(board, p),
    builtin = builtIn(p)
  const transforms = new Map<Binding, Matrix4>()
  return colliders(adapterModel(board, p) ?? modelOf(board, p), p.empty, p.panel).map((piece) => {
    const m = piece.binding
    let pose = root
    if (m) {
      let head = transforms.get(m)
      if (!head) {
        const value = angleOf(board, p, m.channel) ?? spinOf(board, p) ?? animate(0, p, undefined, 0)
        head = standBinding(m.channel)
          ? bindStand(new Matrix4(), root, m, p, board)
          : bind(new Matrix4(), root, m, value, casterAngle(board, p))
        transforms.set(m, head)
      }
      pose = head
    }
    const box = localBox(piece).clone()
    box.halfSize.addScalar(-inset)
    box.center.applyMatrix4(pose)
    box.rotation.premultiply(new Matrix3().setFromMatrix4(new Matrix4().extractRotation(pose)))
    if (m) box.halfSize.multiply(new Vector3().setFromMatrixScale(pose))
    const translate = m?.channel === 'travel'
    const moving = builtin ? m?.channel === 'spin' || translate : !!board.runtime?.rotors[p.id]
    const pivot = builtin && m?.pivot ? new Vector3(...m.at).add(new Vector3(...m.pivot)) : new Vector3()
    pivot.applyMatrix4(root)
    const normal = (builtin && m?.axis ? new Vector3(...m.axis) : axis(p)).transformDirection(root)
    const factor = builtin && m && !translate ? m.degPerUnit / (servo(p) ? 1 : 360) : 1
    return { piece, pose, box, translate, moving, pivot, normal, factor, stud: piece.stud }
  })
}
type Shape = ReturnType<typeof poseBoxes>[number]
function envelope(shape: Shape) {
  const { box, pivot, normal } = shape
  const result = new Box3(),
    v = new Vector3()
  for (let i = 0; i < 8; i++) {
    const { x, y, z } = box.halfSize
    v.set(i & 1 ? x : -x, i & 2 ? y : -y, i & 4 ? z : -z)
      .applyMatrix3(box.rotation)
      .add(box.center)
    if (shape.translate) {
      result
        .expandByPoint(v.clone().addScaledVector(normal, 36))
        .expandByPoint(v.addScaledVector(normal, -36))
      continue
    }
    if (!shape.moving) {
      result.expandByPoint(v)
      continue
    }
    const point = pivot.clone().addScaledVector(normal, v.sub(pivot).dot(normal))
    const radius = v.add(pivot).distanceTo(point)
    const half = new Vector3(...normal.toArray().map((c) => radius * Math.sqrt(Math.max(0, 1 - c * c))))
    result.expandByPoint(point.clone().sub(half)).expandByPoint(point.add(half))
  }
  return result
}

type Pair = { a: Part; b: Part; i: number; j: number }
const candidates = new WeakMap<Rig, Pair[]>()
function nearby(board: Board, rig: Rig) {
  const prev = candidates.get(rig)
  if (prev) return prev
  const pairs: Pair[] = []
  // Jolt resolves the circular running surface. Sweeping the faceted artwork
  // against its matched rail would incorrectly brake a rolling wheel.
  const active = (p: Part) => rig.members.has(p.id) || enabled(board, p)
  const fixed = board.parts.filter(
    (p) => !p.loose && !flexible(p) && !['motion_road', 'motion_rail', 'motion_29'].includes(p.model),
  )
  if (fixed.some(active)) {
    const list = fixed.map((p) => {
      const shapes = poseBoxes(board, p),
        bounds = shapes.map(envelope)
      const box = bounds.reduce((all, b) => all.union(b), new Box3())
      // Articulated obstacles can change their shape without a layout edit.
      const variable = !active(p) && (isExpansion(p.model) || angleOf(board, p) !== undefined)
      if (variable) {
        const bounds = visualBounds(p)
        box.expandByPoint(new Vector3().fromArray(bounds)).expandByPoint(new Vector3().fromArray(bounds, 3))
      }
      return { p, shapes, bounds, box, variable }
    })
    for (const a of list) {
      if (!active(a.p)) continue
      for (const b of list) {
        if (a === b || !a.box.intersectsBox(b.box)) continue
        if (
          kitContact(a.p, b.p, rig) ||
          rig.edges.some(
            (e) => e.kind !== 'link' && ((e.a === a.p && e.b === b.p) || (e.a === b.p && e.b === a.p)),
          )
        )
          continue
        a.shapes.forEach((s, i) => {
          if (!s.moving || !a.bounds[i].intersectsBox(b.box)) return
          if (b.variable) {
            pairs.push({ a: a.p, b: b.p, i, j: -1 })
            return
          }
          b.shapes.forEach((t, j) => {
            if (t.moving && active(b.p) && a.p.id > b.p.id) return
            if (a.bounds[i].intersectsBox(b.bounds[j])) pairs.push({ a: a.p, b: b.p, i, j })
          })
        })
      }
    }
  }
  candidates.set(rig, pairs)
  return pairs
}

// A crank can cross dead center within a single step. Sweeping along the
// instantaneous slider velocity would miss the excursion in that case.
type Sweep = number | { angle: number; turn: number; sign: number }
function advance(d: Sweep, t: number) {
  return typeof d === 'number' ? t * d : d.sign * (sliderTravel(d.angle + t * d.turn) - sliderTravel(d.angle))
}
function sweep(a: Shape, b: Shape, da: Sweep, db: Sweep) {
  const arc = (s: Shape, d: Sweep) =>
    typeof d === 'object'
      ? 10 * Math.abs(d.turn)
      : Math.abs(d) * (s.translate ? 1 : s.box.center.distanceTo(s.pivot) + s.box.halfSize.length())
  const n = Math.min(256, Math.max(1, Math.ceil((arc(a, da) + arc(b, db)) / 0.4)))
  const rotation = new Matrix4(),
    matrix = new Matrix3()
  const left = new OBB(),
    right = new OBB()
  function at(s: Shape, delta: number, target: OBB) {
    if (!delta) return s.box
    if (s.translate) {
      target.copy(s.box)
      target.center.addScaledVector(s.normal, delta)
      return target
    }
    rotation.makeRotationAxis(s.normal, delta)
    target.copy(s.box)
    target.center.sub(s.pivot).applyMatrix4(rotation).add(s.pivot)
    target.rotation.premultiply(matrix.setFromMatrix4(rotation))
    return target
  }
  const hit = (t: number) => at(a, advance(da, t), left).intersectsOBB(at(b, advance(db, t), right))
  for (let k = 1; k <= n; k++)
    if (hit(k / n)) {
      let lo = (k - 1) / n,
        hi = k / n
      for (let j = 0; j < 12; j++) {
        const mid = (lo + hi) / 2
        if (hit(mid)) hi = mid
        else lo = mid
      }
      return lo
    }
  return 1
}

export function stopAtContacts(
  board: Board,
  rig: Rig,
  next: Record<string, RotorState>,
  dt: number,
  readings: Readings,
  loads: Record<string, number>,
) {
  const pairs = nearby(board, rig)
  if (!pairs.length) return
  const poses = new Map<Part, Shape[]>()
  function get(p: Part) {
    if (!poses.has(p)) poses.set(p, poseBoxes(board, p))
    return poses.get(p)!
  }
  const stops = new Map<Part | Train, { hit: Part; t: number }>()
  const slides = new Map(rig.kit?.slides.map((pair) => [pair.slide, pair]))
  function delta(p: Part, s: Shape): Sweep {
    if (!s.moving) return 0
    const pair = s.translate && slides.get(p)
    if (pair) {
      const id = pair.crank.id
      const turn = next[id].speed * dt
      return turn ? { angle: board.runtime?.rotors[id]?.angle ?? 0, turn, sign: pair.sign } : 0
    }
    return (next[p.id]?.speed ?? 0) * dt * s.factor
  }
  function stop(p: Part, t: number) {
    p = slides.get(p)?.crank ?? p
    const key = rig.members.get(p.id) ?? p
    if (t < (stops.get(key)?.t ?? 1)) stops.set(key, { hit: p, t })
  }
  for (const { a, b, i, j } of pairs) {
    const left = get(a)[i]
    if (!left) continue
    const da = delta(a, left)
    for (const right of j < 0 ? get(b) : [get(b)[j]]) {
      if (!right) continue
      const db = delta(b, right)
      if (!da && !db) continue
      const t = sweep(left, right, da, db)
      if (t >= 1) continue
      if (da) stop(a, t)
      if (db && (rig.members.has(b.id) || enabled(board, b))) stop(b, t)
    }
  }
  for (const { hit, t } of stops.values()) {
    const train = rig.members.get(hit.id)
    for (const { part } of train?.members ?? [{ part: hit }]) {
      const r = next[part.id]
      r.angle = (board.runtime?.rotors[part.id]?.angle ?? 0) + r.speed * dt * t
    }
    if (train) stoppedTorques(board, train, hit, readings, loads, dt, next)
    else next[hit.id].speed = 0
  }
  if (stops.size) alignSlides(rig, next)
}

import { ledModels } from './ledColors'
import { Matrix3, Matrix4, Vector3 } from 'three'
import { elevation } from './partState'
import { mountIndex } from './mounts'
import { isTube } from './opticalParts'
import { standPose, standSpec } from './stands'
import type { Board, Part } from './types'
import { poseOf } from './worldModel'

const pickups = new Map([
  ['laser', 1],
  ['spotlight', 0.65],
  ['collimator', 1],
  ...ledModels.map((model) => [model, 0.35] as const),
  ['rgb', 0.35],
  ['lamp', 0.2],
  ['lamp_3v', 0.2],
  ['lamp_6v', 0.2],
])
export const isFibreSource = (model: string) => pickups.has(model)
export const isFibreTarget = (model: string) =>
  model === 'photodiode' || model === 'collimator' || isTube(model)

export interface FibreEnd {
  at: Vector3
  axis: Vector3
  pose: Matrix4
  adapter?: string
}
export interface FibreRoute {
  target: Part
  ends: [FibreEnd, FibreEnd]
  points: Vector3[]
  width: 1 | 2 | 3 | 4
  status: 'connected' | 'unreachable' | 'bend'
  efficiency: number
  output?: Matrix4
}

const translation = (y: number, z = 0) => new Matrix4().makeTranslation(0, y, z)
function tubeSocket(board: Board, p: Part) {
  if (p.model !== 'tube_insert') return standSpec(p.model)
  const host = p.mount && mountIndex(board).byId.get(p.mount.host)
  const width = host && standSpec(host.model)?.width
  return width ? standSpec('tube_' + width) : undefined
}
export function endOf(board: Board, part: Part): FibreEnd {
  let pose = poseOf(board, part)
  let adapter: string | undefined
  const name = part.model
  const spec = tubeSocket(board, part)
  if (spec?.tube) {
    adapter = '$fibre_tube' + spec.width
    // A separately fitted tube already carries the bearing rotation.
    pose = name === 'tube_insert' ? pose.multiply(translation(spec.pivot)) : standPose(board, part)
    pose.multiply(translation(0, -0.75 * spec.width))
    pose.multiply(new Matrix4().makeRotationY(Math.PI))
  } else if (name === 'collimator') {
    // The removable collimator already includes the six-pixel socket.
    pose.multiply(translation(4.5, 3)).multiply(new Matrix4().makeRotationY(Math.PI))
  } else if (name === 'laser' || name === 'spotlight') {
    const laser = name === 'laser'
    adapter = laser ? '$fibre_laser' : '$fibre_spot'
    pose
      .multiply(translation(laser ? 11.5 : 15.5))
      .multiply(new Matrix4().makeRotationX((-elevation(part) * Math.PI) / 180))
      .multiply(translation(0, laser ? 4.5 : 9.5))
  } else {
    // Both the RGB package and the photodiode have a five-pixel window.
    const lamp = name.startsWith('lamp')
    adapter = lamp ? '$fibre_lamp' : name === 'photodiode' || name === 'rgb' ? '$fibre_eye' : '$fibre_led'
    pose.multiply(translation(lamp ? 11 : 13)).multiply(new Matrix4().makeRotationX(-Math.PI / 2))
  }
  const at = new Vector3().setFromMatrixPosition(pose)
  const axis = new Vector3().setFromMatrixColumn(pose, 2).normalize()
  return { at, axis, pose, adapter }
}

export function acceptsFibreBeam(board: Board, part: Part, point: Vector3, direction: Vector3) {
  if (part.model !== 'collimator') return false
  const local = poseOf(board, part).invert()
  const q = point.clone().applyMatrix4(local)
  return (
    Math.abs(q.x) <= 2.5 &&
    Math.abs(q.y - 4.5) <= 2.5 &&
    Math.abs(q.z - 2) < 0.01 &&
    direction.clone().transformDirection(local).z < 0
  )
}

const step = 4
const bend = (35 * Math.PI) / 180
const minDot = Math.cos(bend)
// The adapter and exposed plug each contribute six pixels. The last two
// pixels of the plug tip sit inside the adapter and add no length.
const exit = (end: FibreEnd) => end.at.clone().addScaledVector(end.axis, 12)

// Solve for the *directions* of fixed-length links. The sum has to equal
// the displacement in link units. A change to a unit direction can only
// move its tip in its tangent plane, so sum those projections to find a
// common Newton correction. The two seated links never participate.
function closeChain(dirs: Vector3[], span: Vector3) {
  const error = span.clone()
  const jacobian = new Matrix3()
  const last = dirs.length - 1
  const adjustment = new Vector3()
  for (let pass = 0; pass < 64; pass++) {
    error.copy(span)
    let xx = 0,
      xy = 0,
      xz = 0,
      yy = 0,
      yz = 0,
      zz = 0
    let closed = true
    for (let i = 0; i <= last; i++) {
      const d = dirs[i]
      error.sub(d)
      if (i > 0 && d.dot(dirs[i - 1]) < minDot) closed = false
      if (i === 0 || i === last) continue
      const { x, y, z } = d
      xx += 1 - x * x
      yy += 1 - y * y
      zz += 1 - z * z
      xy -= x * y
      xz -= x * z
      yz -= y * z
    }
    if (closed && error.lengthSq() < 1e-16) return true
    jacobian.set(xx, xy, xz, xy, yy, yz, xz, yz, zz)
    error.applyMatrix3(jacobian.invert()).clampLength(0, 0.5)
    for (let i = 1; i < last; i++) {
      const d = dirs[i]
      d.add(adjustment.copy(error).addScaledVector(d, -error.dot(d))).normalize()
    }
    // Relax excessive bends locally, leaving a small margin for closure.
    for (let i = 1; i <= last; i++) {
      const a = dirs[i - 1],
        b = dirs[i]
      if (a.dot(b) >= minDot) continue
      const axis = adjustment.crossVectors(a, b).normalize()
      if (!axis.lengthSq()) return false
      const excess = a.angleTo(b) - bend * 0.98
      const correction = i === 1 || i === last ? excess : excess / 2
      if (i > 1) a.applyAxisAngle(axis, correction)
      if (i < last) b.applyAxisAngle(axis, -correction)
    }
  }
  return false
}

// Check the largest jacket so changing widths never changes the route.
// Allow for a one-pixel stud and the mitred corner of the square ring.
const diagonal = 4 * Math.SQRT2
const clearance = 1 + diagonal / (2 * Math.cos(bend / 2))
function clear(points: Vector3[]) {
  for (let i = 0; i < points.length; i++) {
    if (points[i].y < clearance) return false
    for (let j = i + 2; j < points.length; j++)
      if (points[i].distanceToSquared(points[j]) < diagonal ** 2) return false
  }
  return true
}

function solve(
  ends: [FibreEnd, FibreEnd],
  links: number,
  gravity = 1,
): Pick<FibreRoute, 'status' | 'points'> {
  const start = exit(ends[0]),
    finish = exit(ends[1])
  const span = finish.clone().sub(start).divideScalar(step)
  const first = ends[0].axis,
    last = ends[1].axis.clone().negate()
  if (span.length() > links + 1e-8) return { status: 'unreachable', points: [] }
  if (start.y < clearance || finish.y < clearance || start.distanceTo(finish) < diagonal)
    return { status: 'bend', points: [] }
  const chord = span.clone().sub(first).sub(last)
  const length = chord.length()
  if (length <= links - 2 + 1e-8 && first.angleTo(last) <= (links - 1) * bend) {
    const aim = length > 1e-8 ? chord.normalize() : new Vector3(1, 0, 0)
    const side = new Vector3(aim.z, 0, -aim.x)
    if (side.lengthSq() < 1e-8) side.set(1, 0, 0)
    side.normalize()
    const up = aim.clone().cross(side)
    // Tilt the slack toward gravity before solving, even on a paused board.
    // The spare links lie in an ellipsoid between the two fixed link tips.
    // Limit the tilt by its transverse radius so long runs can rest near the
    // plate and carry their remaining slack sideways without clipping it.
    const slack = 2 * Math.sqrt(Math.max(0, 1 - length / (links - 2)))
    const radius = (step * Math.sqrt(Math.max(0, (links - 2) ** 2 - length ** 2))) / 2
    const height = Math.min(start.y + step * first.y, finish.y - step * last.y) - clearance
    const fall =
      gravity > 0 && radius > 0 ? (gravity / (gravity + 0.5)) * Math.min(1, Math.max(0, height / radius)) : 0
    const bows = [side, up, side.clone().negate()]
    if (fall)
      bows.unshift(
        side
          .clone()
          .multiplyScalar(Math.sqrt(1 - fall ** 2))
          .addScaledVector(up, -fall),
      )
    for (const bow of bows) {
      const dirs = [first]
      for (let i = 1; i < links - 1; i++) {
        const phase = slack * Math.sin((2 * Math.PI * i) / (links - 1))
        const d = aim.clone().multiplyScalar(Math.cos(phase)).addScaledVector(bow, Math.sin(phase))
        dirs.push(d)
      }
      dirs.push(last)
      if (!closeChain(dirs, span)) continue
      const points = [start]
      for (const d of dirs) points.push(points[points.length - 1].clone().addScaledVector(d, step))
      if (clear(points)) return { status: 'connected', points }
    }
  }
  return { status: 'bend', points: [] }
}

export function suggestedLinks(board: Board, source: Part, target: Part) {
  const ends: [FibreEnd, FibreEnd] = [endOf(board, source), endOf(board, target)]
  const direct = exit(ends[0]).distanceTo(exit(ends[1])) / step
  // Reserve five links of travel for the moving tube. The reference
  // laser-to-12px-lens fit then starts with its original 20 links.
  const slack = Math.max(direct * 0.15, isTube(target.model) ? 5 : 0)
  const count = Math.min(128, Math.max(3, Math.ceil(direct + slack)))
  for (let n = count; n <= Math.min(128, count + 24); n++)
    if (solve(ends, n, board.gravity).status === 'connected') return n
  return count
}

export function fibreRoute(board: Board, source: Part): FibreRoute | undefined {
  const cable = source.fibre
  if (!cable || !isFibreSource(source.model)) return
  const target = board.parts.find((p) => p.id === cable.target)
  if (!target || target === source || target.empty || !isFibreTarget(target.model)) return
  const { links, width } = cable
  if (
    !Number.isInteger(links) ||
    links < 3 ||
    links > 128 ||
    !Number.isInteger(width) ||
    width < 1 ||
    width > 4
  )
    return
  const ends: [FibreEnd, FibreEnd] = [endOf(board, source), endOf(board, target)]
  const route = solve(ends, links, board.gravity)
  // Approximate pickup fractions for broad emitters and 90% transmission
  // for a seated cable. Changing the jacket never changes optical power.
  const efficiency = route.status === 'connected' ? 0.9 * pickups.get(source.model)! : 0
  let output: Matrix4 | undefined
  if (efficiency && target.model !== 'photodiode') {
    const spec = tubeSocket(board, target)
    if (target.model !== 'collimator' && !spec) return
    const depth = spec ? 1.5 * spec.width : 0
    output = ends[1].pose
      .clone()
      .multiply(new Matrix4().makeRotationY(Math.PI))
      .multiply(translation(0, depth))
  }
  return { target, ends, width, ...route, efficiency, output }
}

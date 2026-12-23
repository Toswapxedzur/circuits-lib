import { isColorLed } from './ledColors'
import { Matrix4, Vector3 } from 'three'
import geometry from './geometry/optical.json'
import { mountIndex } from './mounts'
import { filterLight } from './opticalParts'
import { launch, type Target } from './raySampler'
import type { Board, Part } from './types'
import type { Segment } from './lightPaths'
import { poseOf } from './worldModel'

export function mountedOptics(board: Board) {
  const bySource = new Map<Part, Part>()
  if (!board.parts.some((p) => p.mount && (p.model === 'guide' || p.model === 'tree'))) return bySource
  const parts = mountIndex(board).byId
  for (const p of board.parts) {
    if (!p.mount || p.loose) continue
    let source = parts.get(p.mount.host)
    if (p.model === 'tree' && p.mount.port === 'crown') {
      if (source?.model !== 'holder' || source.mount?.port !== 'optic' || source.loose) continue
      source = parts.get(source.mount.host)
    } else if (p.model !== 'guide' || p.mount.port !== 'optic') continue
    if (!source || source.loose) continue
    const upright = isColorLed(source.model) || ['rgb', 'lamp', 'lamp_3v', 'lamp_6v'].includes(source.model)
    if (upright || (p.model === 'guide' && ['laser', 'spotlight'].includes(source.model)))
      bySource.set(source, p)
  }
  return bySource
}

// Each strand in the baked tree has an end cap, four quads up to the bend,
// four more up to its bead, and a final cap. Follow these exact centerlines
// in the path overlay rather than drawing across the gaps between strands.
function centroid(points: number[][]) {
  const center = new Vector3()
  for (const point of points) center.add(new Vector3().fromArray(point))
  return center.divideScalar(points.length)
}
const tips = geometry.tree.boxes
  .filter((box) => box[1] > 12)
  .map((box, i) => {
    const q = geometry.tree.quads.slice(10 * i, 10 * i + 10)
    const root = centroid(q[0])
    const bend = centroid(q.slice(1, 5).map((face) => face[1]))
    const tip = new Vector3(box[0] + 0.5, box[1] + 0.5, box[2] + 0.5)
    return { root, bend, tip }
  })

type Output = {
  origin: Vector3
  axis: Vector3
  points: Vector3[]
  power: number
  solidAngle: number
}

export class AccessoryOptics {
  private pose: Matrix4
  private inverse: Matrix4
  private input: Segment[] = []
  private delivered = 0
  private transmission: number
  readonly color: number[]
  readonly exits: Output[] = []
  constructor(
    board: Board,
    readonly part: Part,
    color: number[],
  ) {
    this.pose = poseOf(board, part)
    this.inverse = this.pose.clone().invert()
    const n = part.refractiveIndex ?? 1.5
    // A polished inlet and outlet, with bulk tint and absorption applied once.
    const reflect = part.reflectivity ?? ((n - 1) / (n + 1)) ** 2
    const filter = filterLight({ ...part, reflectivity: reflect }, color)
    this.transmission = filter.transmit * (1 - reflect)
    this.color = filter.color
  }

  // Only replace a direct host ray whose nearest hit was the inlet itself.
  // Side hits use the same surface optics as rays from other parts.
  capture(hit: Segment, direction: Vector3) {
    if (hit.part !== this.part) return false
    const at = hit.point.clone().applyMatrix4(this.inverse)
    const axis = direction.clone().transformDirection(this.inverse)
    const power = hit.power * this.transmission
    if (this.part.model === 'tree') {
      if (Math.abs(at.y - 1) > 1e-5 || axis.y <= 0) return false
      // The bundle fills 15 of the 25 square units in the ferrule.
      this.delivered += power * (tips.length / 25)
      this.input.push(hit)
      return true
    }
    if (Math.abs(at.x + 19.5) > 1e-5 || axis.x <= 0) return false
    if (power > 0) this.guide(hit, at, axis, power)
    return true
  }

  private guide(hit: Segment, at: Vector3, axis: Vector3, power: number) {
    // Snell refraction at the inlet. Side reflections preserve the axial
    // component. Parallel end faces undo the refraction at the outlet.
    const n = this.part.refractiveIndex ?? 1.5
    const inside = new Vector3(0, axis.y / n, axis.z / n)
    inside.x = Math.sqrt(Math.max(0, 1 - inside.lengthSq()))
    const critical = Math.sqrt(1 - 1 / (n * n))
    const points = hit.points.slice()
    while (at.x < 19.5) {
      const end = (19.5 - at.x) / inside.x
      const y = inside.y ? ((inside.y > 0 ? 5 : 1) - at.y) / inside.y : Infinity
      const z = inside.z ? ((inside.z > 0 ? 2.5 : -2.5) - at.z) / inside.z : Infinity
      const distance = Math.min(end, y, z)
      at.addScaledVector(inside, distance)
      points.push(at.clone().applyMatrix4(this.pose))
      if (distance === end) break
      const side = y <= z ? 'y' : 'z'
      // Outside the total-internal-reflection cone the packet is lost.
      if (Math.abs(inside[side]) >= critical) return
      inside[side] *= -1
      axis[side] *= -1
    }
    const origin = points[points.length - 1]
    this.delivered += power
    this.exits.push({
      origin,
      axis: axis.transformDirection(this.pose),
      power,
      points,
      solidAngle: hit.solidAngle,
    })
  }

  scatter(samples: number, targets: Target[]) {
    if (!this.input.length || !this.delivered) return
    // The ferrule mixes the input. Partition its energy equally between the
    // strands and sample each diffusing bead with the usual detector proposals.
    const count = Math.max(1, Math.floor(samples / tips.length))
    const right = new Vector3(1, 0, 0)
    const up = new Vector3(0, 1, 0)
    for (const [i, { root, bend, tip }] of tips.entries()) {
      const center = tip.clone().applyMatrix4(this.pose)
      const input = this.input[Math.floor((i * this.input.length) / tips.length)]
      const rays = launch(center, up, 360, 0, targets, count, false, { right })
      const stem = root.clone().applyMatrix4(this.pose)
      const joint = bend.clone().applyMatrix4(this.pose)
      for (const { axis, fraction, solidAngle } of rays) {
        const local = axis.clone().transformDirection(this.inverse)
        // Emit from the most exposed face. The underside of the bead is
        // bonded to the strand, so downward light escapes out of the sides.
        const face =
          local.y >= Math.max(Math.abs(local.x), Math.abs(local.z))
            ? 'y'
            : Math.abs(local.x) > Math.abs(local.z)
              ? 'x'
              : 'z'
        const origin = tip.clone()
        origin[face] += local[face] >= 0 ? 0.5 : -0.5
        origin.applyMatrix4(this.pose)
        const points = [...input.points, stem, joint, center, origin]
        const power = (this.delivered * fraction) / tips.length
        this.exits.push({ origin, axis, points, power, solidAngle })
      }
    }
  }

  glow(source: Part) {
    // Normalize over the emitting area. A collimated core occupies one unit.
    const area = this.part.model === 'tree' ? tips.length : source.model === 'laser' ? 1 : 4 * 5
    return this.color.map((c) => (c * this.delivered) / area)
  }
}

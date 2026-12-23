import { Plane, Vector3, type Matrix4, type Ray } from 'three'
import { anchorPoints, contacts } from './board'
import { captureRadius, placementEpsilon, heading, wrapYaw, type StudJoint } from './studTypes'
import type { Board, Part } from './types'

// Top-only posts in a long wire can carry a stack, but do not provide
// sockets underneath. Always map the picked contact by its local position.
export function bottomSocket(part: Part, topPin: number) {
  const top = contacts(part, true),
    bottom = contacts(part, false)
  for (let i = 0; i < bottom.length; i += 2)
    if (bottom[i] === top[2 * topPin] && bottom[i + 1] === top[2 * topPin + 1]) return i / 2
  return -1
}

// Compact single-face placements have implicit sockets. Keep the actual
// selected socket even when the next ray passes over a different board.
export function firstPivot(part: Part, pin = 0): StudJoint {
  if (part.studs?.length) return part.studs[0]
  const points = anchorPoints(part)
  pin %= points.length / 2
  return {
    x: points[pin * 2],
    z: points[pin * 2 + 1],
    y: part.y,
    pin,
    boardId: part.boardId,
    under: part.under,
  }
}

// Project into the face, including an upside-down or tumbling panel. At
// the first stud there is no meaningful initial polar angle. In that case
// aim the other socket directly at the pointer. For an off-centre grip,
// preserve the initial angle between the handle and the pointer.
export class PivotDrag {
  pointer?: Vector3
  outsideGrip = false
  private readonly gripRadius?: number
  private start: number
  private delta = 0
  private readonly initial: number
  private readonly axis: Vector3

  constructor(
    readonly part: Part,
    readonly stud: StudJoint | undefined,
    turn: number,
    grip?: Vector3,
    current = heading(part),
  ) {
    this.initial = wrapYaw(current - (turn * Math.PI) / 2)
    if (!stud) {
      // A new panel turns around its centre under the initial click.
      const panel = part.panel!
      this.axis =
        grip ??
        new Vector3((panel.cols - 1) * 6, 0, (panel.rows - 1) * 6)
          .applyAxisAngle(new Vector3(0, 1, 0), current)
          .add(
            new Vector3(part.x + (part.panelOffset?.[0] ?? 0), part.y, part.z + (part.panelOffset?.[1] ?? 0)),
          )
      this.start = current
    } else {
      this.axis = new Vector3(stud.x, grip?.y ?? stud.y, stud.z)
      const pins = anchorPoints({ ...part, x: 0, z: 0, yaw: 0, turn: 0 })
      const i = stud.pin * 2
      const j = (i + 2) % pins.length
      this.start = current + Math.atan2(pins[i + 1] - pins[j + 1], pins[j] - pins[i])
    }
    if (grip) {
      this.start = this.bearing(grip) ?? this.start
      this.gripRadius = Math.hypot(grip.x - this.axis.x, grip.z - this.axis.z)
    }
  }

  private bearing(at: Vector3) {
    const x = at.x - this.axis.x,
      z = this.axis.z - at.z
    if (x * x + z * z > 2.25) return Math.atan2(z, x)
  }

  update(world: Ray, face?: Matrix4) {
    const ray = face ? world.clone().applyMatrix4(face.clone().invert()) : world
    if (Math.abs(ray.direction.y) < 1e-5) return
    const point = ray.intersectPlane(new Plane(new Vector3(0, 1, 0), -this.axis.y), new Vector3())
    // With a direct drag the pointer aims at a terminal. A grip on
    // an existing part instead controls that specific point on its arm.
    if (point && this.stud) {
      const offset = point.clone().sub(this.axis)
      this.pointer = this.gripRadius === undefined ? offset : undefined
      this.outsideGrip =
        this.gripRadius !== undefined &&
        Math.abs(offset.length() - this.gripRadius) > captureRadius + placementEpsilon
    }
    const bearing = point && this.bearing(point)
    if (bearing != null) this.delta = wrapYaw(bearing - this.start)
  }

  turnBy(angle: number) {
    this.start -= angle
    this.delta += angle
  }

  get yaw() {
    return wrapYaw(this.initial + this.delta)
  }
}

// A preview is a proposed edit. Ignore the moving items' old runtime poses
// while keeping the current transforms of every other board.
export function previewScene(board: Board, parts: Part[]): Board {
  const runtime = board.runtime
  if (!runtime || !parts.some((p) => runtime.bodies[p.id])) return board
  const bodies = { ...runtime.bodies }
  for (const { id } of parts) delete bodies[id]
  return { ...board, runtime: { ...runtime, bodies } }
}

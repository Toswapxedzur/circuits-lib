import { Matrix4, Quaternion, Vector3 } from 'three'
import { anchorPoints } from './board'
import { mountIndex } from './mounts'
import { panelMass } from './panelPayload'
import { faceMatrix } from './panelPose'
import { isPivotBody } from './studTypes'
import type { Board, BodyState, Part } from './types'
import { poseOf } from './worldModel'

type Pivot = {
  part: Part
  socket: Vector3
  panel?: Part
  post: Vector3
  axis: Vector3
}

const cache = new WeakMap<Part[], Pivot[]>()

// Work in the original model frames, not the bodies' live world poses. A
// hinge restored under load must keep its original post and socket locations.
export function studPivots(board: Board) {
  let pivots = cache.get(board.parts)
  if (pivots) return pivots
  pivots = []
  const design = { ...board, runtime: undefined }
  for (const part of board.parts) {
    if (part.ejected || !isPivotBody(part)) continue
    const pins = anchorPoints({ ...part, x: 0, z: 0, turn: 0, yaw: 0 })
    for (const joint of part.studs!) {
      const support = joint.support ? mountIndex(board).byId.get(joint.support) : undefined
      const panel = joint.boardId ? mountIndex(board).byId.get(joint.boardId) : undefined
      const frame = panel
        ? poseOf(design, panel)
            .invert()
            .multiply(faceMatrix(design, panel, joint.under))
        : new Matrix4()
      if (support) {
        const base = panel ? faceMatrix(design, panel, joint.under) : new Matrix4()
        frame.copy(poseOf(design, support)).invert().multiply(base)
      }
      pivots.push({
        part,
        socket: new Vector3(pins[joint.pin * 2], 0, pins[joint.pin * 2 + 1]),
        panel: support ?? panel,
        post: new Vector3(joint.x, joint.y, joint.z).applyMatrix4(frame),
        axis: new Vector3(0, 1, 0).transformDirection(frame),
      })
    }
  }
  cache.set(board.parts, pivots)
  return pivots
}

type Frame = {
  center: Vector3
  rotation: Quaternion
  offset: Vector3
  count: number
  state?: BodyState
  adjusted?: boolean
}
const up = new Vector3(0, 1, 0)

// Bullet supplies impulses, velocity and free yaw. After the step, close its
// small integration residuals (also after a taut cable has moved a board).
// Solve in model space so no correction survives as an offset to a saved pin.
export function projectStuds(board: Board, bodies: Record<string, BodyState>) {
  const pivots = studPivots(board)
  if (!pivots.length) return
  const frames = new Map<string, Frame>()
  function frame(part?: Part) {
    const id = part?.id ?? ''
    let entry = frames.get(id)
    if (!entry) {
      const state = bodies[id]
      const center = new Vector3(),
        rotation = new Quaternion()
      if (state) {
        center.fromArray(state.position)
        rotation.fromArray(state.rotation)
      } else if (part) {
        const pose = poseOf(board, part)
        center.setFromMatrixPosition(pose)
        rotation.setFromRotationMatrix(pose)
      }
      const offset = part && state ? new Vector3(...panelMass(board, part).center) : new Vector3()
      entry = { center, rotation, state, offset, count: 0 }
      frames.set(id, entry)
    }
    entry.count++
    return entry
  }
  const edges = pivots.map((p) => ({ ...p, a: frame(p.part), b: frame(p.panel) }))
  const n = new Vector3(),
    m = new Vector3(),
    aNormal = new Vector3(),
    point = new Vector3(),
    other = new Vector3()
  const gap = new Vector3(),
    tangent = new Vector3()
  const delta = new Quaternion()
  function seat(f: Frame, axis: Vector3, arm: Vector3, weight: number) {
    if (!f.state) return
    f.adjusted = true
    // Match the normal, then use the tangential part of the error to
    // correct yaw. A second socket thus removes the remaining free angle.
    f.rotation.premultiply(delta.setFromUnitVectors(axis, n))
    if (f.count > 1) {
      tangent.subVectors(arm, f.offset).applyQuaternion(f.rotation).crossVectors(n, tangent)
      const twist = (weight * tangent.dot(gap)) / (2 * tangent.lengthSq() + 1)
      f.rotation.premultiply(delta.setFromAxisAngle(n, twist))
    }
    f.rotation.normalize()
    f.center.copy(point).sub(tangent.copy(arm).applyQuaternion(f.rotation))
  }
  // Most open chains close in a few passes. A locked loop under load may
  // need more, so cap the work per substep for large assemblies.
  const passes = Math.max(20, Math.min(128, Math.floor(4096 / edges.length)))
  for (let pass = 0; pass < passes; pass++) {
    let done = true
    for (const { a, b, socket, post, axis } of edges) {
      point.copy(socket).applyQuaternion(a.rotation).add(a.center)
      other.copy(post).applyQuaternion(b.rotation).add(b.center)
      gap.subVectors(other, point)
      aNormal.copy(up).applyQuaternion(a.rotation)
      m.copy(axis).applyQuaternion(b.rotation)
      if (gap.lengthSq() < 1e-12 && aNormal.distanceToSquared(m) < 1e-14) continue
      done = false
      const weight = b.state ? 0.5 : 1
      point.addScaledVector(gap, weight)
      n.copy(aNormal).lerp(m, weight).normalize()
      seat(a, aNormal, socket, weight)
      seat(b, m, post, weight - 1)
    }
    if (done) break
  }
  for (const [id, f] of frames)
    if (f.adjusted && f.state)
      bodies[id] = { ...f.state, position: f.center.toArray(), rotation: f.rotation.toArray() }
}

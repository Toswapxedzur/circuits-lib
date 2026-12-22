import { Matrix4, Quaternion, Vector3 } from 'three'
import type { Board, Part } from '../types'
import { flexible } from '../cables'
import { descendants, mountAnchor, mountIndex } from '../mounts'
import { poseOf } from '../worldModel'

interface Release {
  parts: Part[]
  pose: Matrix4
  pivot: Vector3
}

// One world-space correction for the entire assembly, including fittings.
// Re-evaluate the goal each frame so a running host can keep moving.
class AssemblyMotion {
  private age = 0
  private point: Vector3
  private rotation: Quaternion
  constructor(
    readonly ids: string[],
    start: Matrix4,
    private pivot: Vector3,
    private duration: number,
  ) {
    this.point = pivot.clone().applyMatrix4(start)
    this.rotation = new Quaternion().setFromRotationMatrix(start)
  }

  advance(board: Board, dt: number, poses: Map<string, Matrix4>) {
    this.age += dt
    if (this.age >= this.duration) return false
    const { byId } = mountIndex(board)
    const root = byId.get(this.ids[0])
    if (!root) return false
    const goal = poseOf(board, root)
    const remaining = (1 - this.age / this.duration) ** 2
    const rotation = new Quaternion().setFromRotationMatrix(goal).slerp(this.rotation, remaining)
    const point = this.pivot.clone().applyMatrix4(goal).lerp(this.point, remaining)
    point.sub(this.pivot.clone().applyQuaternion(rotation))
    const visible = new Matrix4().makeRotationFromQuaternion(rotation).setPosition(point)
    poses.set(root.id, visible)
    if (this.ids.length > 1) {
      const correction = visible.clone().multiply(goal.invert())
      for (let i = 1; i < this.ids.length; i++) {
        const part = byId.get(this.ids[i])
        if (part) poses.set(part.id, poseOf(board, part).premultiply(correction))
      }
    }
    return true
  }
}

export class EditMotion {
  readonly poses = new Map<string, Matrix4>()
  private readonly reduced =
    typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)')
  private last?: Board
  private active: AssemblyMotion[] = []
  private removed?: { age: number; parts: Part[]; visible: Part[] }

  private retarget(board: Board, before: Board, release?: Release) {
    const { byId } = mountIndex(board)
    const previous = mountIndex(before).byId
    const replaced = new Set<string>()
    const start = (parts: Part[], pose: Matrix4, duration: number, pivot = new Vector3()) => {
      const ids = descendants(board, parts).map((p) => p.id)
      for (const id of ids) replaced.add(id)
      this.active.push(new AssemblyMotion(ids, pose, pivot, duration))
    }
    const oldMotions = this.active
    this.active = []
    if (release && byId.has(release.parts[0].id)) {
      start(release.parts, release.pose, release.parts[0].mount ? 0.1 : 0.09, release.pivot)
    }
    const turns: Part[] = []
    for (const p of board.parts) {
      const old = previous.get(p.id)
      if (p === old || replaced.has(p.id) || p.loose || p.ejected || !old || p.model !== old.model) continue
      if (p.mount) {
        const m = p.mount,
          n = old.mount
        if (
          m.host === n?.host &&
          m.port === n.port &&
          m.u === n.u &&
          m.v === n.v &&
          m.w === n.w &&
          m.twist === n.twist
        )
          continue
        const anchor = mountAnchor(board, p)?.applyMatrix4(poseOf(board, p).invert())
        start([p], this.poses.get(p.id) ?? poseOf(before, old), 0.1, anchor)
      } else if (p.turn !== old.turn) turns.push(p)
    }
    if (turns.length) {
      const id = turns[0].id
      start(turns, this.poses.get(id) ?? poseOf(before, previous.get(id)!), 0.13)
    }
    for (const motion of oldMotions)
      if (!motion.ids.some((id) => replaced.has(id) || !byId.has(id))) this.active.push(motion)

    const removed = before.parts.filter((p) => !byId.has(p.id) && !p.loose && !p.ejected && !flexible(p))
    this.removed = removed.length
      ? { age: 0, parts: removed, visible: board.parts.concat(removed) }
      : undefined
  }

  frame(board: Board, dt: number, release?: Release) {
    const before = this.last
    this.last = board
    if (this.reduced && this.reduced.matches) {
      this.poses.clear()
      this.active.length = 0
      this.removed = undefined
      return board
    }
    if (before && before.parts !== board.parts) this.retarget(board, before, release)
    this.poses.clear()
    if (this.active.length) this.active = this.active.filter((m) => m.advance(board, dt, this.poses))
    if (!this.removed) return board
    this.removed.age += dt
    if (this.removed.age >= 0.08) {
      this.removed = undefined
      return board
    }
    const visible = { ...board, parts: this.removed.visible }
    const shift = new Matrix4().makeTranslation(0, -6 * (this.removed.age / 0.08) ** 2, 0)
    for (const p of this.removed.parts) this.poses.set(p.id, poseOf(visible, p).premultiply(shift))
    return visible
  }
}

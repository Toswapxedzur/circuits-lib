import { Vector3 } from 'three'
import { massProp } from './geometry/colliders'
import { LightGeometry } from './lightGeometry'
import type { Board, Part, V3 } from './types'
import { cellPose, poseOf } from './worldModel'

const reach = 120 // ten board posts

function movingTargets(board: Board) {
  const targets: { part: Part; center: Vector3 }[] = []
  for (const part of board.parts) {
    const body = board.runtime?.bodies[part.id]
    const speed = board.runtime?.rotors[part.id]?.speed ?? 0
    const moving = body && (Math.hypot(...body.velocity) >= 1 || Math.hypot(...body.angular) >= 0.1)
    if (!moving && Math.abs(speed) < 0.1) continue
    const model = part.ejected ? 'battery_cell' : part.model
    const pose = cellPose(board, part) ?? poseOf(board, part)
    const center = new Vector3(...massProp(model, part.empty, part.panel).center).applyMatrix4(pose)
    targets.push({ part, center })
  }
  return targets
}

// Probe the same posed solids used by light transport, including a moving
// shaft, ejected cell or switch blade. Boards without probes pay no geometry cost.
export function sensorInputs(board: Board) {
  const inputs: Record<string, Record<string, number>> = Object.create(null)
  if (board.mode !== '3d') return inputs
  let geometry: LightGeometry | undefined
  let moving: ReturnType<typeof movingTargets> | undefined
  for (const p of board.parts) {
    if (!['limit', 'fork', 'motion', 'range'].includes(p.model)) continue
    const scene = (geometry ??= new LightGeometry(board))
    const pose = poseOf(board, p)
    const probe = (at: V3, axis: V3, length: number) =>
      scene.trace(
        new Vector3(...at).applyMatrix4(pose),
        new Vector3(...axis).transformDirection(pose),
        length,
        p,
      )
    const input: Record<string, number> = { active: 0 }
    if (p.model === 'limit') {
      // Sample across the raised leaf down to its depressed height. Keep
      // the contact closed while the load rests on the lowered blade.
      for (const x of [6, 4, 2, 0, -2]) {
        const top = 10.3 + ((x + 7) * 2) / 5.5
        if ([-1, 0, 1].some((z) => probe([x, 9.6, z], [0, 1, 0], top - 9.6).surface)) {
          input.active = 1
          break
        }
      }
    } else if (p.model === 'fork') {
      // The two facing windows are seven units apart.
      input.active = Number(probe([-3.5, 11, 0], [1, 0, 0], 7).surface)
    } else if (p.model === 'range') {
      // The matched cans face forward. Take the earliest return across
      // their mouths and centre line, normalized to the input slider.
      for (const x of [0, -5, 5]) {
        const hit = probe([x, 9.5, 3.5], [0, 0, 1], reach)
        if (!hit.surface) continue
        input.distance = Math.min(input.distance ?? 1, hit.distance / reach)
        input.active = 1
      }
    } else {
      // A moving object stands in for changing IR contrast. The dome
      // looks up into a 120° cone. Reject targets hidden by other parts.
      const lens = new Vector3(0, 11, -3).applyMatrix4(pose)
      const axis = new Vector3(0, 1, 0).transformDirection(pose)
      moving ??= movingTargets(board)
      for (const { part, center } of moving) {
        if (part === p) continue
        const ray = center.clone().sub(lens)
        const distance = ray.length()
        if (!distance || distance > reach || ray.dot(axis) < 0.5 * distance) continue
        if (!scene.trace(lens, ray.normalize(), distance, p, part).surface) {
          input.active = 1
          break
        }
      }
    }
    inputs[p.id] = input
  }
  return inputs
}

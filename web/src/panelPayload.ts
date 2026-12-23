import { crossLead } from './cables'
import { Matrix4, Vector3 } from 'three'
import { massProp } from './geometry/colliders'
import { isPivotBody } from './studTypes'
import { adapterModel, descendants } from './mounts'
import { modelOf } from './partState'
import type { Board, Part, V3 } from './types'
import { massOf, poseOf } from './worldModel'

// A component with multiple sockets on one plate is already constrained in
// every direction. Fold only those rigid payloads into the plate. A pivoting
// part carries its own nested mounts and contributes its mass exactly once.
const cache = new WeakMap<
  Part[],
  {
    host: Map<string, Part>
    payload: Map<string, Part[]>
    properties: Map<string, ReturnType<typeof massProp>>
  }
>()
export function carriedParts(board: Board) {
  const cached = cache.get(board.parts)
  if (cached) return cached
  const host = new Map<string, Part>(),
    payload = new Map<string, Part[]>()
  for (const part of board.parts) {
    if (!(part.loose && part.panel) && !isPivotBody(part)) continue
    const parts: Part[] = []
    // descendants visits each parent before its fittings.
    for (const q of descendants(board, [part]).slice(1)) {
      if (q.loose || isPivotBody(q) || crossLead(board, q)) continue
      if (q.mount && q.mount.host !== part.id && host.get(q.mount.host) !== part) continue
      parts.push(q)
      host.set(q.id, part)
    }
    payload.set(part.id, parts)
  }
  const result = { host, payload, properties: new Map<string, ReturnType<typeof massProp>>() }
  cache.set(board.parts, result)
  return result
}

// Transform the diagonal moments into panel space and shift each to
// the common center of mass. Use design poses so the center is stable
// as a motor turns, consistent with the other articulated bodies.
export function panelMass(board: Board, p: Part) {
  const { payload, properties } = carriedParts(board)
  const cached = properties.get(p.id)
  if (cached) return cached
  const design = { ...board, runtime: undefined }
  const inverse = poseOf(design, p).invert()
  const center = new Vector3()
  let mass = 0,
    volume = 0
  const pieces = [p, ...(payload.get(p.id) ?? [])].map((part) => {
    const pose = part === p ? new Matrix4() : inverse.clone().multiply(poseOf(design, part))
    const model = adapterModel(design, part) ?? modelOf(design, part)
    const props = massProp(model, part.empty, part.panel)
    const m = massOf({ ...part, model })
    const at = new Vector3(...props.center).applyMatrix4(pose)
    center.addScaledVector(at, m)
    mass += m
    volume += props.volume
    return { pose, props, m, at }
  })
  center.divideScalar(mass)
  const inertia: V3 = [0, 0, 0]
  for (const { pose, props, m, at } of pieces) {
    const offset = at.sub(center)
    for (let i = 0; i < 3; i++) {
      inertia[i] += m * (offset.lengthSq() - offset.getComponent(i) ** 2)
      for (let j = 0; j < 3; j++)
        inertia[i] += (m / props.mass) * props.inertia[j] * pose.elements[j * 4 + i] ** 2
    }
  }
  const result = { center: center.toArray(), mass, volume, inertia }
  properties.set(p.id, result)
  return result
}

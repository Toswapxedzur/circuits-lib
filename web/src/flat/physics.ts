// CircuitPhysicsAdapter + SolveSession for the web board. Java world Y is
// screen Z. One mechanical unit is the radius of a regular schematic symbol.
import {
  AnchorPoint,
  Body,
  DistanceConstraint,
  EdgeOrientationConstraint,
  EdgePivotConstraint,
  PinJointConstraint,
  Solver,
  SolverConfig,
  Vec2,
  lock,
  pinRotation,
  solveDragBatch,
} from '../physics2d'
import type { Constraint, DragGesture } from '../physics2d'
import type { Part } from '../types'
import type { Point } from './circuit'

interface Member {
  part: Part
  pins: Point[]
}
interface Joint {
  point: Point
  owners: AnchorPoint[]
  fixed: boolean
}
const unit = 8
const vec = ([x, z]: Point) => new Vec2(x / unit, z / unit)
const nearest = (n: number) => (Math.abs(n - Math.round(n)) < 1e-7 ? Math.round(n) || 0 : n)
const coords = (v: Vec2): Point => [nearest(v.x * unit), nearest(v.y * unit)]
export const angleOf = (p: Part) => p.angle ?? (-p.turn * Math.PI) / 2
export const contact = ([x, z]: Point) => Math.round(x / 2) + ',' + Math.round(z / 2)

function makeBody(p: Part) {
  const at = vec([p.x, p.z])
  const b = p.locked
    ? Body.locked(p.id, at)
    : p.pivot
      ? Body.pivoted(p.id, at, vec(p.pivot))
      : p.oriented
        ? Body.oriented(p.id, at)
        : Body.free(p.id, at)
  b.angle = angleOf(p)
  return b
}
function local(body: Body, point: Vec2) {
  return new AnchorPoint(body, point.sub(body.position).rotate(-body.angle))
}
function fixedAt(point: Vec2) {
  return AnchorPoint.atCentre(Body.locked('fixed', point))
}

// A flexible edge never transmits force. Traverse only mechanical links and
// shared ports, leaving remote islands untouched even if they are stressed.
function reachable(members: Member[], seed: Part, requests: Map<string, Point>) {
  const incidence = new Map<string, Member[]>()
  for (const m of members)
    for (const pt of m.pins) {
      const k = contact(pt)
      if (!incidence.has(k)) incidence.set(k, [])
      incidence.get(k)!.push(m)
    }
  const selected = members.find((m) => m.part === seed)!
  const flexible = seed.model === 'wire_2' && !seed.rigid && !seed.oriented && !seed.pivot
  const active = new Set([
    flexible ? { part: seed, pins: selected.pins.filter((p) => requests.has(contact(p))) } : selected,
  ])
  for (const m of active)
    for (const pt of m.pins)
      for (const neighbour of incidence.get(contact(pt))!) {
        const p = neighbour.part
        if (p.model !== 'wire_2' || p.rigid || p.oriented || p.pivot || p.locked) active.add(neighbour)
      }
  return active
}

export function solvePins(
  members: Member[],
  seed: Part,
  after: Part,
  requests: Map<string, Point>,
  grab?: Point,
) {
  const turning = seed.turn !== after.turn
  const joints = new Map<string, Joint>()
  const parts = new Map<Part, Body>()
  const edges: Member[] = []
  const hard: Constraint[] = []
  const pulls: DragGesture[] = []
  const keyOf = (point: Point) => joints.get(contact(point))!
  for (const member of reachable(members, seed, requests)) {
    const { part: p, pins } = member
    for (const point of pins) {
      if (!joints.has(contact(point))) joints.set(contact(point), { point, owners: [], fixed: false })
      if (p.locked) keyOf(point).fixed = true
    }
    if (p.model === 'wire_2') {
      if (pins.length === 2) edges.push(member)
      continue
    }
    if (p.model === 'junction') continue
    const body = makeBody(p)
    parts.set(p, body)
    if (turning && p === seed) {
      pinRotation(body, vec(p.pivot ?? [p.x, p.z]), angleOf(after) - angleOf(p))
    }
    for (const pt of pins) {
      const anchor = turning && p === seed ? requests.get(contact(pt))! : pt
      keyOf(pt).owners.push(local(body, vec(anchor)))
    }
  }
  for (const [key, j] of joints)
    if (!j.owners.length) {
      const body = j.fixed ? Body.locked(key, vec(j.point)) : Body.oriented(key, vec(j.point))
      j.owners.push(AnchorPoint.atCentre(body))
    }
  const anchor = (p: Point) => keyOf(p).owners[0]
  for (const {
    part: p,
    pins: [a, b],
  } of edges) {
    const A = anchor(a),
      B = anchor(b)
    const direction = vec(b).sub(vec(a))
    if (p.locked) continue // both endpoints fixed below
    if (p.oriented && direction.lengthSquared() > 1e-12)
      hard.push(new EdgeOrientationConstraint(A, B, direction))
    else if (p.pivot) hard.push(new EdgePivotConstraint(A, B, vec(p.pivot)))
    if (p.rigid) hard.push(new DistanceConstraint(A, B, direction.length()))
    if (p === seed && p.oriented && !p.rigid && requests.size === 1) {
      lock(requests.has(contact(a)) ? B.body : A.body)
    }
  }
  // As in SolveSession, N owners require N-1 pin joints rather than all pairs.
  for (const j of joints.values()) {
    const [hub, ...others] = j.owners
    if (j.fixed) hard.push(new PinJointConstraint(hub, fixedAt(vec(j.point))))
    for (const other of others) hard.push(new PinJointConstraint(hub, other))
  }

  const body = parts.get(seed)
  if (body && !turning) {
    const point = vec(grab ?? [seed.x, seed.z])
    const target = point.add(vec([after.x - seed.x, after.z - seed.z]))
    pulls.push({ id: seed.id, anchor: local(body, point), target })
  } else if (!body) {
    for (const [key, point] of requests) {
      const a = joints.get(key)!.owners[0]
      if (turning) hard.push(new PinJointConstraint(a, fixedAt(vec(point))))
      else pulls.push({ id: seed.id, anchor: a, target: vec(point) })
    }
  }
  solveDragBatch(hard, pulls)
  // Higher precision at rest matters because a saved pose is the next drag's
  // resting length. Reject infeasible poses instead of tearing a common net.
  if (hard.length) {
    Solver.solve(new SolverConfig(200, 1e-10), hard)
    if (hard.some((c) => !(c.residual() < 1e-6))) return
  }

  // A free island may be translated to remove the tiny XPBD cursor residual
  // without changing any relative pose. Never move fixed or pivoted bodies.
  if (
    pulls.length === 1 &&
    ![...joints.values()].some((j) => j.fixed) &&
    !edges.some((e) => e.part.pivot || e.part.oriented) &&
    ![...parts.keys()].some((p) => p.pivot)
  ) {
    const pull = pulls[0]
    const delta = pull.target.sub(pull.anchor.worldPosition())
    if (delta.length() < 0.05) {
      const movable = new Set([...joints.values()].flatMap((j) => j.owners.map((a) => a.body)))
      for (const b of movable) b.translate(delta)
    }
  }

  const moved = new Map<string, Point>()
  const destination = new Map<string, string>()
  // Quantize only for contact detection. Preserve the floating-point pose,
  // and reject accidental shorts from trailing pins or folded linkages.
  for (const m of members)
    for (const pt of m.pins) {
      const key = contact(pt)
      const j = joints.get(key)
      const target = j && !j.fixed ? coords(j.owners[0].worldPosition()) : pt
      if (!target.every(Number.isFinite)) return
      const next = contact(target)
      const prior = destination.get(next)
      if (prior && prior !== key) {
        const intentional = (id: string) => requests.get(id)?.join() === target.join()
        if ((!intentional(key) && !intentional(prior)) || (joints.has(key) && joints.has(prior))) return
      }
      destination.set(next, key)
      if (target[0] !== pt[0] || target[1] !== pt[1]) moved.set(key, target)
    }
  return { moved, parts }
}

export function writePose(p: Part, b: Body, pins: Point[]): Part {
  const [x, z] = coords(b.position)
  const result = { ...p, x, z, pins: pins.flat() }
  if (Math.abs(b.angle - angleOf(p)) > 1e-9) result.angle = b.angle
  return result
}

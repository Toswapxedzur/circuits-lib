import { compileKit, type KitDrive } from './driveKit'
import { Vector3 } from 'three'
import { planeOf } from './contactPlane'
import type { Part, V3 } from './types'

// Geometry belongs to the model, never to a peer's saved simulation state.
// Use the mounting frame. A spinning head must not move its own bearing.
export type Port = { at: V3; axis: V3 } & (
  | { kind: 'shaft' | 'socket' | 'bearing'; width: number; length: number; slide?: boolean }
  | { kind: 'gear'; teeth: number; module: number; width: number }
  | { kind: 'pulley'; radius: number; width: number }
  | { kind: 'belt'; other: V3; length: number; stiffness: number; friction: number }
  | { kind: 'rail'; halfLength: number; gauge: number }
  | { kind: 'carriage'; gauge: number }
  | { kind: 'wheel'; radius: number }
)
export type Profiles = ReadonlyMap<string, readonly Port[]>
const models: Profiles = new Map<string, Port[]>([
  ['slowmotor', [{ kind: 'shaft', at: [0, 15.5, 0], axis: [0, 1, 0], width: 1, length: 5 }]],
  ['rotor', [{ kind: 'socket', at: [0, 3.5, 0], axis: [0, 1, 0], width: 1, length: 5 }]],
])
const up = new Vector3(0, 1, 0)
const transform = (p: Part, v: V3) => new Vector3(...v).applyAxisAngle(up, (p.turn * Math.PI) / 2)
const center = (p: Part, v: V3) => transform(p, v).add(new Vector3(p.x, p.y, p.z))
const parallel = (x: Vector3, y: Vector3) => Math.abs(x.dot(y)) > 0.99999
const eps = 1e-5
export function shaftSeat(base: Part, child: Part) {
  if (base.loose || child.loose || child.driver || child.joint || (child.axis && child.axis !== 'y')) return
  for (const a of models.get(base.model) ?? [])
    if (a.kind === 'shaft')
      for (const b of models.get(child.model) ?? [])
        if (b.kind === 'socket' && a.width === b.width && a.length >= b.length)
          return base.y + a.at[1] - b.at[1]
}

type Endpoint = { part: Part; port: Port; at: Vector3; axis: Vector3 }
type Edge = { a: Part; b: Part; ratio: number; kind: 'gear' | 'shaft' | 'link' }
type Guide = { part: Part; axis: Vector3; center: Vector3; halfLength: number; spin: boolean }
type Belt = { a: Part; b: Part; ra: number; rb: number; traction: number }
export type Train = {
  members: { part: Part; ratio: number; parent?: Part; factor: number }[]
  jammed: boolean
}
export type Rig = {
  edges: Edge[]
  kit?: KitDrive
  belts: Belt[]
  guides: Guide[]
  wheels: Endpoint[]
  members: Map<string, Train>
  seats: Map<string, string>
}
const cache = new WeakMap<Part[], Rig>()
export function interfaces(parts: Part[]) {
  let rig = cache.get(parts)
  if (!rig) {
    rig = compileInterfaces(parts, models)
    cache.set(parts, rig)
  }
  return rig
}

// Mounts and all explicit joints are invariant until the next design edit.
// Resolve each layout once. Tracks and bearings constrain free bodies later.
export function compileInterfaces(parts: Part[], profiles: Profiles): Rig {
  const byId = new Map(parts.map((p) => [p.id, p]))
  const ports: Endpoint[] = [],
    wheels: Endpoint[] = [],
    edges: Edge[] = [],
    guides: Guide[] = [],
    belts: Belt[] = []
  const seats = new Map<string, string>()
  const active = new Set<Part>()
  const link = (a: Part, b: Part, ratio: number, kind: Edge['kind']) => {
    if (kind === 'shaft') {
      seats.set(a.id, a.id)
      seats.set(b.id, a.id)
    }
    edges.push({ a, b, ratio, kind })
    active.add(a)
    active.add(b)
  }
  for (const p of parts) {
    if (p.joint && p.joint !== 'spring') {
      active.add(p)
      const a = p.driver && byId.get(p.driver)
      if (a) link(a, p, (p.joint === 'gear' ? -1 : 1) * (p.ratio ?? 1), 'link')
    }
    for (const port of profiles.get(p.model) ?? []) {
      if (p.ejected || (port.kind === 'socket' && (p.joint || p.driver || (p.axis && p.axis !== 'y'))))
        continue
      // Whole-part rotation uses Part.axis in rendering, inertia and Jolt.
      // Require the same local axis for any authored spinning interface.
      if (port.kind === 'wheel' || port.kind === 'gear' || port.kind === 'pulley') {
        const index = p.axis === 'x' ? 0 : p.axis === 'z' ? 2 : 1
        if (Math.abs(port.axis[index]) !== 1) continue
      }
      const end = { part: p, port, at: center(p, port.at), axis: transform(p, port.axis).normalize() }
      if (port.kind === 'wheel') {
        if (p.loose) {
          wheels.push(end)
          active.add(p)
        }
      } else if (!p.loose || port.kind === 'carriage' || port.kind === 'shaft') ports.push(end)
    }
  }
  // A shaft can meet only one keyed socket at each axial seat. Index
  // matching shaft centers so large arrays of motors stay linear.
  const key = (v: Vector3) =>
    v
      .toArray()
      .map((n) => Math.round(n / eps))
      .join(',')
  const locations = new Map<string, Endpoint[]>()
  for (const end of ports) {
    const k = key(end.at)
    const list = locations.get(k) ?? []
    list.push(end)
    locations.set(k, list)
  }
  for (const a of ports) {
    const p = a.port
    if (p.kind === 'socket') {
      for (const b of locations.get(key(a.at)) ?? []) {
        const q = b.port
        if (
          q.kind !== 'shaft' ||
          (a.part.mount ? a.part.mount.host !== b.part.id : planeOf(a.part) !== planeOf(b.part)) ||
          !a.at.equals(b.at) ||
          b.part.loose ||
          a.part === b.part ||
          !parallel(a.axis, b.axis) ||
          q.width !== p.width ||
          q.length < p.length
        )
          continue
        link(b.part, a.part, Math.sign(b.axis.dot(a.axis)), 'shaft')
        break
      }
    }
    if (p.kind === 'gear') {
      for (const b of ports) {
        const q = b.port
        if (q.kind !== 'gear' || a.part.id >= b.part.id || q.module !== p.module || !parallel(a.axis, b.axis))
          continue
        const delta = a.at.clone().sub(b.at),
          axial = delta.dot(a.axis)
        const pitch = (p.module * (p.teeth + q.teeth)) / 2
        if (
          Math.abs(axial) >= (p.width + q.width) / 2 - eps ||
          Math.abs(delta.addScaledVector(a.axis, -axial).length() - pitch) > eps
        )
          continue
        link(a.part, b.part, (-Math.sign(a.axis.dot(b.axis)) * p.teeth) / q.teeth, 'gear')
      }
    }
    if (p.kind === 'rail' || p.kind === 'bearing') {
      for (const b of ports) {
        const q = b.port
        if (a.part.loose || !b.part.loose || a.part === b.part || !parallel(a.axis, b.axis)) continue
        if (
          p.kind === 'rail'
            ? !(q.kind === 'carriage' && p.gauge === q.gauge)
            : !(q.kind === 'shaft' && q.width === p.width && q.length >= p.length)
        )
          continue
        const delta = b.at.clone().sub(a.at),
          t = delta.dot(a.axis)
        const span =
          p.kind === 'rail' ? p.halfLength : q.kind === 'shaft' ? Math.max(0, (q.length - p.length) / 2) : 0
        if (Math.abs(t) > span + eps || delta.addScaledVector(a.axis, -t).length() > eps) continue
        const slide = p.kind === 'rail' || p.slide
        const offset = new Vector3(b.part.x, b.part.y, b.part.z).sub(b.at)
        guides.push({
          part: b.part,
          center: (slide ? a.at : b.at).clone().add(offset),
          axis: a.axis,
          halfLength: slide ? span : 0,
          spin: p.kind === 'bearing',
        })
      }
    }
    if (p.kind === 'belt') {
      const hub = (at: Vector3) =>
        locations.get(key(at))?.find((b) => b.port.kind === 'pulley' && parallel(b.axis, a.axis))
      const left = hub(a.at),
        right = hub(center(a.part, p.other))
      if (
        !left ||
        !right ||
        left.part === right.part ||
        left.port.kind !== 'pulley' ||
        right.port.kind !== 'pulley'
      )
        continue
      const ra = left.port.radius,
        rb = right.port.radius,
        line = left.at.clone().sub(right.at),
        d = line.length()
      if (d <= ra + rb || Math.abs(line.dot(a.axis)) > eps) continue
      const wrap = Math.asin((ra - rb) / d)
      const length = 2 * d * Math.cos(wrap) + Math.PI * (ra + rb) + 2 * wrap * (ra - rb)
      const tension = p.stiffness * Math.max(0, length - p.length)
      if (!tension) continue
      belts.push({
        a: left.part,
        b: right.part,
        ra,
        rb: rb * Math.sign(left.axis.dot(right.axis)),
        traction: 2 * tension * Math.tanh(p.friction * (Math.PI / 2 - Math.abs(wrap))),
      })
      active.add(left.part)
      active.add(right.part)
    }
  }
  const kit = compileKit(parts, link, belts)
  // A consistent closed train has one degree of freedom. An odd reversing
  // loop or conflicting ratios lock the entire connected set.
  const graph = new Map<Part, { to: Part; factor: number; edge: Edge }[]>()
  function arc(from: Part, to: Part, factor: number, edge: Edge) {
    const list = graph.get(from) ?? []
    list.push({ to, factor, edge })
    graph.set(from, list)
  }
  for (const e of edges) {
    arc(e.a, e.b, e.ratio, e)
    arc(e.b, e.a, 1 / e.ratio, e)
  }
  const incoming = new Map<Part, Edge>()
  const members = new Map<string, Train>()
  const ratios = new Map<Part, number>()
  // Keep the shaft ahead of the hub even when the assembly is pasted in
  // reverse order. Torque readouts follow the parent of each passive part.
  const rank = (p: Part) => (p.driver || (seats.has(p.id) && seats.get(p.id) !== p.id) ? 1 : 0)
  for (const root of [...active].sort((a, b) => rank(a) - rank(b))) {
    if (members.has(root.id)) continue
    const train: Train = { members: [{ part: root, ratio: 1, factor: 1 }], jammed: false }
    ratios.set(root, 1)
    for (const { part, ratio } of train.members) {
      members.set(part.id, train)
      for (const { to, factor, edge } of graph.get(part) ?? []) {
        if (edge === incoming.get(part)) continue
        const raw = ratio * factor
        const r = Math.sign(raw) * Math.max(1e-50, Math.min(1e50, Math.abs(raw)))
        const prev = ratios.get(to)
        if (prev !== undefined) {
          if (Math.abs(prev - r) > 1e-8 * Math.max(Math.abs(prev), Math.abs(r))) train.jammed = true
          continue
        }
        incoming.set(to, edge)
        ratios.set(to, r)
        train.members.push({ part: to, ratio: r, parent: part, factor })
      }
    }
  }
  return { members, edges, guides, belts, wheels, seats, kit }
}

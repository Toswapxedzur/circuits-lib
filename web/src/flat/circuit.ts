import { angleOf, contact, solvePins, writePose } from './physics'
import type { Board, Part, Readings } from '../types'

export type Point = [x: number, z: number]
export const newId = () => crypto.getRandomValues(new Uint32Array(3)).join('-')
export const grid = (value: number) => Math.round(value / 2) * 2
export const snap = ([x, z]: Point): Point => [grid(x), grid(z)]
export const same = (a: Point, b: Point) => a[0] === b[0] && a[1] === b[1]
export const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1])
export const center = (p: Part): Point => [p.x, p.z]
export const isWire = (p: Part) => p.model === 'wire_2'
export const isNode = (p: Part) => p.model === 'junction'
export const isBody = (p: Part) => !isNode(p) && !isWire(p)

export function terminals(p: Part): Point[] {
  const pairs: Point[] = []
  const pins = p.pins ?? []
  for (let i = 0; i + 1 < pins.length; i += 2) pairs.push([pins[i], pins[i + 1]])
  return pairs
}

function rotate([x, z]: Point, turn: number): Point {
  for (let i = 0; i < ((turn % 4) + 4) % 4; i++) [x, z] = [z, -x]
  return [x, z]
}

function ports(model: string): Point[] {
  if (model === 'junction') return [[0, 0]]
  if (model === 'ic')
    return [
      [-8, -4],
      [-8, 0],
      [-8, 4],
      [8, -4],
      [8, 0],
      [8, 4],
    ]
  // Collector, emitter, base. The symbol's stem faces left.
  if (model.startsWith('transistor_'))
    return [
      [4, -8],
      [4, 8],
      [-8, 0],
    ]
  if (model === 'tee_blue')
    return [
      [-8, 0],
      [8, 0],
      [0, -8],
    ]
  return [
    [-8, 0],
    [8, 0],
  ]
}

export function partAt(id: string, model: string, [x, z]: Point, turn = 0): Part {
  const pins = ports(model).flatMap((port) => {
    const [dx, dz] = rotate(port, turn)
    return [x + dx, z + dz]
  })
  return { id, model, x, y: 0, z, turn, pins }
}

export function wire(id: string, a: Point, b: Point): Part {
  return {
    id,
    model: 'wire_2',
    x: (a[0] + b[0]) / 2,
    z: (a[1] + b[1]) / 2,
    y: 0,
    turn: 0,
    pins: [...a, ...b],
  }
}

// CircuitPhysicsAdapter.chooseDraggedEndpoint picks the start on a tie.
export function wireEnd(p: Part, grab: Point) {
  const [a, b] = terminals(p)
  return distance(grab, a) <= distance(grab, b) ? 0 : 1
}

export function flatDemo(): Board {
  return {
    title: 'Parallel lights',
    mode: '2d',
    cols: 16,
    rows: 12,
    parts: [
      partAt('source', 'battery', [0, 20], 3),
      { ...partAt('switch', 'switch', [20, 0]), control: 1 },
      partAt('resistor', 'resistor', [60, 0]),
      partAt('lamp', 'lamp', [40, 20], 3),
      partAt('led', 'led', [80, 20], 3),
      wire('w1', [0, 12], [0, 0]),
      wire('w2', [0, 0], [12, 0]),
      wire('w3', [28, 0], [40, 0]),
      wire('w4', [40, 0], [52, 0]),
      wire('w5', [68, 0], [80, 0]),
      wire('w6', [80, 0], [80, 12]),
      wire('w7', [80, 28], [80, 40]),
      wire('w8', [80, 40], [40, 40]),
      wire('w9', [40, 40], [0, 40]),
      wire('w10', [0, 40], [0, 28]),
      wire('w11', [40, 0], [40, 12]),
      wire('w12', [40, 28], [40, 40]),
    ],
  }
}

export function closestPoint(at: Point, a: Point, b: Point): Point {
  const dx = b[0] - a[0],
    dz = b[1] - a[1]
  const t = ((at[0] - a[0]) * dx + (at[1] - a[1]) * dz) / (dx * dx + dz * dz || 1)
  const fraction = Math.max(0, Math.min(1, t))
  return [a[0] + dx * fraction, a[1] + dz * fraction]
}

export function segmentDistance(at: Point, a: Point, b: Point) {
  return distance(at, closestPoint(at, a, b))
}

// Prefer an elbow which clears any intervening symbols. An explicit endpoint,
// never a plain crossing of wire interiors, makes an electrical connection.
export function route(board: Board, a: Point, b: Point, straight = false): Point[] {
  if (same(a, b)) return [a]
  if (straight || a[0] === b[0] || a[1] === b[1]) return [a, b]
  const bends: Point[] = [
    [b[0], a[1]],
    [a[0], b[1]],
  ]
  if (Math.abs(a[0] - b[0]) < Math.abs(a[1] - b[1])) bends.reverse()
  const bodies = board.parts.filter(isBody)
  const cost = (at: Point) =>
    bodies.filter((p) => segmentDistance(center(p), a, at) < 4 || segmentDistance(center(p), at, b) < 4)
      .length
  return [a, cost(bends[0]) <= cost(bends[1]) ? bends[0] : bends[1], b]
}

function segmentKey(a: Point, b: Point) {
  return [a.join(), b.join()].sort().join(':')
}

// Split at taps so the solver sees actual coincident pins. An inserted two-pin
// device replaces the section beneath it instead of being shorted by that wire.
function connect(parts: Part[], changed: Set<Part>, insert?: Part, moved?: Point[]): Part[] {
  const endpoints = (list: Part[]) => new Map(list.flatMap(terminals).map((p) => [p.join(), p])).values()
  const taps = moved ?? [...endpoints([...changed])]
  // A stretched lead may sweep past an unrelated terminal. Only its
  // deliberately moved ends can create a new tap.
  const all = moved ? [] : [...endpoints(parts)]
  const seen = new Set<string>()
  const cut = insert?.pins?.length === 4 ? terminals(insert) : null
  return parts.flatMap((p) => {
    if (!isWire(p)) return [p]
    const [a, b] = terminals(p)
    const points = (changed.has(p) ? all : taps)
      .filter((t) => !same(t, a) && !same(t, b) && segmentDistance(t, a, b) < 1e-6)
      .sort((s, t) => distance(a, s) - distance(a, t))
    const result: Part[] = []
    let from = a
    for (const to of [...points, b]) {
      const key = segmentKey(from, to)
      if (!same(from, to) && !seen.has(key) && !(cut && key === segmentKey(cut[0], cut[1]))) {
        seen.add(key)
        const id = result.length ? newId() : p.id
        result.push(points.length ? { ...p, ...wire(id, from, to), turn: p.turn } : p)
      }
      from = to
    }
    return result
  })
}

export function addParts(board: Board, added: Part[]): Board {
  if (!added.length) return board
  const first = added[0]
  if (
    !isWire(first) &&
    board.parts.some(
      (p) => same(center(first), center(p)) && ((isBody(first) && isBody(p)) || (isNode(first) && isNode(p))),
    )
  )
    return board
  const parts = connect([...board.parts, ...added], new Set(added), isBody(first) ? first : undefined)
  if (parts.length === board.parts.length && parts.every((p, i) => p === board.parts[i])) return board
  return { ...board, parts }
}

// Derive the dragged anchors, then commit all solved positions together.
// Rejected poses leave the original graph (including its electrical nets) intact.
function transform(board: Board, before: Part, after: Part, detach: boolean, grab?: Point): Board {
  if (before.locked) return board
  const requests = new Map<string, Point>()
  const oldPins = terminals(before)
  const nextPins = terminals(after)
  // Keep the shortest pairing of leads when a two-pin symbol turns.
  // Otherwise a half-turn runs both wires through the other terminal,
  // shorting the device instead of reversing its polarity.
  if (before.turn !== after.turn && oldPins.length === 2 && isBody(before)) {
    let direct = 0,
      swapped = 0
    for (const wire of board.parts.filter(isWire)) {
      const ends = terminals(wire)
      for (const [i, pin] of oldPins.entries()) {
        const end = ends.findIndex((p) => same(p, pin))
        if (end < 0) continue
        direct += distance(ends[1 - end], nextPins[i])
        swapped += distance(ends[1 - end], nextPins[1 - i])
      }
    }
    if (swapped < direct) nextPins.reverse()
  }
  const turning = before.turn !== after.turn
  oldPins.forEach((p, i) => {
    if (turning || !same(p, nextPins[i])) requests.set(contact(p), nextPins[i])
  })
  if (!requests.size) return board
  const members = board.parts.map((part) => ({ part, pins: terminals(part) }))
  const solved = detach ? undefined : solvePins(members, before, after, requests, grab)
  const moved = detach ? requests : solved?.moved
  if (!moved || (!moved.size && !turning)) return board

  const parts: Part[] = []
  const changed = new Set<Part>()
  const occupied = new Set<string>()
  for (const { part: p, pins } of members) {
    let next = p
    if (p === before && (turning || detach)) next = after
    else if (!detach && pins.some((pin) => moved.has(contact(pin)))) {
      if (p.locked) return board
      const targets = pins.map((pin) => moved.get(contact(pin)) ?? pin)
      const [a, b] = targets
      next = isWire(p)
        ? { ...p, ...wire(p.id, a, b), turn: p.turn }
        : isNode(p)
          ? { ...p, x: a[0], z: a[1], pins: a }
          : writePose(p, solved!.parts.get(p)!, targets)
    }
    if (isBody(next)) {
      const key = center(next).join()
      if (occupied.has(key)) return board
      occupied.add(key)
    }
    if (p !== next) changed.add(next)
    parts.push(next)
  }
  // Only intentionally dragged pins can make new taps. A trailing endpoint
  // may sweep across another wire without changing its electrical net.
  const taps = [...requests.keys()].flatMap((key) => (moved.has(key) ? [moved.get(key)!] : []))
  return { ...board, parts: connect(parts, changed, undefined, taps) }
}

export function moveFlat(
  board: Board,
  p: Part,
  [dx, dz]: Point,
  detach = false,
  end?: number,
  grab?: Point,
): Board {
  if (!dx && !dz) return board
  // In a shared room an update may arrive in the middle of a gesture.
  const current = board.parts.find((item) => item.id === p.id)
  if (!current || current.turn !== p.turn || current.pins?.join() !== p.pins?.join()) return board
  p = current
  if (p.pivot && detach) return board
  if (detach && (p.rigid || p.oriented)) end = undefined
  const targets = terminals(p).map(
    ([x, z], i): Point => (end === undefined || end === i ? [x + dx, z + dz] : [x, z]),
  )
  const next = isWire(p)
    ? { ...p, ...wire(p.id, targets[0], targets[1]), turn: p.turn }
    : { ...p, x: p.x + dx, z: p.z + dz, pins: targets.flat() }
  return transform(board, p, next, detach, grab)
}

export function rotateFlat(board: Board, id: string, step = 1): Board {
  const p = board.parts.find((item) => item.id === id)
  if (!p || p.locked || p.oriented || isNode(p)) return board
  const turn = (p.turn + step + 4) % 4
  const pins = terminals(p)
  const [px, pz] = p.pivot ?? (isWire(p) ? pins[0] : center(p))
  const orbit = ([x, z]: Point): Point => {
    const [dx, dz] = rotate([x - px, z - pz], step)
    return [px + dx, pz + dz]
  }
  const [x, z] = orbit(center(p))
  const next = { ...p, x, z, turn, pins: pins.flatMap(orbit) }
  if (p.angle !== undefined) next.angle = angleOf(p) - (step * Math.PI) / 2
  return transform(board, p, next, false)
}

// Conductors are unioned by the solver, so they have no branch reading.
// Peel the wire tree using Kirchhoff's current law, leaving ambiguous cycles
// and incomplete transistor measurements alone.
export function wireCurrents(board: Board, readings: Readings) {
  const currents = new Map<string, number>()
  const nodes = new Map<string, { sum: number; links: Set<string> }>()
  function node(key: string) {
    if (!nodes.has(key)) nodes.set(key, { sum: 0, links: new Set() })
    return nodes.get(key)!
  }
  const links = new Map<string, [string, string]>()
  function link(id: string, a: string, b: string) {
    links.set(id, [a, b])
    node(a).links.add(id)
    node(b).links.add(id)
  }
  for (const p of board.parts) {
    const [a, b, c] = terminals(p).map(contact)
    if (!b || p.model === 'speaker' || p.model === 'ic') continue
    if (p.model === 'tee_blue') {
      const joint = 'tee:' + p.id
      for (const pin of [a, b, c]) link(joint + pin, pin, joint)
    } else if (isWire(p) || p.model === 'switch' || p.model === 'press') {
      if (isWire(p) || (p.control ?? 0) > 0.5) link(p.id, a, b)
    } else {
      const current = readings[p.id]?.current ?? 0
      node(a).sum += c ? -current : current
      node(b).sum -= c ? NaN : current
      if (c) node(c).sum = NaN
    }
  }
  const pending = [...nodes.keys()]
  for (const key of pending) {
    const n = node(key)
    if (n.links.size !== 1 || !Number.isFinite(n.sum)) continue
    const id = n.links.values().next().value!
    const [a, b] = links.get(id)!
    currents.set(id, key === a ? -n.sum : n.sum)
    const other = key === a ? b : a
    n.links.delete(id)
    node(other).sum += n.sum
    node(other).links.delete(id)
    pending.push(other)
  }
  return currents
}

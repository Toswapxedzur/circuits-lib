import { mapStudNodes, planeOf } from './contactPlane'
import { placementEpsilon as eps } from './studTypes'
import { fitStuds, validJoints } from './studFit'
import { defaultPanel, fitsPanel, hasPost, panelBounds } from './panels'
import { mountIndex, needsMount } from './mounts'
import { fitsStuds, cableDevices, flexible, validLeads } from './cables'
import { standSpec } from './stands'
import { blockedEdit, fittedBounds, obstruction } from './clearance'
import { settleMounts, invalidMount } from './mounts'
import { shaftSeat } from './interfaces'
import { caseVoltage } from './cells'
import { expanded } from './expansion'
import { isFunctional } from './functional'
import metadata from './geometry/metadata.json'
import ratings from './geometry/ratings.json'
import { motorResistance, motorEmf } from './mechanics'
import { paths } from './lightPaths'
import type { Board, Device, Kind, Part } from './types'

// SnapModelBridge.Electrical. Both transistor models drive the desktop BJT.
// The 3D worker expands the speaker and IC. Their schematic roles stay NONE.
const roles: Record<string, [Kind, ...number[]]> = {
  WIRE: ['CONDUCTOR'],
  SWITCH: ['CONDUCTOR'],
  RESISTOR: ['RESISTOR', 100],
  MOTOR: ['RESISTOR', 100],
  LAMP: ['RESISTOR', 50],
  LED: ['DIODE', 220, 1e6],
  DIODE: ['DIODE', 1, 1e6],
  CAPACITOR: ['CAPACITOR', 1e-3, 1],
  BATTERY: ['BATTERY', 5, 0.01],
  SOLAR: ['SOLAR', 1],
  TRANSISTOR: ['TRANSISTOR'],
  NONE: ['NONE'],
  EXPANSION: ['NONE'],
}

const defaults: Record<string, number[]> = ratings
// The board has procedural geometry and no electrical terminals.
const registered = [
  ...metadata,
  {
    model: 'baseboard',
    label: 'Baseboard',
    web: true,
    electrical: 'NONE',
    pins: [] as number[],
    studs: undefined,
    collision: [-6, -2, -6, 6, 1, 6],
    visual: [-6, -2, -6, 6, 1, 6],
  },
]
export const catalog = registered.map(({ model, label, electrical, web }) => {
  const [kind, ...params] = roles[electrical]
  if (model.startsWith('varres_')) params[0] = 10
  return { model, label, kind, params: defaults[model] ?? params, web: !!web }
})

const specs = new Map(registered.map((m, i) => [m.model, { ...m, ...catalog[i] }]))
const pitch = 12 // PhysicalBoardView uses SnapBaseBoard's socket pitch
const mod = (n: number, base: number) => ((n % base) + base) % base

// Right-handed yaw about +Y. Keep exact lattice coordinates at every turn.
function rotate(x: number, z: number, turn: number, yaw?: number): [number, number] {
  if (yaw) {
    const c = Math.cos(yaw),
      s = Math.sin(yaw)
    return rotate(x * c + z * s, z * c - x * s, turn)
  }
  switch (mod(turn, 4)) {
    case 1:
      return [z, -x]
    case 2:
      return [-x, -z]
    case 3:
      return [-z, x]
    default:
      return [x, z]
  }
}

// A catalogue footprint can expand into multiple readings in a worker.
export const measurable = new Set(catalog.filter((c) => isMetered(c.model, c.kind)).map((c) => c.model))
function isMetered(model: string, kind: Kind) {
  if (isFunctional(model)) return true
  if (specs.get(model)?.electrical === 'EXPANSION')
    return !['knife', 'limit', 'rocker', 'selector', 'compass', 'collimator'].includes(model)
  return kind !== 'NONE' && kind !== 'CONDUCTOR'
}

// Multi-terminal instruments expose the same auxiliary branches to the
// oscilloscope, the CSV recorder and the solver.
export function measurementChannels(board: Board, p: Part) {
  if (board.mode === '2d' && isFunctional(p.model)) return []
  if (!measurable.has(p.model)) return []
  const branches = isExpansion(p.model) ? expanded(board, p, terminals(p)) : undefined
  if (!branches) return [p.id]
  return branches.filter((b) => b.kind !== 'NONE' && b.kind !== 'CONDUCTOR').map((b) => b.id)
}

// Terminal index order throughout, including BJT collector, emitter, base.
export function terminals(p: Part): number[] {
  return contacts(p, false)
}

// Long wires have more studs on top than mounting sockets underneath.
export function contacts(p: Part, top: boolean): number[] {
  if (p.model === 'battery_cell' && (p.mount || p.free)) return []
  if (p.pins) return [...p.pins]
  if (p.model === 'junction') return [p.x, p.z]
  const spec = specs.get(p.model)!
  const local = top && spec.studs ? spec.studs : spec.pins
  const pins: number[] = []
  for (let i = 0; i < local.length; i += 2) {
    const [x, z] = rotate(local[i], local[i + 1], p.turn, p.yaw)
    pins.push(p.x + x, p.z + z)
  }
  return pins
}

// Loose accessories have a board anchor but never create an electrical node.
export function anchorPoints(p: Part): number[] {
  const pins = terminals(p)
  return pins.length ? pins : [p.x, p.z]
}

export function isHolder(model: string) {
  return model === 'battery' || model === 'battery_3v'
}

export function momentary(model: string) {
  return (
    model === 'motion_34' ||
    model === 'limit' ||
    model === 'press' ||
    model === 'touch' ||
    model === 'vibration'
  )
}

export function toggled(model: string) {
  return (
    ['knife', 'rocker', 'selector', 'motion', 'fork', 'wet', 'motion_42'].includes(model) ||
    model === 'switch' ||
    model === 'reed' ||
    model === 'tilt' ||
    model === 'ir'
  )
}

function bounds(p: Part, field: 'visual' | 'collision'): number[] {
  if (p.model === 'baseboard') return panelBounds(p)
  const b = specs.get(p.model)![field]
  if (p.yaw) {
    const corners = [b[0], b[3]].flatMap((x) => [b[2], b[5]].map((z) => rotate(x, z, p.turn, p.yaw)))
    const xs = corners.map(([x]) => x + p.x),
      zs = corners.map(([, z]) => z + p.z)
    return [Math.min(...xs), p.y + b[1], Math.min(...zs), Math.max(...xs), p.y + b[4], Math.max(...zs)]
  }
  const [ax, az] = rotate(b[0], b[2], p.turn)
  const [bx, bz] = rotate(b[3], b[5], p.turn)
  return [
    p.x + Math.min(ax, bx),
    p.y + b[1],
    p.z + Math.min(az, bz),
    p.x + Math.max(ax, bx),
    p.y + b[4],
    p.z + Math.max(az, bz),
  ]
}

export const mountHeight = (p: Part) => specs.get(p.model)!.collision[4]

function overlap(a: number[], b: number[]) {
  // BoardGeometry allows touching faces and the 1-unit under-stud interlock.
  return (
    a[0] < b[3] - 0.5 - eps &&
    a[3] > b[0] + 0.5 + eps &&
    a[1] < b[4] - 1.5 - eps &&
    a[4] > b[1] + 1.5 + eps &&
    a[2] < b[5] - 0.5 - eps &&
    a[5] > b[2] + 0.5 + eps
  )
}

// The handle and blades sweep beyond their mounting plates. Reserve a
// cylinder at the moving height, leaving low wires and nearby studs free.
function sweep(p: Part) {
  // The selected tubes may pitch and pan together. Their labels and rims
  // overhang the mounting plate, up to a 26 px radius on the 24 px size.
  const stand = standSpec(p.model)
  if (stand) {
    const bounds = specs.get(p.model)!.visual
    return { x: p.x, z: p.z, low: p.y + 10, high: p.y + bounds[4], radius: bounds[5] }
  }
  if (p.model === 'gate' || p.model === 'electromagnet') {
    const gate = p.model === 'gate'
    return { x: p.x, z: p.z, low: p.y + 10, high: p.y + (gate ? 33 : 21), radius: gate ? 14 : 8 }
  }
  if (p.model === 'generator') {
    const [x, z] = rotate(4, -4.5, p.turn, p.yaw)
    return { x: p.x + x, z: p.z + z, low: p.y + 22, high: p.y + 33, radius: Math.hypot(20.5, 2.5) }
  }
  if (p.model === 'fan')
    return { x: p.x, z: p.z, low: p.y + 18, high: p.y + 19, radius: Math.hypot(17.5, 1.5) }
}

function blockedBy(p: Part, q: Part) {
  const s = sweep(p)
  if (!s) return false
  const b = bounds(q, 'visual')
  if (s.low >= b[4] - eps || s.high <= b[1] + eps) return false
  const t = sweep(q)
  if (
    t &&
    s.low < t.high - eps &&
    t.low < s.high - eps &&
    Math.hypot(s.x - t.x, s.z - t.z) < s.radius + t.radius - eps
  )
    return true
  const dx = Math.max(0, b[0] - s.x, s.x - b[3])
  const dz = Math.max(0, b[2] - s.z, s.z - b[5])
  return Math.hypot(dx, dz) < s.radius - eps
}

function obstacle(board: Board, p: Part): string | undefined {
  if (!specs.has(p.model) || p.pins || !Number.isInteger(p.turn) || ![p.x, p.y, p.z].every(Number.isFinite))
    return 'Invalid physical part'
  if (p.model === 'baseboard') return fitsPanel(board, p) ? undefined : 'This space is occupied'
  if (p.mount) return invalidMount(board, p) ? 'Incompatible or occupied mount' : undefined
  if (p.model.startsWith('motion_') && needsMount(p.model)) return 'Incompatible or occupied mount'
  if (p.free && p.loose) return
  if (p.y < 0 || p.y > 100000) return 'Invalid physical part'
  const others = board.parts.filter(
    (q) =>
      q.id !== p.id &&
      q.model !== 'baseboard' &&
      q.boardId === p.boardId &&
      !!q.under === !!p.under &&
      !q.mount &&
      !q.free &&
      !flexible(q),
  )
  const host = p.boardId ? mountIndex(board).byId.get(p.boardId) : undefined
  if (p.boardId && host?.model !== 'baseboard') return 'Align all terminals with board posts'
  if (flexible(p) && p.lead?.ends.some((e) => e.stud || e.target))
    return fitsStuds(board, p) ? undefined : 'Align all terminals with board posts'
  const pins = anchorPoints(p)
  if (p.studs) {
    if (!validJoints(board, p)) return 'Align all terminals with board posts'
  } else
    for (let i = 0; i < pins.length; i += 2) {
      const x = pins[i],
        z = pins[i + 1]
      const col = Math.round(x / pitch),
        row = Math.round(z / pitch)
      if (
        host
          ? !hasPost(host, x, z, p.under)
          : board.noBase ||
            col < 0 ||
            row < 0 ||
            col >= board.cols ||
            row >= board.rows ||
            (col * pitch - x) ** 2 + (row * pitch - z) ** 2 > 1
      ) {
        return 'Align all terminals with board posts'
      }
    }
  if (flexible(p)) return fitsStuds(board, p) ? undefined : 'Align all terminals with board posts'
  const box = bounds(p, 'collision')
  // Mechanical housings have open bearings, posts and overhangs. For those
  // pairs the fitted solid test in clearance.ts decides the actual contact.
  if (
    !p.yaw &&
    !p.model.startsWith('motion_') &&
    others.some((q) => !q.yaw && !q.model.startsWith('motion_') && overlap(box, bounds(q, 'collision')))
  )
    return 'This space is occupied'
  if (others.some((q) => blockedBy(p, q) || blockedBy(q, p))) return 'Leave room for the moving parts to turn'
}

export function validPlacement(board: Board, p: Part): boolean {
  return obstacle(board, p) === undefined && !obstruction(board, p)
}

// Include the full sweep of moving heads in the camera fit and the placement grid.
export function visualBounds(p: Part) {
  const box = bounds(p, 'visual')
  const s = sweep(p)
  if (s) {
    box[0] = Math.min(box[0], s.x - s.radius)
    box[2] = Math.min(box[2], s.z - s.radius)
    box[3] = Math.max(box[3], s.x + s.radius)
    box[5] = Math.max(box[5], s.z + s.radius)
  }
  return box
}

// Batch check for imports. Compare a part only with the nearby plates
// which can intersect it, regardless of placement order.
export function invalidPlacementIndex(board: Board, mode: 'validate' | 'restore' = 'validate'): number {
  // Keep the bucket loops in the range where an increment is exact.
  const bad = board.parts.findIndex(
    (p) => !specs.has(p.model) || ![p.x, p.y, p.z].every((v) => Number.isSafeInteger(Math.floor(v))),
  )
  if (bad >= 0) return bad
  const panels = board.parts.filter((p) => p.model === 'baseboard')
  for (const p of panels) if (!fitsPanel(board, p)) return board.parts.indexOf(p)
  const stretched = validLeads(board)
  if (stretched >= 0) return stretched
  const buckets = new Map<string, Part[]>()
  const groups = board.parts.map((p) => {
    if (p.model === 'baseboard') return []
    const box =
      p.mount || p.boardId || p.studs || p.loose || p.model.startsWith('motion_')
        ? fittedBounds(board, p)
        : visualBounds(p)
    const nearby: Part[][] = []
    // Include the 1.6 unit support tolerance on bucket boundaries.
    const cell = (v: number) => Math.floor(v / (2 * pitch))
    for (let x = cell(box[0] - 2); x <= cell(box[3] + 2); x++) {
      for (let y = cell(box[1] - 2); y <= cell(box[4] + 2); y++) {
        for (let z = cell(box[2] - 2); z <= cell(box[5] + 2); z++) {
          const key = x + ',' + y + ',' + z
          const bucket = buckets.get(key) ?? []
          buckets.set(key, bucket)
          bucket.push(p)
          nearby.push(bucket)
        }
      }
    }
    return nearby
  })
  return board.parts.findIndex((p, i) => {
    if (p.model === 'baseboard') return false
    const parts = [...new Set([...groups[i].flat(), ...panels])]
    if (p.mount) return invalidMount(board, p) || !!obstruction(board, p, parts, mode)
    return !!obstacle({ ...board, parts }, p) || !!obstruction(board, p, parts, mode)
  })
}

export function snap(
  board: Board,
  model: string,
  x: number,
  z: number,
  turn: number,
  terminal: number,
  ignoreId?: string,
) {
  const old = board.parts.find((p) => p.id === ignoreId)
  const id = ignoreId ?? crypto.getRandomValues(new Uint32Array(3)).join('-')
  const part: Part = { ...old, id, model, x: 0, y: 0, z: 0, turn: mod(Math.round(turn), 4) }
  if (model === 'baseboard' && !part.panel) part.panel = defaultPanel
  if (!old && (model === 'photo' || model === 'photodiode')) part.control = 0
  const local = anchorPoints(part)
  const pin = mod(terminal, local.length / 2) * 2
  const ax = Math.round(x / pitch) * pitch,
    az = Math.round(z / pitch) * pitch
  part.x = ax - local[pin]
  part.z = az - local[pin + 1]
  // Only a stud at the targeted socket raises the part. Never auto-climb
  // when another part obstructs the free end.
  for (const q of specs.get(model)!.pins.length || model === 'collimator' ? board.parts : []) {
    if (q.loose || q.id === ignoreId) continue
    const pins = contacts(q, true)
    for (let i = 0; i < pins.length; i += 2) {
      if (pins[i] === ax && pins[i + 1] === az) {
        part.y = Math.max(part.y, q.y + specs.get(q.model)!.collision[4])
      }
    }
  }
  if (model === 'rotor')
    for (const q of board.parts) {
      if (q.x !== part.x || q.z !== part.z) continue
      const seat = shaftSeat(q, part)
      if (seat !== undefined) part.y = Math.max(part.y, seat)
    }
  const reason = obstacle(board, part) ?? (obstruction(board, part) ? 'This space is occupied' : undefined)
  return { part, valid: !reason, reason }
}

export const isExpansion = (model: string) =>
  isFunctional(model) || model === 'piezo' || specs.get(model)?.electrical === 'EXPANSION'
// The socket sends a static footprint for validation. Only the solver workers
// compile internal branches and the optical links that reference those IDs.
export const clientDevices = (board: Board) => devices(board, true)
export function devices(board: Board, client = false, includeOptics = true): Device[] {
  const simplify = client && board.parts.some((p) => isExpansion(p.model))
  const branches = (p: Part): Device | Device[] => {
    if (p.loose || (p.model === 'battery_cell' && p.mount))
      return { id: p.id, xz: [], kind: 'NONE', params: [] }
    if (!client && p.lead) return cableDevices(board, p)
    const xz = contacts(p, true)
    if (board.runtime?.tripped?.[p.id]) return { id: p.id, xz, kind: 'NONE', params: [] }
    if (p.caseCells) {
      const volts = caseVoltage(board, p)
      return volts
        ? { id: p.id, xz, kind: 'BATTERY', params: [volts, p.params?.[1] ?? 0.01] }
        : { id: p.id, xz, kind: 'NONE', params: [] }
    }
    if (board.mode === '3d' && isExpansion(p.model) && p.model !== 'piezo') {
      if (!client) {
        const branches = expanded(board, p, xz)
        if (branches) {
          if (p.model === 'signal') for (const branch of branches) branch.emitter = 'signal'
          return branches
        }
      }
      return { id: p.id, xz, kind: 'NONE', params: [] }
    }
    // Passive mechanical studs cannot be turned into electrical sources
    // by a manual driver or an engaged shaft.
    if (p.model.startsWith('motion_')) return { id: p.id, xz, kind: 'NONE', params: [] }
    const winding = motorResistance(board, p)
    if (winding !== undefined)
      return { id: p.id, xz, kind: 'BATTERY', params: [motorEmf(board, p)!, winding] }
    if (p.model === 'junction' || (isHolder(p.model) && p.ejected))
      return { id: p.id, xz, kind: 'NONE', params: [] }
    const spec = specs.get(p.model)!
    const control = Math.max(0, Math.min(1, p.control ?? 0))
    let kind = spec.kind
    const params = spec.params.map((v, i) => p.params?.[i] ?? v)
    // Tilt is a changeover switch. Its stem connects to exactly one end.
    // The IR receiver is a dry contact across the two ends, with a manual input.
    if (p.model === 'tilt') xz.splice(control > 0.5 ? 0 : 2, 2)
    else if (spec.electrical === 'SWITCH') {
      if (p.model === 'ir') xz.splice(4, 2)
      if (control <= 0.5 && !(p.model === 'reed' && board.runtime?.reeds[p.id])) kind = 'NONE'
    }
    if (p.model.startsWith('varres_')) params[0] = 10 + 990 * control
    if (p.model === 'generator' || p.model === 'mic') params[0] *= control
    const device: Device = { id: p.id, xz, kind, params }
    if (!client && (spec.electrical === 'LED' || spec.electrical === 'LAMP')) device.emitter = p.model
    if (includeOptics && (kind === 'SOLAR' || p.model === 'photo')) {
      const light = board.mode === '3d' ? paths(board) : undefined
      const base = light?.background(p, client) ?? p.control ?? 1
      if (p.model === 'photo') params[0] = 100 + 99900 * (1 - base)
      else if (p.model === 'photodiode') params[0] = base * 0.01
      else if (light) params[0] = base
      const sensor = simplify ? undefined : light?.receiver(p, base, !client)
      if (sensor) device.optical = sensor
      else if (
        !simplify &&
        light &&
        (p.model === 'photo' || p.model === 'photodiode' || p.model === 'solar_panel')
      )
        device.optical = { kind: p.model, base, links: [] }
    }
    return device
  }
  return board.parts.flatMap((p) => {
    const result = branches(p)
    // The cloud accepts only the original contact geometry from peers.
    // Its worker compiles face membership independently, as we do locally.
    if (!client && p.boardId) {
      const plane = planeOf(p)
      if (Array.isArray(result)) for (const d of result) d.plane = plane
      else result.plane = plane
    }
    if (!client && board.mode === '3d') {
      if (Array.isArray(result)) for (const d of result) mapStudNodes(board, p, d)
      else mapStudNodes(board, p, result)
    }
    return result
  })
}

// Two parallel branches. The switch and dial control both. The slider
// is in series with the lamp and LED, and the motor is on its own branch.
export function demo(): Board {
  const parts: Part[] = []
  function place(model: string, col: number, row: number, turn = 0, y = 0): Part {
    const part = { id: 'p' + parts.length, model, x: col * pitch, y, z: row * pitch, turn }
    parts.push(part)
    return part
  }
  place('battery', 2, 0.5, 2)
  place('tee_blue', 5, 1, 2)
  place('varres_bar', 8, 1)
  place('varres_clock', 1, 3, 3)
  place('lamp', 9, 3, 3)
  place('switch', 2, 5).control = 1
  place('tee_blue', 5, 5)
  place('led', 8, 5, 2)

  for (const col of [1, 9]) {
    place('wire_2', col, 1.5, 3, 5)
    place('wire_2', col, 4.5, 3, 5)
  }
  for (const row of [1, 5]) {
    place('wire_2', 3.5, row, 0, 5)
    place('wire_2', 6.5, row, 0, 5)
  }
  place('motor', 5, 3, 3, 5)
  return { title: 'Light & motion', cols: 11, rows: 7, mode: '3d', parts }
}

// Parts whose centre is between posts must turn about a terminal to stay on
// the lattice. Prefer the same origin when it works, then try each anchor.
export function rotateSnap(board: Board, p: Part): Board {
  if (p.locked) return board
  const turned = { ...p, turn: (p.turn + 1) % 4 }
  const from = terminals(p),
    to = terminals(turned)
  if (p.studs?.length) {
    const joint = p.studs[0]
    const pins = anchorPoints(turned)
    const first = {
      ...turned,
      x: turned.x + joint.x - pins[joint.pin * 2],
      z: turned.z + joint.z - pins[joint.pin * 2 + 1],
    }
    const { part, shifts } = fitStuds(board, first, joint, { suppress: true })
    const next = {
      ...board,
      parts: board.parts.map((q) => (q.id === part.id ? part : (shifts.find((h) => q.id === h.id) ?? q))),
    }
    return invalidPlacementIndex(next, 'restore') < 0 && !blockedEdit(next, board)
      ? settleMounts(next, board)
      : board
  }
  const candidates = [turned]
  for (let i = 0; i < from.length; i += 2) {
    candidates.push({ ...turned, x: p.x + from[i] - to[i], z: p.z + from[i + 1] - to[i + 1] })
  }
  for (const q of candidates) {
    const next = { ...board, parts: board.parts.map((item) => (item.id === p.id ? q : item)) }
    if (invalidPlacementIndex(next, 'restore') < 0 && !blockedEdit(next, board))
      return settleMounts(next, board)
  }
  return board
}

// Never serialize an active pointer into history, local storage or a download.
// A legacy generator setpoint without a hand gesture remains a design value.
export function released(board: Board): Board {
  const held = (p: Part) => p.cranking || (momentary(p.model) && !!p.control)
  if (!board.parts.some((p) => held(p) || p.grab)) return board
  return {
    ...board,
    parts: board.parts.map((p) => {
      if (!held(p) && !p.grab) return p
      const { cranking, grab, ...rest } = p
      return held(p) ? { ...rest, control: 0 } : rest
    }),
  }
}

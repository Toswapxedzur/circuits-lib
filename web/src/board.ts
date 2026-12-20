import metadata from './geometry/metadata.json'
import type { Board, Device, Kind, Part } from './types'

// SnapModelBridge.Electrical. Both transistor models drive the desktop BJT.
// Speaker and IC have physical pins but no electrical model.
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
}

export const catalog = metadata.map(({ model, label, electrical }) => {
  const [kind, ...params] = roles[electrical]
  if (model.startsWith('varres_')) params[0] = 10
  return { model, label, kind, params }
})

const specs = new Map(metadata.map((m, i) => [m.model, { ...m, ...catalog[i] }]))
const pitch = 12 // PhysicalBoardView uses SnapBaseBoard's socket pitch
const mod = (n: number, base: number) => ((n % base) + base) % base

// Right-handed yaw about +Y. Keep exact lattice coordinates at every turn.
function rotate(x: number, z: number, turn: number): [number, number] {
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

// Terminal index order throughout, including BJT collector, emitter, base.
export function terminals(p: Part): number[] {
  if (p.pins) return [...p.pins]
  if (p.model === 'junction') return [p.x, p.z]
  const local = specs.get(p.model)!.pins
  const pins: number[] = []
  for (let i = 0; i < local.length; i += 2) {
    const [x, z] = rotate(local[i], local[i + 1], p.turn)
    pins.push(p.x + x, p.z + z)
  }
  return pins
}

function bounds(p: Part, field: 'visual' | 'collision'): number[] {
  const b = specs.get(p.model)![field]
  // Only quarter turns, so opposing corners give all axis extrema.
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

function overlap(a: number[], b: number[]) {
  // BoardGeometry allows touching faces and the 1-unit under-stud interlock.
  return (
    a[0] < b[3] - 0.5 &&
    a[3] > b[0] + 0.5 &&
    a[1] < b[4] - 1.5 &&
    a[4] > b[1] + 1.5 &&
    a[2] < b[5] - 0.5 &&
    a[5] > b[2] + 0.5
  )
}

function obstacle(board: Board, p: Part): string | undefined {
  if (!specs.has(p.model) || p.pins || !Number.isInteger(p.turn) || ![p.x, p.y, p.z].every(Number.isFinite))
    return 'Invalid physical part'
  const others = board.parts.filter((q) => q.id !== p.id).map((q) => bounds(q, 'collision'))
  const pins = terminals(p)
  for (let i = 0; i < pins.length; i += 2) {
    const x = pins[i],
      z = pins[i + 1]
    const col = Math.round(x / pitch),
      row = Math.round(z / pitch)
    if (
      col < 0 ||
      row < 0 ||
      col >= board.cols ||
      row >= board.rows ||
      (col * pitch - x) ** 2 + (row * pitch - z) ** 2 > 1
    ) {
      return 'Align all terminals with board posts'
    }
    // PhysicalBoardView.studSupported checks the *plate* beneath each
    // terminal. Electrical contact still requires coincident connectors.
    if (
      Math.abs(p.y) >= 1.5 &&
      !others.some(
        (b) => Math.abs(b[4] - p.y) < 1.6 && x > b[0] - 1 && x < b[3] + 1 && z > b[2] - 1 && z < b[5] + 1,
      )
    )
      return 'Support every terminal at the same height'
  }
  const box = bounds(p, 'collision')
  if (others.some((b) => overlap(box, b))) return 'This space is occupied'
}

export function validPlacement(board: Board, p: Part): boolean {
  return obstacle(board, p) === undefined
}

// Batch check for imports. Compare a part only with the nearby plates
// which can intersect or support it, regardless of placement order.
export function invalidPlacementIndex(board: Board): number {
  // Keep the bucket loops in the range where an increment is exact.
  const bad = board.parts.findIndex(
    (p) => !specs.has(p.model) || ![p.x, p.y, p.z].every((v) => Number.isSafeInteger(Math.floor(v))),
  )
  if (bad >= 0) return bad
  const buckets = new Map<string, Part[]>()
  const groups = board.parts.map((p) => {
    const box = bounds(p, 'collision')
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
    const parts = [...new Set(groups[i].flat())]
    return !validPlacement({ ...board, parts }, p)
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
  const local = terminals(part)
  const pin = mod(terminal, local.length / 2) * 2
  const ax = Math.round(x / pitch) * pitch,
    az = Math.round(z / pitch) * pitch
  part.x = ax - local[pin]
  part.z = az - local[pin + 1]
  // Only a stud at the targeted socket raises the part. Never auto-climb
  // when another part obstructs the free end.
  for (const q of board.parts) {
    if (q.id === ignoreId) continue
    const pins = terminals(q)
    for (let i = 0; i < pins.length; i += 2) {
      if (pins[i] === ax && pins[i + 1] === az) {
        part.y = Math.max(part.y, q.y + specs.get(q.model)!.collision[4])
      }
    }
  }
  const reason = obstacle(board, part)
  return { part, valid: !reason, reason }
}

// BoardGeometry.rayBoxEntry. Ignore a box containing the sample itself.
function shadows(box: number[], sample: number[], sun: number[]) {
  let enter = -Infinity,
    exit = Infinity
  for (let i = 0; i < 3; i++) {
    const d = sun[i],
      origin = sample[i]
    if (Math.abs(d) < 1e-9) {
      if (origin < box[i] || origin > box[i + 3]) return false
      continue
    }
    const a = (box[i] - origin) / d,
      b = (box[i + 3] - origin) / d
    enter = Math.max(enter, Math.min(a, b))
    exit = Math.min(exit, Math.max(a, b))
    if (enter > exit) return false
  }
  return enter > 0.01 && enter < 1e6
}

function irradiance(board: Board, panel: Part): number {
  const dir = board.sun ?? [0.5, 0.7071, 0.5]
  const length = Math.hypot(...dir)
  const sun = dir.map((n) => n / length)
  const blockers = board.parts.filter((p) => p !== panel).map((p) => bounds(p, 'visual'))
  let lit = 0
  for (const sx of [-8.5, 0, 8.5]) {
    for (const sz of [-13.5, -3, 7.5]) {
      const [x, z] = rotate(sx, sz, panel.turn)
      const sample = [panel.x + x, panel.y + 5.2, panel.z + z]
      if (!blockers.some((b) => shadows(b, sample, sun))) lit++
    }
  }
  return lit / 9
}

export function devices(board: Board): Device[] {
  return board.parts.map((p) => {
    const xz = terminals(p)
    if (p.model === 'junction' || (p.model === 'battery' && p.ejected))
      return { id: p.id, xz, kind: 'NONE', params: [] }
    const spec = specs.get(p.model)!
    const control = Math.max(0, Math.min(1, p.control ?? 0))
    let kind = spec.kind
    const params = spec.params.map((v, i) => p.params?.[i] ?? v)
    if (spec.electrical === 'SWITCH' && control <= 0.5) kind = 'NONE'
    if (p.model.startsWith('varres_')) params[0] = 10 + 990 * control
    if (kind === 'SOLAR' && board.mode === '3d') params[0] = irradiance(board, p)
    return { id: p.id, xz, kind, params }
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
  const candidates = [turned]
  for (let i = 0; i < from.length; i += 2) {
    candidates.push({ ...turned, x: p.x + from[i] - to[i], z: p.z + from[i + 1] - to[i + 1] })
  }
  for (const q of candidates) {
    if (!validPlacement(board, q)) continue
    const next = { ...board, parts: board.parts.map((item) => (item.id === p.id ? q : item)) }
    if (invalidPlacementIndex(next) < 0) return next
  }
  return board
}

// A momentary switch has no pressed pose after the gesture ends. Do not
// serialize an active pointer into history, local storage or a download.
export function released(board: Board): Board {
  const held = (p: Part) => p.model === 'press' && !!p.control
  if (!board.parts.some(held)) return board
  return { ...board, parts: board.parts.map((p) => (held(p) ? { ...p, control: 0 } : p)) }
}

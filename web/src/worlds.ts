import { isLens, isSplitter } from './opticalParts'
import { isBoardFinish, validSize } from './baseboard'
import { catalog, invalidPlacementIndex, isHolder, released } from './board'
import type { Board, Charges, Frame, PhysicalState } from './types'
import { validateDynamics, validateRuntime } from './worldModel'
export const uid = () => crypto.getRandomValues(new Uint32Array(4)).join('-')
export type Mode = 'local' | 'cloud' | 'shared'
export type LightLevels = Record<string, number>
export interface World {
  runtime?: PhysicalState
  id: string
  board: Board
  mode: Mode
  room?: string
  running: boolean
  /** Explicit time stop. Older, unsimulated layouts can still settle under gravity. */
  frozen?: boolean
  charges: Charges
  lights?: LightLevels
  tick: number
  saved: number
}
// The renderer can attach a pose to a board. It must never become part of
// a design or replace the simulation state accepted by the session.
export function design(board: Board): Board {
  if (!('runtime' in board)) return board
  const { runtime, ...rest } = board
  return rest
}
export function world(board: Board): World {
  return {
    id: uid(),
    board: design(board),
    running: true,
    mode: 'local',
    tick: 0,
    charges: {},
    saved: Date.now(),
  }
}
// Releasing a held button is a board edit. Its previous feedback must not seed
// the changed circuit when a copy or download is opened.
function checkpoint(w: Pick<World, 'board' | 'lights' | 'runtime'>) {
  const board = released(w.board)
  return { board: design(board), lights: board === w.board ? w.lights : undefined, runtime: w.runtime }
}
export function validateSnapshot({ board, runtime, lights }: World) {
  validate(board)
  validateRuntime(board, runtime)
  if (lights === undefined) return
  if (!lights || typeof lights !== 'object' || Array.isArray(lights)) throw Error('Invalid stored lighting')
  const sensors = new Set(
    board.parts.filter((p) => ['photo', 'photodiode', 'solar_panel'].includes(p.model)).map((p) => p.id),
  )
  for (const [id, level] of Object.entries(lights))
    if (board.mode !== '3d' || !sensors.has(id) || !Number.isFinite(level) || level < 0 || level > 1)
      throw Error('Invalid stored light level')
}
const prefix = 'circuitslib:world:'
const current = 'circuitslib:recent'
export function list(): World[] {
  return Object.keys(localStorage)
    .filter((key) => key.startsWith(prefix))
    .flatMap((key) => {
      try {
        return [load(key.slice(prefix.length))]
      } catch {
        return []
      }
    })
    .sort((a, b) => b.saved - a.saved)
}
export function load(id: string) {
  const data: World = JSON.parse(localStorage.getItem(prefix + id) ?? 'null')
  validateSnapshot(data)
  if (data.room && !/^[a-f0-9]{32}$/.test(data.room)) throw Error('Invalid saved room')
  return { ...data, ...checkpoint(data) }
}
export function initial() {
  try {
    const id = localStorage.getItem(current)
    if (id) return load(id)
  } catch {
    /* An unavailable store must not prevent a new session. */
  }
  return world({ title: 'Untitled', mode: '3d', cols: 12, rows: 8, parts: [] })
}
export function save(item: World, recent = true) {
  // Opening or closing an unchanged world should not invalidate another tab.
  const existing = localStorage.getItem(prefix + item.id)
  const prior: World | null = existing ? JSON.parse(existing) : null
  const saved = prior && sameContent(prior, item) ? prior.saved : Math.max(item.saved + 1, Date.now())
  localStorage.setItem(prefix + item.id, JSON.stringify({ ...item, ...checkpoint(item), saved }))
  if (recent) localStorage.setItem(current, item.id)
  return saved
}
function sameContent(a: World, b: World) {
  const { board, lights } = checkpoint(b)
  return (
    a.tick === b.tick &&
    a.running === b.running &&
    !!a.frozen === !!b.frozen &&
    a.mode === b.mode &&
    a.room === b.room &&
    JSON.stringify(a.board) === JSON.stringify(board) &&
    JSON.stringify(a.runtime) === JSON.stringify(b.runtime) &&
    JSON.stringify(a.lights) === JSON.stringify(lights) &&
    JSON.stringify(a.charges) === JSON.stringify(b.charges)
  )
}
export function newerCopy(item: World) {
  const raw = localStorage.getItem(prefix + item.id)
  if (!raw) return false
  const other: World = JSON.parse(raw)
  return other.saved > item.saved && !sameContent(other, item)
}
export function forget(id: string) {
  localStorage.removeItem(prefix + id)
  if (localStorage.getItem(current) === id) localStorage.removeItem(current)
}
export function feedbackOf(frame: Frame) {
  const charges: Charges = {}
  let lights: LightLevels | undefined
  for (const [id, reading] of Object.entries(frame.readings)) {
    if (reading.charge != null) charges[id] = reading.charge
    if (reading.light != null) (lights ??= {})[id] = reading.light
  }
  return { charges, lights }
}
const legal = (n: number) => Number.isFinite(n) && Math.abs(n) <= 1e6
export function validate(b: Board) {
  if (
    !b ||
    !['2d', '3d'].includes(b.mode) ||
    typeof b.title !== 'string' ||
    !b.title.trim() ||
    b.title.length > 256 ||
    !validSize(b.cols, b.rows) ||
    !Array.isArray(b.parts) ||
    b.parts.length > 20000 ||
    (b.ambient !== undefined && (!legal(b.ambient) || b.ambient < 0 || b.ambient > 1)) ||
    (b.gravity !== undefined && (!legal(b.gravity) || b.gravity < 0 || b.gravity > 4)) ||
    (b.temperature !== undefined && (!legal(b.temperature) || b.temperature < -40 || b.temperature > 125)) ||
    (b.sun !== undefined &&
      (!Array.isArray(b.sun) || b.sun.length !== 3 || !b.sun.every(legal) || b.sun[1] <= 0))
  )
    throw Error('Invalid world dimensions, name or lighting')
  if (b.finish !== undefined && (b.mode !== '3d' || !isBoardFinish(b.finish)))
    throw Error('Invalid physical board finish')
  const ids = new Set<string>()
  for (const p of b.parts) {
    const spec = catalog.find((c) => c.model === p.model)
    if (
      (!spec && !(b.mode === '2d' && p.model === 'junction')) ||
      ![p.x, p.y, p.z].every(legal) ||
      !Number.isInteger(p.turn) ||
      p.turn < 0 ||
      p.turn > 3 ||
      typeof p.id !== 'string' ||
      !/^[\w-]{1,64}$/.test(p.id) ||
      p.id in Object.prototype ||
      ids.has(p.id) ||
      (p.control !== undefined && (!legal(p.control) || p.control < 0 || p.control > 1)) ||
      (p.focalLength !== undefined &&
        (!isLens(p.model) || !legal(p.focalLength) || p.focalLength < 12 || p.focalLength > 120)) ||
      (p.splitRatio !== undefined &&
        (!isSplitter(p.model) || !legal(p.splitRatio) || p.splitRatio < 0 || p.splitRatio > 1)) ||
      (p.ejected !== undefined &&
        (typeof p.ejected !== 'boolean' || !isHolder(p.model) || b.mode !== '3d')) ||
      (p.angle !== undefined && (!legal(p.angle) || b.mode !== '2d')) ||
      (p.oriented !== undefined && (typeof p.oriented !== 'boolean' || b.mode !== '2d')) ||
      (p.pivot !== undefined &&
        (b.mode !== '2d' || !Array.isArray(p.pivot) || p.pivot.length !== 2 || !p.pivot.every(legal))) ||
      Number(!!p.pivot) + Number(!!p.oriented) + Number(!!p.locked) > 1 ||
      (p.rigid !== undefined && typeof p.rigid !== 'boolean') ||
      (p.locked !== undefined && typeof p.locked !== 'boolean')
    )
      throw Error('Invalid component in world')
    ids.add(p.id)
    if (b.mode === '2d') {
      if (spec?.web) throw Error('This component needs a 3D board')
      const n =
        p.model === 'junction'
          ? 2
          : p.model === 'ic'
            ? 12
            : p.model === 'tee_blue' || spec?.kind === 'TRANSISTOR'
              ? 6
              : 4
      if (!Array.isArray(p.pins) || p.pins.length !== n || !p.pins.every(legal))
        throw Error('Invalid schematic pins')
    } else if (p.pins !== undefined) throw Error('Use the registered terminals for snap parts')
    if (
      p.params !== undefined &&
      (!Array.isArray(p.params) ||
        p.params.length > (spec?.params.length ?? 0) ||
        !p.params.every(
          (v, i) =>
            Number.isFinite(v) &&
            Math.abs(v) <= 1e12 &&
            (i === 0 && spec?.kind === 'BATTERY'
              ? legal(v)
              : spec?.kind === 'SOLAR'
                ? v >= 0 && v <= 1
                : i === 1 && ['BATTERY', 'CAPACITOR'].includes(spec?.kind ?? '')
                  ? v >= 0
                  : v >= 1e-12),
        ))
    )
      throw Error('Invalid electrical value')
  }
  validateDynamics(b)
}

export function exported(w: World) {
  const { charges, tick, running } = w
  // Invites and room access keys never travel with a downloaded circuit.
  return JSON.stringify(
    { format: 'circuitslib-1', ...checkpoint(w), charges, tick, running, frozen: w.frozen },
    null,
    2,
  )
}
export function imported(raw: unknown): World {
  const input = raw as World & { format: string }
  if (input?.format !== 'circuitslib-1') throw Error('Unrecognized circuit format')
  validateSnapshot(input)
  if (input.board.mode === '3d' && invalidPlacementIndex(input.board, 'restore') >= 0)
    throw Error('Unsupported or overlapping parts')
  const charges: Charges = Object.create(null)
  for (const p of input.board.parts)
    if (
      ['trim', 'crystal'].includes(p.model) ||
      catalog.find((c) => c.model === p.model)?.kind === 'CAPACITOR'
    ) {
      const q = input.charges?.[p.id] ?? 0
      if (!Number.isFinite(q) || Math.abs(q) > 1e12) throw Error('Invalid stored charge')
      charges[p.id] = q
    }
  const { board, lights, runtime } = checkpoint(input)
  return {
    ...world(board),
    runtime,
    lights,
    charges,
    tick: Number.isSafeInteger(input.tick) && input.tick >= 0 ? input.tick : 0,
    running: !!input.running,
    frozen: (!input.running && input.frozen === true) || undefined,
  }
}

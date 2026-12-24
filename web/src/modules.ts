import { anchorPoints, invalidPlacementIndex, released } from './board'
import { panelBounds } from './panels'
import { interfaces } from './interfaces'
import { contactKeys } from './contactPlane'
import { physical, schematic } from './kit'
import type { Board, Part } from './types'
import { studPins, relink } from './cables'
import { uid, validate } from './worlds'

export type SavedItem = {
  id: string
  name: string
  mode: Board['mode']
} & ({ kind: 'collection'; models: string[]; layout?: string[] } | { kind: 'module'; parts: Part[] })

export function collectionModels(mode: Board['mode'], models: string[]) {
  const allowed = new Set(mode === '2d' ? ['junction', ...schematic] : physical)
  return [...new Set(models.filter((model) => allowed.has(model)))]
}

// Keep shelves local to the browser, independent from a world's export, room and undo history.
// Separate records let two tabs save different items without overwriting each other's changes.
const prefix = 'circuitslib:shelf:1:'
export function shelf(mode: Board['mode']): SavedItem[] {
  return Object.keys(localStorage)
    .filter((key) => key.startsWith(prefix))
    .flatMap<SavedItem>((key) => {
      try {
        const item: SavedItem = JSON.parse(localStorage.getItem(key)!)
        if (
          item.mode !== mode ||
          typeof item.id !== 'string' ||
          key !== prefix + item.id ||
          typeof item.name !== 'string' ||
          !item.name.trim() ||
          item.name.length > 64
        )
          return []
        if (item.kind === 'collection') {
          item.models = collectionModels(mode, item.models)
          if (
            item.layout &&
            (!Array.isArray(item.layout) ||
              ![10, 11].includes(item.layout.length) ||
              item.layout[0] !== '' ||
              item.layout.some((m) => m !== '' && !item.models.includes(m)) ||
              !item.models.every((m) => item.layout!.includes(m)))
          )
            delete item.layout
          if (item.models.length) return [item]
        } else if (item.kind === 'module' && Array.isArray(item.parts) && item.parts.length) {
          // Validate the stored component records before rendering previews.
          validate({ mode, title: item.name, cols: 1, rows: 1, parts: item.parts })
          return [item]
        }
      } catch {
        // Ignore a damaged entry without discarding any saved data.
      }
      return []
    })
    .sort((a, b) => a.name.localeCompare(b.name))
}
export function storeItem(item: SavedItem) {
  localStorage.setItem(prefix + item.id, JSON.stringify(item))
}
export function removeItem(id: string) {
  localStorage.removeItem(prefix + id)
}

// The graph is mechanical contact, independent of a switch's state or the
// solver's readings. Include intermediate studs on long snap wires.
function pins(board: Board, p: Part) {
  const keys: string[] = ['part:' + p.id]
  if (p.mount) keys.push('part:' + p.mount.host)
  if (p.fibre) keys.push('part:' + p.fibre.target)
  const seat = interfaces(board.parts).seats.get(p.id)
  if (seat) keys.push('shaft:' + seat)
  for (const end of p.lead?.ends ?? []) if (end.target) keys.push('part:' + end.target)
  keys.push(...contactKeys(board, p))
  return keys
}
export function neighbors(board: Board, selected: Part) {
  const keys = new Set(pins(board, selected))
  return board.parts.filter(
    (p) =>
      p.id !== selected.id &&
      (p.mount?.host === selected.id ||
        selected.mount?.host === p.id ||
        p.fibre?.target === selected.id ||
        selected.fibre?.target === p.id ||
        selected.lead?.ends.some((e) => e.target === p.id) ||
        p.lead?.ends.some((e) => e.target === selected.id) ||
        pins(board, p).some((k) => !k.startsWith('part:') && keys.has(k))),
  )
}

export function connected(board: Board, ids: Set<string>) {
  const byPin = new Map<string, Part[]>()
  const queue = board.parts.filter((p) => ids.has(p.id))
  const result = new Set(queue.map((p) => p.id))
  for (const p of board.parts) {
    for (const key of pins(board, p)) {
      if (!byPin.has(key)) byPin.set(key, [])
      byPin.get(key)!.push(p)
    }
  }
  for (const p of queue) {
    for (const key of pins(board, p)) {
      for (const next of byPin.get(key) ?? []) {
        if (!result.has(next.id)) {
          result.add(next.id)
          queue.push(next)
        }
      }
      byPin.delete(key)
    }
  }
  return result
}

function checkModule(board: Board) {
  if (!board.parts.length) throw Error('Select at least one part')
  validate(board)
  if (board.mode === '3d') {
    // A saved assembly supplies its own stud surfaces. Derive a temporary
    // root only for free-standing components selected without their board.
    const detached = board.parts.filter((p) => !p.panel && !p.boardId && !p.mount && !p.free)
    const { right, bottom } = extent(detached, 12)
    const source: Board = {
      ...board,
      cols: detached.length ? right + 1 : 1,
      rows: detached.length ? bottom + 1 : 1,
      noBase: detached.length ? undefined : true,
    }
    validate(source)
    if (invalidPlacementIndex(source) >= 0) throw Error('Check module clearance and cable length')
  }
}

export function moduleParts(board: Board, ids: Set<string>) {
  const selection = released({ ...board, parts: board.parts.filter((p) => ids.has(p.id)) })
  if (selection.parts.length !== ids.size) throw Error('The selection changed. Select the parts again.')
  const retained = new Map(selection.parts.map((p) => [p.id, p.id]))
  let detachedFromPlate = false
  selection.parts = selection.parts.map((p) => {
    if (p.studs) {
      // A removed primary board restores the module's temporary base.
      // Leave missing secondary sockets open instead of welding them to it.
      const studs = p.studs.flatMap((s) => {
        if (!s.boardId || ids.has(s.boardId)) return [s]
        if (s.boardId !== p.boardId) return []
        return [{ pin: s.pin, x: s.x, y: s.y, z: s.z }]
      })
      p = { ...p, studs: studs.length || !p.studs.length ? studs : undefined }
    }
    if (p.boardId && !ids.has(p.boardId)) {
      detachedFromPlate = true
      const { boardId, under, ...detached } = p
      p = detached
    }
    return p.lead ? { ...p, lead: relink(p, board.parts, retained) } : p
  })
  if (selection.mode === '3d' && selection.parts.length) {
    // The hand uses the first part as its rotation and placement anchor.
    selection.parts.sort((a, b) => Number(!!b.panel) - Number(!!a.panel))
    const { left, top } = extent(selection.parts, 12)
    if (detachedFromPlate || left < 0 || top < 0)
      selection.parts = translate(selection.parts, -left * 12, -top * 12)
  }
  checkModule(selection)
  return structuredClone(selection.parts)
}

function extent(parts: Part[], pitch: number) {
  let left = Infinity,
    right = -Infinity,
    top = Infinity,
    bottom = -Infinity
  for (const p of parts) {
    const coords = anchorPoints(p).concat(studPins(p))
    if (p.panel) {
      const [x, , z, right, , back] = panelBounds(p)
      coords.push(x + 6, z + 6, right - 6, back - 6)
    }
    for (let i = 0; i < coords.length; i += 2) {
      const x = Math.round(coords[i] / pitch)
      const z = Math.round(coords[i + 1] / pitch)
      left = Math.min(left, x)
      right = Math.max(right, x)
      top = Math.min(top, z)
      bottom = Math.max(bottom, z)
    }
  }
  return { left, top, right, bottom }
}

function translate(parts: Part[], x: number, z: number): Part[] {
  return parts.map((p) => {
    const moved = { ...p, x: p.x + x, z: p.z + z }
    if (p.studs) moved.studs = p.studs.map((s) => ({ ...s, x: s.x + x, z: s.z + z }))
    if (p.lead?.ends.some((e) => e.face))
      moved.lead = {
        ...p.lead,
        ends: p.lead.ends.map((e) =>
          e.face ? { ...e, face: { ...e.face, x: e.face.x + x, z: e.face.z + z } } : e,
        ),
      }
    if (p.pins) moved.pins = p.pins.map((n, i) => n + (i % 2 ? z : x))
    if (p.pivot) moved.pivot = [p.pivot[0] + x, p.pivot[1] + z]
    return moved
  })
}

export function insertModule(board: Board, item: Extract<SavedItem, { kind: 'module' }>): Board {
  if (board.mode !== item.mode) throw Error('Choose a module for this board type')
  if (board.parts.length + item.parts.length > 20000) throw Error('Too many parts for this board')
  // Validate against the original lattice before using any stored coordinates.
  checkModule({ mode: item.mode, title: item.name, cols: 1, rows: 1, parts: item.parts })
  const parts = structuredClone(released({ ...board, parts: item.parts }).parts)
  const ids = new Map(parts.map((p) => [p.id, uid()]))
  const groups = new Map(parts.filter((p) => p.group).map((p) => [p.group, uid()]))
  for (const p of parts) {
    if (p.group) p.group = groups.get(p.group)
    if (p.lead) p.lead = relink(p, parts, ids)
    p.id = ids.get(p.id)!
    if (p.boardId) p.boardId = ids.get(p.boardId)
    for (const s of p.studs ?? []) {
      if (s.boardId) s.boardId = ids.get(s.boardId)
      if (s.support) s.support = ids.get(s.support)
    }
    if (p.driver) p.driver = ids.get(p.driver)
    if (p.mount) p.mount.host = ids.get(p.mount.host)!
    if (p.fibre) p.fibre.target = ids.get(p.fibre.target)!
  }
  function at(x: number, z: number) {
    const next = { ...board, parts: [...board.parts, ...translate(parts, x, z)] }
    validate(next)
    return next
  }
  if (board.mode === '2d') {
    // Move by whole solver cells, clear of all existing pins and wire segments.
    const box = extent(parts, 2)
    const old = extent(board.parts, 2)
    const left = board.parts.length ? old.right + 10 : -Math.round((box.right - box.left) / 2)
    const top = board.parts.length ? old.top : -Math.round((box.bottom - box.top) / 2)
    return at(2 * (left - box.left), 2 * (top - box.top))
  }
  const box = extent(parts, 12)
  if (parts.some((p) => p.panel)) {
    // Panel assemblies occupy ground space next to the current workspace.
    const right = Math.max(board.noBase ? -1 : board.cols - 1, extent(board.parts, 12).right)
    const next = at((right + 1 - box.left) * 12, -box.top * 12)
    if (invalidPlacementIndex(next) < 0) return next
    throw Error('No clear space for this module. Free up space or use a larger board.')
  }
  const width = box.right - box.left + 1
  const height = box.bottom - box.top + 1
  // Search only empty rectangles of sockets. A summed-area table makes
  // rejecting occupied candidates constant time even on large boards.
  const stride = board.cols + 1
  const sums = new Int32Array(stride * (board.rows + 1))
  for (const p of board.parts) {
    if (p.boardId || p.panel) continue
    const { left, top, right, bottom } = extent([p], 12)
    for (let z = Math.max(0, top); z <= Math.min(board.rows - 1, bottom); z++)
      for (let x = Math.max(0, left); x <= Math.min(board.cols - 1, right); x++)
        sums[(z + 1) * stride + x + 1] = 1
  }
  for (let z = 1; z <= board.rows; z++)
    for (let x = 1; x <= board.cols; x++) {
      const i = z * stride + x
      sums[i] += sums[i - 1] + sums[i - stride] - sums[i - 1 - stride]
    }
  for (let z = 0; z <= board.rows - height; z++)
    for (let x = 0; x <= board.cols - width; x++) {
      const start = z * stride + x
      const end = start + height * stride
      if (sums[end + width] - sums[end] !== sums[start + width] - sums[start]) continue
      const next = at((x - box.left) * 12, (z - box.top) * 12)
      // Also check clearance outside the socket footprint, including blade sweeps.
      if (invalidPlacementIndex(next) < 0) return next
    }
  throw Error('No clear space for this module. Free up space or use a larger board.')
}

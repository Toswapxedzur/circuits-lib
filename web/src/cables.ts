import { Matrix4, Vector3 as V, Quaternion } from 'three'
import type { Board, Part, Device } from './types'
import { faceMatrix } from './panelPose'
import { hasPost, panelRects } from './panels'
import { groundY } from './scenery'
import { Rope, interval, type RopeSupport, type RopeSolid } from './rope'
import { planeOf, pinKey, topPinKey } from './contactPlane'
import { poseOf } from './worldModel'
import { isPivotBody } from './studTypes'
import { contacts } from './board'
import metadata from './geometry/metadata.json'

type Point = [number, number, number]
type Face = { boardId?: string; under?: true; x: number; z: number }
type End = { at: Point; face?: Face; target?: string; pin?: number; stud?: true; turn?: number }
export type Lead = { ends: End[]; bends?: (Point | null)[]; ohms?: number }
type Span = [number, number, number]
type Layout = { ends: Point[]; tails: Point[]; runs: Span[] }
const layouts = new Map<string, Layout>([
  [
    'wire',
    {
      ends: [
        [-11, 2, -9],
        [11, 2, -9],
      ],
      tails: [
        [0, 0, 6],
        [0, 0, 6],
      ],
      runs: [[0, 1, 46]],
    },
  ],
  [
    'jumper',
    {
      ends: [
        [-15, 2, -9],
        [-5, 2, -9],
        [15, 2, -9],
        [5, 2, -9],
      ],
      tails: Array(4).fill([0, 0, 6]),
      runs: [
        [0, 1, 39],
        [2, 3, 39],
      ],
    },
  ],
  [
    'audio',
    {
      ends: [
        [16.5, 2, -11],
        [0, 2, 0],
        [-11, 3, 12],
        [11, 3, 12],
      ],
      tails: [
        [-12.5, 0, 5],
        [0, 0, 0],
        [0, -1, -5],
        [0, -1, -5],
      ],
      runs: [
        [0, 1, 10],
        [1, 2, 16],
        [1, 3, 16],
      ],
    },
  ],
])
// A mechanical fixing can carry a load but has no electrical lead socket.
const mechanical = new Set(
  metadata.filter((m) => m.model.startsWith('motion_') && m.electrical === 'NONE').map((m) => m.model),
)
const boxes = new Map(metadata.map((m) => [m.model, m.collision]))
export const flexible = (p: Part) => layouts.has(p.model) && !p.loose
export const cableRuns = (p: Part) => layouts.get(p.model)!.runs
export const lengths = (p: Part) => cableRuns(p).map((r) => r[2])
export function leadOf(p: Part): Lead {
  return p.lead ?? { ends: layouts.get(p.model)!.ends.map((at) => ({ at })) }
}
function matrix(p: Part) {
  return new Matrix4().makeRotationY((p.turn * Math.PI) / 2 + (p.yaw ?? 0)).setPosition(p.x, p.y, p.z)
}
export function local(p: Part, v: V): Point {
  return v.clone().applyMatrix4(matrix(p).invert()).toArray()
}
export const audioHost = (p: Part) => ['speaker', 'amp', 'music', 'radio', 'recording'].includes(p.model)
const postHeight = (part: Part) => part.y + boxes.get(part.model)![4]
function socket(host: Part, pin: number) {
  if (host.loose || mechanical.has(host.model) || !boxes.has(host.model)) return
  if (pin === -1)
    return audioHost(host) ? new V(host.x, host.y + boxes.get(host.model)![4], host.z) : undefined
  const pins = contacts(host, true)
  if (Number.isInteger(pin) && pin >= 0 && 2 * pin < pins.length)
    return new V(pins[pin * 2], postHeight(host) + 1, pins[pin * 2 + 1])
}
// A board connection travels in the part's local frame, including copies and
// quarter turns. Legacy free ends remain free even when parked above a post.
function studPoint(p: Part, e: End) {
  const q = new V(...e.at).applyMatrix4(matrix(p))
  return new V(Math.round(q.x), q.y, Math.round(q.z))
}
export function studPins(p: Part) {
  const pins: number[] = []
  for (const e of p.lead?.ends ?? [])
    if (e.stud && !e.face) {
      const v = studPoint(p, e)
      pins.push(v.x, v.z)
    }
  return pins
}
export function isStud(b: Board, face: Face) {
  const { boardId, x, z, under } = face
  if (![x, z].every((v) => Number.isFinite(v) && v % 12 === 0)) return false
  if (boardId !== undefined) {
    const plate = index(b.parts).parts.get(boardId)
    return !!plate?.panel && (!under || plate.panel.faces === 2) && hasPost(plate, x, z, under)
  }
  return !under && !b.noBase && x >= 0 && z >= 0 && x < 12 * b.cols && z < 12 * b.rows
}
export function fitsStuds(b: Board, p: Part) {
  for (const e of p.lead?.ends ?? []) {
    if (!e.stud) continue
    const { x, z } = e.face ?? studPoint(p, e)
    if (!isStud(b, e.face ?? { boardId: p.boardId, under: p.under, x, z })) return false
  }
  return true
}

function faceFrame(board: Board, p: Pick<Part, 'boardId' | 'under'>) {
  const host = p.boardId && index(board.parts).parts.get(p.boardId)
  return host && host.panel ? faceMatrix(board, host, p.under) : new Matrix4()
}
function targetFrame(board: Board, host: Part) {
  if (host.studs || host.mount) return poseOf(board, host).multiply(matrix(host).invert())
  return faceFrame(board, host)
}
export function crossLead(board: Board, p: Part) {
  return (
    p.lead?.ends.some((e) => {
      if (e.face) return true
      const host = e.target && index(board.parts).parts.get(e.target)
      return (
        !!host && (!!host.studs || !!host.mount || host.model === 'motion_28' || planeOf(host) !== planeOf(p))
      )
    }) ?? false
  )
}
export function foreignStud(board: Board, p: Part, face: Face): End {
  const primary = faceFrame(board, p)
  const at = new V(face.x, 2, face.z).applyMatrix4(faceFrame(board, face)).applyMatrix4(primary.invert())
  return { at: local(p, at), stud: true, face }
}
export function onStud(p: Part, x: number, z: number): End {
  const at = local(p, new V(Math.round(x / 12) * 12, 2, Math.round(z / 12) * 12))
  return { at: at.map(Math.round) as Point, stud: true }
}
export function connector(p: Part, i: number) {
  return flexible(p) && (p.model !== 'audio' || i >= 2)
}
// Use the exact footprint under the new clips. Never search for a nearby
// pin or rotate the part to make a circuit.
export function placedCable(board: Board, p: Part): Part {
  const coordinates: Record<string, Point[]> = {
    wire: [
      [-12, 2, 0],
      [12, 2, 0],
    ],
    jumper: [
      [-12, 2, 0],
      [0, 2, 0],
      [24, 2, 0],
      [12, 2, 0],
    ],
    audio: [
      [0, 0, 0],
      [0, 0, 0],
      [-12, 2, 12],
      [12, 2, 12],
    ],
  }
  const points = coordinates[p.model]
  const base = new V(...points[p.model === 'audio' ? 2 : 0]).applyMatrix4(matrix(p))
  const part = { ...p, x: Math.round(2 * p.x - base.x), z: Math.round(2 * p.z - base.z) }
  return seatClips(board, {
    ...part,
    lead: { ...p.lead, ends: leadOf(p).ends.map((e, i) => (connector(p, i) ? { ...e, at: points[i] } : e)) },
  })
}
// Only use posts at the exact footprint. A depth selection can explicitly
// reach a lower post or bare stud without retargeting a higher plate.
export function seatClips(board: Board, part: Part, level?: number): Part {
  const layout = index(board.parts)
  const ends = leadOf(part).ends.map((e, i): End => {
    if (!connector(part, i)) return e
    const { at, turn } = e,
      v = studPoint(part, e)
    // No lateral search: a fresh lead may straddle boards only at a
    // stud directly beneath its clip, at the same world seating height.
    let face: Face = { boardId: part.boardId, under: part.under, x: v.x, z: v.z }
    if (
      i !== (part.model === 'audio' ? 2 : 0) &&
      (!part.boardId || layout.parts.get(part.boardId)?.panel) &&
      !isStud(board, face)
    ) {
      const world = v.clone().applyMatrix4(faceFrame(board, part))
      const visit = (boardId?: string, under?: true) => {
        const q = world.clone().applyMatrix4(faceFrame(board, { boardId, under }).invert())
        const x = Math.round(q.x / 12) * 12,
          z = Math.round(q.z / 12) * 12
        if (Math.hypot(q.x - x, q.z - z, q.y - 2) > 1e-5) return false
        if (!isStud(board, { boardId, under, x, z })) return false
        face = { boardId, under, x, z }
        return true
      }
      if (board.noBase || !visit())
        for (const host of board.parts) {
          if (host.panel && (visit(host.id) || (host.panel.faces === 2 && visit(host.id, true)))) break
        }
    }
    const posts = layout.posts.get(planeOf(face) + '|' + face.x + ',' + face.z)
    let post = posts?.find((q) => level === undefined || postHeight(q.part) <= level)
    // A pivot can move a socket away from its authored grid coordinates.
    // Use only exact live matches for automatic seating, just as for a fixed post.
    if (layout.hinged.length) {
      const inverse = faceFrame(board, face).invert()
      let best = post ? postHeight(post.part) : 0
      for (const host of layout.hinged) {
        const relative = inverse.clone().multiply(targetFrame(board, host))
        if (new V(0, 1, 0).transformDirection(relative).y < 1 - 1e-6) continue
        const pins = contacts(host, true)
        for (let pin = 0; pin < pins.length / 2; pin++) {
          const q = new V(pins[pin * 2], postHeight(host) + 1, pins[pin * 2 + 1]).applyMatrix4(relative)
          if (
            Math.hypot(q.x - face.x, q.z - face.z) > 1e-5 ||
            q.y - 1 <= best ||
            (level !== undefined && q.y - 1 > level + 1e-5)
          )
            continue
          best = q.y - 1
          post = { part: host, pin }
        }
      }
    }
    const clip = turn === undefined ? { at } : { at, turn }
    if (post) return { ...clip, target: post.part.id, pin: post.pin }
    return planeOf(face) === planeOf(part) ? { ...clip, stud: true } : { ...clip, stud: true, face }
  })
  return { ...part, lead: { ...part.lead, ends } }
}
function resolve(p: Part, e: End, parts: Part[]) {
  if (e.face) return new V(e.face.x, 2, e.face.z)
  if (e.stud) return studPoint(p, e)
  const host = e.target && index(parts).parts.get(e.target)
  return host ? socket(host, e.pin!) : new V(...e.at).applyMatrix4(matrix(p))
}
export function relink(p: Part, parts: Part[], ids: Map<string, string>, unplug = false): Lead | undefined {
  if (!p.lead) return
  return {
    ...p.lead,
    ends: p.lead.ends.map((e) => {
      if (e.face) {
        const boardId = e.face.boardId && ids.get(e.face.boardId)
        if (!unplug && (!e.face.boardId || boardId)) return { ...e, face: { ...e.face, boardId } }
        return { at: e.at, turn: e.turn }
      }
      if (!e.target) return unplug ? { at: e.at, turn: e.turn } : e
      const target = ids.get(e.target)
      if (target) return { ...e, target }
      const host = index(parts).parts.get(e.target)
      if (host && planeOf(host) !== planeOf(p)) return { at: e.at, turn: e.turn }
      const at = resolve(p, e, parts)
      return { at: at ? local(p, at) : e.at, turn: e.turn }
    }),
  }
}
// End turns are local to the lead. Rotating a connector pivots about its
// socket and moves the tail used by the same solver as rendering and optics.
// Pins are stored in each attachment's face. Raw coordinates stay stable
// for net compilation while clips follow the live pose of their own host.
function endPose(board: Board, p: Part, e: End) {
  const m = new Matrix4().makeRotationY(endAngle(p, e)).setPosition(resolve(p, e, board.parts)!)
  const host = e.target && index(board.parts).parts.get(e.target)
  if (!e.face && (!host || (!host.studs && !host.mount && planeOf(host) === planeOf(p)))) return m
  const destination = host ? targetFrame(board, host) : faceFrame(board, e.face!)
  return m.premultiply(destination).premultiply(faceFrame(board, p).invert())
}
export function endPoint(p: Part, i: number, parts: Part[], board?: Board) {
  const e = leadOf(p).ends[i]
  if (!board && !e.face && !e.target) return resolve(p, e, parts)!
  const current = board ?? { mode: '3d', title: '', cols: 1, rows: 1, parts }
  return new V().setFromMatrixPosition(endPose(current, p, e))
}
export function worldSocket(board: Board, p: Part, i: number) {
  return socket(p, i)?.applyMatrix4(targetFrame(board, p))
}

export function rotateEnd(p: Part, i: number, steps = 1) {
  const lead = leadOf(p)
  const ends = lead.ends.map((e, j) => (j === i ? { ...e, turn: ((e.turn ?? 0) + steps + 4) % 4 } : e))
  return { ...p, lead: { ...lead, ends } }
}
function endAngle(p: Part, e: End) {
  return (((p.turn + (e.turn ?? 0)) % 4) * Math.PI) / 2
}
function nodes(p: Part, board: Board) {
  const { tails } = layouts.get(p.model)!
  return leadOf(p).ends.map((e, i) => new V(...tails[i]).applyMatrix4(endPose(board, p, e)))
}
export function worldNodes(board: Board, p: Part) {
  const frame = faceFrame(board, p)
  return nodes(p, board).map((n) => n.applyMatrix4(frame))
}
export function worldBend(board: Board, p: Part, i: number) {
  const bend = p.lead?.bends?.[i]
  return bend ? new V(...bend).applyMatrix4(matrix(p)).applyMatrix4(faceFrame(board, p)) : undefined
}
function point(v: Point) {
  return Array.isArray(v) && v.length === 3 && v.every((x) => Number.isFinite(x) && Math.abs(x) <= 100000)
}
export function validLeads(b: Board, candidates = b.parts) {
  return candidates.findIndex((p) => {
    const l = p.lead
    if (l === undefined) return false
    const def = layouts.get(p.model)
    if (
      !l ||
      !def ||
      b.mode !== '3d' ||
      p.loose ||
      !Array.isArray(l.ends) ||
      l.ends.length !== def.ends.length ||
      Object.keys(l).some((k) => !['ends', 'bends', 'ohms'].includes(k))
    )
      return true
    if (
      l.ohms !== undefined &&
      (p.model !== 'wire' || !Number.isFinite(l.ohms) || l.ohms < 0 || l.ohms > 100)
    )
      return true
    if (
      l.bends !== undefined &&
      (!Array.isArray(l.bends) ||
        l.bends.length !== def.runs.length ||
        l.bends.some((v) => v !== null && !point(v)))
    )
      return true
    for (const [i, e] of l.ends.entries()) {
      if (
        !e ||
        Object.keys(e).some((k) => !['at', 'pin', 'target', 'stud', 'turn', 'face'].includes(k)) ||
        !point(e.at)
      )
        return true
      if (
        e.turn !== undefined &&
        (!Number.isInteger(e.turn) || e.turn < 0 || e.turn > 3 || (p.model === 'audio' && i === 1))
      )
        return true
      if (
        e.face !== undefined &&
        (!e.face ||
          typeof e.face !== 'object' ||
          e.stud !== true ||
          Object.keys(e.face).some((k) => !['x', 'z', 'boardId', 'under'].includes(k)) ||
          (e.face.under !== undefined && e.face.under !== true) ||
          (e.face.boardId === p.boardId && e.face.under !== p.under && !l.bends?.some(Boolean)) ||
          !isStud(b, e.face))
      )
        return true
      if (e.stud !== undefined) {
        if (e.stud !== true || !connector(p, i) || e.target !== undefined || e.pin !== undefined) return true
        if (e.face) continue
        const q = new V(...e.at).applyMatrix4(matrix(p))
        if (Math.abs(q.y - 2) > 1e-6 || [q.x, q.z].some((v) => Math.abs(v - Math.round(v / 12) * 12) > 1e-6))
          return true
      }
      if (e.target !== undefined) {
        const host = b.parts.find((q) => q.id === e.target)
        if (
          !host ||
          host === p ||
          // Do not route a direct lead through the solid opposite side.
          (host.boardId === p.boardId && host.under !== p.under && !l.bends?.some(Boolean)) ||
          !socket(host, e.pin!) ||
          (p.model === 'audio' && (i === 1 || (i === 0) !== (e.pin === -1))) ||
          (p.model !== 'audio' && e.pin === -1)
        )
          return true
      } else if (e.pin !== undefined) return true
    }
    if (p.boardId !== undefined && !index(b.parts).parts.get(p.boardId)?.panel) return true
    const tooLong = (frame: Board) => {
      const ends = nodes(p, frame)
      return def.runs.some(([a, c, len], i) => {
        const bend = l.bends?.[i]
        if (!bend) return ends[a].distanceTo(ends[c]) > len + 1e-6
        const via = new V(...bend).applyMatrix4(matrix(p))
        return ends[a].distanceTo(via) + ends[c].distanceTo(via) > len + 1e-6
      })
    }
    // Reset and restore reconstruct the authored pose before loading a live
    // simulation. Reject clips that would start out beyond their reach.
    return tooLong(b) || (!!b.runtime && crossLead(b, p) && tooLong({ ...b, runtime: undefined }))
  })
}
export function cableDevices(board: Board, p: Part): Device[] {
  const lead = leadOf(p),
    audio = p.model === 'audio'
  const pairs = audio
    ? [
        [0, 2],
        [0, 3],
      ]
    : p.model === 'wire'
      ? [[0, 1]]
      : [
          [0, 1],
          [2, 3],
        ]
  return pairs.map(([a, b], i) => {
    const id = p.id + (i ? '~b' : '')
    const first = lead.ends[a],
      last = lead.ends[b]
    const plug = audio && board.parts.find((q) => q.id === first.target)
    const start = plug
      ? socket(plug, i ? contacts(plug, true).length / 2 - 1 : 0)
      : resolve(p, first, board.parts)
    const end = resolve(p, last, board.parts)
    if ((!first.target && !first.stud) || (!last.target && !last.stud) || !start || !end)
      return { id, kind: 'NONE', params: [], xz: [] }
    const key = (e: End, at: V) => {
      const target = e.target && index(board.parts).parts.get(e.target)
      if (target)
        return topPinKey(
          target,
          e.pin === -1 ? (i ? contacts(target, true).length / 2 - 1 : 0) : e.pin!,
          board,
        )
      return pinKey([at.x, at.z], 0, planeOf(e.face ?? p))
    }
    const nodes = crossLead(board, p) ? [key(first, start), key(last, end)] : undefined
    if (nodes ? nodes[0] === nodes[1] : start.x === end.x && start.z === end.z)
      return { id, kind: 'NONE', params: [], xz: [] }
    return {
      id,
      ...(nodes && { nodes }),
      xz: [start.x, start.z, end.x, end.z],
      kind: lead.ohms ? 'RESISTOR' : 'CONDUCTOR',
      params: lead.ohms ? [lead.ohms] : [],
    }
  })
}

type Piece = { name: string; pose: Matrix4; channel: string }
type Geometry = { noBase?: true; cols: number; rows: number; clock: number; gravity: number; pieces: Piece[] }

// The editor replaces parts arrays on edits. Reuse one broad phase per
// array for every cord, including during a drag against a stationary board.
const cell = (v: number) => Math.floor(v / 48)
class LayoutIndex {
  readonly panels: Part[] = []
  readonly hinged: Part[] = []
  readonly movingBounds = new WeakSet<number[]>()
  readonly posts = new Map<string, { part: Part; pin: number }[]>()
  readonly parts = new Map<string, Part>()
  readonly buckets = new Map<string, number[][]>()
  readonly active = new WeakMap<Part, Map<string, Rope>>()
  readonly poses = new WeakMap<Part, Geometry>()
  readonly previews = new WeakMap<Part, Geometry>()
  constructor(parts: Part[]) {
    for (const p of parts) {
      if (this.parts.has(p.id)) continue
      this.parts.set(p.id, p)
      if (p.panel) this.panels.push(p)
      const box = boxes.get(p.model)
      if (
        !box ||
        p.loose ||
        flexible(p) ||
        !Number.isSafeInteger(Math.floor(p.x)) ||
        !Number.isSafeInteger(Math.floor(p.z))
      )
        continue
      const pins = mechanical.has(p.model) ? [] : contacts(p, true)
      if (pins.length && (p.studs || p.mount)) this.hinged.push(p)
      else
        for (let i = 0; i < pins.length; i += 2) {
          const key = planeOf(p) + '|' + pins[i] + ',' + pins[i + 1]
          const posts = this.posts.get(key) ?? []
          posts.push({ part: p, pin: i / 2 })
          this.posts.set(key, posts)
        }
      const m = matrix(p)
      const u = new V(Infinity, Infinity, Infinity),
        v = new V(-Infinity, -Infinity, -Infinity)
      for (const x of [box[0], box[3]])
        for (const z of [box[2], box[5]]) {
          const corner = new V(x, box[1], z).applyMatrix4(m)
          u.min(corner)
          v.max(corner.setY(p.y + box[4]))
        }
      const bounds = [...u.addScalar(-0.5).toArray(), ...v.addScalar(0.5).toArray()]
      if (isPivotBody(p)) this.movingBounds.add(bounds)
      for (let x = cell(bounds[0]); x <= cell(bounds[3]); x++)
        for (let z = cell(bounds[2]); z <= cell(bounds[5]); z++) {
          const key = planeOf(p) + '|' + x + ',' + z
          let bucket = this.buckets.get(key)
          if (!bucket) this.buckets.set(key, (bucket = []))
          bucket.push(bounds)
        }
    }
    for (const posts of this.posts.values())
      if (posts.length > 1) posts.sort((a, b) => postHeight(b.part) - postHeight(a.part))
  }
  nearby(a: V, b: V, len: number, plane: string) {
    // A reachable joint lies inside both endpoint ranges.
    const low = a.clone().max(b).addScalar(-len),
      high = a.clone().min(b).addScalar(len)
    const found = new Set<number[]>()
    if (![low.x, low.z, high.x, high.z].every((n) => Number.isSafeInteger(Math.floor(n)))) return []
    for (let x = cell(low.x); x <= cell(high.x); x++)
      for (let z = cell(low.z); z <= cell(high.z); z++) {
        for (const box of this.buckets.get(plane + '|' + x + ',' + z) ?? []) {
          if (
            box[0] < high.x &&
            box[1] < high.y &&
            box[2] < high.z &&
            box[3] > low.x &&
            box[4] > low.y &&
            box[5] > low.z
          )
            found.add(box)
        }
      }
    return [...found]
  }
}
const indices = new WeakMap<Part[], LayoutIndex>()
function index(parts: Part[]) {
  let result = indices.get(parts)
  if (!result) indices.set(parts, (result = new LayoutIndex(parts)))
  return result
}
// Store only the support cells within reach of this span, including cutouts.
// Their short bit rows are part of the replay key even for a very large panel.
function support(board: Board, p: Part, a: V, len: number): RopeSupport {
  const host = p.boardId && index(board.parts).parts.get(p.boardId)
  if (!host)
    return board.noBase ? { x: 0, z: 0, mask: [], ground: groundY } : { cols: board.cols, rows: board.rows }
  const radius = Math.ceil(len / 12) + 1
  const x = Math.round(a.x / 12) - radius,
    z = Math.round(a.z / 12) - radius
  const mask: string[] = []
  for (let j = 0; j <= radius * 2; j++) {
    let row = ''
    for (let i = 0; i <= radius * 2; i++)
      row += hasPost(host, (x + i) * 12, (z + j) * 12, p.under) ? '1' : '0'
    mask.push(row)
  }
  return { x, z, mask, ground: p.under ? -Infinity : groundY - host.y }
}

// A span on two different faces lives in world space. Each plate keeps
// its own cutouts and its own upright or inverted collision frame.
function supports(board: Board, a: V, b: V, len: number): RopeSupport {
  const solids: RopeSolid[] = []
  const layout = index(board.parts)
  function add(frame: Matrix4, nearby: (x: V, y: V) => number[][]) {
    const inverse = frame.clone().invert()
    const boxes = nearby(a.clone().applyMatrix4(inverse), b.clone().applyMatrix4(inverse))
    if (boxes.length) solids.push({ frame, inverse, boxes })
  }
  // Replace authored boxes for articulated parts with their current
  // oriented collision boxes. Keep the ordinary fixed-face broad phase.
  const fixed = (x: V, y: V, plane: string) =>
    layout.nearby(x, y, len, plane).filter((box) => !layout.movingBounds.has(box))
  if (!board.noBase) add(new Matrix4(), (x, y) => fixed(x, y, ''))
  for (const part of layout.hinged) {
    if (!isPivotBody(part)) continue
    add(poseOf(board, part), (u, v) => {
      const bounds = boxes.get(part.model)!.map((x, i) => (i < 3 ? x - 0.5 : x + 0.5))
      for (let i = 0; i < 3; i++) {
        if (
          Math.min(u.getComponent(i), v.getComponent(i)) + len < bounds[i] ||
          Math.max(u.getComponent(i), v.getComponent(i)) - len > bounds[i + 3]
        )
          return []
      }
      return [bounds]
    })
  }
  for (const host of layout.panels) {
    add(poseOf(board, host), (u, v) => {
      if (Math.abs(u.y + 1) > len + 2) return []
      const bounds: number[][] = []
      for (const r of panelRects(host.panel!)) {
        const x = r.x * 12 - 6,
          z = r.z * 12 - 6,
          X = x + r.cols * 12,
          Z = z + r.rows * 12
        if (
          Math.min(u.x, v.x) + len < x ||
          Math.max(u.x, v.x) - len > X ||
          Math.min(u.z, v.z) + len < z ||
          Math.max(u.z, v.z) - len > Z
        )
          continue
        bounds.push([x, -2.65, z, X, 0.65, Z])
      }
      return bounds
    })
    for (const under of host.panel!.faces === 2 ? [false, true] : [false]) {
      const key = planeOf({ boardId: host.id, under: under || undefined })
      add(faceMatrix(board, host, under), (x, y) => fixed(x, y, key))
    }
  }
  return { cols: board.cols, rows: board.rows, noBase: board.noBase, solids }
}
function spans(board: Board, p: Part) {
  const cross = crossLead(board, p)
  const ends = cross ? worldNodes(board, p) : nodes(p, board),
    layout = index(board.parts)
  return layouts.get(p.model)!.runs.map(([ia, ib, len], i) => {
    const a = ends[ia],
      b = ends[ib],
      bend = p.lead?.bends?.[i]
    const via = cross ? worldBend(board, p, i) : bend ? new V(...bend).applyMatrix4(matrix(p)) : undefined
    return {
      a,
      b,
      len,
      via,
      obstacles: cross ? [] : layout.nearby(a, b, len, planeOf(p)),
      slab: cross ? supports(board, a, b, len) : support(board, p, a, len),
    }
  })
}
export function cableLayoutKey(board: Board, p: Part) {
  return JSON.stringify([
    board.cols,
    board.rows,
    board.gravity ?? 1,
    p.model,
    p.turn,
    p.under,
    crossLead(board, p) ? [faceFrame(board, p), leadOf(p).ends.map((e) => endPose(board, p, e))] : undefined,
    spans(board, p),
  ])
}

// Bound the replay cache across undo, network snapshots and unrelated edits.
// The key is independent of part identity and includes every solver input.
const settled = new WeakMap<Part, { key: string; geometry: Geometry }>()
const chains = new Map<string, Rope>()
function solve(
  slab: RopeSupport,
  active: Map<string, Rope>,
  a: V,
  b: V,
  len: number,
  gravity: number,
  metal: boolean,
  dir: V,
  obstacles: number[][],
  clock: number,
  preview: boolean,
) {
  const key = JSON.stringify([slab, a, b, len, gravity, metal, dir, obstacles, preview])
  let chain = active.get(key)
  if (chain) return chain.at(preview ? 1 : Math.max(1, Math.round(clock * 1.5)))
  chain = chains.get(key)
  if (chain) chains.delete(key)
  else chain = new Rope(a, b, len, gravity, metal, dir, obstacles, preview, slab)
  chains.set(key, chain)
  active.set(key, chain)
  if (active.size > 16) active.delete(active.keys().next().value!)
  if (chains.size > 1024) chains.delete(chains.keys().next().value!)
  return chain.at(preview ? 1 : Math.max(1, Math.round(clock * 1.5)))
}
// The baked unit link extends a little beyond each joint to hide bend seams.
export const linkOverlap = 0.12
export function linkPose(x: V, y: V) {
  const delta = y.clone().sub(x)
  const size = delta.length()
  return new Matrix4().compose(
    x.clone().lerp(y, 0.5),
    new Quaternion().setFromUnitVectors(new V(0, 0, 1), delta.normalize()),
    new V(1, 1, size + linkOverlap),
  )
}

export function cablePieces(board: Board, p: Part, preview = false) {
  const layout = index(board.parts),
    table = preview ? layout.previews : layout.poses
  const clock = preview ? 0 : (board.runtime?.cords?.[p.id] ?? 48),
    gravity = board.gravity ?? 1
  const prev = table.get(p)
  const cross = crossLead(board, p)
  if (
    !cross &&
    prev?.clock === clock &&
    prev.noBase === board.noBase &&
    prev.gravity === gravity &&
    prev.cols === board.cols &&
    prev.rows === board.rows
  )
    return prev.pieces
  const key = clock === 48 ? cableLayoutKey(board, p) : undefined
  const asleep = settled.get(p)
  if (key && asleep?.key === key) {
    table.set(p, asleep.geometry)
    return asleep.geometry.pieces
  }
  let active = layout.active.get(p)
  if (!active || (prev && (prev.gravity !== gravity || prev.cols !== board.cols || prev.rows !== board.rows)))
    layout.active.set(p, (active = new Map()))
  const def = layouts.get(p.model)!
  const pieces: Piece[] = leadOf(p).ends.map((e, i) => ({
    name: '$cord_' + p.model + i,
    channel: 'end:' + i,
    pose: endPose(board, p, e).multiply(
      new Matrix4().makeTranslation(...(def.ends[i].map((x) => -x) as Point)),
    ),
  }))
  const dir = new V(0, 0, p.model === 'audio' ? -1 : 1).transformDirection(matrix(p))
  const frame = cross ? faceFrame(board, p) : undefined
  if (frame) dir.transformDirection(frame)
  const inverse = frame?.invert()
  spans(board, p).forEach(({ a, b, len, via, obstacles, slab }, i) => {
    const trace = (x: V, y: V, length: number) =>
      solve(
        slab,
        active,
        x,
        y,
        length,
        !cross && p.under ? -gravity : gravity,
        p.model === 'wire',
        dir,
        obstacles,
        clock,
        preview,
      )
    // Prefer a full interval at a pinned bend, unless it puts the tip out of reach.
    let points: V[]
    if (via) {
      const lower = a.distanceTo(via),
        upper = len - b.distanceTo(via)
      const first = Math.min(
        len,
        Math.max(
          0,
          Math.max(lower, Math.min(upper, Math.round((lower + upper) / (2 * interval)) * interval)),
        ),
      )
      points = [...trace(a, via, first).slice(0, -1), ...trace(via, b, len - first)]
    } else points = trace(a, b, len)
    for (let j = 1; j < points.length; j++) {
      const x = points[j - 1],
        y = points[j]
      if (x.distanceToSquared(y) < 1e-12) continue
      const pose = linkPose(x, y)
      if (inverse) pose.premultiply(inverse)
      pieces.push({ name: '$cord_link_' + p.model + i, pose, channel: 'bend:' + i })
    }
  })
  const geometry = { noBase: board.noBase, cols: board.cols, rows: board.rows, clock, gravity, pieces }
  table.set(p, geometry)
  if (key) settled.set(p, { key, geometry })
  return pieces
}

// Cached rope poses and worker transfers stay in the face's design space.
// Rendering, collision tests and ray casting all need the current world pose.
export function mountedCablePieces(board: Board, p: Part, pieces = cablePieces(board, p)) {
  if (!p.boardId) return pieces
  const host = index(board.parts).parts.get(p.boardId)
  if (!host?.panel) return pieces
  const frame = faceMatrix(board, host, p.under)
  return pieces.map((piece) => ({ ...piece, pose: piece.pose.clone().premultiply(frame) }))
}

// Only transfer changed poses. Neither the wire format for designs nor the
// persisted runtime needs to contain a renderer-specific matrix.
type Update = { id: string; clock: number; pieces: { name: string; channel: string; pose: number[] }[] }
export function cableUpdates(board: Board, previous?: Record<string, number>) {
  const updates: Update[] = []
  const clocks = board.runtime?.cords
  if (!clocks || clocks === previous) return updates
  for (const [id, clock] of Object.entries(clocks)) {
    if (clock === previous?.[id]) continue
    const p = index(board.parts).parts.get(id)!
    updates.push({
      id,
      clock,
      pieces: cablePieces(board, p).map(({ name, channel, pose }) => ({
        name,
        channel,
        pose: pose.toArray(),
      })),
    })
  }
  return updates
}
export function receiveCables(board: Board, updates: Update[]) {
  if (!updates.length) return
  const layout = index(board.parts)
  for (const { id, clock, pieces } of updates) {
    const p = layout.parts.get(id)
    if (p) {
      const geometry = {
        noBase: board.noBase,
        cols: board.cols,
        rows: board.rows,
        clock,
        gravity: board.gravity ?? 1,
        pieces: pieces.map(({ name, channel, pose }) => ({
          name,
          channel,
          pose: new Matrix4().fromArray(pose),
        })),
      }
      layout.poses.set(p, geometry)
      if (clock === 48) settled.set(p, { key: cableLayoutKey(board, p), geometry })
    }
  }
}

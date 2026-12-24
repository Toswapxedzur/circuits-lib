import { isPivotBody, placementEpsilon } from './studTypes'
import { Vector3 } from 'three'
import { contacts, mountHeight } from './board'
import { studPins } from './cables'
import { mountIndex } from './mounts'
import { hasAnchor } from './studFit'
import { faceMatrix } from './panelPose'
import type { Board, Device, Part, StudJoint } from './types'

// Stacked studs share a node within a face. Coincident design coordinates
// on another board or its reverse side have no electrical contact.
type Face = Pick<Part, 'boardId' | 'under'>
export function planeOf(p: Face) {
  return p.boardId ? p.boardId + (p.under ? ':bottom' : ':top') : ''
}
export function pinKey(xz: number[], i: number, plane = '') {
  return (plane ? plane + '|' : '') + Math.round(xz[i] / 2) * 2 + ',' + Math.round(xz[i + 1] / 2) * 2
}
export function deviceKey(d: Device, i: number) {
  return d.nodes?.[i / 2] ?? pinKey(d.xz, i, d.plane)
}

// A long wire has intermediate *top* contacts without sockets underneath.
// Let a stack on either face reach these when centered over an actual post.
// Use the design frames so physical drift cannot switch a live circuit.
function intermediate(board: Board, p: Part, x: number, z: number) {
  const design = { ...board, runtime: undefined }
  const index = mountIndex(board).byId
  const primary = p.boardId && index.get(p.boardId)
  const world = new Vector3(x, p.y, z)
  if (primary) world.applyMatrix4(faceMatrix(design, primary, p.under))
  for (const seat of p.studs!) {
    const host = seat.boardId && index.get(seat.boardId)
    const v = world.clone()
    if (host) v.applyMatrix4(faceMatrix(design, host, seat.under).invert())
    const u = Math.round(v.x / 12) * 12,
      w = Math.round(v.z / 12) * 12
    if (Math.hypot(u - v.x, seat.y - v.y, w - v.z) > 1e-5) continue
    if (hasAnchor(board, seat, u, w)) return pinKey([u, w], 0, planeOf(seat))
  }
}

function at(xz: number[], x: number, z: number) {
  for (let i = 0; i < xz.length; i += 2) if (xz[i] === x && xz[i + 1] === z) return i / 2
  return -1
}

// Joint pin indices count bottom sockets, while instruments and cables
// address the top contacts. Never round an unseated end onto a nearby post.
export function jointNode(s: StudJoint, board?: Board) {
  // A post's mechanical parent is immediate. Its conductor may reach
  // through several layers of sockets before ending at a free post.
  if (board && s.support) {
    const hosts = mountIndex(board).byId
    for (let depth = 0; s.support && depth < hosts.size; depth++) {
      const host = hosts.get(s.support)
      if (!host?.studs) break
      const top = contacts(host, true),
        index = s.post! * 2
      const pin = at(contacts(host, false), top[index], top[index + 1])
      const below = host.studs.find((q) => q.pin === pin)
      if (!below) break
      s = below
    }
  }
  return s.support ? '@' + s.support + ':' + s.post : pinKey([s.x, s.z], 0, planeOf(s))
}
function keysFor(p: Part, board: Board | undefined, top: number[]) {
  // A point motor clips onto the moving turnout. Its two wire nodes are
  // local to the fitting, independent of any post underneath the track.
  if (p.mount && p.model === 'motion_27')
    return Array.from({ length: top.length / 2 }, (_, i) => '@' + p.id + ':' + i)
  // Each raised axle-counter post has a dedicated conducting riser to
  // the offset underside socket with the same ordinal.
  if (p.model === 'motion_28') top = contacts(p, false)
  const bottom = p.studs && contacts(p, false)
  const keys: string[] = []
  for (let i = 0; i < top.length; i += 2) {
    if (!bottom) {
      keys.push(pinKey(top, i, planeOf(p)))
      continue
    }
    const pin = at(bottom, top[i], top[i + 1])
    const joint = p.studs!.find((s) => s.pin === pin)
    const key = joint
      ? jointNode(joint, board)
      : pin < 0 && board && p.studs!.length > 1
        ? intermediate(board, p, top[i], top[i + 1])
        : undefined
    keys.push(key ?? '@' + p.id + ':' + i / 2)
  }
  return keys
}

export function topPinKey(p: Part, pin: number, board?: Board) {
  return keysFor(p, board, contacts(p, true))[pin]
}

// A wire's top contacts can belong to different boards. Resolve the same
// face and lattice point as the circuit, excluding unseated, isolated ends.
export function topSeat(board: Board, host: Part, top: number, pin: number): StudJoint | undefined {
  // The raised counter clips take jumper ends, not rigid stud layers.
  if (host.model === 'motion_28') return
  const key = topPinKey(host, top, board)
  const split = key.lastIndexOf('|')
  if (split < 0 && key.startsWith('@')) {
    if (!isPivotBody(host)) return
    const pts = contacts(host, true)
    return {
      pin,
      x: pts[2 * top],
      z: pts[2 * top + 1],
      y: host.y + mountHeight(host),
      support: host.id,
      post: top,
      boardId: host.boardId,
      under: host.under,
    }
  }
  const plane = split < 0 ? '' : key.slice(0, split)
  const face = (host.studs ?? [host]).find((s) => planeOf(s) === plane)
  const [x, z] = key
    .slice(split + 1)
    .split(',')
    .map(Number)
  if (!face || !hasAnchor(board, face, x, z)) return
  const { boardId, under } = face
  return { pin, x, y: face.y + mountHeight(host), z, ...(boardId && { boardId }), ...(under && { under }) }
}

// A socket deliberately left open (e.g. dragging past the second post)
// has no mating clearance, even if it passes exactly over a stud.
export function seatKey(s: StudJoint) {
  if (s.support) return '@' + s.support + ':' + s.post
  return [planeOf(s), s.x, s.y, s.z].join('|')
}
export function socketKey(p: Part, pin: number, pts?: number[]) {
  if (p.loose || p.panel || p.mount || p.lead) return
  if (p.studs) {
    const s = p.studs.find((s) => s.pin === pin)
    return s && seatKey(s)
  }
  pts ??= contacts(p, false)
  const x = Math.round(pts[pin * 2]),
    z = Math.round(pts[pin * 2 + 1])
  if (Math.hypot(pts[pin * 2] - x, pts[pin * 2 + 1] - z) <= placementEpsilon)
    return seatKey({ pin, x, y: p.y, z, boardId: p.boardId, under: p.under })
}

// Index occupied top posts once per immutable layout. Only these posts
// need rotational clearance in Jolt. Unoccupied posts stay square.
const matedCache = new WeakMap<Part[], Map<string, string>>()
export function matedPosts(board: Board, p: Part) {
  let matches = matedCache.get(board.parts)
  if (!matches) {
    matches = new Map()
    const seats = new Set<string>()
    const placed = board.parts.filter((q) => !q.loose && !q.panel && !q.mount && !q.lead)
    for (const q of placed) {
      if (q.studs) {
        for (const s of q.studs) if (s.y > 0) seats.add(seatKey(s))
      } else if (q.y > 0) {
        const pts = contacts(q, false)
        for (let i = 0; i < pts.length; i += 2) {
          const key = socketKey(q, i / 2, pts)
          if (key) seats.add(key)
        }
      }
    }
    if (seats.size)
      for (const q of placed) {
        const pins = contacts({ ...q, x: 0, z: 0, turn: 0, yaw: 0 }, true)
        let mask = ''
        for (let i = 0; i < pins.length; i += 2) {
          const s = topSeat(board, q, i / 2, 0)
          if (s && seats.has(seatKey(s))) mask += '|' + pins[i] + ',' + pins[i + 1] + '|'
        }
        if (mask) matches.set(q.id, mask)
      }
    matedCache.set(board.parts, matches)
  }
  return matches.get(p.id) ?? ''
}

// A module's mechanical neighborhood also includes each stud clip.
export function contactKeys(board: Board, p: Part) {
  const keys = keysFor(p, board, contacts(p, true))
  const studs = studPins(p)
  for (let i = 0; i < studs.length; i += 2) keys.push(pinKey(studs, i, planeOf(p)))
  for (const e of p.lead?.ends ?? []) if (e.face) keys.push(pinKey([e.face.x, e.face.z], 0, planeOf(e.face)))
  return keys
}

// Resolve the footprint after branch expansion. Selectors, changeover
// switches and instrument channels may reorder or omit terminals entirely.
export function mapStudNodes(board: Board, p: Part, d: Device) {
  if (
    (!p.studs && p.model !== 'motion_28' && !(p.mount && p.model === 'motion_27')) ||
    p.lead ||
    !d.xz.length
  )
    return
  const top = contacts(p, true)
  const keys = keysFor(p, board, top)
  d.nodes = []
  for (let i = 0; i < d.xz.length; i += 2) {
    const pin = at(top, d.xz[i], d.xz[i + 1])
    if (pin < 0) throw Error('Invalid branch terminal')
    d.nodes.push(keys[pin])
  }
}

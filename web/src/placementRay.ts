import { poseOf } from './worldModel'
import { captureRadius, placementEpsilon, type StudJoint } from './studTypes'
import { studFrame, trialStuds, stackedEdits } from './studTrial'
import { studFits, hasAnchor, type Aim } from './studFit'
import { topSeat } from './contactPlane'
import { obstruction } from './clearance'
import { previewScene } from './pivotDrag'
import { shaftSeat } from './interfaces'
import { Matrix3, Ray, Vector3 } from 'three'
import { componentFrame, faceMatrix } from './panelPose'
import { panelOf } from './panels'
import { mountIndex, needsMount } from './mounts'
import { anchorPoints, contacts, mountHeight, validPlacement } from './board'
import {
  flexible,
  validLeads,
  studPins,
  seatClips,
  local,
  onStud,
  leadOf,
  fitsStuds,
  worldSocket,
  foreignStud,
  isStud,
} from './cables'
import { drop, groupPlacement, transform, type Placement } from './construction'
import type { Board, Part } from './types'

type Candidate = { x: number; y: number; z: number; depth: number; error: number }
type Options = Aim & {
  freshCable?: boolean
  grab?: Vector3
  grabSource?: Part
  pin?: number
  layer?: number
  cycle?: number
}
type Choice = { result: Placement; depth: number; error: number }
const rank = (a: Choice, b: Choice) =>
  Math.max(0, a.error - 6) - Math.max(0, b.error - 6) || a.depth - b.depth || a.error - b.error
const pitch = 12
const up = new Vector3(0, 1, 0)
const round = (n: number) => Math.round(n / pitch) * pitch

export function attachmentFrame(board: Board, p: Part) {
  const support = p.studs?.[0]?.support
  const parent = support && mountIndex(board).byId.get(support)
  if (parent) return componentFrame(board, parent)
  if (!p.boardId && !p.mount) return
  const index = mountIndex(board)
  while (p.mount) {
    const parent = index.byId.get(p.mount.host)
    if (!parent) return
    p = parent
  }
  const host = p.boardId && index.byId.get(p.boardId)
  if (host && host.model === 'baseboard') return faceMatrix(board, host, p.under)
}

function onFace(p: Part, boardId?: string, under?: true) {
  if (p.mount || p.free || (p.boardId === boardId && p.under === under)) return p
  const next = { ...p }
  if (boardId) next.boardId = boardId
  else delete next.boardId
  if (under) next.under = true
  else delete next.under
  return next
}

// The floating hand pose is never rounded. Rotate the original grab around
// the part, then translate the ray to the group's reference stud. Every
// candidate is derived from this ray, never from the last snapped result.
export function placeAlongRay(
  board: Board,
  parts: Part[],
  ray: Ray,
  turn: number,
  options: Options = {},
): Placement | undefined {
  if (!parts.length) return
  // An isolated fitting can only be placed through its compatible site.
  // Multi-selection and imported hotbar groups use this path too.
  if (parts.some((p) => needsMount(p.model) && (!p.mount || !parts.some((q) => q.id === p.mount!.host))))
    return
  const first = parts[0],
    lowest = Math.min(...parts.filter((p) => !p.mount).map((p) => p.y))
  const held = options.pivotStud
  const pivotPin = held?.pin ?? options.pin ?? 0
  const rotate =
    parts.filter((q) => !q.mount).length === 1 && !first.mount && !first.loose && !first.lead && !first.panel
  const hand =
    rotate && options.yaw !== undefined ? [{ ...first, yaw: options.yaw }, ...parts.slice(1)] : parts
  const template = transform(hand, 0, 0, turn, pivotPin).map((p) => ({ ...p, y: p.y - lowest }))
  if (rotate) delete template[0].studs
  if (held && rotate) {
    if (!hasAnchor(board, held, held.x, held.z)) return
    const placed = template.map((p) =>
      onFace({ ...p, x: p.x + held.x, y: p.y + held.y, z: p.z + held.z }, held.boardId, held.under),
    )
    const result = seatPlacement(board, placed, held, options)
    result.level = held.y
    result.pivot = new Vector3(held.x - result.part.x, 0, held.z - result.part.z)
    const f = attachmentFrame(board, result.part)
    if (f) result.pivot.applyMatrix3(new Matrix3().setFromMatrix4(f))
    return result
  }
  const cable = options.freshCable
  const [clipX, clipZ] = cable ? studPins(template[0]) : [0, 0]
  // A live drag arrives in world space even when its source was copied
  // and no longer references the original panel.
  const grab = options.grab?.clone()
  if (grab) {
    const source = attachmentFrame(board, options.grabSource ?? first)
    if (source) grab.applyMatrix4(source.invert())
  }
  const offset = grab
    ? grab
        .sub(new Vector3(first.x, first.y, first.z))
        .applyAxisAngle(up, ((turn - first.turn) * Math.PI) / 2 + (hand[0].yaw ?? 0) - (first.yaw ?? 0))
        .add(new Vector3(template[0].x, template[0].y, template[0].z))
    : new Vector3(clipX, template[0].y, clipZ)
  const moving = new Set(parts.map((p) => p.id))
  const valid: Choice[] = [],
    failed: Choice[] = []
  // Every face uses a rigid transform, so the distance along the ray
  // remains comparable across all panels, both faces and the original slab.
  function visit(host?: Part, under?: true) {
    const frame = host && faceMatrix(board, host, under)
    const aim = ray.clone()
    if (frame) aim.applyMatrix4(frame.clone().invert())
    aim.origin.sub(offset)
    const pivot = offset.clone().sub(new Vector3(template[0].x, template[0].y, template[0].z))
    if (frame) pivot.applyMatrix3(new Matrix3().setFromMatrix4(frame))
    const hand = template.map((p) => onFace(p, host?.id, under))
    placeOnFace(board, hand, aim, options, moving, pivot, valid, failed)
  }
  if (!board.noBase) visit()
  for (const host of board.parts) {
    if (host.model !== 'baseboard' || moving.has(host.id)) continue
    visit(host)
    if (panelOf(host).faces === 2) visit(host, true)
  }
  // A moving post need not occupy any cell of the board below it.
  if (rotate && !cable)
    for (const host of board.parts) {
      if (!host.studs || moving.has(host.id)) continue
      const pins = contacts(host, true)
      const frame = componentFrame(board, host)
      const local = ray.clone().applyMatrix4(frame.clone().invert())
      for (let k = 0; k < pins.length; k += 2) {
        const part = template[0]
        const bottom = anchorPoints(part)
        for (let i = 0; i < bottom.length; i += 2) {
          const seat = topSeat(board, host, k / 2, i / 2)
          if (!seat?.support || (options.layer !== undefined && seat.y !== options.layer)) continue
          const dx = seat.x - bottom[i],
            dz = seat.z - bottom[i + 1]
          const at = new Vector3(dx, seat.y, dz).add(offset)
          const error = local.distanceToPoint(at)
          const depth = at.sub(local.origin).dot(local.direction)
          if (error > 6 || depth < 0.25) continue
          const group = template.map((p) =>
            onFace({ ...p, x: p.x + dx, z: p.z + dz, y: p.y + seat.y }, seat.boardId, seat.under),
          )
          const result = seatPlacement(board, group, seat, options)
          result.level = seat.y
          ;(result.valid ? valid : failed).push({ result, depth, error })
        }
      }
    }
  valid.sort(rank)
  return valid.length ? valid[(options.cycle ?? 0) % valid.length].result : failed.sort(rank)[0]?.result
}

function placeOnFace(
  board: Board,
  template: Part[],
  aim: Ray,
  options: Options,
  moving: Set<string>,
  pivot: Vector3,
  valid: Choice[],
  failed: Choice[],
) {
  const cable = options.freshCable
  const { boardId, under } = template.find((p) => !p.mount) ?? template[0]
  const candidates = new Map<string, Candidate>()
  const point = new Vector3()
  const add = (x: number, y: number, z: number) => {
    if (y < 0 || y > 100000 || !Number.isFinite(x + y + z)) return
    const depth = point.set(x, y, z).sub(aim.origin).dot(aim.direction)
    if (depth < 0.25) return
    const error = aim.distanceToPoint(point.set(x, y, z))
    if (error > pitch * 1.05) return
    candidates.set([x, y, z].join(','), { x, y, z, depth, error })
  }
  function floor(y: number) {
    if (Math.abs(aim.direction.y) < 1e-7) return
    const t = (y - aim.origin.y) / aim.direction.y
    if (t <= 0) return
    const q = aim.at(t, new Vector3()),
      x = round(q.x),
      z = round(q.z)
    // Prefer the cell under the cursor. The adjacent cells are fallbacks
    // when that cell is occupied or part of the footprint crosses an edge.
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) add(x + i * pitch, y, z + j * pitch)
  }
  floor(options.layer ?? 0)
  // At grazing angles a ray can cross multiple different anchors on the
  // same layer, even if it has no intersection with the layer plane.
  const grazing = Math.abs(aim.direction.y) < 0.3
  if (options.layer === undefined || grazing) {
    // Test the actual sockets on both sides of a joint. Skip the entire
    // moving assembly, even when its original geometry hides the socket.
    const feet = template.flatMap((p) => {
      if (p.mount || p.free) return []
      const bottom = cable ? studPins(p) : anchorPoints(p),
        top = contacts(p, true)
      const points: { x: number; z: number; y: number; bottom: boolean }[] = []
      for (let i = 0; i < bottom.length; i += 2)
        points.push({ x: bottom[i], z: bottom[i + 1], y: p.y, bottom: true })
      for (let i = 0; i < top.length; i += 2)
        points.push({ x: top[i], z: top[i + 1], y: p.y + mountHeight(p), bottom: false })
      return points
    })
    const reach = feet.reduce((r, f) => Math.max(r, Math.hypot(f.x, f.y, f.z)), 0) + pitch * 1.05
    for (const host of board.parts) {
      if (host.model === 'baseboard' || moving.has(host.id) || host.loose || host.mount || flexible(host))
        continue
      if (host.model === 'slowmotor' && host.boardId === boardId && host.under === under)
        for (const part of template) {
          const seat = shaftSeat(host, part)
          if (seat !== undefined && (options.layer === undefined || seat - part.y === options.layer))
            add(host.x - part.x, seat - part.y, host.z - part.z)
        }
      // A spanning part has posts on more than one face. The far end
      // may be nowhere near a grid point in the primary face's frame.
      if (host.studs) {
        const top = contacts(host, true)
        for (let i = 0; i < top.length; i += 2) {
          const seat = topSeat(board, host, i / 2, 0)
          if (!seat || seat.support || seat.boardId !== boardId || seat.under !== under) continue
          for (const f of feet) {
            const y = seat.y - f.y
            if (!f.bottom || (options.layer !== undefined && y !== options.layer)) continue
            add(seat.x - f.x, y, seat.z - f.z)
          }
        }
        for (const s of host.studs) {
          if (s.boardId !== boardId || s.under !== under) continue
          for (const f of feet)
            if (!f.bottom && (options.layer === undefined || s.y - f.y === options.layer))
              add(s.x - f.x, s.y - f.y, s.z - f.z)
        }
        continue
      }
      if (host.boardId !== boardId || host.under !== under) continue
      const tops = contacts(host, true),
        bottoms = anchorPoints(host)
      let radius = 0
      for (const pins of [tops, bottoms])
        for (let i = 0; i < pins.length; i += 2)
          radius = Math.max(radius, Math.hypot(pins[i] - host.x, pins[i + 1] - host.z))
      if (aim.distanceToPoint(point.set(host.x, host.y, host.z)) > reach + radius + mountHeight(host))
        continue
      for (const f of feet) {
        const pins = f.bottom ? tops : bottoms
        const y = host.y + (f.bottom ? mountHeight(host) : 0) - f.y
        if (y < 0 || (options.layer !== undefined && y !== options.layer)) continue
        for (let i = 0; i < pins.length; i += 2) add(pins[i] - f.x, y, pins[i + 1] - f.z)
      }
    }
  }
  // Normal views choose the closest alignment on each layer. From the
  // side keep separate sockets along the ray available to Tab.
  const sorted = [...candidates.values()].sort((a, b) => a.error - b.error || a.depth - b.depth)
  const levels = new Set<number>()
  let missed = false
  for (const { x, y, z, error, depth } of sorted) {
    if (levels.has(y) && (!grazing || error > 3.6)) continue
    const placed = template.map((p) => {
      const next = { ...p, x: p.x + x, y: p.y + y, z: p.z + z }
      // The template is already rotated around the reference socket.
      // Carry each detached member's studs into the destination face.
      if (p.studs)
        next.studs = p.studs.map((s) => ({
          pin: s.pin,
          ...(s.support && { support: s.support, post: s.post }),
          x: s.x + x,
          y: next.y,
          z: s.z + z,
          ...(boardId && { boardId }),
          ...(under && { under }),
        }))
      return next
    })
    if (cable) placed[0] = seatClips(board, { ...placed[0], y: 0 }, y)
    const part = placed[0]
    let result: Placement
    if (
      !part.mount &&
      !part.lead &&
      !part.loose &&
      !part.panel &&
      placed.every((q) => q === part || q.mount)
    ) {
      const pin = (options.pin ?? 0) % (anchorPoints(part).length / 2)
      const ax = round(x),
        az = round(z)
      if (Math.abs(ax - x) > 1e-5 || Math.abs(az - z) > 1e-5 || !hasAnchor(board, part, ax, az)) continue
      if (y === 0 && !grazing) {
        // The capture region is the complete square of a real post.
        const floorPoint = aim.at(-aim.origin.y / aim.direction.y, point)
        if (Math.max(Math.abs(floorPoint.x - ax), Math.abs(floorPoint.z - az)) > pitch / 2 + 1e-5) continue
      }
      result = seatPlacement(
        board,
        placed,
        { pin, x: ax, y, z: az, ...(boardId && { boardId }), ...(under && { under }) },
        options,
      )
    } else if (placed.length === 1) {
      if (
        cable &&
        !fitsStuds(board, part) &&
        !studPins(part).some((v, k, pins) => k % 2 === 0 && hasAnchor(board, part, v, pins[k + 1]))
      )
        continue
      const fits = validPlacement(board, part)
      const leads =
        fits && (part.lead || board.parts.some((p) => p.lead?.ends.some((e) => e.target === part.id)))
      const stretched = leads && validLeads(drop(board, placed)) >= 0
      result = {
        part,
        valid: fits && !stretched,
        reason: stretched ? 'Beyond cable length' : fits ? undefined : 'This space is occupied',
      }
    } else result = groupPlacement(board, placed)
    result.pivot = pivot
    result.level = y
    if (!result.valid) {
      if (!missed) failed.push({ result, depth, error })
      missed = true
      continue
    }
    levels.add(y)
    valid.push({ result, depth, error })
  }
}

function seatPlacement(
  b: Board,
  placed: Part[],
  first: import('./types').StudJoint,
  options: Options,
): Placement {
  let blocked: Placement | undefined
  for (const { part, shifts } of studFits(b, placed[0], first, options)) {
    const result = check(part, shifts)
    if (result.valid) {
      result.adjusted = shifts.length > 0
      return result
    }
    result.conflict = obstruction(previewScene(b, [part, ...shifts]), part)?.id
    blocked = result
  }
  return blocked!
  function check(part: Part, shifts: Part[]): Placement {
    const group = stackedEdits(b, [part, ...placed.slice(1), ...shifts])
    if (!group) return { part, valid: false, reason: 'Cannot align without breaking a connection' }
    const board = previewScene(b, group)
    if (group.length > 1) return groupPlacement(board, group)
    const fits = validPlacement(board, part)
    const stretched =
      fits &&
      board.parts.some((p) => p.lead?.ends.some((e) => e.target === part.id)) &&
      validLeads(drop(board, group)) >= 0
    return {
      part,
      valid: fits && !stretched,
      reason: stretched ? 'Beyond cable length' : fits ? undefined : 'This space is occupied',
    }
  }
}

// A clip may use only the posts intersected by its own pivot ray. Keep a
// bare stud in the depth list even when a plate covers it. Never search
// adjacent posts to make an electrical connection or exceed a fixed length.
export function clipAlongRay(
  board: Board,
  p: Part,
  index: number,
  ray: Ray,
  cycle = 0,
  layer?: number,
): Placement | undefined {
  const primary = attachmentFrame(board, p)?.invert()
  const choices: { level: number; depth: number; end: ReturnType<typeof leadOf>['ends'][number] }[] = []
  for (const host of board.parts) {
    if (
      host.model === 'baseboard' ||
      host.loose ||
      (host.mount && host.model !== 'motion_27') ||
      flexible(host) ||
      host.id === p.id
    )
      continue
    const level = host.y + mountHeight(host)
    if (layer !== undefined && level !== layer) continue
    const pins = contacts(host, true)
    for (let pin = 0; pin < pins.length / 2; pin++) {
      const at = worldSocket(board, host, pin)
      if (!at) continue
      const depth = at.dot(ray.direction) - ray.origin.dot(ray.direction)
      if (depth < 0.25 || ray.distanceSqToPoint(at) > 3.6 ** 2) continue
      choices.push({
        level,
        depth,
        end: { at: local(p, primary ? at.applyMatrix4(primary) : at), target: host.id, pin },
      })
    }
  }
  function visit(host?: Part, under?: true) {
    const aim = host ? ray.clone().applyMatrix4(faceMatrix(board, host, under).invert()) : ray
    if (Math.abs(aim.direction.y) < 1e-7) return
    const depth = (2 - aim.origin.y) / aim.direction.y
    if (depth < 0.25) return
    const point = aim.at(depth, new Vector3())
    const face = { boardId: host?.id, under, x: round(point.x), z: round(point.z) }
    if (!isStud(board, face)) return
    const end =
      face.boardId === p.boardId && under === p.under
        ? onStud(p, face.x, face.z)
        : foreignStud(board, p, face)
    choices.push({ level: 0, depth, end })
  }
  if (layer === undefined || layer === 0) {
    if (!board.noBase) visit()
    for (const host of board.parts)
      if (host.panel) {
        visit(host)
        if (host.panel.faces === 2) visit(host, true)
      }
  }
  choices.sort((a, b) => a.depth - b.depth)
  const choice = choices[cycle % choices.length]
  if (!choice) return
  const { level, end } = choice,
    lead = leadOf(p)
  const angle = lead.ends[index].turn
  if (angle !== undefined) end.turn = angle
  const part = { ...p, lead: { ...lead, ends: lead.ends.map((e, i) => (i === index ? end : e)) } }
  if (!fitsStuds(board, part))
    return { part, level, valid: false, reason: 'Align all terminals with board posts' }
  const valid = validLeads(board, [part]) < 0
  return { part, level, valid, reason: valid ? undefined : 'Beyond cable length' }
}

// Only the hand invokes this search. Passive bodies can pass a post
// without changing either their constraints or their circuit.
export function heldPlacement(board: Board, p: Part): Placement | undefined {
  if ((!p.loose && p.studs?.length !== 0) || p.panel || p.locked || p.mount || flexible(p)) return
  const pins = contacts({ ...p, x: 0, z: 0, yaw: 0, turn: 0 }, false)
  const root = poseOf(board, p)
  const sockets: Vector3[] = []
  for (let i = 0; i < pins.length; i += 2)
    sockets.push(new Vector3(pins[i], 0, pins[i + 1]).applyMatrix4(root))
  const candidates: { joint: StudJoint; distance: number }[] = []
  function visit(face: Pick<StudJoint, 'boardId' | 'under'>, post?: StudJoint) {
    const frame = studFrame(board, post ?? { ...face, pin: 0, x: 0, y: 0, z: 0 })
    const inverse = frame.invert()
    for (const [pin, socket] of sockets.entries()) {
      const local = socket.clone().applyMatrix4(inverse)
      const x = Math.round(local.x / 12) * 12,
        z = Math.round(local.z / 12) * 12
      if (!post && !hasAnchor(board, face, x, z)) continue
      const joint = post ? { ...post, pin } : { ...face, x, z, y: 0, pin }
      const distance = local.distanceTo(new Vector3(joint.x, joint.y, joint.z))
      if (distance <= captureRadius + placementEpsilon) candidates.push({ joint, distance })
    }
  }
  if (!board.noBase) visit({})
  for (const host of board.parts) {
    if (host.id === p.id) continue
    if (host.panel) {
      visit({ boardId: host.id })
      if (host.panel.faces === 2) visit({ boardId: host.id, under: true })
    } else if (!host.mount && !host.loose && !host.lead) {
      const ports = contacts(host, true)
      for (let i = 0; i < ports.length; i += 2) {
        const post = topSeat(board, host, i / 2, 0)
        if (post) visit(post, post)
      }
    }
  }
  let blocked: Placement | undefined
  for (const { joint } of candidates.sort((a, b) => a.distance - b.distance)) {
    const fit = trialStuds(board, p, [joint], true)
    if (!fit) continue
    const result = seatPlacement(board, [fit.part], joint, {})
    if (result.valid) return result
    blocked ??= result
  }
  return blocked
}

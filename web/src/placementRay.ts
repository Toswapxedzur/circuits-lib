import { shaftSeat } from './interfaces'
import { Ray, Vector3 } from 'three'
import { needsMount } from './mounts'
import { anchorPoints, contacts, mountHeight, validPlacement } from './board'
import { flexible, validLeads, studPins, seatClips, local, onStud, leadOf, fitsStuds } from './cables'
import { drop, groupPlacement, transform, type Placement } from './construction'
import type { Board, Part } from './types'

type Candidate = { x: number; y: number; z: number; depth: number; error: number }
const pitch = 12
const up = new Vector3(0, 1, 0)
const round = (n: number) => Math.round(n / pitch) * pitch

// The floating hand pose is never rounded. Rotate the original grab around
// the part, then translate the ray to the group's reference stud. Every
// candidate is derived from this ray, never from the last snapped result.
export function placeAlongRay(
  board: Board,
  parts: Part[],
  ray: Ray,
  turn: number,
  options: { freshCable?: boolean; grab?: Vector3; pin?: number; layer?: number; cycle?: number } = {},
): Placement | undefined {
  if (!parts.length) return
  // An isolated fitting can only be placed through its compatible site.
  // Multi-selection and imported hotbar groups use this path too.
  if (parts.some((p) => needsMount(p.model) && (!p.mount || !parts.some((q) => q.id === p.mount!.host))))
    return
  const first = parts[0],
    lowest = Math.min(...parts.filter((p) => !p.mount).map((p) => p.y))
  const template = transform(parts, 0, 0, turn, options.pin).map((p) => ({ ...p, y: p.y - lowest }))
  const cable = options.freshCable
  const [clipX, clipZ] = cable ? studPins(template[0]) : [0, 0]
  const offset = options.grab
    ? options.grab
        .clone()
        .sub(new Vector3(first.x, first.y, first.z))
        .applyAxisAngle(up, ((turn - first.turn) * Math.PI) / 2)
        .add(new Vector3(template[0].x, template[0].y, template[0].z))
    : new Vector3(clipX, template[0].y, clipZ)
  const aim = new Ray(ray.origin.clone().sub(offset), ray.direction)
  const moving = new Set(parts.map((p) => p.id))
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
      if (moving.has(host.id) || host.loose || host.mount || flexible(host)) continue
      if (host.model === 'slowmotor')
        for (const part of template) {
          const seat = shaftSeat(host, part)
          if (seat !== undefined && (options.layer === undefined || seat - part.y === options.layer))
            add(host.x - part.x, seat - part.y, host.z - part.z)
        }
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
  let failed: Placement | undefined
  const valid: { result: Placement; depth: number; error: number }[] = [],
    levels = new Set<number>()
  const cycle = options.cycle ?? 0
  const pivot = offset.clone().sub(new Vector3(template[0].x, template[0].y, template[0].z))
  for (const { x, y, z, error, depth } of sorted) {
    if (levels.has(y) && (!grazing || error > 3.6)) continue
    const placed = template.map((p) => ({ ...p, x: p.x + x, y: p.y + y, z: p.z + z }))
    if (cable) placed[0] = seatClips(board, { ...placed[0], y: 0 }, y)
    const part = placed[0]
    let result: Placement
    if (placed.length === 1) {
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
      failed ??= result
      continue
    }
    levels.add(y)
    valid.push({ result, depth, error })
  }
  valid.sort(
    (a, b) => Math.max(0, a.error - 6) - Math.max(0, b.error - 6) || a.depth - b.depth || a.error - b.error,
  )
  return valid.length ? valid[cycle % valid.length].result : failed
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
  const choices: { level: number; depth: number; end: ReturnType<typeof leadOf>['ends'][number] }[] = []
  const point = new Vector3()
  for (const host of board.parts) {
    if (host.loose || host.mount || flexible(host) || host.id === p.id) continue
    const level = host.y + 5
    if (layer !== undefined && level !== layer) continue
    const pins = contacts(host, true)
    for (let i = 0; i < pins.length; i += 2) {
      point.set(pins[i], level + 1, pins[i + 1])
      const depth = point.dot(ray.direction) - ray.origin.dot(ray.direction)
      if (depth < 0.25 || ray.distanceSqToPoint(point) > 3.6 ** 2) continue
      choices.push({ level, depth, end: { at: local(p, point), target: host.id, pin: i / 2 } })
    }
  }
  if (Math.abs(ray.direction.y) > 1e-7 && (layer === undefined || layer === 0)) {
    const depth = (2 - ray.origin.y) / ray.direction.y
    if (depth >= 0.25) {
      ray.at(depth, point)
      choices.push({ level: 0, depth, end: onStud(p, point.x, point.z) })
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

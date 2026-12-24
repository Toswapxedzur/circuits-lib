import { Box3, Matrix3, Matrix4, Vector3 } from 'three'
import { OBB } from 'three/examples/jsm/math/OBB.js'
import { mountedCablePieces, flexible } from './cables'
import { placementEpsilon as eps } from './studTypes'
import { socketKey, seatKey, topSeat } from './contactPlane'
import { colliders, skin, surfacePin, type StudSurface } from './geometry/colliders'
import { carriedMount, descendants, mountIndex, sealedCell } from './mounts'
import { modelOf } from './partState'
import { poseBoxes } from './shaftContacts'
import { cellPose, poseOf } from './worldModel'
import { kitContact } from './driveKit'
import { interfaces, type Rig } from './interfaces'
import { intersectsPiece, rollingContact } from './motionClearance'
import { secondarySupports } from './motionMount'
import { initialPlate, panelOf, panelRects } from './panels'
import { groundY } from './scenery'
import type { Board, Part } from './types'

const mechanical = (p: Part) => p.model.startsWith('motion_')

// Use the same local solids and articulated poses as the shaft solver.
// Keep the empty space inside clips, windows and trays available for mating.
function plainBoxes(name: string, pose: Matrix4) {
  const scale = new Vector3().setFromMatrixScale(pose)
  const rotation = new Matrix3().setFromMatrix4(new Matrix4().extractRotation(pose))
  return colliders(name).map(
    ({ center, half }) => new OBB(center.clone().applyMatrix4(pose), half.clone().multiply(scale), rotation),
  )
}
function shape(board: Board, p: Part) {
  const pieces = flexible(p) ? undefined : poseBoxes(board, p, 0)
  const boxes = pieces
    ? pieces.map((q) => q.box)
    : mountedCablePieces(board, p).flatMap((piece) => plainBoxes(piece.name, piece.pose))
  const contacts = new Map<number, StudSurface & { pin: number }>()
  let root: Matrix4 | undefined
  const faces = new Map<number, Vector3[]>()
  pieces?.forEach(({ stud, piece, pose }, i) => {
    if (mechanical(p) && piece.points)
      faces.set(
        i,
        piece.points.map((point) => point.clone().add(piece.center).applyMatrix4(pose)),
      )
    if (!stud) return
    const pin = surfacePin(p.model, stud)
    if (pin < 0) return
    root ??= poseOf(board, p)
    contacts.set(i, { pin, kind: stud.kind, center: stud.center.clone().applyMatrix4(root) })
  })
  const cell = cellPose(board, p)
  if (cell) boxes.push(...plainBoxes('battery_cell', cell))
  const bounds = new Box3()
  const spans = boxes.map((box, i) => {
    const points = faces.get(i)
    if (points) {
      const span = new Box3().setFromPoints(points)
      bounds.union(span)
      return span
    }
    const v = box.halfSize
    const r = box.rotation.elements.map(Math.abs)
    const extent = new Vector3(
      r[0] * v.x + r[3] * v.y + r[6] * v.z,
      r[1] * v.x + r[4] * v.y + r[7] * v.z,
      r[2] * v.x + r[5] * v.y + r[8] * v.z,
    )
    const b = new Box3(box.center.clone().sub(extent), box.center.clone().add(extent))
    bounds.union(b)
    // Only sheets have synthetic thickness. Keep real solid dimensions
    // and use open interiors for contact, including rotated faces.
    for (const k of ['x', 'y', 'z'] as const) v[k] = v[k] <= skin ? 0 : v[k] - eps
    return b
  })
  return { part: p, boxes, bounds, spans, contacts, faces }
}
type Solid = ReturnType<typeof shape>
const cached = new WeakMap<Part, Solid>()
// Fitted poses depend on the complete layout. Reuse them across a batch
// validation, but never past a design change or a simulation step.
const fitted = new WeakMap<Board, WeakMap<Part, Solid>>()
function solid(board: Board, p: Part) {
  if (mechanical(p) && !board.runtime) {
    let cache = fitted.get(board)
    if (!cache) fitted.set(board, (cache = new WeakMap()))
    let result = cache.get(p)
    if (!result) cache.set(p, (result = shape(board, p)))
    return result
  }
  if (
    p.boardId ||
    p.mount ||
    p.empty ||
    p.studs ||
    p.loose ||
    p.ejected ||
    flexible(p) ||
    board.runtime?.rotors[p.id] ||
    board.runtime?.instruments?.[p.id]
  )
    return shape(board, p)
  let s = cached.get(p)
  if (!s) cached.set(p, (s = shape(board, p)))
  return s
}
export function fittedBounds(board: Board, p: Part) {
  const { min, max } = solid(board, p).bounds
  return [...min.toArray(), ...max.toArray()]
}
// A post can turn inside its own socket. Compare their actual world
// centers and axes, never waive an entire pair of component bodies.
function matingSurfaces(board: Board, a: Solid, i: number, b: Solid, j: number) {
  const u = a.contacts.get(i),
    v = b.contacts.get(j)
  if (!u || !v || u.kind === v.kind || u.center.distanceToSquared(v.center) > eps * eps) return false
  const x = a.boxes[i].rotation.elements,
    y = b.boxes[j].rotation.elements
  if (Math.hypot(x[3] - y[3], x[4] - y[4], x[5] - y[5]) > eps) return false
  const post = u.kind === 'post' ? topSeat(board, a.part, u.pin, 0) : topSeat(board, b.part, v.pin, 0)
  return !!post && seatKey(post) === (u.kind === 'rim' ? socketKey(a.part, u.pin) : socketKey(b.part, v.pin))
}
function overlaps(board: Board, a: Solid, b: Solid) {
  if (!a.bounds.intersectsBox(b.bounds)) return false
  // Coincident copies of a closed shell have no crossing edges.
  if (a.faces.size && a.part.model === b.part.model && poseOf(board, a.part).equals(poseOf(board, b.part)))
    return true
  // Eliminate disconnected regions of both models before comparing faces.
  // A turnout can contain over a thousand quads, only a handful at the seam.
  const candidates: number[] = []
  for (let j = 0; j < b.spans.length; j++) if (b.spans[j].intersectsBox(a.bounds)) candidates.push(j)
  if (!candidates.length) return false
  for (let i = 0; i < a.boxes.length; i++) {
    if (!a.spans[i].intersectsBox(b.bounds)) continue
    for (const j of candidates)
      if (
        a.spans[i].intersectsBox(b.spans[j]) &&
        intersectsPiece(a.boxes[i], b.boxes[j], a.faces.get(i), b.faces.get(j)) &&
        !matingSurfaces(board, a, i, b, j)
      )
        return true
  }
  return false
}
// Restrict panel work to cells touched by the fitting. A large panel must
// not allocate an entire board of OBBs just to check one wheel.
function hitsPanel(board: Board, part: Solid, panel: Part) {
  const frame = poseOf(board, panel)
  const area = part.bounds.clone().applyMatrix4(frame.clone().invert())
  const spec = panelOf(panel)
  if (area.min.y >= 1 || area.max.y <= (spec.faces === 2 ? -3 : -2)) return false
  const rotation = new Matrix3().setFromMatrix4(frame)
  const hit = (x: number, y: number, z: number, dx: number, dy: number, dz: number) => {
    const center = new Vector3(x, y, z).applyMatrix4(frame)
    const box = new OBB(center, new Vector3(dx - eps, dy - eps, dz - eps), rotation)
    return part.boxes.some((q, i) => intersectsPiece(q, box, part.faces.get(i)))
  }
  for (const r of panelRects(spec)) {
    const x0 = Math.max(r.x, Math.ceil((area.min.x - 6) / 12)),
      x1 = Math.min(r.x + r.cols - 1, Math.floor((area.max.x + 6) / 12))
    const z0 = Math.max(r.z, Math.ceil((area.min.z - 6) / 12)),
      z1 = Math.min(r.z + r.rows - 1, Math.floor((area.max.z + 6) / 12))
    if (x1 < x0 || z1 < z0) continue
    if (hit(6 * (x0 + x1), -1, 6 * (z0 + z1), 6 * (x1 - x0 + 1), 1, 6 * (z1 - z0 + 1))) return true
    for (let i = x0; i <= x1; i++)
      for (let j = z0; j <= z1; j++) {
        if (hit(i * 12, 0.5, j * 12, 1.5, 0.5, 1.5)) return true
        if (spec.faces === 2 && hit(i * 12, -2.5, j * 12, 1.5, 0.5, 1.5)) return true
      }
  }
  return false
}
function mates(child: Part, parent: Part) {
  if (child.mount?.host !== parent.id) return false
  // These sockets wrap or enter their own receiving geometry. Only the
  // intended pair is exempt. Siblings and all neighbouring parts still count.
  if (mechanical(child) && mechanical(parent) && child.model !== 'motion_29') return true
  if (child.mount.port === 'insert') return true
  return ['adapters', 'guide', 'hooks', 'rotor', 'cover'].includes(child.model)
}
export function obstruction(
  board: Board,
  p: Part,
  nearby = board.parts,
  mode: 'edit' | 'validate' | 'restore' = 'edit',
) {
  if (p.model === 'baseboard') {
    for (const q of nearby)
      if (
        mechanical(q) &&
        q.mount &&
        (!carriedMount(board, q) || board.runtime) &&
        hitsPanel(board, solid(board, q), p)
      )
        return q
    return
  }
  if (p.loose || (!p.mount && flexible(p))) return
  const restoring = mode === 'restore'
  const casePart = (part: Part) =>
    part.caseCells || (part.mount && mountIndex(board).byId.get(part.mount.host)?.caseCells)
  const a = solid(board, p)
  if (!restoring && p.mount && !carriedMount(board, p)) {
    if (mechanical(p)) {
      if (a.bounds.min.y < groundY - eps) return p
      if (a.bounds.min.y < 1 && !board.noBase && hitsPanel(board, a, initialPlate(board))) return p
    } else if (a.bounds.min.y < -0.05) return p
  }
  let rig: Rig | undefined
  for (const q of nearby) {
    if (q.model === 'baseboard') {
      if (mechanical(p) && p.mount && (!carriedMount(board, p) || board.runtime) && hitsPanel(board, a, q))
        return q
      continue
    }
    if (q.id === p.id || mates(p, q) || mates(q, p)) continue
    // The live simulation owns moving bodies. An old spawn pose must never
    // block a saved assembly after the object has fallen or moved away.
    if (!board.runtime && (q.loose || carriedMount(board, q))) continue
    // Existing plate-only layouts follow the original interlock rules on load.
    // Enforce solid clearance on new edits and every fitted assembly.
    const kit = mechanical(p) || mechanical(q)
    const rotated = !!(kit || p.yaw || q.yaw || p.studs || q.studs)
    if (!rotated && restoring && !casePart(p) && !casePart(q)) continue
    if (!rotated && mode !== 'edit' && !p.mount && !q.mount && !p.caseCells && !q.caseCells) continue
    const ordinary =
      !p.mount &&
      !q.mount &&
      !p.caseCells &&
      !q.caseCells &&
      p.model !== 'battery' &&
      p.model !== 'battery_3v' &&
      q.model !== 'battery' &&
      q.model !== 'battery_3v'
    if (ordinary && !kit && flexible(q)) continue
    // Existing packs are one pixel wider than the gap between parallel
    // nine-pixel strips. Preserve seated terminal strips at their edges.
    if (!ordinary && !p.caseCells && !q.caseCells && !p.mount && !q.mount) {
      const pack = p.model === 'battery' || p.model === 'battery_3v' ? p : q
      const other = pack === p ? q : p
      if (flexible(other)) continue
      const b = solid(board, other).bounds
      const k = pack.turn % 2 ? 'z' : 'x'
      if (b.min[k] >= pack[k] + 7.49 || b.max[k] <= pack[k] - 7.49) continue
    }
    const b = solid(board, q)
    if (!a.bounds.intersectsBox(b.bounds)) continue
    if (kit) {
      if (rollingContact(board, p, q) || rollingContact(board, q, p)) continue
      if (secondarySupports(board, p)?.includes(q) || secondarySupports(board, q)?.some((h) => h.id === p.id))
        continue
      rig ??= interfaces(
        board.parts.includes(p) ? board.parts : [...board.parts.filter((v) => v.id !== p.id), p],
      )
      if (kitContact(p, q, rig)) continue
    }
    if (overlaps(board, a, b)) return q
  }
}
// Recheck the changed subtree as a unit. Unrelated edits remain possible
// in older designs with already overlapping parts.
export function blockedEdit(board: Board, old: Board) {
  const index = mountIndex(old)
  const next = mountIndex(board)
  for (const p of old.parts) {
    const lid = sealedCell(old, p)
    if (!lid || !next.children.get(p.mount!.host)?.some((q) => q.mount?.port === 'tray')) continue
    const placed = next.byId.get(p.id)
    if (!placed?.mount || placed.mount.host !== p.mount?.host || placed.mount.port !== p.mount?.port)
      return true
  }
  const changed = board.parts.filter((p) => {
    const q = index.byId.get(p.id)
    if (p.empty && q && modelOf(board, p) !== modelOf(old, q)) return true
    if (p === q || p.loose) return false
    return (
      !q ||
      q.model !== p.model ||
      p.x !== q.x ||
      p.y !== q.y ||
      p.z !== q.z ||
      p.turn !== q.turn ||
      p.yaw !== q.yaw ||
      JSON.stringify(p.studs) !== JSON.stringify(q.studs) ||
      JSON.stringify(p.panelOffset) !== JSON.stringify(q.panelOffset) ||
      p.loose !== q.loose ||
      p.boardId !== q.boardId ||
      p.under !== q.under ||
      p.ejected !== q.ejected ||
      p.empty !== q.empty ||
      p.pan !== q.pan ||
      p.tilt !== q.tilt ||
      p.caseCells !== q.caseCells ||
      JSON.stringify(p.mount) !== JSON.stringify(q.mount) ||
      (p.control !== q.control && (p.mount?.port === 'insert' || next.children.has(p.id)))
    )
  })
  return descendants(board, changed).some((p) => obstruction(board, p))
}

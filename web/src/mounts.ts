import { contacts } from './board'
import { carrier } from './bodyLoads'
import { isPivotBody } from './studTypes'
import { ledModels } from './ledColors'
import { Matrix4, Ray, Vector3 } from 'three'
import type { Board, Part } from './types'
import { endOf, isFibreSource, isFibreTarget, suggestedLinks, fibreRoute } from './fibre'
import { obstruction } from './clearance'
import { shaftSeat } from './interfaces'
import { poseOf } from './worldModel'
import { constrainMount, mountDistance, mountFrame, projectMount, type MountShape } from './mountGeometry'
import { t } from './i18n'
import { insertFrame, insertModels, isInsert, opticYaw } from './opticalParts'
import { bindStand, standAngles, standSpec } from './stands'

import {
  deckLoads,
  motionHelp,
  motionMounts,
  motionSites,
  secondarySupports,
  reserved,
  supported,
  multipleSupports,
} from './motionMount'
import { kitRotor, rodPose } from './driveKit'

type Mount = NonNullable<Part['mount']>
export type Site = {
  host: Part
  port: string
  shape: MountShape
  frame: Matrix4
  radius: number
  spacing: number
  // The socket in the child's model is rarely at its origin.
  fit: Matrix4
}
const translation = (x: number, y: number, z: number) => new Matrix4().makeTranslation(x, y, z)
const rx = (a: number) => new Matrix4().makeRotationX(a)
const ry = (a: number) => new Matrix4().makeRotationY(a)
const half = Math.PI / 2
const top = rx(-half)
const point: MountShape = { kind: 'point' }
const quadrant: MountShape = { kind: 'point', twist: { min: 0, max: 3 * half, step: half } }
const freeRoll: MountShape = { kind: 'point', twist: true }
const rail: MountShape = { kind: 'line', u: { min: -18, max: 18 }, twist: true }
const upperLights = new Set(['lamp', 'lamp_3v', 'lamp_6v', ...ledModels, 'rgb'])
const mountOnly = new Set(['adapters', 'fiber', 'tree', 'cover', 'holder', 'guide'])
export const physicalTools = new Set(['probe', 'hooks', 'magnet', 'rotor', 'battery_cell'])
export const needsMount = (model: string) =>
  mountOnly.has(model) || isInsert(model) || motionMounts.has(model)
export const guided = (model: string) => needsMount(model) || physicalTools.has(model)
const indexCache = new WeakMap<Part[], ReturnType<typeof makeIndex>>()
function makeIndex(parts: Part[]) {
  const byId = new Map<string, Part>(),
    children = new Map<string, Part[]>(),
    linked = new Map<string, Part>()
  for (const p of parts) {
    byId.set(p.id, p)
    if (p.mount) {
      let list = children.get(p.mount.host)
      if (!list) children.set(p.mount.host, (list = []))
      list.push(p)
    }
    if (p.fibre) {
      linked.set(p.id, p)
      linked.set(p.fibre.target, p)
    }
  }
  return { byId, children, linked }
}
export function mountIndex(board: Board) {
  let i = indexCache.get(board.parts)
  if (!i) indexCache.set(board.parts, (i = makeIndex(board.parts)))
  return i
}
export function adapterModel(board: Board, p: Part) {
  if (p.model === 'motion_hub' && p.mount?.port.startsWith('cap')) return '$motion_hub_carrier'
  if (p.model === 'motion_crank' && p.mount?.port === 'arm') return '$motion_crank_bearing'
  if (!p.mount || p.model !== 'adapters') return
  const host = mountIndex(board).byId.get(p.mount.host)
  if (host && (isFibreSource(host.model) || isFibreTarget(host.model))) return endOf(board, host).adapter
}

// Sites are expressed in the host's live frame. Shape, allowed motion,
// mating transform and capacity are independent of signal transmission.
function site(board: Board, host: Part, model: string, port?: string): Site | undefined {
  if (motionMounts.has(model) || deckLoads.has(model))
    return motionSites(board, host, model).find((s) => !port || s.port === port)
  const h = host.model
  if (host.loose && !(model === 'hooks' && h === 'probe')) return
  const make = (
    port: string,
    frame: Matrix4,
    radius: number,
    fit = new Matrix4(),
    shape: MountShape = point,
    spacing = Infinity,
  ): Site => ({ host, port, frame, radius, fit, shape, spacing })
  const at = (x: number, y: number, z: number) => poseOf(board, host).multiply(translation(x, y, z))
  if (isInsert(model)) {
    const frame = insertFrame(host, model)
    if (!frame) return
    if (frame === 'optic_base') return make('insert', at(0, 10, 0), 12, translation(0, -10, 0))
    const { pivot, width } = standSpec(frame)!
    const fitted = { ...host, ...standAngles(host, board), model: frame }
    const axis = bindStand(new Matrix4(), poseOf(board, host), { channel: 'standInsert' }, fitted)
    return make('insert', axis.multiply(translation(0, pivot, 0)), width, translation(0, -pivot, 0))
  }
  if (model === 'battery_cell' && host.caseCells) {
    const front = port !== 'cellB'
    return make(front ? 'cellA' : 'cellB', at(0, 7, front ? 3.5 : -3.5).multiply(ry(front ? 0 : Math.PI)), 12)
  }
  if (model === 'adapters' && h !== 'collimator' && (isFibreSource(h) || isFibreTarget(h)))
    return make('optic', endOf(board, host).pose, 5)
  if (model === 'guide' && h !== 'collimator' && isFibreSource(h))
    return make('optic', endOf(board, host).pose, 5, ry(-half).multiply(translation(19.8, -3, 0)), freeRoll)
  if (model === 'holder' && upperLights.has(h))
    return make(
      'optic',
      endOf(board, host).pose,
      18,
      rx(half)
        .multiply(ry(half))
        .multiply(translation(0, -(h.startsWith('lamp') ? 11 : 13), 0)),
    )
  if (model === 'tree' && h === 'holder')
    return make('crown', at(0, 18, 0).multiply(top), 18, rx(half).multiply(translation(0, -6, 0)), freeRoll)
  if (model === 'cover' && (h === 'battery' || h === 'battery_3v'))
    return make('tray', at(0, 10, 0).multiply(top), 8, rx(half).multiply(translation(0, -6, 0)))
  if (model === 'rotor' && h === 'slowmotor')
    return make(
      'shaft',
      at(0, 15.5, 0).multiply(top),
      4,
      rx(half).multiply(translation(0, -3.5, 0)),
      quadrant,
    )
  if (model === 'hooks' && (h === 'guide' || h === 'probe')) {
    // The throat is in the XZ plane of the bent strap. The host's long
    // axis is +X. Sliding and roll share an axis but are independent.
    const span = h === 'guide' ? rail : { ...rail, u: { min: -15, max: 15 } }
    return make('rod', at(0, 3, 0).multiply(ry(half)), 4, rx(half).multiply(translation(9, -2, 4)), span, 3)
  }
  if (model === 'magnet' && h === 'base_yellow' && host.material === 'steel')
    return make(
      'face',
      at(0, 5, 0).multiply(top),
      4,
      rx(half).multiply(translation(0, -1, 0)),
      { kind: 'plane', u: { min: -16, max: 16 }, v: { min: -4, max: 4 }, twist: true },
      21,
    )
}
function sites(board: Board, host: Part, model: string) {
  if (motionMounts.has(model) || deckLoads.has(model)) return motionSites(board, host, model)
  const one = site(board, host, model)
  if (!one) return []
  if (one.port === 'cellA') return [one, site(board, host, model, 'cellB')!]
  return [one]
}
export function sealedCell(board: Board, p: Part) {
  return p.model === 'battery_cell' && p.mount && coverOn(board, p.mount.host)
}
// Check the prospective parent chain before resolving nested poses, including
// a drag that would reparent an assembly to one of its own descendants.
function invalidChain(board: Board, id: string, host?: string) {
  const { byId } = mountIndex(board)
  for (let depth = 0; host; depth++) {
    if (host === id || depth >= 32) return true
    host = byId.get(host)?.mount?.host
  }
  return false
}
export function carriedMount(board: Board, p: Part) {
  if (!p.mount) return false
  const index = mountIndex(board).byId
  let q = index.get(p.mount.host)
  for (let depth = 0; q && depth < 32; depth++) {
    if (q.loose) return true
    const id = q.mount?.host ?? q.boardId
    if (!id) return false
    q = index.get(id)
  }
  return false
}
export function localFittings(board: Board, p: Part) {
  const children = mountIndex(board).children.get(p.id)
  if (!children?.length) return []
  const inverse = poseOf(board, p).invert()
  return children.map((q) => ({ model: q.model, pose: inverse.clone().multiply(poseOf(board, q)) }))
}
export function mountAnchor(board: Board, p: Part) {
  const m = p.mount
  if (!m) return
  const host = mountIndex(board).byId.get(m.host)
  const s = host && site(board, host, p.model, p.mount?.port)
  if (s) return new Vector3().setFromMatrixPosition(mountFrame(s.shape, s.frame, m))
}
export function mountedPose(board: Board, p: Part) {
  if (!p.mount || invalidChain(board, p.id, p.mount.host)) return
  const host = mountIndex(board).byId.get(p.mount.host)
  const s = host && site(board, host, p.model, p.mount?.port)
  if (s && s.port === p.mount.port) {
    const pose = mountFrame(s.shape, s.frame, p.mount).multiply(s.fit)
    if (board.runtime && p.model === 'motion_rod') return rodPose(board, p, pose)
    if (s.host.model === 'optic_base') pose.multiply(ry((opticYaw(p) * Math.PI) / 180))
    return pose
  }
}
export function coverOn(board: Board, id: string) {
  return mountIndex(board)
    .children.get(id)
    ?.some((p) => p.mount!.port === 'tray')
}
export function descendants(board: Board, parts: Part[]) {
  const seen = new Set(parts.map((p) => p.id)),
    out = parts.slice(),
    index = mountIndex(board)
  if (parts.some((q) => q.panel))
    for (const q of board.parts)
      if (q.boardId && seen.has(q.boardId) && !seen.has(q.id)) {
        seen.add(q.id)
        out.push(q)
      }
  for (const p of out)
    for (const child of index.children.get(p.id) ?? []) {
      if (!seen.has(child.id)) {
        seen.add(child.id)
        out.push(child)
      }
    }
  return out
}
function occupied(board: Board, s: Site, m: Mount, id: string) {
  const i = mountIndex(board)
  if (
    s.port === 'shaft' &&
    board.parts.some(
      (q) =>
        q.id !== id &&
        !q.mount &&
        q.model === 'rotor' &&
        q.x === s.host.x &&
        q.z === s.host.z &&
        shaftSeat(s.host, q) === q.y,
    )
  )
    return true
  if (s.port === 'tray' && s.host.ejected) return true
  if (s.port === 'optic' && i.linked.has(s.host.id) && i.byId.get(id)?.model !== 'adapters') return true
  if ((s.port.startsWith('cap') || s.port === 'belt') && reserved(board, s.host.id, id)) return true
  if (
    s.port.startsWith('caster') &&
    i.children
      .get(s.host.id)
      ?.some(
        (q) =>
          q.id !== id &&
          q.model === 'motion_29' &&
          [...q.mount!.port.slice(6)].some((pin) => s.port.includes(pin)),
      )
  )
    return true
  return i.children
    .get(s.host.id)
    ?.some(
      (p) =>
        p.id !== id &&
        (p.mount!.port === s.port || (s.port.startsWith('cap') && p.mount!.port.startsWith('cap'))) &&
        mountDistance(p.mount!, m) < s.spacing,
    )
}
const fullPose = (p: Part, pose: Matrix4, host: Part) => {
  // Shaft binding is keyed to design coordinates even on a moving board.
  if (p.model === 'rotor') pose.makeTranslation(host.x, host.y + 12, host.z)
  const at = new Vector3().setFromMatrixPosition(pose)
  const [x, y, z] = at.toArray().map((n) => (Math.abs(n - Math.round(n)) < 1e-9 ? Math.round(n) : n))
  return p.x === x && p.y === y && p.z === z ? p : { ...p, x, y, z }
}
export function invalidMount(board: Board, p: Part) {
  const m = p.mount
  if (!m) return false
  if (
    typeof m !== 'object' ||
    !m.host ||
    !m.port ||
    p.loose ||
    p.free ||
    (p.driver && !p.joint) ||
    (p.joint && (p.joint === 'spring' || !kitRotor(p.model))) ||
    invalidChain(board, p.id, m.host)
  )
    return true
  const host = mountIndex(board).byId.get(m.host)
  if (!host || (host.empty && m.port !== 'insert')) return true
  const s = site(board, host, p.model, p.mount?.port)
  if (!s || s.port !== m.port || occupied(board, s, m, p.id) || !supported(board, p)) return true
  const allowed = constrainMount(s.shape, m)
  // Earlier files stored a quarter-turn even on a keyed clamp. Its new
  // pose is aligned with the host regardless of the old saved setting.
  if (p.model === 'holder' && m.twist !== undefined) allowed.twist = constrainMount(quadrant, m).twist
  for (const key of Object.keys(m)) {
    if (key === 'host' || key === 'port') continue
    if (!Object.hasOwn(allowed, key)) return true
    const k = key as keyof typeof allowed
    if (!Number.isFinite(m[k]) || Math.abs(m[k]!) > 1e6 || Math.abs(m[k]! - allowed[k]!) > 1e-6) return true
  }
  if (
    p.model === 'rotor' &&
    ((p.axis && p.axis !== 'y') || p.x !== host.x || p.z !== host.z || p.y !== host.y + 12)
  )
    return true
  return false
}

export function validateMounts(board: Board) {
  for (const p of board.parts) {
    if (
      p.caseCells !== undefined &&
      (p.caseCells !== true ||
        board.mode !== '3d' ||
        !['battery', 'battery_3v'].includes(p.model) ||
        p.ejected)
    )
      throw Error('Invalid battery case')
    const g = p.grab
    if (
      p.free !== undefined &&
      (!p.loose ||
        p.free !== true ||
        p.boardId ||
        p.lead ||
        p.mount ||
        (!physicalTools.has(p.model) && (needsMount(p.model) || !contacts(p, false).length)))
    )
      throw Error('Invalid free body')
    if (
      g !== undefined &&
      ((!p.loose &&
        !p.ejected &&
        !isPivotBody(p) &&
        carrier(board, p) === p &&
        (p.panel || p.mount || p.lead || !contacts(p, false).length)) ||
        !g ||
        typeof g !== 'object' ||
        Object.keys(g).length !== 3 ||
        !Number.isInteger(g.turn) ||
        g.turn < 0 ||
        g.turn > 3 ||
        ![g.target, g.local].every(
          (v) =>
            Array.isArray(v) && v.length === 3 && v.every((n) => Number.isFinite(n) && Math.abs(n) <= 1e6),
        ))
    )
      throw Error('Invalid grab')
    if (motionMounts.has(p.model) && !p.mount) throw Error('Missing mechanical support')
    if (isInsert(p.model) && p.mount?.port !== 'insert') throw Error('Missing optical stand')
    if (p.mount !== undefined && (!p.mount || invalidMount(board, p)))
      throw Error('Incompatible or occupied mount')
    if (board.mode !== '3d' && (g || p.mount || p.free)) throw Error('Invalid mount')
  }
}

// Structural edits update descendants before validation, history and cloud
// synchronization. Ordinary stud supports remain independently editable.
export function settleMounts(board: Board, previous?: Board) {
  if (!board.parts.some((p) => p.mount || p.fibre) && !previous?.parts.some((p) => p.mount)) return board
  const current = mountIndex(board)
  for (const p of board.parts)
    if (p.mount && invalidChain(board, p.id, p.mount.host)) throw Error('Invalid mount chain')
  const removed = new Set<string>(),
    unplug = new Set<string>()
  for (const old of previous?.parts ?? []) {
    if (old.model !== 'adapters' || !old.mount) continue
    if (current.byId.get(old.id)?.mount?.host !== old.mount.host) unplug.add(old.mount.host)
  }
  const next = new Map<string, Part>()
  function resolve(p: Part): Part | undefined {
    if (next.has(p.id)) return next.get(p.id)
    if (removed.has(p.id)) return
    const m = p.mount
    let q = p
    if (m) {
      const host = current.byId.get(m.host)
      // Remove a fitting if one of its other required supports was deleted.
      // A move that misaligns an existing support is rejected by validation.
      const old = previous && mountIndex(previous).byId.get(p.id)
      const lost =
        old &&
        old.model === p.model &&
        old.mount?.host === m.host &&
        secondarySupports(previous!, old)?.some((other) => {
          const present = current.byId.get(other.id)
          return !present || !resolve(present)
        })
      const s = host && site(board, host, p.model, p.mount?.port)
      if (host && (!s || m.port !== s.port) && !physicalTools.has(p.model))
        throw Error(t('Detach accessories first', '请先取下配件'))
      if (!host || !s || m.port !== s.port || !resolve(host) || lost) {
        if (p.locked) throw Error(t('Unlock the attached part first', '请先解锁已安装的元件'))
        if (physicalTools.has(p.model)) q = { ...p, mount: undefined, loose: true, free: true }
        else {
          removed.add(p.id)
          return
        }
      } else {
        q = fullPose(p, mountFrame(s.shape, s.frame, m).multiply(s.fit), s.host)
        if (q.model === 'battery_cell') {
          const turn = (host.turn + (m.port === 'cellA' ? 0 : 2)) % 4
          if (q.turn !== turn) q = { ...q, turn }
        }
      }
    }
    next.set(p.id, q)
    return q
  }
  for (const p of board.parts) resolve(p)
  // A removed or remounted adapter releases its cable at the old socket.
  const parts: Part[] = []
  for (const p of board.parts) {
    let q = next.get(p.id)
    if (!q) continue
    if (q.fibre && (!next.has(q.fibre.target) || unplug.has(q.id) || unplug.has(q.fibre.target)))
      q = { ...q, fibre: undefined }
    if (q.driver && removed.has(q.driver)) q = { ...q, driver: undefined }
    parts.push(q)
  }
  return { ...board, parts }
}

export type Marker = {
  at: Vector3
  end?: Vector3
  corners?: Vector3[]
  cursor?: Vector3
  busy?: boolean
  active?: boolean
  host: string
}
export type Guidance = {
  roll?: boolean
  markers: Marker[]
  label: string
  candidate?: Part
  socket?: Part
  valid: boolean
}
export const siteLabels: Record<string, () => string> = {
  drive: () => t('Drive shaft', '传动轴'),
  driveB: () => t('Output shaft', '输出轴'),
  arm: () => t('Crank arm', '曲柄'),
  crank: () => t('Crank pin', '曲柄销'),
  wheel: () => t('Wheel hub', '轮毂'),
  belt: () => t('Pulley pair', '带轮组'),
  track: () => t('Track stand', '轨道支架'),
  points: () => t('Turnout control', '道岔控制'),
  insert: () => t('Optical insert', '光学插槽'),
  optic: () => t('Optical port', '光学接口'),
  crown: () => t('Tree socket', '光纤树插座'),
  cellA: () => t('1.5 V cell · A', '1.5 V 电池 · A'),
  cellB: () => t('1.5 V cell · B', '1.5 V 电池 · B'),
  tray: () => t('Battery tray', '电池槽'),
  shaft: () => t('Square shaft', '方轴'),
  rod: () => t('Slide · scroll to roll', '滑动 · 滚轮旋转'),
  face: () => t('Steel surface', '钢制表面'),
}
for (let i = 0; i < 10; i++)
  for (let j = i + 1; j < 10; j++) siteLabels['caster' + i + j] = () => t('Caster sockets', '脚轮插座')
for (let i = 0; i < 4; i++) {
  siteLabels['deck' + i] = () => t('Turntable stud', '转台接点')
  siteLabels['post' + i] = () => t('Pillar socket', '立柱插座')
  siteLabels['cap' + i] = () => t('Pillar end', '立柱端头')
  siteLabels['hub' + i] = () => t('Axle box', '轴箱')
}
export function mountChoice(board: Board, p: Part, ray: Ray, cycle = 0, roll?: number): Guidance {
  const markers: Marker[] = []
  const choices: { s: Site; marker: Marker; depth: number; error: number; mount: Mount }[] = []
  for (const host of board.parts) {
    if (host.id === p.id || (host.mount && invalidChain(board, p.id, host.id))) continue
    let capMarker: Marker | undefined
    for (const s of sites(board, host, p.model)) {
      const twist = wrapRoll(
        (roll ?? p.mount?.twist ?? p.turn * half) + (p.model === 'hooks' && !p.mount ? half : 0),
      )
      const input = s.port.startsWith('deck') ? twist % Math.PI : twist
      const hit = projectMount(s.shape, s.frame, ray, { twist: input })
      const m = { host: host.id, port: s.port, ...constrainMount(s.shape, { ...hit?.coords, twist: input }) }
      const marker: Marker = {
        at: new Vector3().setFromMatrixPosition(s.frame),
        host: host.id,
        busy:
          occupied(board, s, m, p.id) ||
          (host.empty && s.port !== 'insert') ||
          (p.model === 'battery_cell' && coverOn(board, host.id)),
      }
      if (s.shape.kind === 'line') {
        marker.at = new Vector3(0, 0, s.shape.u.min).applyMatrix4(s.frame)
        marker.end = new Vector3(0, 0, s.shape.u.max).applyMatrix4(s.frame)
      }
      if (s.shape.kind === 'plane') {
        const { u, v } = s.shape
        marker.corners = [
          [u.min, v.min],
          [u.min, v.max],
          [u.max, v.max],
          [u.max, v.min],
        ].map(([x, y]) => new Vector3(x, y, 0).applyMatrix4(s.frame))
      }
      marker.cursor = hit?.point
      // Several fitting mouths share the same post end and highlight.
      if (s.port.startsWith('cap')) {
        if (!capMarker) markers.push((capMarker = marker))
      } else markers.push(marker)
      const visual = capMarker ?? marker
      const pointCapture = s.shape.kind === 'point' ? Math.max(12, s.radius) : s.radius
      const capture = p.mount?.host === host.id && s.shape.kind !== 'point' ? s.radius * 2 : pointCapture
      if (hit && hit.depth > 0 && hit.error <= capture) {
        choices.push({ s, marker: visual, depth: hit.depth, error: hit.error, mount: m })
        // A second geometric support fixes orientation. Try the requested
        // quarter-turn first, then other keyed positions at the same port.
        if (multipleSupports.has(p.model) && m.twist !== undefined && !marker.busy) {
          for (let i = 1; i < 4; i++) {
            choices.push({
              s,
              marker: visual,
              depth: hit.depth,
              error: hit.error,
              mount: { ...m, twist: wrapRoll(m.twist + i * half) },
            })
          }
        }
      }
    }
  }
  choices.sort((a, b) => a.error - b.error || a.depth - b.depth)
  // Prefer the nearest clear socket. Keep occupied/blocked locations visible
  // when there is no available alternative within the capture radius.
  let failed: Guidance | undefined, selected: Marker | undefined
  const blockedSites = new Set<Marker>()
  let clear = 0
  for (const { s, marker, mount } of choices) {
    const candidate = fullPose(
      {
        ...p,
        ...(deckLoads.has(p.model) && {
          studs: undefined,
          boardId: undefined,
          under: undefined,
          yaw: undefined,
        }),
        mount,
        loose: undefined,
        free: undefined,
        grab: undefined,
        driver: undefined,
        joint: kitRotor(p.model) && p.joint !== 'spring' ? p.joint : undefined,
        axis: undefined,
        turn: p.model === 'battery_cell' ? (s.host.turn + (s.port === 'cellA' ? 0 : 2)) % 4 : p.turn,
      },
      mountFrame(s.shape, s.frame, mount).multiply(s.fit),
      s.host,
    )
    let blocked = false
    const missing = !marker.busy && !supported(board, candidate)
    if (!marker.busy && !missing) {
      if (s.port === 'insert' || mountIndex(board).children.has(candidate.id)) {
        const moved = { ...board, parts: [...board.parts.filter((q) => q.id !== candidate.id), candidate] }
        // Installing a tube also raises the frame. Check its new uprights
        // together with the insert and any downstream fibre coupling.
        const root = s.port === 'insert' ? s.host : candidate
        blocked = descendants(moved, [root]).some((q) => !!obstruction(moved, q))
      } else blocked = !!obstruction(board, candidate)
    }
    const valid = !marker.busy && !blocked && !missing
    const result = {
      markers,
      candidate,
      roll: s.shape.twist === true,
      valid,
      label: missing
        ? motionHelp(p.model)
        : blocked
          ? t('This space is occupied', '此位置已被占用')
          : marker.busy
            ? p.model === 'battery_cell' && coverOn(board, s.host.id)
              ? t('Remove the battery cover first', '请先取下电池盖')
              : t('Mount occupied', '安装点已占用')
            : siteLabels[s.port](),
    }
    if (!valid) {
      blockedSites.add(marker)
      if (!failed) {
        failed = result
        selected = marker
      }
      continue
    }
    blockedSites.delete(marker)
    if (clear++ === cycle) {
      for (const failedMarker of blockedSites) failedMarker.busy = true
      marker.active = true
      return result
    }
  }
  if (clear) return mountChoice(board, p, ray, cycle % clear, roll)
  if (failed && selected) {
    for (const failedMarker of blockedSites) failedMarker.busy = true
    selected.active = true
    return failed
  }
  return {
    markers,
    valid: false,
    label: markers.length ? t('Aim at a highlighted mount', '对准高亮安装点') : mountHelp(p.model),
  }
}

export function fibrePort(board: Board, p: Part) {
  if (p.model === 'collimator') return p
  if (p.model === 'adapters' && p.mount) return mountIndex(board).byId.get(p.mount.host)
}
export function availableSocket(board: Board, id: string, replacing?: string) {
  const i = mountIndex(board),
    p = i.byId.get(id)
  if (!p || p.empty || p.loose) return false
  if (p.model !== 'collimator' && !i.children.get(id)?.some((q) => q.model === 'adapters')) return false
  const used = i.linked.get(id)
  return replacing ? used?.id === replacing && !used.locked : !used
}
export function fibreChoice(board: Board, ray: Ray, first?: string, cycle = 0, replacing?: string): Guidance {
  const index = mountIndex(board)
  if (first && !availableSocket(board, first, replacing))
    return { markers: [], valid: false, label: t('Socket changed · choose again', '接口已更改 · 请重新选择') }
  const start = first ? index.byId.get(first) : undefined
  const markers: Marker[] = [],
    choices: { part: Part; marker: Marker; error: number; depth: number }[] = []
  for (const p of board.parts) {
    const host = fibrePort(board, p)
    if (!host || host.loose || host.empty || (host.id === start?.id && replacing)) continue
    if (
      start &&
      host !== start &&
      !(
        (isFibreSource(start.model) && isFibreTarget(host.model)) ||
        (isFibreSource(host.model) && isFibreTarget(start.model))
      )
    )
      continue
    const end = endOf(board, host)
    const at = end.at.clone().addScaledVector(end.axis, p.model === 'adapters' ? 5 : 0)
    const occupied = index.linked.get(host.id)
    const marker = {
      at,
      host: host.id,
      busy: !!occupied && occupied.id !== replacing,
      active: host === start,
    }
    markers.push(marker)
    const error = ray.distanceToPoint(at),
      depth = at.clone().sub(ray.origin).dot(ray.direction)
    if (error <= 12 && depth > 0 && start !== host) choices.push({ part: host, marker, error, depth })
  }
  choices.sort((a, b) => a.error - b.error || a.depth - b.depth)
  let failed: Guidance | undefined
  let count = 0
  for (const { part, marker } of choices) {
    if (marker.busy) continue
    let result: Guidance
    if (!start)
      result = { markers, valid: true, socket: part, label: t('Choose first socket', '选择第一个接口') }
    else {
      const [source, target] =
        isFibreSource(start.model) && isFibreTarget(part.model) ? [start, part] : [part, start]
      const prior = replacing ? index.byId.get(replacing)?.fibre : undefined
      const links = prior?.links ?? suggestedLinks(board, source, target)
      const candidate = {
        ...source,
        fibre: { target: target.id, links, width: prior?.width ?? (3 as const) },
      }
      const valid = fibreRoute(board, candidate)?.status === 'connected'
      result = {
        markers,
        valid,
        socket: part,
        candidate,
        label: valid
          ? t('Connect fibre', '连接光纤')
          : t('Check fibre length and bend', '检查光纤长度和弯曲'),
      }
      if (!valid) {
        marker.busy = true
        failed ??= result
        continue
      }
    }
    if (count++ === cycle) {
      marker.active = true
      return result
    }
  }
  if (count) return fibreChoice(board, ray, first, cycle % count, replacing)
  const best = choices.find((c) => c.part === failed?.socket) ?? choices[0]
  if (best) best.marker.active = true
  return (
    failed ?? {
      markers,
      valid: false,
      socket: best?.part,
      label: best
        ? t('Socket occupied', '接口已占用')
        : !markers.length
          ? t('Fit an adapter first', '请先安装光纤转接头')
          : start
            ? t('Connect other end', '连接另一端')
            : t('Choose first socket', '选择第一个接口'),
    }
  )
}

const wrapRoll = (a: number) => ((a % (4 * half)) + 4 * half) % (4 * half)
export function turnMount(p: Part) {
  if (!p.mount || p.model === 'holder' || p.mount.twist === undefined) return
  return {
    ...p,
    turn: (p.turn + 1) % 4,
    mount: {
      ...p.mount,
      twist: p.mount.port.startsWith('deck') ? half - p.mount.twist : wrapRoll(p.mount.twist + half),
    },
  }
}
function mountHelp(model: string) {
  if (motionMounts.has(model)) return motionHelp(model)
  if (isInsert(model))
    return model === 'tube_insert' || model === 'glass_insert'
      ? t('Use an empty panel or tube stand', '请先放置空玻璃板架或空镜筒架')
      : t('Use an empty optical base or stand', '请先放置空镜座或空支架')
  switch (model) {
    case 'tree':
      return t('Fit a tree holder on a light first', '先把树座装在光源上')
    case 'adapters':
      return t('Place a light or optical receiver first', '请先放置光源或光接收器')
    case 'holder':
    case 'guide':
      return t('Place a compatible light first', '请先放置兼容的光源')
    case 'cover':
      return t('Place a battery pack first', '请先放置电池组')
    default:
      return t('No compatible mount', '没有兼容的安装点')
  }
}
export function attachments(board: Board, host: Part) {
  const options: string[] = []
  if (fibrePort(board, host) && !mountIndex(board).linked.has(fibrePort(board, host)!.id))
    options.push('fiber')
  for (const model of [...mountOnly, ...physicalTools, ...insertModels, ...motionMounts, ...deckLoads]) {
    if (model === 'battery_cell' && coverOn(board, host.id)) continue
    if (
      sites(board, host, model).some(
        (s) =>
          s &&
          (!host.empty || s.port === 'insert') &&
          (s.spacing !== Infinity || !occupied(board, s, { host: host.id, port: s.port }, '')),
      )
    )
      options.push(model)
  }
  return options
}

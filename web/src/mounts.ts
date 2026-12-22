import { Matrix4, Ray, Vector3 } from 'three'
import type { Board, Part } from './types'
import { endOf, isFibreSource, isFibreTarget, suggestedLinks, fibreRoute } from './fibre'
import { shaftSeat } from './interfaces'
import { poseOf } from './worldModel'
import { constrainMount, mountDistance, mountFrame, projectMount, type MountShape } from './mountGeometry'
import { t } from './i18n'

type Mount = NonNullable<Part['mount']>
type Site = {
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
const upperLights = new Set(['lamp', 'lamp_3v', 'lamp_6v', 'led', 'led_green', 'rgb'])
const mountOnly = new Set(['adapters', 'fiber', 'tree', 'cover', 'holder', 'guide'])
export const physicalTools = new Set(['probe', 'hooks', 'magnet', 'rotor'])
export const needsMount = (model: string) => mountOnly.has(model)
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
  if (!p.mount || p.model !== 'adapters') return
  const host = mountIndex(board).byId.get(p.mount.host)
  if (host && (isFibreSource(host.model) || isFibreTarget(host.model))) return endOf(board, host).adapter
}

// Sites are expressed in the host's live frame. Shape, allowed motion,
// mating transform and capacity are independent of signal transmission.
function site(board: Board, host: Part, model: string): Site | undefined {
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
  if (model === 'adapters' && h !== 'collimator' && (isFibreSource(h) || isFibreTarget(h)))
    return make('optic', endOf(board, host).pose, 5)
  if (model === 'guide' && h !== 'collimator' && isFibreSource(h))
    return make('optic', endOf(board, host).pose, 5, ry(-half).multiply(translation(19.8, -3, 0)), freeRoll)
  if (model === 'holder' && upperLights.has(h))
    return make(
      'optic',
      endOf(board, host).pose,
      5,
      rx(half).multiply(translation(0, 4 - (h.startsWith('lamp') ? 11 : 13), 0)),
      quadrant,
    )
  if (model === 'tree' && h === 'holder')
    return make('crown', at(0, 18, 0).multiply(top), 5, rx(half).multiply(translation(0, -6, 0)), freeRoll)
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
export function carriedMount(board: Board, p: Part) {
  return p.mount && mountIndex(board).byId.get(p.mount.host)?.loose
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
  const s = host && site(board, host, p.model)
  if (s) return new Vector3().setFromMatrixPosition(mountFrame(s.shape, s.frame, m))
}
export function mountedPose(board: Board, p: Part) {
  if (!p.mount) return
  const host = mountIndex(board).byId.get(p.mount.host)
  const s = host && site(board, host, p.model)
  if (s && s.port === p.mount.port) return mountFrame(s.shape, s.frame, p.mount).multiply(s.fit)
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
  return i.children
    .get(s.host.id)
    ?.some((p) => p.id !== id && p.mount!.port === s.port && mountDistance(p.mount!, m) < s.spacing)
}
const fullPose = (p: Part, pose: Matrix4) => {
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
    p.driver ||
    p.joint ||
    p.id === m.host
  )
    return true
  const host = mountIndex(board).byId.get(m.host)
  if (!host || host.empty) return true
  const s = site(board, host, p.model)
  if (!s || s.port !== m.port || occupied(board, s, m, p.id)) return true
  const allowed = constrainMount(s.shape, m)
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
    const g = p.grab
    if (p.free !== undefined && (!p.loose || p.free !== true || !physicalTools.has(p.model)))
      throw Error('Invalid free body')
    if (
      g !== undefined &&
      ((!p.loose && !p.ejected) ||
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
      const s = host && site(board, host, p.model)
      if (host && (!s || m.port !== s.port) && !physicalTools.has(p.model))
        throw Error(t('Detach accessories first', '请先取下配件'))
      if (!host || !s || m.port !== s.port || !resolve(host)) {
        if (p.locked) throw Error(t('Unlock the attached part first', '请先解锁已安装的元件'))
        if (physicalTools.has(p.model)) q = { ...p, mount: undefined, loose: true, free: true }
        else {
          removed.add(p.id)
          return
        }
      } else q = fullPose(p, mountFrame(s.shape, s.frame, m).multiply(s.fit))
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
  optic: () => t('Optical port', '光学接口'),
  crown: () => t('Tree socket', '光纤树插座'),
  tray: () => t('Battery tray', '电池槽'),
  shaft: () => t('Square shaft', '方轴'),
  rod: () => t('Slide · scroll to roll', '滑动 · 滚轮旋转'),
  face: () => t('Steel surface', '钢制表面'),
}
export function mountChoice(board: Board, p: Part, ray: Ray, cycle = 0, roll?: number): Guidance {
  const markers: Marker[] = []
  const choices: { s: Site; marker: Marker; depth: number; error: number; mount: Mount }[] = []
  for (const host of board.parts) {
    if (host.id === p.id) continue
    const s = site(board, host, p.model)
    if (!s) continue
    const twist = wrapRoll(roll ?? p.mount?.twist ?? p.turn * half)
    const hit = projectMount(s.shape, s.frame, ray, { twist })
    const m = { host: host.id, port: s.port, ...constrainMount(s.shape, { ...hit?.coords, twist }) }
    const marker: Marker = {
      at: new Vector3().setFromMatrixPosition(s.frame),
      host: host.id,
      busy: occupied(board, s, m, p.id) || host.empty,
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
    markers.push(marker)
    const capture = p.mount?.host === host.id && s.shape.kind !== 'point' ? s.radius * 2 : s.radius
    if (hit && hit.depth > 0 && hit.error <= capture)
      choices.push({ s, marker, depth: hit.depth, error: hit.error, mount: m })
  }
  choices.sort((a, b) => a.error - b.error || a.depth - b.depth)
  const best = choices[cycle % choices.length]
  if (!best)
    return {
      markers,
      valid: false,
      label: markers.length ? t('Aim at a highlighted mount', '对准高亮安装点') : mountHelp(p.model),
    }
  const { s, marker, mount } = best
  marker.active = true
  const candidate = fullPose(
    {
      ...p,
      mount,
      loose: undefined,
      free: undefined,
      grab: undefined,
      driver: undefined,
      joint: undefined,
      axis: undefined,
    },
    mountFrame(s.shape, s.frame, mount).multiply(s.fit),
  )
  return {
    markers,
    candidate,
    roll: s.shape.twist === true,
    valid: !marker.busy,
    label: marker.busy ? t('Mount occupied', '安装点已占用') : siteLabels[s.port](),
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
    if (error < 6 && depth > 0 && start !== host) choices.push({ part: host, marker, error, depth })
  }
  choices.sort((a, b) => a.error - b.error || a.depth - b.depth)
  const best = choices[cycle % choices.length]
  if (best) best.marker.active = true
  const label = best?.marker.busy
    ? t('Socket occupied', '接口已占用')
    : !markers.length
      ? t('Fit an adapter first', '请先安装光纤转接头')
      : start
        ? t('Connect other end', '连接另一端')
        : t('Choose first socket', '选择第一个接口')
  if (!best || best.marker.busy || !start)
    return { markers, label, socket: best?.part, valid: !!best && !best.marker.busy }
  const [source, target] =
    isFibreSource(start.model) && isFibreTarget(best.part.model) ? [start, best.part] : [best.part, start]
  const prior = replacing ? index.byId.get(replacing)?.fibre : undefined
  const links = prior?.links ?? suggestedLinks(board, source, target)
  const candidate = { ...source, fibre: { target: target.id, links, width: prior?.width ?? (3 as const) } }
  const route = fibreRoute(board, candidate)
  const valid = route?.status === 'connected'
  return {
    markers,
    valid,
    socket: best.part,
    candidate,
    label: valid ? t('Connect fibre', '连接光纤') : t('Check fibre length and bend', '检查光纤长度和弯曲'),
  }
}

const wrapRoll = (a: number) => ((a % (4 * half)) + 4 * half) % (4 * half)
export function turnMount(p: Part) {
  if (!p.mount || p.mount.twist === undefined) return
  return { ...p, turn: (p.turn + 1) % 4, mount: { ...p.mount, twist: wrapRoll(p.mount.twist + half) } }
}
function mountHelp(model: string) {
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
  for (const model of [...mountOnly, ...physicalTools]) {
    const s = site(board, host, model)
    if (
      s &&
      !host.empty &&
      (s.spacing !== Infinity || !occupied(board, s, { host: host.id, port: s.port }, ''))
    )
      options.push(model)
  }
  return options
}

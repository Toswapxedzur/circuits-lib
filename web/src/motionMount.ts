import { Matrix4, Quaternion, Vector3 } from 'three'
import kit from './motionKit.json'
import { swivelPose } from './driveKit'
import { carrier } from './bodyLoads'
import { isPivotBody } from './studTypes'
import { contacts } from './board'
import { poseOf } from './worldModel'
import { mountIndex, type Site } from './mounts'
import { t } from './i18n'
import type { Board, Part } from './types'
import type { MountShape } from './mountGeometry'

const group = (keys: string) => new Set(keys.split(' ').map((key) => 'motion_' + key))
const couplings = group('frame2 frame3 frame4 15 12')
const carriers = group('hub shaft0 6 18 gear 2 pulley shaft1 crank')
const deck = group('railway0 41 42 43 44')
export const deckLoads = group('frame1 13 bearing slide kart1 railway1')
const caps = new Set([...couplings, ...carriers, ...group('14 3 21 22')])
export const motionMounts = new Set([...caps, ...deck, ...group('frame0 axle belt rod road rail 27 29')])
const quarter = Math.PI / 2
const square: MountShape = { kind: 'point', twist: { min: 0, max: 3 * quarter, step: quarter } }
const point: MountShape = { kind: 'point' }
const tr = (x: number, y: number, z: number) => new Matrix4().makeTranslation(x, y, z)
const rx = (a: number) => new Matrix4().makeRotationX(a)
const ry = (a: number) => new Matrix4().makeRotationY(a)
const up = new Vector3(0, 1, 0)
const down = new Vector3(0, -1, 0)
type Mouth = { at: number[]; normal: number[]; depth: number }
const mouth = (y: number, n = -1, z = 0): Mouth => ({ at: [0, y, z], normal: [0, n, 0], depth: 4 })
function mouths(model: string): Mouth[] {
  if (model === 'motion_13') return [mouth(32, 1)]
  if (model === 'motion_22') return [mouth(27, 1)]
  // Captive 4px collar makes the rack pitch line one gear radius
  // below the center of a two-level pillar assembly.
  if (model === 'motion_3') return [mouth(4)]
  if (model === 'motion_2' || model === 'motion_6') return [mouth(4), mouth(4, -1, 48)]
  if (carriers.has(model)) return [mouth(4)]
  const entry = kit[model as keyof typeof kit]
  return entry && 'pillarMouths' in entry ? entry.pillarMouths : []
}
function stop(m: Mouth) {
  return new Vector3().fromArray(m.at).addScaledVector(new Vector3().fromArray(m.normal), -m.depth)
}
function align(from: Vector3, to: Vector3) {
  return new Matrix4().makeRotationFromQuaternion(new Quaternion().setFromUnitVectors(from, to))
}

// Mounts form a directed support tree. Keep the incoming mouth reserved
// and expose every other mouth in the fitting's current local frame.
export function motionSites(board: Board, host: Part, model: string): Site[] {
  const h = host.model
  const servo = h === 'servo_compact' || h === 'servo_heavy'
  if (
    (!h.startsWith('motion_') && !servo && model !== 'motion_29') ||
    host.loose ||
    (!motionMounts.has(model) && !deckLoads.has(model))
  )
    return []
  let base: Matrix4 | undefined
  const sites: Site[] = []
  const add = (port: string, local: Matrix4, fit = new Matrix4(), shape: MountShape = point) => {
    base ??= poseOf(board, host)
    const frame = swivelPose(board, host, base.clone(), port).multiply(local)
    sites.push({ host, port, frame, fit, shape, radius: 12, spacing: Infinity })
  }
  if (h === 'motion_14' && deckLoads.has(model)) {
    // Top studs are on a 12px square. A 24px foot seats on one pin,
    // extending outwards along either edge without covering another pin.
    const turn = board.runtime?.rotors[host.id]?.angle ?? 0
    const corners = [
      [-6, -6],
      [6, -6],
      [6, 6],
      [-6, 6],
    ]
    for (const [i, [x, z]] of corners.entries()) {
      add(
        'deck' + i,
        ry(turn)
          .multiply(tr(x, 31, z))
          .multiply(ry((1 - i) * quarter))
          .multiply(rx(-quarter)),
        rx(quarter).multiply(tr(12, 0, 0)),
        { kind: 'point', twist: { min: 0, max: quarter, step: quarter } },
      )
    }
  }
  // Studs on the caster point upwards. Address both underside sockets,
  // preserving the host's rotation and excluding any already pinned to a post.
  if (model === 'motion_29' && h !== 'motion_29' && !host.pins && !host.panel && !host.mount) {
    const pins = contacts({ ...host, x: 0, z: 0, turn: 0, yaw: 0 }, false)
    const count = Math.min(pins.length / 2, 10)
    for (let i = 0; i < count; i++)
      for (let j = i + 1; j < count; j++) {
        if (host.studs?.some((s) => s.pin === i || s.pin === j)) continue
        const x = pins[2 * i],
          z = pins[2 * i + 1]
        const dx = pins[2 * j] - x,
          dz = pins[2 * j + 1] - z
        if (Math.abs(Math.hypot(dx, dz) - 12) > 1e-6) continue
        add('caster' + i + j, tr(x + dx / 2, 0, z + dz / 2).multiply(ry(-Math.atan2(dz, dx))), tr(0, -5, 0))
      }
  }
  if (model === 'motion_frame0' && (couplings.has(h) || h === 'motion_frame1' || h === 'motion_13')) {
    mouths(h).forEach((m, i) => {
      if (host.mount?.port === 'cap' + i) return
      const n = new Vector3().fromArray(m.normal)
      add(
        'post' + i,
        align(up, n).setPosition(stop(m)).multiply(rx(-quarter)),
        rx(quarter).multiply(tr(0, -4, 0)),
        square,
      )
    })
  }
  if (h === 'motion_frame0' && caps.has(model)) {
    // Prefer the downward mouth, keeping uprights vertical by default.
    const list = mouths(model)
    const order = list.map((_, i) => i).sort((a, b) => list[a].normal[1] - list[b].normal[1])
    for (const i of order) {
      // The swivelling branch is an output, never a fixed support.
      if ((model === 'motion_frame4' && i === 2) || (model === 'motion_12' && i === 1)) continue
      const m = list[i]
      const local = align(new Vector3().fromArray(m.normal), down)
      const socket = stop(m).negate()
      add(
        'cap' + i,
        tr(0, 28, 0).multiply(rx(-quarter)),
        rx(quarter)
          .multiply(local)
          .multiply(tr(socket.x, socket.y, socket.z)),
        square,
      )
    }
  }
  if (h === 'motion_21' && model === 'motion_hub') {
    for (const [i, seat] of kit.motion_21.hubSeats.entries()) {
      const [x, y, z] = seat.at
      add('hub' + i, tr(x, y, z).multiply(ry(z < 0 ? Math.PI : 0)), tr(0, -20, 2.5))
    }
  }
  if (h === 'motion_hub' && (model === 'motion_road' || model === 'motion_rail')) {
    add('wheel', tr(0, 20, host.mount?.port.startsWith('cap') ? 11 : 0), tr(0, -20, 0))
  }
  if (h === 'motion_bearing' && model === 'motion_crank') add('arm', tr(0, 16, 12), tr(0, -16, 0))
  if (model === 'motion_axle' && (servo || h === 'motion_14')) {
    // Servo outputs point up. The turntable's blind input ends at Y24
    // under the deck, so a shaft must approach from below.
    const y = servo ? (h === 'servo_heavy' ? 22 : 20) : 24
    add('drive', tr(0, y, servo ? -6 : 0).multiply(rx(-quarter)), tr(0, -16, servo ? 24 : -24))
  }
  if (
    model === 'motion_axle' &&
    (carriers.has(h) || h === 'motion_bearing' || h === 'motion_5' || h === 'motion_shaft2')
  ) {
    const y = carriers.has(h) && host.mount?.port !== 'arm' ? 20 : 16
    const z =
      h === 'motion_2'
        ? 24
        : h === 'motion_5'
          ? 30
          : host.mount?.port === 'arm' || (h === 'motion_hub' && host.mount?.port.startsWith('hub'))
            ? 0
            : carriers.has(h)
              ? 11
              : 0
    // On a 2-stud span the motor pin projects 3.5 px beyond the nominal
    // stop. Leave it room while engaging the remaining square sleeve.
    if (h === 'motion_18') add('drive', tr(0, y, -12), tr(0, -16, 0))
    else if (h === 'motion_6' || h === 'motion_shaft0') {
      const gap = h === 'motion_6' ? 33 : 24
      const center = h === 'motion_6' ? 24 : 18.5
      add('drive', tr(0, y, center - gap), tr(0, -16, 0))
      add('driveB', tr(0, y, center + gap), tr(0, -16, 0))
    } else if (h === 'motion_5') {
      add('drive', tr(0, y, z), tr(0, -16, 0))
      add('driveB', tr(0, y, -z), tr(0, -16, 0))
    } else add('drive', tr(0, y, z), tr(0, -16, 0), { kind: 'line', u: { min: -20, max: 20 } })
  }
  if (h === 'motion_pulley' && model === 'motion_belt') {
    add('belt', tr(0, 20, 11), tr(30, -20, 0), square)
  }
  if (h === 'motion_crank' && model === 'motion_rod') {
    const boardBearing = host.mount?.port === 'arm'
    add('crank', tr(8, boardBearing ? 16 : 20, boardBearing ? 6 : 17), tr(0, -20, 0))
  }
  if (h === 'motion_railway1' && deck.has(model)) {
    add(
      'track',
      tr(0, 44, 0).multiply(rx(-quarter)),
      rx(quarter).multiply(tr(model === 'motion_43' ? 36 : 0, model === 'motion_44' ? 0 : -4, 0)),
      square,
    )
  }
  if (h === 'motion_42' && model === 'motion_27') add('points', tr(12, 0, -60))
  return sites
}

// Follow each fitting back to the moving assembly that determines its pose.
// A swivel outlet is a separate moving frame even on a fixed base.
export function supportRoot(board: Board, p: Part) {
  const index = mountIndex(board).byId
  for (let depth = 0; p.mount && depth < 32; depth++) {
    const host = index.get(p.mount.host)
    if (!host) return p.id
    if (
      (host.model === 'motion_14' && p.mount.port.startsWith('deck')) ||
      (host.model === 'motion_frame4' && p.mount.port === 'post2') ||
      (host.model === 'motion_12' && p.mount.port === 'post1') ||
      (host.model === 'motion_13' && p.mount.port === 'post0')
    )
      return host.id
    p = host
  }
  const root = carrier(board, p)
  return root.loose || isPivotBody(root) ? root.id : undefined
}
export function sameSupport(board: Board, a: Part, b: Part) {
  return supportRoot(board, a) === supportRoot(board, b)
}

export const multipleSupports = group('2 6 14 belt rod')
const close = (a: Vector3, b: Vector3) => a.distanceToSquared(b) < 0.01 ** 2
// Additional supports are identified by the actual fitted position, so
// moving/removing one invalidates the joint without persisting stale IDs.
export function secondarySupports(board: Board, p: Part): Part[] | undefined {
  if (!multipleSupports.has(p.model) || !p.mount) return []
  const design = board.runtime ? { ...board, runtime: undefined } : board
  const pose = poseOf(design, p)
  const others: Part[] = []
  const beam = p.model !== 'motion_belt' && p.model !== 'motion_rod'
  const model = beam ? 'motion_frame0' : p.model === 'motion_belt' ? 'motion_pulley' : 'motion_slide'
  const targets = beam
    ? mouths(p.model).flatMap((m, i) => (p.mount!.port === 'cap' + i ? [] : [stop(m)]))
    : [p.model === 'motion_belt' ? new Vector3(30, 20, 0) : new Vector3(28, 20, 0)]
  const pin = beam
    ? new Vector3(0, 28, 0)
    : model === 'motion_pulley'
      ? new Vector3(0, 20, 11)
      : new Vector3(0, 16, 6)
  const axis = beam ? up : new Vector3(0, 0, 1)
  const normal = axis.clone().transformDirection(pose)
  for (const target of targets) {
    target.applyMatrix4(pose)
    const other = board.parts.find((q) => {
      if (q.model !== model || q.id === p.mount?.host || q.loose || others.includes(q)) return false
      const frame = poseOf(design, q)
      if (!close(target, pin.clone().applyMatrix4(frame)) || !sameSupport(board, p, q)) return false
      const dot = normal.dot(axis.clone().transformDirection(frame))
      if ((beam ? dot : Math.abs(dot)) < 0.99999) return false
      return !mountIndex(board)
        .children.get(q.id)
        ?.some(
          (child) =>
            child.id !== p.id && (beam ? child.mount!.port.startsWith('cap') : child.model === p.model),
        )
    })
    if (!other) return
    others.push(other)
  }
  return others
}

// A second pulley, slider or post may be reserved even when the
// primary fitting lives elsewhere in the support tree.
const reservations = new WeakMap<Part[], Map<string, string[]>>()
export function reserved(board: Board, host: string, id: string) {
  let index = reservations.get(board.parts)
  if (!index) {
    index = new Map()
    for (const q of board.parts) {
      if (!multipleSupports.has(q.model)) continue
      for (const secondary of secondarySupports(board, q) ?? []) {
        const owners = index.get(secondary.id) ?? []
        owners.push(q.id)
        index.set(secondary.id, owners)
      }
    }
    reservations.set(board.parts, index)
  }
  return index.get(host)?.some((owner) => owner !== id) ?? false
}
export function supported(board: Board, p: Part) {
  if (!multipleSupports.has(p.model)) return true
  const extra = secondarySupports(board, p)
  return !!extra && !extra.some((q) => reserved(board, q.id, p.id))
}

export function motionHelp(model: string) {
  if (model === 'motion_frame0') return t('Fit a board foot or a joint first', '请先安装底脚或接头')
  if (model === 'motion_belt') return t('Use two pulleys five studs apart', '安装两个间隔五个柱距的带轮')
  if (model === 'motion_rod')
    return t('Fit a crank and slide three studs apart', '安装间隔三个柱距的曲柄和滑台')
  if (model === 'motion_14') return t('Use four posts on a two-stud square', '用四根立柱围成边长两格的方形')
  if (model === 'motion_2' || model === 'motion_6')
    return t('Use two posts four studs apart', '安装两根间隔四个柱距的立柱')
  if (model === 'motion_road' || model === 'motion_rail') return t('Fit a wheel hub first', '请先安装轮毂')
  if (model === 'motion_axle') return t('Fit a bearing or journal first', '请先安装轴承')
  if (model === 'motion_29')
    return t('Fit under two free sockets six layers up', '安装在六层高的两个空插座下方')
  if (model === 'motion_27') return t('Fit a turnout first', '请先安装道岔')
  if (deck.has(model)) return t('Fit a track stand first', '请先安装轨道支架')
  return t('Attach a pillar to a board foot first', '请先在底脚上安装立柱')
}

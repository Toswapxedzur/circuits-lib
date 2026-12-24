import { kitRotor, seatKitPhases } from './driveKit'
import { validJoints } from './studFit'
import { isPivotBody } from './studTypes'
import { componentFrame, faceMatrix } from './panelPose'
import { validPanel } from './panels'
import { mountIndex, mountedPose, validateMounts } from './mounts'
import { interfaces } from './interfaces'
import { Matrix4, Quaternion, Vector3 } from 'three'
import { isFibreSource, isFibreTarget } from './fibre'
import { drivePrograms, airOptions, beamWidthRange, limits } from './dynamics'
import { initialBody, massProp } from './geometry/colliders'
import type { Board, BodyState, Part, PhysicalState } from './types'

// Relative density, dry friction and restitution in board units.
const materials = {
  plastic: [1, 0.55, 0.18],
  steel: [6.5, 0.38, 0.3],
  glass: [2.1, 0.42, 0.25],
  rubber: [0.95, 1.2, 0.72],
  wood: [0.55, 0.64, 0.21],
}
const surface = (p: Part) => materials[p.material ?? (p.model === 'battery_cell' ? 'steel' : 'plastic')]
export function massOf(p: Part) {
  return (
    p.mass ??
    (p.model === 'battery_cell'
      ? 1.2
      : Math.min(50, Math.max(0.05, massProp(p.model, p.empty, p.panel).mass * surface(p)[0])))
  )
}
export const frictionOf = (p: Part) => p.friction ?? surface(p)[1]
export const restitutionOf = (p: Part) => p.restitution ?? surface(p)[2]
export const builtIn = (p: Part) =>
  kitRotor(p.model) ||
  [
    'motor',
    'slowmotor',
    'fan',
    'generator',
    'servo_b',
    'servo_f',
    'servo_compact',
    'servo_heavy',
    'winch',
  ].includes(p.model)
const one = new Vector3(1, 1, 1)
export function bodyMatrix(body: BodyState) {
  return new Matrix4().compose(
    new Vector3(...body.position),
    new Quaternion(...body.rotation).normalize(),
    one,
  )
}
export function cellPose(board: Board, p: Part) {
  if (p.ejected) return bodyMatrix(board.runtime?.bodies[p.id] ?? initialBody(board, p))
}
export function poseOf(board: Board, p: Part) {
  const jointBody = isPivotBody(p) && !p.ejected && board.runtime?.bodies[p.id]
  const root = jointBody
    ? bodyMatrix(jointBody)
    : (mountedPose(board, p) ??
      (p.loose
        ? bodyMatrix(board.runtime?.bodies[p.id] ?? initialBody(board, p))
        : new Matrix4()
            .makeRotationY((p.turn * Math.PI) / 2 + (p.yaw ?? 0))
            .setPosition(p.x + (p.panelOffset?.[0] ?? 0), p.y, p.z + (p.panelOffset?.[1] ?? 0))))
  const support = p.studs?.[0]?.support
  const parent = support && mountIndex(board).byId.get(support)
  if (!jointBody && parent && board.runtime?.bodies[parent.id])
    root.premultiply(componentFrame(board, parent))
  else if (!jointBody && p.boardId && !p.mount && !p.loose) {
    const host = mountIndex(board).byId.get(p.boardId)
    if (host?.model === 'baseboard' && !host.boardId && !host.mount)
      root.premultiply(faceMatrix(board, host, p.under))
  }
  const rotor = board.runtime?.rotors[p.id]
  if (rotor && !builtIn(p)) {
    const m = new Matrix4()
    root.multiply(
      p.axis === 'x'
        ? m.makeRotationX(rotor.angle)
        : p.axis === 'z'
          ? m.makeRotationZ(rotor.angle)
          : m.makeRotationY(rotor.angle),
    )
  }
  return root
}
export function spinOf(board: Board, p: Part) {
  const rotor = board.runtime?.rotors[p.id]
  if (rotor && builtIn(p)) return rotor.angle / (2 * Math.PI)
}

// A new cross-board constraint can bring a moving assembly exactly back
// to its authored pose. Comparing serialized poses alone would keep the old
// runtime position until the next tick (or indefinitely while paused).
function newlySeated(board: Board, old?: Map<string, Part>) {
  const affected = new Set<string>()
  if (!old) return affected
  const index = mountIndex(board)
  const links = new Map<string, Part[]>()
  for (const q of board.parts) {
    if (!q.studs?.some((s) => s.boardId !== q.boardId)) continue
    const prior = old.get(q.id)
    const added = q.studs.some(
      (s) =>
        !prior?.studs?.some(
          (t) =>
            t.pin === s.pin &&
            t.boardId === s.boardId &&
            t.under === s.under &&
            t.x === s.x &&
            t.y === s.y &&
            t.z === s.z,
        ),
    )
    for (const s of q.studs) {
      if (!s.boardId || !index.byId.get(s.boardId)?.loose) continue
      if (!links.has(s.boardId)) links.set(s.boardId, [])
      links.get(s.boardId)!.push(q)
      if (added) affected.add(s.boardId)
    }
  }
  for (const id of affected)
    for (const q of links.get(id) ?? []) {
      affected.add(q.id)
      for (const s of q.studs!) if (s.boardId && links.has(s.boardId)) affected.add(s.boardId)
    }
  return affected
}
export function reconcile(board: Board, runtime?: PhysicalState, previous?: Board): PhysicalState {
  const next: PhysicalState = { bodies: {}, rotors: {}, reeds: {} }
  const old = previous && new Map(previous.parts.map((p) => [p.id, p]))
  const rig = interfaces(board.parts)
  const seated = newlySeated(board, old)
  for (const p of board.parts) {
    const q = old?.get(p.id)
    const same =
      !old ||
      (q &&
        p.model === q.model &&
        p.x === q.x &&
        p.y === q.y &&
        p.z === q.z &&
        p.turn === q.turn &&
        p.yaw === q.yaw &&
        JSON.stringify(p.releaseRotation) === JSON.stringify(q.releaseRotation) &&
        p.boardId === q.boardId &&
        p.under === q.under &&
        JSON.stringify(p.panelOffset) === JSON.stringify(q.panelOffset))
    if (flexible(p)) {
      const unchanged =
        !previous || (q && flexible(q) && cableLayoutKey(previous, q) === cableLayoutKey(board, p))
      ;(next.cords ??= {})[p.id] = unchanged ? (runtime?.cords?.[p.id] ?? 0) : 0
    }
    if (
      runtime?.instruments?.[p.id] &&
      (!old || (q?.model === p.model && q.pan === p.pan && q.tilt === p.tilt))
    )
      (next.instruments ??= {})[p.id] = runtime.instruments[p.id]
    const hinged = isPivotBody(p)
    if (p.loose || p.ejected || hinged) {
      const host = p.boardId ? mountIndex(board).byId.get(p.boardId) : undefined
      const original = host && old?.get(host.id)
      const shifted =
        host &&
        original &&
        (host.x !== original.x ||
          host.y !== original.y ||
          host.z !== original.z ||
          host.turn !== original.turn ||
          host.yaw !== original.yaw ||
          host.loose !== original.loose ||
          (p.under && host.panel?.rows !== original.panel?.rows) ||
          JSON.stringify(host.panelOffset) !== JSON.stringify(original.panelOffset))
      const keep =
        !old ||
        (p.ejected
          ? q?.ejected
          : !seated.has(p.id) &&
            same &&
            (hinged ? !shifted && JSON.stringify(q?.studs) === JSON.stringify(p.studs) : q?.loose))
      const body = (next.bodies[p.id] = (keep && runtime?.bodies[p.id]) || initialBody(board, p))
      // Detached parts reserve their original post but launch from its current frame.
      if (p.studs?.[0]?.support && !keep && runtime?.bodies[p.studs[0].support]) {
        const pose = componentFrame(
          { ...board, runtime },
          mountIndex(board).byId.get(p.studs[0].support)!,
        ).multiply(
          new Matrix4().makeRotationY((p.turn * Math.PI) / 2 + (p.yaw ?? 0)).setPosition(p.x, p.y, p.z),
        )
        body.position = new Vector3().setFromMatrixPosition(pose).toArray()
        body.rotation = new Quaternion().setFromRotationMatrix(pose).toArray()
      } else if (p.boardId && (!keep || !runtime?.bodies[p.id])) {
        if (host?.panel) {
          const frame = faceMatrix(
            { ...board, runtime: shifted || seated.has(host.id) ? undefined : runtime },
            host,
            p.under,
          )
          const rot = new Quaternion().setFromRotationMatrix(frame)
          body.position = new Vector3(...body.position).applyMatrix4(frame).toArray()
          body.rotation = new Quaternion(...body.rotation).premultiply(rot).normalize().toArray()
          body.velocity = new Vector3(...body.velocity).applyQuaternion(rot).toArray()
        }
      }
      // Releasing an attachment starts at the last live mating frame. A deliberate
      // drop somewhere else has a new design origin and uses it instead.
      if (p.free && same && q?.mount && previous) {
        const pose = poseOf({ ...previous, runtime }, q)
        const carrier = runtime?.bodies[q.mount.host]
        body.position = new Vector3().setFromMatrixPosition(pose).toArray()
        body.rotation = new Quaternion().setFromRotationMatrix(pose).normalize().toArray()
        if (carrier) {
          const host = old!.get(q.mount.host)!
          const center = new Vector3(...massProp(host.model).center)
            .applyQuaternion(new Quaternion(...carrier.rotation))
            .add(new Vector3(...carrier.position))
          const arm = new Vector3(...massProp(p.model).center).applyMatrix4(pose).sub(center)
          body.angular = [...carrier.angular]
          body.velocity = new Vector3(...carrier.angular)
            .cross(arm)
            .add(new Vector3(...carrier.velocity))
            .clampLength(0, 1e6)
            .toArray()
        } else if (runtime?.rotors[p.id]) body.angular = [0, runtime.rotors[p.id].speed, 0]
      }
    }
    if (builtIn(p) || rig.members.has(p.id))
      next.rotors[p.id] = (same && runtime?.rotors[p.id]) || { angle: 0, speed: 0, torque: 0 }
    if (
      p.tripCurrent &&
      runtime?.tripped?.[p.id] &&
      (!old || (q?.model === p.model && p.tripCurrent === q.tripCurrent))
    )
      (next.tripped ??= {})[p.id] = true
    if (p.model === 'reed' && same && runtime?.reeds[p.id] !== undefined)
      next.reeds[p.id] = runtime.reeds[p.id]
  }
  // A newly seated keyed hub inherits the shaft phase. Disengaging removes
  // the derived rotor without persisting an invisible driver reference.
  for (const edge of rig.edges)
    if (edge.kind === 'shaft') {
      const shaft = next.rotors[edge.a.id]
      const hub = next.rotors[edge.b.id]
      next.rotors[edge.b.id] = { ...hub, angle: shaft.angle * edge.ratio, speed: shaft.speed * edge.ratio }
    }
  seatKitPhases(rig, next.rotors)
  return next
}
const record = (value: unknown) => value !== null && typeof value === 'object' && !Array.isArray(value)
const bounded = (value: unknown, [lo, hi]: readonly number[]) =>
  typeof value === 'number' && Number.isFinite(value) && value >= lo && value <= hi
const hexColor = (value: unknown) => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)
const vector = (value: unknown, range: readonly number[], n = 3) =>
  Array.isArray(value) && value.length === n && value.every((v) => bounded(v, range))
function check(valid: unknown, field: string): asserts valid {
  if (!valid) throw Error('Invalid physical ' + field)
}

const choices = {
  material: Object.keys(materials),
  joint: ['shaft', 'gear', 'hinge', 'spring'],
  axis: ['x', 'y', 'z'],
  filter: ['red', 'green', 'blue'],
  tint: ['red', 'green', 'blue', 'white'],
}
import { cableLayoutKey, validLeads, flexible } from './cables'
export function validateDynamics(board: Board) {
  validateMounts(board)
  check(validLeads(board) < 0, 'cable length or attachment')
  for (const p of board.parts)
    if (p.group !== undefined)
      check(board.mode === '3d' && typeof p.group === 'string' && /^[\w-]{1,64}$/.test(p.group), 'group')
  check(board.runtime === undefined, 'state on design')
  const snap = board.mode === '3d'
  if (board.air !== undefined) check(snap && airOptions.includes(board.air), 'air')
  if (board.plateFilter !== undefined) check(snap && hexColor(board.plateFilter), 'plate filter')
  for (const k of [
    'plateReflectivity',
    'plateRoughness',
    'plateOpacity',
    'plateAbsorption',
    'plateIndex',
  ] as const)
    if (board[k] !== undefined) check(snap && bounded(board[k], limits[k]), k)
  for (const k of ['wind', 'flow'] as const)
    if (board[k] !== undefined) check(snap && vector(board[k], limits[k]), k)
  if (board.pressure !== undefined) check(snap && bounded(board.pressure, limits.pressure), 'air pressure')
  if (board.waterLevel !== undefined)
    check(snap && bounded(board.waterLevel, limits.waterLevel), 'water level')
  if (board.showFields !== undefined) check(snap && typeof board.showFields === 'boolean', 'overlay')
  const byId = new Map(board.parts.map((p) => [p.id, p]))
  check(board.noBase === undefined || (snap && board.noBase === true), 'baseboard')
  let cells = 0
  for (const p of board.parts) {
    if (p.program !== undefined || p.out1 !== undefined || p.out2 !== undefined) {
      check(
        snap && p.model === 'motion_73' && (p.program === undefined || drivePrograms.includes(p.program)),
        'drive program',
      )
      for (const output of [p.out1, p.out2])
        if (output !== undefined) check(bounded(output, [-1, 1]), 'drive command')
    }
    if (p.yaw !== undefined)
      check(snap && typeof p.yaw === 'number' && Math.abs(p.yaw) <= Math.PI && !p.mount && !p.lead, 'yaw')
    if (p.releaseRotation !== undefined)
      check(
        snap &&
          (!!p.free || p.studs?.length === 0) &&
          vector(p.releaseRotation, [-1.001, 1.001], 4) &&
          Math.abs(Math.hypot(...p.releaseRotation) - 1) <= 0.0001,
        'release rotation',
      )
    if (p.panelOffset !== undefined)
      check(
        snap && !!p.panel && vector(p.panelOffset, p.loose ? [-100000, 100000] : [-12, 12], 2),
        'panel offset',
      )
    if (p.studs !== undefined)
      check(
        snap &&
          Array.isArray(p.studs) &&
          !p.mount &&
          !p.panel &&
          !p.loose &&
          !p.lead &&
          validJoints(board, p),
        'stud joints',
      )
    if (p.model === 'baseboard') {
      check(
        snap &&
          !!p.panel &&
          validPanel(p.panel) &&
          !p.boardId &&
          !p.under &&
          !p.mount &&
          !p.free &&
          !p.ejected &&
          !p.lead &&
          !p.driver &&
          !p.joint &&
          (p.panel.fixed ? !p.loose && p.y === 0 : !!p.loose && p.y >= (p.panel.faces === 2 ? 1 : 0)),
        'baseboard',
      )
      cells += p.panel!.cols * p.panel!.rows
      check(cells <= 100000, 'board size')
    } else check(p.panel === undefined, 'baseboard')
    if (p.boardId !== undefined || p.under !== undefined) {
      const host = byId.get(p.boardId!)
      check(
        snap &&
          host?.model === 'baseboard' &&
          !p.mount &&
          !p.free &&
          (p.under === undefined || (p.under === true && host.panel?.faces === 2)),
        'board attachment',
      )
    }
  }
  const occupied = new Set<string>()
  const linked = new Set<string>()
  for (const p of board.parts) {
    for (const k of [
      'pan',
      'tilt',
      'opacity',
      'reflectivity',
      'roughness',
      'absorption',
      'power',
      'tripCurrent',
      'mass',
      'friction',
      'restitution',
      'ratio',
      'inertia',
      'load',
      'stiffness',
      'magnetic',
      'coil',
      'area',
      'lift',
      'brightness',
      'refractiveIndex',
    ] as const)
      if (p[k] !== undefined) check(snap && bounded(p[k], limits[k]), k)
    for (const k of Object.keys(choices) as (keyof typeof choices)[])
      if (p[k] !== undefined) check(snap && choices[k].includes(p[k]!), k)
    for (const k of ['loose', 'motor', 'empty', 'reset'] as const)
      if (p[k] !== undefined) check(snap && typeof p[k] === 'boolean', k)
    if (p.cranking !== undefined)
      check(snap && p.model === 'generator' && p.cranking === true && (p.control ?? 0) > 0, 'hand crank')
    if (p.power !== undefined) check(Number.isInteger(p.power), 'lens power')
    if (p.color !== undefined) check(snap && hexColor(p.color), 'color')
    if (p.beamWidth !== undefined || p.sourceSize !== undefined) {
      const range = beamWidthRange(p.model)
      check(snap && range, 'emitter')
      if (p.beamWidth !== undefined) check(bounded(p.beamWidth, range), 'beam width')
      if (p.sourceSize !== undefined) check(bounded(p.sourceSize, limits.sourceSize), 'source radius')
    }
    if (p.fibre !== undefined) {
      check(snap && record(p.fibre) && Object.keys(p.fibre).length === 3 && isFibreSource(p.model), 'fibre')
      const { target, width, links } = p.fibre
      check(
        isFibreTarget(byId.get(target)?.model ?? '') &&
          target !== p.id &&
          !occupied.has(p.id) &&
          !occupied.has(target),
        'fibre socket. Include both ends of the link',
      )
      check(
        Number.isInteger(width) &&
          bounded(width, [1, 4]) &&
          Number.isInteger(links) &&
          bounded(links, [3, 128]),
        'fibre dimensions',
      )
      occupied.add(target)
      occupied.add(p.id)
    }
    if (p.impulse !== undefined) check(snap && vector(p.impulse, limits.impulse), 'impulse')
    check(!((p.loose || isPivotBody(p)) && p.ejected), 'release')
    if (p.driver !== undefined)
      check(snap && typeof p.driver === 'string' && byId.has(p.driver), 'driver. Include the linked part')
  }
  // Avoid recursion and quadratic walks through long gear chains.
  for (const p of board.parts) {
    const path = new Set<string>()
    let node = p
    while (node.driver && !linked.has(node.id)) {
      check(!path.has(node.id), 'driver loop')
      path.add(node.id)
      node = byId.get(node.driver)!
    }
    for (const id of path) linked.add(id)
  }
}
export function validateRuntime(board: Board, runtime?: PhysicalState) {
  if (runtime === undefined) return
  check(
    board.mode === '3d' &&
      record(runtime) &&
      Object.keys(runtime).length ===
        3 +
          Number(runtime.cords !== undefined) +
          Number(runtime.tripped !== undefined) +
          Number(runtime.instruments !== undefined) &&
      record(runtime.bodies) &&
      record(runtime.rotors) &&
      record(runtime.reeds),
    'state',
  )
  const parts = new Map(board.parts.map((p) => [p.id, p]))
  if (runtime.cords !== undefined) {
    check(record(runtime.cords), 'cables')
    for (const [id, n] of Object.entries(runtime.cords))
      check(
        parts.has(id) && flexible(parts.get(id)!) && Number.isInteger(n) && n >= 0 && n <= 48,
        'cable time',
      )
  }
  if (runtime.instruments !== undefined) {
    check(record(runtime.instruments), 'instruments')
    for (const [id, values] of Object.entries(runtime.instruments)) {
      check(parts.has(id) && record(values) && Object.keys(values).length <= 32, 'instrument')
      for (const [name, n] of Object.entries(values))
        check(
          /^[a-zA-Z0-9_-]{1,64}$/.test(name) && !(name in Object.prototype) && bounded(n, [-1e12, 1e12]),
          'instrument value',
        )
    }
  }
  if (runtime.tripped !== undefined) {
    check(record(runtime.tripped), 'trip state')
    for (const [id, value] of Object.entries(runtime.tripped))
      check(parts.get(id)?.tripCurrent && value === true, 'trip')
  }
  for (const [id, b] of Object.entries(runtime.bodies)) {
    const p = parts.get(id)
    check(
      (p?.loose || p?.ejected || (p && isPivotBody(p))) &&
        record(b) &&
        Object.keys(b).length === 4 &&
        vector(b.position, [-1e8, 1e8]) &&
        vector(b.velocity, [-1e6, 1e6]) &&
        vector(b.angular, [-1e5, 1e5]) &&
        vector(b.rotation, [-1.001, 1.001], 4) &&
        Math.abs(Math.hypot(...b.rotation) - 1) <= 0.0001,
      'body',
    )
  }
  for (const [id, r] of Object.entries(runtime.rotors))
    check(
      parts.has(id) &&
        record(r) &&
        Object.keys(r).length === 3 &&
        [r.angle, r.speed, r.torque].every((v) => bounded(v, [-1e6, 1e6])),
      'rotor',
    )
  for (const [id, value] of Object.entries(runtime.reeds))
    check(parts.get(id)?.model === 'reed' && typeof value === 'boolean', 'reed')
}

import * as T from 'three'
import type { Board, Device, Part, Reading } from './types'
import { elevation } from './render/models'
import { focalLength, panelOutput, splitRatio } from './opticalParts'
import { standSpec } from './stands'
import { signalColor } from './partState'
import { acceptsFibreBeam, fibreRoute, type FibreRoute } from './fibre'
import { Grid, LightGeometry, type Aperture, type Hit } from './lightGeometry'
import { poseOf } from './worldModel'
export type { Hit } from './lightGeometry'

export const powered = (r?: Reading) => Math.abs(r?.current ?? 0) > 1e-4
export const brightness = (p: Part) => p.brightness ?? 1

const heights = new Map<string, number>([
  ['led', 10],
  ['led_green', 10],
  ['rgb', 10],
  ['lamp', 8],
  ['lamp_3v', 8],
  ['lamp_6v', 8],
  ['laser', 11.5],
  ['spotlight', 15.5],
  ['signal', 10.5],
])

const signals = {
  red: { x: -6, rgb: [1, 52 / 255, 55 / 255] },
  amber: { x: 0, rgb: [1, 173 / 255, 17 / 255] },
  green: { x: 6, rgb: [16 / 255, 218 / 255, 120 / 255] },
}
export function lightSourceId(board: Board, p: Part) {
  const lens = p.model === 'signal' && signalColor(board, p)
  return lens && lens !== 'red' ? p.id + '~' + lens : p.id
}
const offset = new T.Matrix4()
export function sourcePose(p: Part, out: T.Matrix4, board?: Board) {
  if (board) out.copy(poseOf(board, p))
  else out.makeRotationY((p.turn * Math.PI) / 2).setPosition(p.x, p.y, p.z)
  out.multiply(offset.makeTranslation(0, heights.get(p.model) ?? 0, 0))
  if (p.model === 'laser' || p.model === 'spotlight') {
    out.multiply(offset.makeRotationX((-elevation(p) * Math.PI) / 180))
    out.multiply(offset.makeTranslation(0, 0, p.model === 'laser' ? 3.5 : 6.5))
  } else if (p.model === 'signal') {
    const lens = board && signalColor(board, p)
    out.multiply(offset.makeTranslation(lens ? signals[lens].x : 0, 0, 3.5))
    out.multiply(offset.makeRotationX(Math.PI / 2))
  }
  return out
}

const primaries = { red: [1, 0, 0], green: [0, 1, 0], blue: [0, 0, 1], white: [1, 1, 1] }
export function emission(p: Part, board?: Board) {
  if (!heights.has(p.model)) return
  if (p.model === 'signal') {
    const lens = board && signalColor(board, p)
    return lens && signals[lens].rgb
  }
  if (p.tint) return primaries[p.tint]
  if (p.model === 'rgb') return new T.Color().setHSL(p.control ?? 0, 1, 0.55).toArray()
  if (p.model === 'led_green') return [0.18, 1, 0.32]
  if (p.model === 'laser' || p.model === 'led') return [1, 0.15, 0.1]
  return [1, 0.72, 0.28]
}

// The unfiltered reference measures total normalized source power. A filter
// admits the fraction in one channel, so the three readings sum to that power.
function response(p: Part, color: number[]) {
  if (!p.filter) return 1
  const channel = p.filter === 'red' ? 0 : p.filter === 'green' ? 1 : 2
  return color[channel] / (color[0] + color[1] + color[2])
}

export const beamRange = 240
export const spotRange = 120
export const attenuation = { distance: 28, ledFloor: 0.76, ledKnee: 0.5 } as const
export const lightRange = (p: Part) =>
  p.model === 'spotlight' ? spotRange : p.model === 'laser' ? 6 : p.model.startsWith('lamp') ? 100 : 68
export const beamWidth = (p: Part) => p.beamWidth ?? 42
function spread(half: number) {
  return { inner: Math.cos((half * 4) / 7), outer: Math.cos(half) }
}
export const cone = (p: Part) => spread((beamWidth(p) * Math.PI) / 360)

export interface Light {
  part: Part
  pose: T.Matrix4
  color: number[]
  power: number
  range: number
  kind: 'spot' | 'bulb' | 'led' | 'laser' | 'bounce'
  inner: number
  outer: number
  depth: number
}
type Path = { points: T.Vector3[]; color: number[] }
export type Segment = Hit & Path & { origin: T.Vector3; power: number }
export type Route = Path & { weight: number }
type Projector = Light & Path & { origin: T.Vector3; axis: T.Vector3; via?: Part }
type Transport = { lights: Projector[]; segments: Segment[] }
const vec = () => new T.Vector3()
const forward = new T.Vector3(0, 0, 1)
function oriented(point: T.Vector3, axis: T.Vector3) {
  return new T.Matrix4()
    .makeRotationFromQuaternion(new T.Quaternion().setFromUnitVectors(forward, axis))
    .setPosition(point)
}

// Same directional profiles and finite falloff as the local-light shader.
// Axis and distance are measured from the most recent leg of a path.
function incident(light: Projector, axis: T.Vector3, d: number) {
  const { kind, range, power, inner, outer } = light
  if (d >= range || d < 0.001) return 0
  const edge = power * (1 - (d / range) ** 2) ** 2
  const cosine = light.axis.dot(axis)
  if (kind === 'spot') return edge * T.MathUtils.smoothstep(cosine, outer, inner)
  const { distance, ledFloor, ledKnee } = attenuation
  const falloff = edge / (1 + (d / distance) ** 2)
  if (kind === 'led')
    return falloff * (ledFloor + (1 - ledFloor) * T.MathUtils.smoothstep(cosine, -1, ledKnee))
  return kind === 'bounce' ? falloff * Math.max(0, cosine) : falloff
}

type Branch = { axis: T.Vector3; efficiency: number; color?: number[] }
function branches(pane: Aperture, point: T.Vector3, incoming: T.Vector3, color: number[]): Branch[] {
  const { part, normal, center } = pane
  const stand = standSpec(part.model)
  if (part.model === 'lens' || stand?.tube) {
    // Paraxial lensmaker equation. The control gives focal length for glass
    // of index 1.5. Keep its curvature fixed as the optical density changes.
    const n = stand ? 1.5 : (part.refractiveIndex ?? 1.5)
    const bend = (Math.abs(incoming.dot(normal)) * (n - 1)) / (0.5 * focalLength(part))
    const axis = incoming.clone().addScaledVector(point.clone().sub(center), -bend).normalize()
    return [{ axis, efficiency: 0.94 }]
  }
  const axis = incoming.clone().reflect(normal)
  if (stand) {
    const output = panelOutput(part, color)
    return [
      { axis, efficiency: output.reflect, color: output.color },
      { axis: incoming, efficiency: output.transmit, color: output.color },
    ]
  }
  if (part.model === 'collimator') return []
  if (part.model === 'mirror') return [{ axis, efficiency: 0.92 }]
  const ratio = splitRatio(part)
  return [
    { axis, efficiency: 0.9 * ratio },
    { axis: incoming, efficiency: 0.9 * (1 - ratio) },
  ]
}

function detector(model: string) {
  return model === 'photo' || model === 'photodiode' || model === 'solar_panel'
}
export function onDetector(q: T.Vector3, kind: string) {
  if (kind === 'photo') return q.y >= 5.99 && Math.abs(q.x) <= 6.51 && Math.abs(q.z) <= 4.51
  if (kind === 'photodiode') return q.y >= 7.99 && Math.abs(q.x) <= 2.51 && Math.abs(q.z) <= 2.51
  return kind === 'solar_panel' && q.y >= 4.99 && Math.abs(q.x) <= 12.51 && Math.abs(q.z + 3) <= 15.51
}

const lobes = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
]
const samples = [[0, 0], ...lobes]
const reflectance = { plastic: 0.22, wood: 0.16, rubber: 0.06, steel: 0.12, glass: 0.04 }
const threshold = 0.001
const maxLights = 13
const epsilon = 0.003

// Reflect a polished face or split at a glass interface. Normals always
// point back into the incident medium. Use Snell's law for the direction
// and Schlick's approximation for the reflected share of the incident flux.
function interfaceRays(geometry: LightGeometry, hit: Hit, incoming: T.Vector3): Branch[] {
  const { part, normal, point } = hit
  if (!part || !normal || detector(part.model)) return []
  if (part.material === 'steel') return [{ axis: incoming.clone().reflect(normal), efficiency: 0.68 }]
  if (part.material !== 'glass') return []
  const before = geometry.inside(part, point.clone().addScaledVector(incoming, -epsilon))
  const after = geometry.inside(part, point.clone().addScaledVector(incoming, epsilon))
  const index = part.refractiveIndex ?? 1.5
  if (before === after || index === 1) return [{ axis: incoming, efficiency: 1 }]
  const reflected = incoming.clone().reflect(normal)
  const eta = before ? index : 1 / index
  const cosine = -incoming.dot(normal)
  const k = 1 - eta * eta * (1 - cosine * cosine)
  if (k < 0) return [{ axis: reflected, efficiency: 1 }]
  const axis = incoming
    .clone()
    .multiplyScalar(eta)
    .addScaledVector(normal, eta * cosine - Math.sqrt(k))
    .normalize()
  const f0 = ((index - 1) / (index + 1)) ** 2
  const f = f0 + (1 - f0) * (1 - Math.min(cosine, Math.sqrt(k))) ** 5
  return [
    { axis, efficiency: 1 - f },
    { axis: reflected, efficiency: f },
  ]
}

class Paths {
  private geometry: LightGeometry
  private sources = new Grid<{ part: Part; origin: T.Vector3; reach: number }>()
  private fibres = new Map<Part, FibreRoute>()
  private relays?: Grid<{ input: T.Vector3; output: T.Vector3 }>
  private cache = new Map<string, Transport>()
  private readings = new Map<string, Map<string, Route[]>>()
  private sunlight = new Map<string, number>()
  constructor(private board: Board) {
    this.geometry = new LightGeometry(board)
    for (const p of board.parts) {
      if (p.loose || board.runtime?.tripped?.[p.id] || (!heights.has(p.model) && !p.fibre)) continue
      const fibre = p.fibre && fibreRoute(board, p)
      const connected = fibre?.status === 'connected'
      if (connected) this.fibres.set(p, fibre)
      const origin = connected
        ? fibre.output
          ? vec().setFromMatrixPosition(fibre.output)
          : fibre.ends[1].at
        : vec().setFromMatrixPosition(sourcePose(p, new T.Matrix4(), board))
      if (connected && p.model === 'collimator') {
        this.relays ??= new Grid()
        this.relays.insert({ input: fibre.ends[0].at, output: origin }, origin)
      } else if (heights.has(p.model) && brightness(p) > 0) {
        const reach = connected || p.model === 'laser' ? beamRange + 24 : lightRange(p)
        this.sources.insert({ part: p, origin, reach }, origin)
      }
    }
  }

  // Search from free-space exits, so long fibres can bridge a distance
  // greater than the beam range. Visit each relay at most once per search.
  private candidates(center: T.Vector3) {
    const targets = new Set([center])
    const sources = new Set<Part>()
    for (const at of targets) {
      for (const { part, origin, reach } of this.sources.around(at, beamRange + 24))
        if (origin.distanceTo(at) <= reach) sources.add(part)
      for (const { input, output } of this.relays?.around(at, beamRange + 24) ?? [])
        if (output.distanceTo(at) <= beamRange + 24) targets.add(input)
    }
    return sources
  }

  private redirect(light: Projector, fibre: FibreRoute, beam: boolean): Projector {
    const end = fibre.ends[1]
    // A fitted diode is coupled at its top face. Start just outside the
    // sensor and let the usual surface and wavelength tests take the ray.
    const pose =
      fibre.output ?? oriented(end.at.clone().addScaledVector(end.axis, 0.2), end.axis.clone().negate())
    const origin = vec().setFromMatrixPosition(pose)
    return {
      ...light,
      kind: beam ? 'laser' : 'spot',
      pose,
      axis: vec().setFromMatrixColumn(pose, 2),
      origin,
      power: light.power * fibre.efficiency,
      range: beam ? 6 : fibre.output ? beamRange : 4,
      points: [...light.points, ...fibre.points, origin],
      depth: light.depth + 1,
      via: fibre.target,
      ...spread(0.06),
    }
  }
  detector(p: Part) {
    const center = p.model === 'solar_panel' ? vec().set(0, 5, -3) : vec().setY(p.model === 'photo' ? 8 : 13)
    return center.applyMatrix4(poseOf(this.board, p))
  }
  background(p: Part) {
    return (this.board.ambient ?? 1) * (p.control ?? 1) * (p.model === 'solar_panel' ? this.solar(p) : 1)
  }
  solar(p: Part) {
    const cached = this.sunlight.get(p.id)
    if (cached !== undefined) return cached
    const sun = vec()
      .fromArray(this.board.sun ?? [0.5, 0.7071, 0.5])
      .normalize()
    const pose = poseOf(this.board, p)
    if (sun.dot(vec().setFromMatrixColumn(pose, 1)) <= 0) return 0
    const bounds = this.geometry.bounds
    const range = Math.min(bounds.getSize(vec()).length() + 1, (bounds.max.y - bounds.min.y + 1) / sun.y)
    let lit = 0
    for (const x of [-8.5, 0, 8.5])
      for (const z of [-13.5, -3, 7.5]) {
        const sample = vec().set(x, 5.2, z).applyMatrix4(pose)
        let hit = this.geometry.trace(sample, sun, range, p)
        let axis = sun,
          power = 1,
          color = primaries.white,
          remaining = range
        // Trace the direct sunlight sample backwards. A parallel glass plate
        // shifts the ray sideways but still admits the attenuated solar image.
        for (let i = 0; i < 16 && hit.surface && power >= threshold; i++) {
          remaining -= hit.distance
          if (remaining <= epsilon) break
          if (hit.aperture) {
            const through = branches(hit.aperture, hit.point, axis, color).find(
              (b) => b.axis.dot(hit.normal!) < 0,
            )
            if (!through) break
            power *= through.efficiency
            color = through.color ?? color
            axis = through.axis
          } else if (hit.part?.material === 'glass' && !hit.aperture) {
            const through = interfaceRays(this.geometry, hit, axis)[0]
            if (!through || through.axis.dot(hit.normal!) >= 0) break
            axis = through.axis
            power *= through.efficiency
          } else break
          hit = this.onward(hit.point, axis, remaining)
        }
        if (!hit.surface && axis.dot(sun) > 0.99999) lit += power
      }
    this.sunlight.set(p.id, lit / 9)
    return lit / 9
  }
  beam(p: Part) {
    return this.segments(p)[0]
  }
  segments(p: Part): Segment[] {
    return this.transport(p).segments
  }
  lights(p: Part): Light[] {
    return this.transport(p).lights
  }
  private transport(part: Part): Transport {
    const cached = this.cache.get(part.id)
    if (cached) return cached
    const result: Transport = { lights: [], segments: [] }
    this.cache.set(part.id, result)
    const color = emission(part, this.board)
    if (!color || !brightness(part) || this.board.runtime?.tripped?.[part.id]) return result
    const pose = sourcePose(part, new T.Matrix4(), this.board)
    const origin = vec().setFromMatrixPosition(pose)
    const kind =
      part.model === 'laser'
        ? 'laser'
        : part.model === 'spotlight'
          ? 'spot'
          : part.model.startsWith('lamp')
            ? 'bulb'
            : 'led'
    const axis = vec().setFromMatrixColumn(pose, kind === 'led' ? 1 : 2)
    const lens = part.model === 'signal' && signalColor(this.board, part)
    const strength = lens ? (this.board.runtime?.instruments?.[part.id]?.[lens] ?? 0) : 1
    const power = strength * brightness(part) * (kind === 'spot' ? 1.65 : kind === 'led' ? 0.7 : 1)
    const emitter: Projector = {
      part,
      pose,
      color,
      power,
      kind,
      range: lightRange(part),
      depth: 0,
      origin,
      axis,
      points: [origin],
      ...(kind === 'spot' ? cone(part) : { outer: -1, inner: -1 }),
    }
    const fibre = this.fibres.get(part)
    const primary = fibre ? this.redirect(emitter, fibre, true) : emitter
    const { lights, segments } = result
    lights.push(primary)
    const patches: Projector[] = []
    if (primary.kind === 'laser') this.laser(primary, segments, patches)
    else {
      // Keep a shared distance budget and breadth-first order. This also
      // terminates cycles between facing splitters without starving a branch.
      for (let i = 0; i < lights.length; i++) {
        const light = lights[i]
        const secondary = this.sampleSurfaces(light, patches)
        if (light.depth >= 6 || lights.length >= maxLights) continue
        const panes = this.geometry.apertures.around(light.origin, light.range)
        const next = panes.flatMap((pane) => this.project(light, pane)).concat(secondary)
        next.sort((a, b) => b.power - a.power)
        lights.push(...next.slice(0, maxLights - lights.length))
      }
    }
    patches.sort((a, b) => b.power - a.power)
    const limit = Math.min(maxLights, lights.length + 3)
    for (const patch of patches) {
      if (lights.length >= limit) break
      if (!lights.some((l) => l.kind === 'bounce' && l.origin.distanceToSquared(patch.origin) < 36))
        lights.push(patch)
    }
    return result
  }

  private onward(point: T.Vector3, axis: T.Vector3, range: number) {
    const start = point.clone().addScaledVector(axis, epsilon)
    const hit = this.geometry.trace(start, axis, range - epsilon)
    hit.distance += epsilon
    return hit
  }
  private laser(source: Projector, segments: Segment[], patches: Projector[]) {
    const rays = [{ ...source, range: beamRange }]
    for (let i = 0; i < rays.length && i < 64; i++) {
      const ray = rays[i]
      const { origin, axis, color, power, depth } = ray
      const hit = depth
        ? this.onward(origin, axis, ray.range)
        : this.geometry.trace(origin, axis, ray.range, source.part)
      const points = [...ray.points, hit.point]
      segments.push({ ...hit, origin, power, color, points })
      const range = ray.range - hit.distance
      if (!hit.surface || range <= epsilon) continue
      const fibre = hit.part && this.fibres.get(hit.part)
      if (fibre && acceptsFibreBeam(this.board, hit.part!, hit.point, axis)) {
        const output = this.redirect({ ...ray, points }, fibre, true)
        if (output.power >= threshold) rays.push({ ...output, range: beamRange })
        continue
      }
      if (!hit.aperture && hit.part?.material !== 'glass') this.diffuse(ray, hit, axis, power, patches)
      const outputs = hit.aperture
        ? branches(hit.aperture, hit.point, axis, color)
        : interfaceRays(this.geometry, hit, axis)
      for (const branch of outputs) {
        const outgoing = power * branch.efficiency
        if (outgoing >= threshold)
          rays.push({
            ...ray,
            origin: hit.point,
            axis: branch.axis,
            color: branch.color ?? color,
            power: outgoing,
            range,
            depth: depth + 1,
            points,
          })
      }
    }
  }

  // Integrate the center and four off-axis samples of the visible pupil.
  // Collapse each transmitted/reflected bundle to a soft cone with the
  // measured outgoing angular spread, shared by shading and sensor queries.
  private project(light: Projector, pane: Aperture): Projector[] {
    if (light.via === pane.part || light.origin.distanceTo(pane.center) > light.range + 9) return []
    const visible = []
    for (const [u, v] of samples) {
      const target = pane.center
        .clone()
        .addScaledVector(pane.right, u * 0.75)
        .addScaledVector(pane.up, v * 0.75)
      const axis = target.clone().sub(light.origin)
      const d = axis.length()
      axis.normalize()
      const power = incident(light, axis, d)
      if (power < threshold) continue
      const hit = this.geometry.trace(light.origin, axis, d + 0.01, light.depth ? undefined : light.part)
      if (hit.aperture !== pane) continue
      visible.push({ target, axis, d, power, outputs: branches(pane, target, axis, light.color) })
    }
    if (!visible.length) return []
    const chief = visible[0]
    const flux = visible.reduce((sum, s) => sum + s.power, 0) / samples.length
    const fibre = this.fibres.get(pane.part)
    if (fibre && acceptsFibreBeam(this.board, pane.part, chief.target, chief.axis)) {
      const input = { ...light, points: [...light.points, chief.target], power: flux }
      const output = this.redirect(input, fibre, false)
      return output.power >= threshold ? [output] : []
    }
    const result: Projector[] = []
    for (const [i, { axis, efficiency, color }] of chief.outputs.entries()) {
      const power = flux * efficiency
      const range = light.range - chief.d - 0.2
      if (power < threshold || range <= 0) continue
      const angle = Math.max(...visible.map((s) => s.outputs[i].axis.angleTo(axis)))
      const half = T.MathUtils.clamp(
        Math.atan(1.35 * Math.tan(Math.min(angle, Math.PI / 3))),
        0.06,
        Math.PI / 4,
      )
      const origin = chief.target.clone().addScaledVector(pane.normal, 0.2 * Math.sign(axis.dot(pane.normal)))
      result.push({
        ...light,
        kind: 'spot',
        axis,
        color: color ?? light.color,
        power,
        origin,
        range,
        pose: oriented(origin, axis),
        via: pane.part,
        points: [...light.points, chief.target],
        depth: light.depth + 1,
        ...spread(half),
      })
    }
    return result
  }

  private sampleSurfaces(light: Projector, patches: Projector[]) {
    const dirs = []
    const secondary: Projector[] = []
    if (light.kind === 'spot') {
      const radius = Math.tan(Math.acos(light.outer) * 0.55)
      for (const [x, y] of samples)
        dirs.push(
          vec()
            .set(x * radius, y * radius, 1)
            .transformDirection(light.pose),
        )
    } else {
      for (const [x, z] of lobes) {
        dirs.push(vec().set(x, 0, z), vec().set(x, -0.75, z).normalize())
      }
      dirs.push(vec().setY(1), vec().setY(-1))
    }
    for (const axis of dirs) {
      const hit = this.geometry.trace(light.origin, axis, light.range, light.depth ? undefined : light.part)
      if (!hit.surface || hit.aperture) continue
      const flux = incident(light, axis, hit.distance) / dirs.length
      if (hit.part?.material !== 'glass') this.diffuse(light, hit, axis, flux, patches)
      if (flux < threshold || light.depth >= 6) continue
      for (const out of interfaceRays(this.geometry, hit, axis)) {
        // Follow the main transmitted ray to the far side of the solid.
        // Do not create a cone or shadow map inside a piece of glass.
        const points = [...light.points, hit.point]
        let last = hit,
          direction = out.axis,
          power = flux * out.efficiency,
          range = light.range - hit.distance
        for (let i = 0; i < 12 && range > epsilon && power >= threshold; i++) {
          const origin = last.point.clone().addScaledVector(direction, 0.1)
          if (!this.geometry.inside(hit.part!, last.point.clone().addScaledVector(direction, epsilon))) {
            if (range > 0.1)
              secondary.push({
                ...light,
                kind: 'spot',
                axis: direction,
                power,
                origin,
                range: range - 0.1,
                pose: oriented(origin, direction),
                via: hit.part,
                depth: light.depth + 1,
                points,
                ...spread(light.kind === 'spot' ? Math.acos(light.outer) * 0.45 : 0.35),
              })
            break
          }
          last = this.onward(last.point, direction, range)
          if (last.part !== hit.part || last.aperture) break
          const next = interfaceRays(this.geometry, last, direction)[0]
          if (!next) break
          points.push(last.point)
          range -= last.distance
          power *= next.efficiency
          direction = next.axis
        }
      }
    }
    return secondary
  }

  private diffuse(light: Projector, hit: Hit, incoming: T.Vector3, flux: number, patches: Projector[]) {
    const axis = hit.normal!
    // Model the sensing surface as an absorber. Do not feed its own light
    // straight back into it as a secondary source.
    if (hit.part && detector(hit.part.model)) return
    const range = Math.min(36, light.range - hit.distance - 0.1)
    const rho = hit.part ? reflectance[hit.part.material ?? 'plastic'] : 0.35
    const power = -axis.dot(incoming) * flux * rho
    if (power < threshold || range < 0.2) return
    const origin = hit.point.clone().addScaledVector(axis, 0.1)
    patches.push({
      ...light,
      kind: 'bounce',
      axis,
      power,
      origin,
      range,
      pose: oriented(origin, axis),
      via: hit.part,
      depth: light.depth + 1,
      points: [...light.points, hit.point],
      inner: -1,
      outer: -1,
    })
  }

  private measure(part: Part) {
    const cached = this.readings.get(part.id)
    if (cached) return cached
    const result = new Map<string, Route[]>()
    this.readings.set(part.id, result)
    const center = this.detector(part)
    const pose = poseOf(this.board, part)
    const normal = vec().setFromMatrixColumn(pose, 1)
    const inverse = pose.clone().invert()
    const solar = part.model === 'solar_panel'
    for (const source of this.candidates(center)) {
      const routes: Route[] = []
      const { segments, lights } = this.transport(source)
      for (const hit of segments) {
        if (hit.part !== part || !onDetector(hit.point.clone().applyMatrix4(inverse), part.model)) continue
        const weight = hit.power * response(part, hit.color) * (solar ? 0.03 : 1)
        if (weight > 0.0001) routes.push({ points: hit.points, color: hit.color, weight })
      }
      for (const light of lights) {
        if (light.kind === 'laser') continue
        const delta = center.clone().sub(light.origin)
        const d = delta.length()
        delta.normalize()
        const weight =
          incident(light, delta, d) *
          response(part, light.color) *
          (solar ? 0.3 * Math.max(0, -delta.dot(normal)) : 1)
        if (
          weight <= 0.0001 ||
          this.geometry.trace(light.origin, delta, d, light.depth ? undefined : source, part).surface
        )
          continue
        routes.push({ points: [...light.points, center], color: light.color, weight })
      }
      if (routes.length) result.set(lightSourceId(this.board, source), routes)
    }
    return result
  }
  routes(receiver: Part, id: string): Route[] {
    return this.measure(receiver).get(id) ?? []
  }
  receiver(part: Part, base: number): Device['optical'] {
    const kind = part.model
    if (base >= 1 || (kind !== 'photo' && kind !== 'photodiode' && kind !== 'solar_panel')) return
    const links = []
    for (const [id, routes] of this.measure(part)) {
      const weight = routes.reduce((sum, r) => sum + r.weight, 0)
      links.push({ id, weight: Math.min(1, weight) })
    }
    if (!links.length) return
    links.sort((a, b) => b.weight - a.weight)
    return { kind, base, links: links.slice(0, 32) }
  }
}

const cache = new WeakMap<Board, Paths>()
export function paths(board: Board) {
  if (!cache.has(board)) cache.set(board, new Paths(board))
  return cache.get(board)!
}

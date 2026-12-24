import { isColorLed, ledModels, ledRGB } from './ledColors'
import * as T from 'three'
import { drive } from './emitterPower'
import type { Readings } from './types'
import type { Board, Device, Part } from './types'
import { elevation } from './render/models'
import { branches, interfaceRays, diffuseResponse } from './opticalMaterials'
import { airOf, beamWidth, sourceSize, heads } from './illumination'
export { beamWidth, sourceSize } from './illumination'
import { direction, fract, launch, type Target } from './raySampler'
import { signalColor, modelOf, angleOf } from './partState'
import { acceptsFibreBeam, fibreRoute, type FibreRoute } from './fibre'
import { AccessoryOptics, mountedOptics } from './accessoryOptics'
import { Grid, LightGeometry, type Hit } from './lightGeometry'
import { poseOf } from './worldModel'
import { defaultSun } from './viewSettings'
export type { Hit } from './lightGeometry'

export const brightness = (p: Part) => p.brightness ?? 1

const heights = new Map<string, number>([
  ...ledModels.map((model) => [model, 10] as const),
  ['rgb', 10],
  ['lamp', 8],
  ['lamp_3v', 8],
  ['lamp_6v', 8],
  ['laser', heads.laser.height],
  ['spotlight', heads.spotlight.height],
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
    out.multiply(offset.makeTranslation(0, 0, heads[p.model].front))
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
  if (isColorLed(p.model)) return ledRGB(p.model)
  if (p.model === 'laser') return [1, 0.15, 0.1]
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
export const lightRange = (p: Part) =>
  p.model === 'spotlight' ? spotRange : p.model === 'laser' ? 6 : p.model.startsWith('lamp') ? 100 : 68
export interface Light {
  part: Part
  pose: T.Matrix4
  color: number[]
  power: number
  range: number
  kind: 'spot' | 'bulb' | 'led' | 'laser'
  flux: number
}
type Path = { points: T.Vector3[]; color: number[] }
export type Segment = Hit &
  Path & {
    origin: T.Vector3
    power: number
    startPower: number
    solidAngle: number
    travelled: number
    depth: number
    pencil: boolean
    diffuse: boolean
  }
export type Route = Path & { weight: number }
type Source = Light & Path & { origin: T.Vector3; axis: T.Vector3 }
type Ray = Path & {
  origin: T.Vector3
  axis: T.Vector3
  power: number
  range: number
  depth: number
  solidAngle: number
  travelled: number
  pencil: boolean
  diffuse: boolean
  seed: number
}
type Transport = {
  lights: Source[]
  segments: Segment[]
  crossesRotor?: boolean
  glow?: number[]
  cables?: Map<string, number[]>
}
// Power per cable at unit drive. A free-space receiver can collect
// different spectra from several emitters and several reflected paths.
function carried(cables: Map<string, number[]>, id: string, color: number[], power: number) {
  if (!cables.has(id)) cables.set(id, [0, 0, 0])
  const rgb = cables.get(id)!
  for (let i = 0; i < 3; i++) rgb[i] += color[i] * power
}
const vec = () => new T.Vector3()
const forward = new T.Vector3(0, 0, 1)
function oriented(point: T.Vector3, axis: T.Vector3) {
  return new T.Matrix4()
    .makeRotationFromQuaternion(new T.Quaternion().setFromUnitVectors(forward, axis))
    .setPosition(point)
}

function detector(model: string) {
  return model === 'color_sensor' || model === 'photo' || model === 'photodiode' || model === 'solar_panel'
}
export function onDetector(q: T.Vector3, kind: string) {
  if (kind === 'color_sensor') return q.y >= 6.99 && Math.abs(q.x) <= 4.5 && Math.abs(q.z + 4) <= 3.5
  if (kind === 'photo') return q.y >= 5.99 && Math.abs(q.x) <= 6.51 && Math.abs(q.z) <= 4.51
  if (kind === 'photodiode') return q.y >= 7.99 && Math.abs(q.x) <= 2.51 && Math.abs(q.z) <= 2.51
  return kind === 'solar_panel' && q.y >= 4.99 && Math.abs(q.x) <= 12.51 && Math.abs(q.z + 3) <= 15.51
}

const epsilon = 0.003

class Paths {
  private samples: number
  private geometry: LightGeometry
  private models = new Map<string, string>()
  model(id: string) {
    return this.models.get(id)
  }
  private targets = new Grid<Target>()
  private sources = new Grid<{ part: Part; origin: T.Vector3; reach: number }>()
  private fibres = new Map<Part, FibreRoute>()
  private accessories: Map<Part, Part>
  private hosts = new Map<Part, Part>()
  private relays?: Grid<{ input: T.Vector3; output: T.Vector3 }>
  private cache = new Map<string, Transport>()
  private readings = new Map<string, Map<string, Route[]>>()
  private sunlight = new Map<string, number>()
  constructor(
    private board: Board,
    previous?: Paths,
  ) {
    // Keep the launch budget deterministic and independent of camera,
    // graphics quality and instantaneous drive, including on large boards.
    const count = board.parts.filter((p) => heights.has(p.model) && !p.loose && brightness(p) > 0).length
    this.samples = Math.max(1, Math.min(1024, Math.floor(32768 / Math.max(1, count))))
    this.geometry = new LightGeometry(board)
    this.accessories = mountedOptics(board)
    for (const [host, accessory] of this.accessories) this.hosts.set(accessory, host)
    if (previous) {
      // Only built-in shaft angles changed. Reuse an entire source only
      // when none of its rays could have touched any rotating solid.
      for (const [id, path] of previous.cache) if (!path.crossesRotor) this.cache.set(id, path)
      if (!previous.skyCrossesRotor && this.geometry.bounds.equals(previous.geometry.bounds))
        this.redirected = previous.redirected
    }
    for (const p of board.parts) {
      if (detector(p.model)) {
        const center = this.detector(p)
        this.targets.insert(
          { center, radius: p.model === 'solar_panel' ? 22 : p.model === 'photo' ? 9 : 6 },
          center,
        )
      }
      if (p.loose || board.runtime?.tripped?.[p.id] || (!heights.has(p.model) && !p.fibre)) continue
      const fibre = p.fibre && fibreRoute(board, p)
      const connected = fibre?.status === 'connected'
      if (connected) this.fibres.set(p, fibre)
      const origin = connected
        ? fibre.output
          ? vec().setFromMatrixPosition(fibre.output)
          : fibre.ends[1].at
        : vec().setFromMatrixPosition(sourcePose(p, new T.Matrix4(), board))
      if (heights.has(p.model)) this.models.set(lightSourceId(board, p), p.model)
      if (connected && p.model === 'collimator') {
        this.relays ??= new Grid()
        this.relays.insert({ input: fibre.ends[0].at, output: origin }, origin)
      } else if (heights.has(p.model) && brightness(p) > 0) {
        const reach = connected || p.model === 'laser' ? beamRange + 24 : lightRange(p)
        this.sources.insert({ part: p, origin, reach }, origin)
        const accessory = this.accessories.get(p)
        if (accessory) {
          const exit = accessory.model === 'guide' ? vec().set(19.5, 3, 0) : vec().set(0, 43, 0)
          exit.applyMatrix4(poseOf(board, accessory))
          this.sources.insert({ part: p, origin: exit, reach }, exit)
        }
      }
    }
  }

  // Search from free-space exits, so long fibres can bridge a distance
  // greater than the beam range. Visit each relay at most once per search.
  private candidates(center: T.Vector3) {
    const targets = new Set([center])
    const sources = new Set<Part>()
    for (const at of targets) {
      for (const { part, origin, reach } of this.sources.around(at, beamRange + 48))
        if (origin.distanceTo(at) <= reach + 24) sources.add(part)
      for (const { input, output } of this.relays?.around(at, beamRange + 24) ?? [])
        if (output.distanceTo(at) <= beamRange + 24) targets.add(input)
    }
    return sources
  }

  private exit(fibre: FibreRoute) {
    const end = fibre.ends[1]
    const pose =
      fibre.output ?? oriented(end.at.clone().addScaledVector(end.axis, 0.2), end.axis.clone().negate())
    return { pose, origin: vec().setFromMatrixPosition(pose), axis: vec().setFromMatrixColumn(pose, 2) }
  }
  detector(p: Part) {
    if (p.model === 'color_sensor') return vec().set(0, 7, -4).applyMatrix4(poseOf(this.board, p))
    const center = p.model === 'solar_panel' ? vec().set(0, 5, -3) : vec().setY(p.model === 'photo' ? 8 : 13)
    return center.applyMatrix4(poseOf(this.board, p))
  }
  private skyHits = new Map<Part, Route[]>()
  skyRoutes(p: Part) {
    const cached = this.skyHits.get(p)
    if (cached) return cached
    const routes: Route[] = []
    const inverse = poseOf(this.board, p).clone().invert()
    const ambient = this.board.ambient ?? 1
    if (ambient)
      for (const leg of this.daylight()) {
        if (leg.part !== p || !onDetector(leg.point.clone().applyMatrix4(inverse), p.model)) continue
        const solar = p.model === 'solar_panel'
        if (solar && (!leg.normal || leg.normal.clone().transformDirection(inverse).y <= 0.99)) continue
        const weight = leg.power * response(p, leg.color) * (solar ? 0.03 * (p.control ?? 1) : 1) * ambient
        if (weight) routes.push({ points: leg.points, color: leg.color, weight })
      }
    this.skyHits.set(p, routes)
    return routes
  }
  background(p: Part, peer = false) {
    const base = (this.board.ambient ?? 1) * (p.control ?? 1)
    if (p.model === 'solar_panel') return base * this.solar(p)
    // Peer plans carry only the manual background. The trusted solver
    // recomputes every redirected sunlight contribution from the board.
    if (peer || base === 1) return base
    return Math.min(1, base + this.skyRoutes(p).reduce((sum, r) => sum + r.weight, 0))
  }
  private skyCrossesRotor = false
  private redirected?: Segment[]
  // Sample the parallel solar field over the projected area of each optical
  // window. Require that exact window to be the first intersection. This
  // prevents a second source at a downstream mirror or behind a shutter.
  daylight() {
    if (this.redirected) return this.redirected
    const result: Segment[] = (this.redirected = [])
    this.geometry.crossesRotor = false
    const { panes, bounds } = this.geometry
    if (!panes.length) return result
    const sun = vec()
      .fromArray(this.board.sun ?? defaultSun)
      .normalize()
    const axis = sun.clone().negate()
    const distance = bounds.getSize(vec()).length() + 1
    const n = Math.max(1, Math.min(256, Math.floor(8192 / panes.length)))
    for (const pane of panes) {
      const area = 4 * pane.right.length() * pane.up.length() * Math.abs(pane.normal.dot(sun))
      if (!area) continue
      // Normal incidence on a 25 x 31 active solar face gives unit
      // irradiance at the same 0.03 response used for local illumination.
      const power = area / (n * 25 * 31 * 0.03)
      for (let i = 0; i < n; i++) {
        const point = pane.center
          .clone()
          .addScaledVector(pane.right, (2 * (i + 0.5)) / n - 1)
          .addScaledVector(pane.up, 2 * fract((i + 0.5) * 0.618033988749895) - 1)
        const origin = point.clone().addScaledVector(sun, distance)
        const first = this.geometry.trace(origin, axis, distance + epsilon)
        if (first.aperture !== pane) continue
        const legs: Segment[] = []
        const start = point.clone().addScaledVector(sun, epsilon * 2)
        this.trace(
          {
            origin: start,
            axis,
            power,
            range: beamRange,
            color: primaries.white,
            points: [start],
            depth: 0,
            solidAngle: 0,
            travelled: 0,
            pencil: false,
            diffuse: false,
            seed: i + 1,
          },
          undefined,
          legs,
        )
        // The sky pass already supplies unredirected daylight. Accumulate
        // only paths which have actually changed direction at a surface.
        const bent = new Set<T.Vector3>()
        for (const leg of legs) {
          if (!leg.depth) continue
          if (!bent.has(leg.origin) && leg.point.clone().sub(leg.origin).normalize().dot(axis) > 0.99999999)
            continue
          bent.add(leg.point)
          result.push(leg.pencil ? { ...leg, pencil: false } : leg)
        }
      }
    }
    this.skyCrossesRotor = this.geometry.crossesRotor
    return result
  }
  solar(p: Part) {
    const cached = this.sunlight.get(p.id)
    if (cached !== undefined) return cached
    const sun = vec()
      .fromArray(this.board.sun ?? defaultSun)
      .normalize()
    const pose = poseOf(this.board, p)
    const normal = vec().setFromMatrixColumn(pose, 1)
    const inverse = pose.clone().invert()
    let redirected = 0
    for (const leg of this.daylight()) {
      if (
        leg.part === p &&
        leg.normal &&
        leg.normal.dot(normal) > 0.99 &&
        onDetector(leg.point.clone().applyMatrix4(inverse), p.model)
      )
        redirected += leg.power * 0.03 * response(p, leg.color)
    }
    if (sun.dot(normal) <= 0) return Math.min(1, redirected)
    const bounds = this.geometry.bounds
    const range = Math.min(bounds.getSize(vec()).length() + 1, (bounds.max.y - bounds.min.y + 1) / sun.y)
    const lit = this.directSky(p, pose, sun, range)
    const level = Math.min(1, lit.reduce((sum, leg) => sum + leg.power, 0) / 9 + redirected)
    this.sunlight.set(p.id, level)
    return level
  }
  private directSky(p: Part, pose: T.Matrix4, sun: T.Vector3, range: number) {
    const lit: Segment[] = []
    const rgb = p.model === 'color_sensor'
    for (const x of rgb ? [-3, 0, 3] : [-8.5, 0, 8.5])
      for (const z of rgb ? [-6, -4, -2] : [-13.5, -3, 7.5]) {
        const sample = vec()
          .set(x, rgb ? 7.01 : 5.2, z)
          .applyMatrix4(pose)
        // Integrate the direct solar image by tracing back through the
        // same interfaces as local emitters. Sky irradiance is specified
        // at board level, independent of the local fog distance budget.
        const legs: Segment[] = []
        this.trace(
          {
            origin: sample,
            axis: sun,
            power: 1,
            range,
            color: primaries.white,
            points: [sample],
            depth: 0,
            solidAngle: 0,
            travelled: 0,
            pencil: false,
            diffuse: false,
            seed: 1,
          },
          p,
          legs,
          true,
        )
        for (const leg of legs)
          if (!leg.surface && leg.point.clone().sub(leg.origin).normalize().dot(sun) > 0.99999) lit.push(leg)
      }
    return lit
  }
  // Split each packet once, including redirected sky and filtered sources.
  // Only transport is cached. Circuit drive can change at every sample.
  private colorSky = new Map<string, number[]>()
  colorChannels(p: Part, readings: Readings) {
    const add = (out: number[], color: number[], power: number) => {
      const sum = color[0] + color[1] + color[2]
      if (sum > 0) for (let i = 0; i < 3; i++) out[i] += (power * color[i]) / sum
    }
    let sky = this.colorSky.get(p.id)
    if (!sky) {
      sky = [0, 0, 0]
      const pose = poseOf(this.board, p)
      const sun = vec()
        .fromArray(this.board.sun ?? defaultSun)
        .normalize()
      const incidence = sun.dot(vec().setFromMatrixColumn(pose, 1))
      const ambient = this.board.ambient ?? 1
      if (ambient && incidence > 0) {
        const range = this.geometry.bounds.getSize(vec()).length() + 1
        for (const ray of this.directSky(p, pose, sun, range))
          add(sky, ray.color, (ray.power * ambient * incidence) / 9)
      }
      for (const ray of this.skyRoutes(p)) add(sky, ray.color, ray.weight)
      this.colorSky.set(p.id, sky)
    }
    const out = sky.slice()
    for (const [id, routes] of this.measure(p)) {
      const gain = drive(this.model(id), readings[id])
      if (gain) for (const ray of routes) add(out, ray.color, ray.weight * gain)
    }
    return out.map((v) => Math.min(1, v))
  }

  // Invisible ranging pulses use the same transport as the visible sources.
  // A diffuse return needs an unobstructed path to the separate blue window.
  private ranges = new Map<string, number>()
  rangefinder(p: Part) {
    const cached = this.ranges.get(p.id)
    if (cached !== undefined) return cached
    const pose = poseOf(this.board, p)
    const emitter = vec().set(5, 9.5, 0.51).applyMatrix4(pose)
    const eye = vec().set(-5, 9.5, 0.51).applyMatrix4(pose)
    const forward = vec().setFromMatrixColumn(pose, 2)
    const inverse = pose.clone().invert()
    let distance = Infinity
    // Test the actual 9 px receiver face, including specular returns.
    function receive(ray: Segment, outbound: number) {
      if (ray.part !== p || ray.diffuse || ray.power < 0.002) return
      const q = ray.point.clone().applyMatrix4(inverse)
      if (Math.abs(q.z - 0.5) < 0.01 && Math.hypot(q.x + 5, q.y - 9.5) <= 4.5)
        distance = Math.min(distance, (outbound + ray.travelled + ray.distance) / 2)
    }
    let seed = 0
    for (const x of [0, -0.06, 0.06])
      for (const y of [0, -0.05, 0.05]) {
        const legs: Segment[] = []
        this.trace(
          {
            origin: emitter,
            axis: vec().set(x, y, 1).transformDirection(pose),
            power: 1,
            range: 240,
            color: primaries.white,
            points: [emitter],
            depth: 0,
            solidAngle: 0,
            travelled: 0,
            pencil: false,
            diffuse: false,
            seed: ++seed,
          },
          p,
          legs,
        )
        for (const leg of legs) {
          receive(leg, 0)
          if (!leg.surface || leg.diffuse || leg.part === p || !leg.normal) continue
          const back = eye.clone().sub(leg.point)
          const length = back.length()
          const travel = (leg.travelled + leg.distance + length) / 2
          if (length <= epsilon || travel >= distance || travel > 120 || back.dot(forward) >= 0) continue
          back.normalize()
          const reflection = diffuseResponse(this.geometry, leg, leg.color)
          const flux = leg.power * reflection.efficiency * Math.max(0, back.dot(leg.normal))
          if (flux < 0.002) continue
          const outbound = leg.travelled + leg.distance
          const returns: Segment[] = []
          this.trace(
            {
              origin: leg.point,
              axis: back,
              power: flux,
              range: 240 - outbound,
              color: reflection.color,
              points: [leg.point],
              depth: 0,
              solidAngle: 0,
              travelled: 0,
              pencil: false,
              diffuse: false,
              seed,
            },
            undefined,
            returns,
          )
          for (const ray of returns) receive(ray, outbound)
        }
      }
    this.ranges.set(p.id, distance)
    return distance
  }
  beam(p: Part) {
    return this.segments(p)[0]
  }
  segments(p: Part): Segment[] {
    return this.transport(p).segments
  }
  source(p: Part): Light | undefined {
    return this.transport(p).lights[0]
  }
  sourceGlow(p: Part) {
    return this.transport(p).glow
  }
  sourceCables(p: Part) {
    return this.transport(p).cables
  }
  cableColors(readings: Readings) {
    const colors = new Map<string, number[]>()
    if (!this.fibres.size) return colors
    for (const p of this.board.parts) {
      if (p.loose || !heights.has(p.model) || (!this.relays && !p.fibre)) continue
      const gain = drive(p.model, readings[lightSourceId(this.board, p)])
      if (!gain) continue
      const cables = this.prepared.has(p.id) ? this.preparedCables.get(p.id) : this.sourceCables(p)
      if (cables) for (const [id, rgb] of cables) carried(colors, id, rgb, gain)
    }
    return colors
  }
  accessoryColor(part: Part, readings: Readings) {
    const host = this.hosts.get(part)
    if (!host) return [0, 0, 0]
    const gain = drive(host.model, readings[host.id])
    if (!gain) return [0, 0, 0]
    const glow = this.preparedGlow.get(host.id) ?? this.sourceGlow(host)
    return glow?.map((channel) => channel * gain) ?? [0, 0, 0]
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
    const axis = vec().setFromMatrixColumn(pose, kind === 'led' || kind === 'bulb' ? 1 : 2)
    const fibre = this.fibres.get(part)
    const mounted = !fibre && this.accessories.get(part)
    const accessory = mounted ? new AccessoryOptics(this.board, mounted, color) : undefined
    const beam = fibre || kind === 'laser'
    const output = fibre ? this.exit(fibre) : { origin, pose, axis }
    const range = beam ? beamRange : lightRange(part)
    const power = brightness(part) * (fibre?.efficiency ?? 1)
    // Relative flux at rated electrical drive (one pencil beam is the unit).
    // Intensity falls with the solid angle actually intercepted by a surface.
    const flux = power * (beam ? 1 : kind === 'spot' ? 40 : kind === 'led' ? 48 : 160)
    if (fibre || this.relays) result.cables = new Map()
    if (fibre) carried(result.cables!, part.id, color, flux)
    const primary: Source = {
      part,
      color,
      power,
      flux,
      range,
      kind: beam ? 'laser' : kind,
      ...output,
      points: fibre ? [origin, ...fibre.points, output.origin] : [origin],
    }
    result.lights.push(primary)
    const width = fibre ? 0 : beamWidth(part)
    // Keep the catalog's 0.5-unit laser core collimated. Only the area
    // beyond the core adds launch positions, including after a slider reset.
    const radius = fibre ? 0 : kind === 'laser' ? Math.max(0, sourceSize(part) - 0.5) : sourceSize(part)
    const targets: Target[] = []
    if (!beam && this.samples >= 8) {
      const detectors = this.targets
        .around(origin, range)
        .filter((t) => t.center.distanceTo(origin) < range + t.radius)
      targets.push(...detectors)
      for (const { center, right, up, normal } of this.geometry.apertures.around(origin, range)) {
        if (center.distanceTo(origin) < range + right.length() + up.length())
          targets.push({ center, radius: Math.hypot(right.length(), up.length()) })
        // A receiver's virtual image is used only to choose launch directions.
        // The sampled ray must still hit the actual window, clear its frame,
        // reflect and intersect the active face to contribute anything.
        for (const t of detectors) {
          const image = t.center.clone().sub(center).reflect(normal).add(center)
          if (image.distanceTo(origin) < range + t.radius) targets.push({ center: image, radius: t.radius })
          if (targets.length >= 17) break
        }
        if (targets.length >= 17) break
      }
    }
    const starts = launch(
      output.origin,
      output.axis,
      width,
      radius,
      targets,
      beam ? Math.min(128, this.samples) : this.samples,
      primary.kind === 'led',
      {
        right: vec().setFromMatrixColumn(output.pose, 0),
        head: kind === 'spot' ? heads.spotlight : kind === 'laser' ? heads.laser : undefined,
      },
    )
    this.geometry.crossesRotor = false
    for (const [i, start] of starts.entries()) {
      const { origin: at, axis: dir, fraction, solidAngle } = start
      this.trace(
        {
          origin: at,
          axis: dir,
          power: flux * fraction,
          range,
          color,
          points: fibre ? primary.points : [at],
          depth: 0,
          solidAngle,
          travelled: 0,
          pencil: !!beam,
          diffuse: false,
          seed: i + 1,
        },
        // Flush lenses must see their own housing (notably the signal's
        // visor). Only bulbs and encapsulated LEDs launch inside their body.
        fibre || kind === 'spot' || kind === 'laser' || part.model === 'signal' ? undefined : part,
        result.segments,
        false,
        starts.length === 1,
        accessory,
        result.cables,
      )
    }
    if (accessory) {
      if (accessory.part.model === 'tree') {
        const crown = vec().set(0, 43, 0).applyMatrix4(poseOf(this.board, accessory.part))
        accessory.scatter(this.samples, this.targets.around(crown, range + 32))
      }
      result.glow = accessory.glow(part)
      for (const [i, ray] of accessory.exits.entries())
        this.trace(
          {
            ...ray,
            color: accessory.color,
            range,
            depth: 1,
            travelled: 0,
            pencil: !!beam,
            diffuse: accessory.part.model === 'tree',
            seed: i + 1,
          },
          undefined,
          result.segments,
          false,
          starts.length === 1,
          undefined,
          result.cables,
        )
    }
    result.crossesRotor = this.geometry.crossesRotor
    return result
  }

  private start = vec()
  private onward(point: T.Vector3, axis: T.Vector3, range: number) {
    const start = this.start.copy(point).addScaledVector(axis, epsilon)
    const hit = this.geometry.trace(start, axis, range - epsilon)
    hit.distance += epsilon
    return hit
  }

  // Every packet, including a laser or fibre output, follows this one queue.
  // Branch powers add to at most the incident power. A path never receives
  // another free-space distance budget except when exiting a guided fibre.
  private trace(
    initial: Ray,
    source: Part | undefined,
    segments: Segment[],
    directSun = false,
    single = false,
    accessory?: AccessoryOptics,
    cables?: Map<string, number[]>,
  ) {
    const extinction = directSun ? 0 : airOf(this.board).extinction
    const rays = [initial]
    const cutoff = directSun ? 1e-6 : initial.power * (initial.pencil ? 1e-5 : 0.002)
    for (let i = 0; i < rays.length && i < (initial.pencil ? 1024 : 64); i++) {
      const ray = rays[i]
      const { origin, axis, color, depth, seed } = ray
      const hit =
        depth || !source
          ? this.onward(origin, axis, ray.range)
          : this.geometry.trace(origin, axis, ray.range, source)
      const points = new Array<T.Vector3>(ray.points.length + 1)
      for (let j = 0; j < ray.points.length; j++) points[j] = ray.points[j]
      points[ray.points.length] = hit.point
      const power = ray.power * Math.exp(-extinction * hit.distance)
      segments.push({
        point: hit.point,
        distance: hit.distance,
        part: hit.part,
        cell: hit.cell,
        collar: hit.collar,
        surface: hit.surface,
        normal: hit.normal,
        aperture: hit.aperture,
        thin: hit.thin,
        exiting: hit.exiting,
        origin,
        color,
        points,
        startPower: ray.power,
        power,
        depth,
        pencil: ray.pencil,
        solidAngle: ray.solidAngle,
        travelled: ray.travelled,
        diffuse: ray.diffuse,
      })
      if (!depth && accessory?.capture(segments[segments.length - 1], axis)) continue
      const range = ray.range - hit.distance
      if (!hit.surface || range <= epsilon || depth >= 16 || power < cutoff) continue
      const fibre = hit.part && this.fibres.get(hit.part)
      if (!directSun && fibre && acceptsFibreBeam(this.board, hit.part!, hit.point, axis)) {
        const output = this.exit(fibre)
        if (cables) carried(cables, hit.part!.id, color, power * fibre.efficiency)
        rays.push({
          ...ray,
          ...output,
          power: power * fibre.efficiency,
          range: beamRange,
          pencil: true,
          solidAngle: 0,
          travelled: 0,
          depth: depth + 1,
          points: [...points, ...fibre.points, output.origin],
        })
        continue
      }
      const outputs = hit.aperture
        ? branches(hit.aperture, hit.point, axis, color)
        : interfaceRays(this.geometry, hit, axis, color)
      for (const branch of outputs) {
        if (directSun && branch.axis.dot(hit.normal!) >= 0) continue
        const outgoing = power * branch.efficiency
        if (outgoing < cutoff) continue
        rays.push({
          solidAngle: ray.solidAngle,
          seed,
          pencil: ray.pencil,
          diffuse: ray.diffuse,
          axis: branch.axis,
          color: branch.color ?? color,
          origin: hit.point,
          power: outgoing,
          points,
          depth: depth + 1,
          range,
          travelled: ray.travelled + hit.distance,
        })
      }
      if (directSun) continue
      // Sample Lambert's cosine law. A pencil has no neighbouring samples,
      // so partition its diffuse share among independent hemisphere rays.
      const diffuse = diffuseResponse(this.geometry, hit, color)
      const n = ray.pencil && single ? Math.min(this.samples, 128) : 1
      const share = (power * diffuse.efficiency) / n
      if (share < cutoff) continue
      for (let j = 0; j < n; j++) {
        const k = n === 1 ? seed : j + 1
        const cosine = Math.sqrt(fract(k * 0.7548776662466927 + (depth + 1) * 0.414213562373095))
        const axis = direction(hit.normal!, cosine, k * 0.5698402909980532 + depth * 0.7320508075688772)
        rays.push({
          origin: hit.point,
          axis,
          points,
          power: share,
          color: diffuse.color,
          depth: depth + 1,
          range,
          pencil: false,
          diffuse: true,
          seed: k,
          travelled: 0,
          solidAngle: Math.PI / (cosine * (n > 1 ? n : this.samples)),
        })
      }
    }
  }

  // One source can be traced independently against the entire scene.
  // Candidate order and the 32-link limit are still resolved here, once.
  private prepared = new Map<string, Map<string, Route[]>>()
  private preparedGlow = new Map<string, number[]>()
  private preparedCables = new Map<string, Map<string, number[]>>()
  prime(source: string, routes: Map<string, Route[]>, glow?: number[], cables?: Map<string, number[]>) {
    this.prepared.set(source, routes)
    if (glow) this.preparedGlow.set(source, glow)
    if (cables) this.preparedCables.set(source, cables)
  }
  measureSource(part: Part, source: Part) {
    const routes: Route[] = []
    const pose = poseOf(this.board, part)
    const inverse = pose.clone().invert()
    const solar = part.model === 'solar_panel'
    for (const hit of this.segments(source)) {
      if (hit.part !== part || !onDetector(hit.point.clone().applyMatrix4(inverse), part.model)) continue
      if (solar && hit.normal && hit.normal.clone().transformDirection(inverse).y < 0.99) continue
      const weight = hit.power * response(part, hit.color) * (solar ? 0.03 : 1)
      if (weight > 0) routes.push({ points: hit.points, color: hit.color, weight })
    }
    return routes
  }

  private measure(part: Part) {
    const cached = this.readings.get(part.id)
    if (cached) return cached
    const result = new Map<string, Route[]>()
    this.readings.set(part.id, result)
    const center = this.detector(part)
    for (const source of this.candidates(center)) {
      const prepared = this.prepared.get(source.id)
      const routes = prepared ? (prepared.get(part.id) ?? []) : this.measureSource(part, source)
      if (routes.length) result.set(lightSourceId(this.board, source), routes)
    }
    return result
  }
  routes(receiver: Part, id: string): Route[] {
    return this.measure(receiver).get(id) ?? []
  }
  receiver(part: Part, base: number, linear = false): Device['optical'] {
    const kind = part.model
    if (base >= 1 || (kind !== 'photo' && kind !== 'photodiode' && kind !== 'solar_panel')) return
    const links = []
    for (const [id, routes] of this.measure(part)) {
      const weight = routes.reduce((sum, r) => sum + r.weight, 0)
      links.push({ id, weight: linear ? weight : Math.min(1, weight) })
    }
    if (!links.length) return
    links.sort((a, b) => b.weight - a.weight)
    return { kind, base, links: links.slice(0, 32) }
  }
}

// A fresh physics snapshot often carries identical geometry. Keep one
// transport per parts array and verify all inputs before sharing it. The
// identity check matters because hits carry references to the actual parts.
const cache = new WeakMap<Board, Paths>()
const recent = new WeakMap<Part[], { key: string; angles: string; guide: Paths }>()
export function opticalKey(board: Board) {
  // Mechanical speed and torque do not move any optical surface. Keep the
  // angles of driven mirrors, stands and loose bodies in the full scene key.
  const { runtime } = board
  const rotors = runtime?.rotors
  const spins: number[] = []
  const angles =
    rotors &&
    board.parts.flatMap((p) => {
      const rotor = rotors[p.id]
      if (!rotor) return []
      if (p.model === 'motor' || p.model === 'slowmotor' || p.model === 'fan') {
        spins.push(rotor.angle)
        return [[p.id, 'shaft']]
      }
      return [[p.id, rotor.angle]]
    })
  // Instrument samples, phase and body velocities can change on every tick.
  // Only projected geometry, moving controls, trips and cord shape affect rays.
  const instruments = runtime?.instruments
  const poses = instruments
    ? board.parts.flatMap((p) => {
        const state = instruments[p.id]
        if (!state) return []
        const model = modelOf(board, p),
          angle = angleOf(board, p)
        if (p.model === 'motion_shaft2' || p.model === 'motion_5') return [[p.id, model, state.pose]]
        if (p.model === 'anemometer') {
          spins.push(angle ?? 0)
          return [[p.id, 'vane']]
        }
        if (model === p.model && angle === undefined && state.pan === undefined && state.tilt === undefined)
          return []
        return [[p.id, model, angle, state.pan, state.tilt]]
      })
    : []
  const bodies = runtime && Object.entries(runtime.bodies).map(([id, b]) => [id, b.position, b.rotation])
  const key = JSON.stringify({
    ...board,
    runtime: runtime && { bodies, cords: runtime.cords, tripped: runtime.tripped, rotors: angles, poses },
  })
  return { key, shaft: JSON.stringify(spins) }
}
export function paths(board: Board) {
  const cached = cache.get(board)
  if (cached) return cached
  const { key, shaft } = opticalKey(board)
  const last = recent.get(board.parts)
  const previous = last?.key === key ? last.guide : undefined
  const guide = previous && last?.angles === shaft ? previous : new Paths(board, previous)
  cache.set(board, guide)
  recent.set(board.parts, { key, angles: shaft, guide })
  return guide
}

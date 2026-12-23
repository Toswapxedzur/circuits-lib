import { isPivotBody } from './studTypes'
import { interfaces } from './interfaces'
import { Matrix4, Vector3 } from 'three'
import { massProp } from './geometry/colliders'
import { inertia, inertiaScale, motorResistance } from './mechanics'
import { carriedParts, panelMass } from './panelPayload'
import { elevation } from './partState'
import type { Board, Part, Readings, V3, Wrench } from './types'
import { builtIn, cellPose, massOf, poseOf } from './worldModel'

interface Source {
  id: string
  at: V3
  direction: V3
  strength: number
  radius?: number
  arm?: Vector3
}

const origin: V3 = [0, 0, 0]
const vec = (a: V3) => new Vector3(...a)
const centerOf = (pose: Matrix4, model: string, empty?: boolean, panel?: Part['panel']) =>
  vec(massProp(model, empty, panel).center).applyMatrix4(pose)
const axisOf = (pose: Matrix4, axis: Part['axis'] = 'y') =>
  new Vector3().setFromMatrixColumn(pose, axis === 'x' ? 0 : axis === 'y' ? 1 : 2).normalize()

// Board-scale dipoles. A unit magnet has unit equatorial field at one post.
// Use a finite core to bound the point model inside the magnet itself.
const pitch = 12
const core = 10
function addField(out: Vector3, source: Source, point: Vector3) {
  const r = point.clone().sub(vec(source.at))
  const distance = Math.max(core, r.length())
  const m = vec(source.direction)
  const scale = source.strength * (pitch / distance) ** 3
  r.normalize()
  out.addScaledVector(r, 3 * scale * r.dot(m)).addScaledVector(m, -scale)
}

// A spreading, entraining jet. The velocity falls as the radius grows,
// with a much shorter inflow on the intake side. Keep each jet in its medium.
function stream(sources: Source[], at: V3, board: Board, submerged: boolean, exclude?: string): V3 {
  const background = (submerged ? board.flow : board.wind) ?? origin
  let [vx, vy, vz] = background
  for (const jet of sources) {
    const inWater = board.waterLevel !== undefined && jet.at[1] < board.waterLevel
    if (jet.id === exclude || submerged !== inWater) continue
    const dx = at[0] - jet.at[0],
      dy = at[1] - jet.at[1],
      dz = at[2] - jet.at[2]
    const [x, y, z] = jet.direction
    const depth = dx * x + dy * y + dz * z
    const radial2 = Math.max(0, dx * dx + dy * dy + dz * dz - depth * depth)
    const aperture = jet.radius ?? 17.5
    const radius = aperture + Math.max(0, depth) * 0.2
    if (radial2 > 6 * radius ** 2) continue
    const speed =
      jet.strength * (aperture / radius) * Math.exp(-radial2 / radius ** 2 + Math.min(0, depth) / 10)
    vx += x * speed
    vy += y * speed
    vz += z * speed
  }
  return [vx, vy, vz]
}

export function fanSpeed(board: Board, p: Part, readings: Readings) {
  const rotor = board.runtime?.rotors[p.id]
  if (rotor) return rotor.speed
  if (motorResistance(board, p) !== undefined) return 0
  const current = readings[p.id]?.current ?? 0
  return Math.max(-120, Math.min(120, current * 90 * 2 * Math.PI))
}

export function coilTurns(p: Part) {
  if (p.coil !== undefined) return p.coil
  switch (p.model) {
    case 'electromagnet':
      return 300
    case 'relay':
    case 'solenoid':
      return 100
    case 'inductor':
      return 25
    default:
      return 0
  }
}

// Locate the winding in the selected drawing. The head pitches about -X,
// so its positive pole faces local +Z at zero elevation.
function dipole(board: Board, p: Part, strength: number): Source {
  const pose = cellPose(board, p) ?? poseOf(board, p)
  const center = centerOf(pose, p.ejected ? 'battery_cell' : p.model, p.empty, p.panel)
  const at = center.clone()
  const direction = new Vector3(1, 0, 0)
  switch (p.model) {
    case 'electromagnet': {
      at.set(0, 12.5, 0).applyMatrix4(pose)
      const angle = (elevation(p) * Math.PI) / 180
      direction.set(0, Math.sin(angle), Math.cos(angle))
      break
    }
    case 'relay':
    case 'solenoid':
      if (p.model === 'relay') at.set(-3, 9, -3).applyMatrix4(pose)
      else at.set(0, 8.5, 0).applyMatrix4(pose)
      direction.set(0, 1, 0)
      break
    case 'inductor':
      at.set(0, 10, 0).applyMatrix4(pose)
      break
  }
  return {
    id: p.id,
    at: at.toArray(),
    direction: direction.transformDirection(pose).multiplyScalar(Math.sign(strength)).toArray(),
    strength: Math.abs(strength),
    arm: at.sub(center),
  }
}

// The overlay and the force solver must use the same transformed sources.
// Shaft speed includes inertia, gearing and coasting after a switch opens.
export function sampleFields(board: Board, readings: Readings) {
  const fans: Source[] = []
  const magnets: Source[] = []
  const { waterLevel } = board
  for (const p of board.parts) {
    const id = p.id
    const permanent = p.magnetic ?? (p.model === 'magnet' ? 1 : 0)
    const current = readings[id]?.current ?? 0
    const ampTurns = coilTurns(p) * current
    const strength = permanent + Math.max(-5, Math.min(5, ampTurns / 10))
    if (strength) magnets.push(dipole(board, p, strength))
    if (p.model === 'pump' && waterLevel !== undefined && Math.abs(current) > 1e-8) {
      // The barrel has a forward port and an upper port. Reversing
      // polarity swaps them. Only model a jet inside continuous water.
      const pose = poseOf(board, p)
      const top = new Vector3(4, 15, 0).applyMatrix4(pose)
      const front = new Vector3(4, 7.5, 7.5).applyMatrix4(pose)
      if (Math.max(top.y, front.y) < waterLevel) {
        const outlet = current > 0 ? top : front
        fans.push({
          id,
          at: outlet.toArray(),
          direction: axisOf(pose, current > 0 ? 'y' : 'z').toArray(),
          strength: Math.min(160, Math.abs(current) * 900),
          radius: 5,
          arm: outlet.sub(centerOf(pose, p.model)),
        })
      }
    }
    const speed = p.model === 'fan' ? fanSpeed(board, p, readings) : 0
    if (speed) {
      const pose = poseOf(board, p)
      fans.push({
        id,
        at: new Vector3(0, 18.5, 0).applyMatrix4(pose).toArray(),
        direction: axisOf(pose).multiplyScalar(Math.sign(speed)).toArray(),
        strength: Math.abs(speed) * 3,
      })
    }
  }
  return {
    fans,
    magnets,
    waterLevel,
    flow(at: V3, exclude?: string) {
      return stream(fans, at, board, waterLevel !== undefined && at[1] < waterLevel, exclude)
    },
    magnetic(at: V3, exclude?: string) {
      const out = new Vector3()
      const point = vec(at)
      for (const m of magnets) if (m.id !== exclude) addField(out, m, point)
      return out.toArray()
    },
  }
}

type Samples = ReturnType<typeof sampleFields>
type Apply = (id: string, force: Vector3, torque: Vector3) => void

// Gradient of m₂ · B₁, with m × B alignment torque on each dipole.
// Evaluate a pair once to give the other body the opposite reaction.
// A steel target has an induced moment parallel to the local field.
function interact(a: Source, b: Source, apply: Apply) {
  const n = vec(b.at).sub(vec(a.at))
  const r = n.length()
  if (r < 1e-6) return
  n.divideScalar(r)
  const m = vec(a.direction).multiplyScalar(a.strength)
  const k = (pitch / Math.max(r, core)) ** 3
  const u = m.dot(n)
  const field = n
    .clone()
    .multiplyScalar(3 * u)
    .sub(m)
    .multiplyScalar(k)
  const other = b.strength
    ? vec(b.direction).multiplyScalar(b.strength)
    : field.clone().multiplyScalar(0.8 / Math.hypot(0.15, field.length()))
  const v = other.dot(n)
  const energy = 3600
  const force = n
    .clone()
    .multiplyScalar(m.dot(other) - 5 * u * v)
    .addScaledVector(m, v)
    .addScaledVector(other, u)
    .multiplyScalar((3 * energy * k) / Math.max(r, core))
  const reverse = n
    .clone()
    .multiplyScalar(3 * v)
    .sub(other)
    .multiplyScalar(k)
  const torqueB = other.cross(field).multiplyScalar(energy)
  const torqueA = m.cross(reverse).multiplyScalar(energy)
  if (b.arm) torqueB.add(b.arm.clone().cross(force))
  if (a.arm) torqueA.sub(a.arm.clone().cross(force))
  apply(b.id, force, torqueB)
  apply(a.id, force.negate(), torqueA)
}

// In board units. Drag is deliberately scaled for the kit's slow gravity
// and short distances. Use the solid volume, not the enclosing box, for
// Archimedes' force so open shells displace less than solid blocks.
const air = 0.00018
// Relative gas density preserves the existing calibration at 27 °C and 101.3 kPa.
export const airDensityRatio = (board: Board) =>
  ((board.pressure ?? 101.3) / 101.3) * (300.15 / (273.15 + (board.temperature ?? 27)))
const water = 0.0015
const clamp = (v: number) => Math.max(0, Math.min(1, v))

function fluidForces(
  board: Board,
  p: Part,
  pose: Matrix4,
  samples: Samples,
  spin: number | undefined,
  apply: Apply,
) {
  const state = board.runtime?.bodies[p.id]
  const model = p.ejected ? 'battery_cell' : p.model
  const props = p.panel ? panelMass(board, p) : massProp(model, p.empty)
  const mass = p.panel ? props.mass : massOf(p.ejected ? { ...p, model, mass: undefined } : p)
  const center = vec(props.center).applyMatrix4(pose)
  const velocity = vec(state?.velocity ?? origin)
  const axis = axisOf(pose, p.axis)
  const rotation = axis.clone().multiplyScalar(spin ?? 0)
  const pivot = new Vector3().setFromMatrixPosition(pose)
  const moment = spin !== undefined ? inertia(p) / inertiaScale : undefined
  if (spin) velocity.add(rotation.clone().cross(center.clone().sub(pivot)))
  const angular = vec(state?.angular ?? origin).add(rotation)
  const axes = [axisOf(pose, 'x'), axisOf(pose), axisOf(pose, 'z')]
  // Equivalent box with the same three second moments as the compound.
  // One sample per octant catches changes across a jet or the waterline.
  const sum = props.inertia[0] + props.inertia[1] + props.inertia[2]
  const size = props.inertia.map((i) => Math.sqrt(Math.max(0.01, (6 * (sum - 2 * i)) / props.mass)))
  const area = size.map((_, i) => size[(i + 1) % 3] * size[(i + 2) % 3] * (p.area ?? 1))
  const height = axes.reduce((h, axis, i) => h + (Math.abs(axis.y) * size[i]) / 2, 0)
  const gravity = 30 * (board.gravity ?? 1)
  const lift = p.lift ?? 0
  const force = new Vector3(),
    torque = new Vector3()
  for (let mask = 0; mask < 8; mask++) {
    const offset = new Vector3()
    for (let i = 0; i < 3; i++) offset.addScaledVector(axes[i], ((mask & (1 << i) ? 1 : -1) * size[i]) / 4)
    const point = center.clone().add(offset)
    const wet = board.waterLevel === undefined ? 0 : clamp(0.5 + (board.waterLevel - point.y) / height)
    // For shafts with a custom inertia use the effective mass J/r² at
    // this point. Otherwise the fluid can overshoot on a light flywheel.
    const effective =
      moment === undefined
        ? mass
        : Math.min(mass, moment / axis.clone().cross(point.clone().sub(pivot)).lengthSq())
    const local = angular.clone().cross(offset).add(velocity)
    const f = new Vector3(0, (gravity * water * props.volume * wet) / 8, 0)
    for (const submerged of [false, true]) {
      const fraction = submerged ? wet : 1 - wet
      if (!fraction) continue
      const relative = vec(stream(samples.fans, point.toArray(), board, submerged, p.id)).sub(local)
      const speed = relative.length()
      if (speed < 1e-8) continue
      const unit = relative.divideScalar(speed)
      const projected = axes.reduce((a, axis, i) => a + Math.abs(axis.dot(unit)) * area[i], 0)
      const density = submerged ? water : air * airDensityRatio(board)
      const drag = 0.5 * density * projected * speed
      // Bound the change of velocity in one 1/60 s step, even on very
      // light, wide plates. Lift is perpendicular to the relative flow.
      const pressure =
        (fraction * speed * drag) / (8 * (1 + (3 * (1 + Math.abs(lift)) * drag) / (60 * effective)))
      f.addScaledVector(unit, pressure * (1 - lift * axes[1].dot(unit))).addScaledVector(
        axes[1],
        pressure * lift,
      )
    }
    force.add(f)
    torque.add(offset.cross(f))
  }
  apply(p.id, force, torque)
}

function fanForces(board: Board, p: Part, pose: Matrix4, samples: Samples, speed: number, apply: Apply) {
  const at = new Vector3(0, 18.5, 0).applyMatrix4(pose)
  const axis = axisOf(pose)
  const arm = at.clone().sub(centerOf(pose, p.model))
  const state = board.runtime?.bodies[p.id]
  const velocity = vec(state?.angular ?? origin)
    .cross(arm)
    .add(vec(state?.velocity ?? origin))
  const axial = vec(samples.flow(at.toArray(), p.id)).sub(velocity).dot(axis)
  // Signed slip permits windmilling. Calibration at 28 rad/s in still air
  // leaves about 1.5 mN m of nominal motor torque for bearing friction.
  const slip = (speed - axial / 3) / 28
  const density =
    board.waterLevel !== undefined && at.y < board.waterLevel ? water : air * airDensityRatio(board)
  // Thrust accelerates a free housing as the load slows the rotor. Bound
  // their combined impulse by the current slip so a light submerged fan
  // cannot reverse its slip and gain energy in a single explicit step.
  const response = (p.loose || isPivotBody(p) ? 160 / massOf(p) : 0) + (3 * 0.005) / inertia(p)
  const maxScale = (0.8 * 60 * 84 * Math.abs(slip)) / response
  const scale = Math.sign(slip) * Math.min((slip ** 2 * density) / air, maxScale)
  const thrust = axis.multiplyScalar(-160 * scale)
  apply(p.id, thrust, arm.cross(thrust))
  return -0.005 * scale
}

export function fields(board: Board, readings: Readings) {
  const forces: Record<string, Wrench> = Object.create(null)
  const loads: Record<string, number> = Object.create(null)
  const reeds: Record<string, boolean> = Object.create(null)
  if (board.mode !== '3d') return { forces, loads, reeds }
  const samples = sampleFields(board, readings)
  const dipoles = new Set(samples.magnets.map((m) => m.id))
  const steel: Source[] = []
  const moving = new Set<string>()
  const shafts = interfaces(board.parts).members

  function apply(id: string, force: Vector3, torque: Vector3) {
    const wrench = (forces[id] ??= { force: [0, 0, 0], torque: [0, 0, 0] })
    vec(wrench.force).add(force).toArray(wrench.force)
    vec(wrench.torque).add(torque).toArray(wrench.torque)
  }

  for (const p of board.parts) {
    const { id, model } = p
    if (model === 'reed') {
      const at = centerOf(poseOf(board, p), model)
      const magnitude = Math.hypot(...samples.magnetic(at.toArray(), id))
      // A smaller release threshold prevents rapid switching near pull-in.
      const threshold = board.runtime?.reeds[id] ? 0.075 : 0.1
      reeds[id] = (p.control ?? 0) > 0.5 || magnitude >= threshold
    }
    const loose = p.loose || p.ejected || isPivotBody(p)
    const rotor = (shafts.has(id) || (p.joint && p.joint !== 'spring')) && !builtIn(p)
    const passive = p.ejected || p.material === 'steel' || (model === 'battery_cell' && !p.material)
    const target = samples.magnets.length && passive && !dipoles.has(id)
    if (!loose && !rotor && !target && model !== 'fan') continue
    const pose = p.ejected ? cellPose(board, p)! : poseOf(board, p)
    if (target) {
      const at = centerOf(pose, p.ejected ? 'battery_cell' : model, p.empty, p.panel).toArray()
      steel.push({ id, at, direction: origin, strength: 0 })
    }
    if (model === 'fan') loads[id] = fanForces(board, p, pose, samples, fanSpeed(board, p, readings), apply)
    if (loose || rotor) {
      moving.add(id)
      const spin = rotor ? (board.runtime?.rotors[id]?.speed ?? 0) : undefined
      fluidForces(board, p, pose, samples, spin, apply)
    }
  }

  // Water momentum through the pump's 3 × 3 bore reacts on its casing.
  for (const jet of samples.fans) {
    if (!jet.arm) continue
    const thrust = vec(jet.direction).multiplyScalar(-water * 9 * jet.strength ** 2)
    apply(jet.id, thrust, jet.arm.cross(thrust))
  }

  // Fixed magnets can pull movable steel and vice versa. Two anchored
  // sources need no constraint reaction in the rigid-body solver.
  const { host } = carriedParts(board)
  const active = samples.magnets.filter((m) => moving.has(m.id) || host.has(m.id))
  const fixed = samples.magnets.filter((m) => !moving.has(m.id) && !host.has(m.id))
  for (const [i, m] of active.entries()) {
    for (let j = 0; j < i; j++)
      if (!host.has(m.id) || host.get(m.id) !== host.get(active[j].id)) interact(m, active[j], apply)
    for (const other of fixed) interact(m, other, apply)
  }
  for (const target of steel) {
    for (const m of moving.has(target.id) || host.has(target.id) ? samples.magnets : active)
      if (!host.has(m.id) || host.get(m.id) !== host.get(target.id)) interact(m, target, apply)
  }

  // Shaft loads are in N m. A body supported off-center also transfers
  // the moment of its net force around the pivot.
  for (const p of board.parts) {
    const w = forces[p.id]
    if (!w || !moving.has(p.id) || p.loose || p.ejected || isPivotBody(p)) continue
    const pose = poseOf(board, p)
    const arm = centerOf(pose, p.model, p.empty, p.panel).sub(new Vector3().setFromMatrixPosition(pose))
    const torque = arm.cross(vec(w.force)).add(vec(w.torque))
    loads[p.id] = torque.dot(axisOf(pose, p.axis)) * inertiaScale
  }
  // Transfer propeller thrust and magnetic loads at their actual moment
  // arms. A launched cell is a separate body, even if its tray is carried.
  for (const [id, parts] of carriedParts(board).payload) {
    for (const p of parts) {
      const w = forces[p.id]
      if (!w || p.ejected) continue
      const panel = host.get(p.id)!
      const center = vec(panelMass(board, panel).center).applyMatrix4(poseOf(board, panel))
      const arm = centerOf(poseOf(board, p), p.model, p.empty).sub(center)
      apply(id, vec(w.force), arm.cross(vec(w.force)).add(vec(w.torque)))
    }
  }
  return { forces, loads, reeds }
}

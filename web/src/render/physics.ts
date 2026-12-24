import { matedPosts } from '../contactPlane'
import { crossLead, flexible, mountedCablePieces } from '../cables'
import * as T from 'three'
import { enabled, inertiaScale, servo } from '../mechanics'
import { interfaces } from '../interfaces'
import { isPivotBody } from '../studTypes'
import { projectStuds, studPivots } from '../studPhysics'
import { carriedParts, panelMass } from '../panelPayload'
import { groundY } from '../scenery'
import { adapterModel, carriedMount, localFittings, mountIndex } from '../mounts'
import { bindings, initialBody, massProp } from '../geometry/colliders'
import { casterAngle, angleOf, modelOf } from '../partState'
import { bindStand, standBinding, standSpec } from '../stands'
import { bodyMatrix, builtIn, frictionOf, massOf, poseOf, restitutionOf, spinOf } from '../worldModel'
import { animate, bind } from './models'
import type { Board, BodyState, Part, V3, Wrench } from '../types'
import {
  BodyCapacityError,
  createEntityWorld,
  components,
  emptyStand,
  type Body,
  type Engine,
  type Drive,
  type Fittings,
} from './jolt'
export { createEntityWorld, loadJolt } from './jolt'

const origin = new T.Matrix4()
const axes = { x: new T.Vector3(1, 0, 0), y: new T.Vector3(0, 1, 0), z: new T.Vector3(0, 0, 1) }
function sameDrive(a: Drive, b: Drive) {
  if (typeof a === 'number' || typeof b === 'number') return a === b
  if ('primary' in a || 'primary' in b)
    return 'primary' in a && 'primary' in b && a.primary === b.primary && a.secondary === b.secondary
  return a.frame.equals(b.frame) && (a.insert ? !!b.insert && a.insert.equals(b.insert) : !b.insert)
}
interface Loose {
  mated: string
  mounts?: string
  model: string
  base: string
  body: Body
  value: Drive
  articulate: (value: Drive) => void
  moveAttachments: (next: ReturnType<typeof localFittings>) => boolean
  bearing: T.Matrix4
  mass: number
  state: BodyState
  toModel: T.Matrix4
  cell: boolean
}
interface Mounted {
  mated: string
  model: string
  body: Body
  pose: T.Matrix4
  moving: boolean
  scale?: T.Vector3
}

function surface(body: Body, part: Part) {
  body.SetFriction(frictionOf(part))
  body.SetRestitution(restitutionOf(part))
}

// A JSON round trip needn't invalidate the contact manifold or wake a stack.
function matches(a: BodyState, b: BodyState) {
  return (
    a === b ||
    (a.position.every((v, i) => v === b.position[i]) &&
      a.rotation.every((v, i) => v === b.rotation[i]) &&
      a.velocity.every((v, i) => v === b.velocity[i]) &&
      a.angular.every((v, i) => v === b.angular[i]))
  )
}

function cableFittings(board: Board, p: Part) {
  const result: ReturnType<typeof localFittings> = []
  for (const piece of mountedCablePieces(board, p)) {
    const pose = piece.pose.clone()
    if (piece.channel.startsWith('end:')) result.push({ model: piece.name, pose })
    else {
      // Tile the unit collider along the link to match the rope segments.
      const axis = new T.Vector3().setFromMatrixColumn(pose, 2)
      const count = Math.ceil(axis.length())
      pose.scale(new T.Vector3(1, 1, 1 / axis.length()))
      const center = new T.Vector3().setFromMatrixPosition(pose)
      for (let j = 0; j < count; j++)
        result.push({
          model: piece.name,
          pose: pose.clone().setPosition(center.clone().addScaledVector(axis, (j + 0.5) / count - 0.5)),
        })
    }
  }
  return result
}

// Jolt uses cylinders for the treads. Rotating those around their own
// axis would invalidate the entire panel's contact manifold every tick.
const treads = new Set(['$head_motion_road', '$head_motion_rail', '$head_motion_29'])
function panelFittings(board: Board, host: Part) {
  const result: Fittings = []
  const inverse = poseOf(board, host).invert()
  for (const p of carriedParts(board).payload.get(host.id) ?? []) {
    if (flexible(p)) {
      for (const piece of cableFittings(board, p))
        result.push({ ...piece, pose: piece.pose.premultiply(inverse) })
      continue
    }
    const model = adapterModel(board, p) ?? modelOf(board, p)
    const root = poseOf(board, p).premultiply(inverse)
    result.push({ model, pose: root, mated: matedPosts(board, p) })
    for (const m of bindings(model, p.empty)) {
      const value = treads.has(m.part)
        ? 0
        : (angleOf(board, p, m.channel) ?? spinOf(board, p) ?? animate(0, p, undefined, 0))
      const pose = standBinding(m.channel)
        ? bindStand(new T.Matrix4(), root, m, p, board)
        : bind(new T.Matrix4(), root, m, value, casterAngle(board, p))
      result.push({ model: m.part, pose })
    }
  }
  return result
}
export class BoardPhysics {
  readonly poses = new Map<string, T.Matrix4>()
  private world: ReturnType<typeof createEntityWorld>
  private loose = new Map<string, Loose>()
  private fixed = new Map<string, Mounted[]>()
  private slab?: Body
  private previous?: Board

  private capacity = 1024
  constructor(private readonly engine: Engine) {
    this.world = createEntityWorld(engine, this.capacity)
    this.world.addGround()
  }

  get bodyCount() {
    return this.world.bodyCount
  }

  private prune(board: Board) {
    let changed = false
    const next = new Map(board.parts.map((p) => [p.id, p]))
    for (const [id, entry] of this.loose) {
      const p = next.get(id)
      if (p && (entry.cell ? p.ejected : (p.loose || isPivotBody(p)) && p.model === entry.base)) continue
      this.world.remove(entry.body)
      this.loose.delete(id)
      this.poses.delete(id)
      changed = true
    }
    for (const [id, entries] of this.fixed) {
      const p = next.get(id)
      if (
        p &&
        !p.loose &&
        !isPivotBody(p) &&
        !crossLead(board, p) &&
        !carriedMount(board, p) &&
        !carriedParts(board).host.has(id)
      )
        continue
      for (const entry of entries) this.world.remove(entry.body)
      this.fixed.delete(id)
      changed = true
    }

    return changed
  }

  private mount(board: Board, p: Part, value: number, movingRoot: boolean) {
    let changed = false
    const model = adapterModel(board, p) ?? modelOf(board, p)
    const root = poseOf(board, p)
    const entries = this.fixed.get(p.id) ?? []
    const mount = (index: number, name: string, pose: T.Matrix4, moving: boolean, scale?: T.Vector3) => {
      let entry = entries[index]
      const mated = index === 0 ? matedPosts(board, p) : ''
      // Jolt's kinematic transform must be rigid. Bake the telescoping
      // length into the shape only when the stroke actually changes.
      const resized = scale && (!entry?.scale || entry.scale.distanceToSquared(scale) > 1e-12)
      if (!entry || entry.model !== name || entry.moving !== moving || entry.mated !== mated || resized) {
        if (entry) this.world.remove(entry.body)
        const body = this.world.mount(name, pose, moving, p.panel, mated, scale)
        entry = entries[index] = { body, pose, model: name, moving, mated, scale }
        changed = true
      } else if (!entry.pose.equals(pose)) {
        this.world.move(entry.body, pose)
        entry.pose = pose
        changed = true
      }
      surface(entry.body, p)
    }
    if (flexible(p)) {
      let i = 0
      for (const { model, pose } of cableFittings(board, p)) mount(i++, model, pose, true)
      while (entries.length > i) {
        this.world.remove(entries.pop()!.body)
        changed = true
      }
      this.fixed.set(p.id, entries)
      return changed
    }
    mount(0, p.panel ? JSON.stringify(p.panel) : model, root, movingRoot || p.model === 'motion_rod')
    const heads = bindings(model, p.empty)
    heads.forEach((m, i) => {
      const pose = standBinding(m.channel)
        ? bindStand(new T.Matrix4(), root, m, p, board)
        : bind(new T.Matrix4(), root, m, angleOf(board, p, m.channel) ?? value, casterAngle(board, p))
      const scale = m.channel === 'telescope' ? new T.Vector3().setFromMatrixScale(pose) : undefined
      if (scale) pose.scale(new T.Vector3(1, 1, 1).divide(scale))
      mount(i + 1, m.part, pose, true, scale)
    })
    while (entries.length > heads.length + 1) {
      this.world.remove(entries.pop()!.body)
      changed = true
    }
    this.fixed.set(p.id, entries)
    return changed
  }

  private syncLoose(board: Board, p: Part, angle: number, rotor?: { angle: number }) {
    let changed = false
    const cell = !!p.ejected
    const name = cell ? 'battery_cell' : modelOf(board, p)
    const value: Drive = standSpec(name)
      ? {
          frame: bindStand(new T.Matrix4(), origin, { channel: 'standFrame' }, p, board),
          insert: p.empty
            ? undefined
            : bindStand(new T.Matrix4(), origin, { channel: 'standInsert' }, p, board),
        }
      : name === 'motion_29'
        ? { primary: 0, secondary: casterAngle(board, p) / (2 * Math.PI) }
        : name === 'motion_5' || name === 'motion_shaft2'
          ? { primary: angle, secondary: angleOf(board, p, name === 'motion_5' ? 'clutchOut' : 'brake') ?? 0 }
          : angle
    const loosePart = cell ? { ...p, model: name, mass: undefined } : p
    const assembly = p.panel || isPivotBody(p)
    const props = assembly ? panelMass(board, p) : massProp(name, emptyStand(value))
    const mass = assembly ? props.mass : massOf(loosePart)
    const saved = board.runtime?.bodies[p.id]
    const children = mountIndex(board).children.get(p.id)
    const fittings = assembly ? panelFittings(board, p) : undefined
    const mated = cell ? '' : matedPosts(board, p)
    const mounts = fittings
      ? JSON.stringify([p.panel, props.center, props.inertia, fittings.map((f) => f.model + (f.mated ?? ''))])
      : children && !cell
        ? JSON.stringify(children.map((q) => [q.model, q.mount]))
        : undefined
    let entry = this.loose.get(p.id)
    // A driven shaft rotates the assembly relative to its free support.
    // Keep that prescribed rotation separate from the Jolt snapshot.
    const bearing = rotor ? new T.Matrix4().makeRotationAxis(axes[p.axis ?? 'y'], rotor.angle) : origin
    if (
      !entry ||
      entry.mounts !== mounts ||
      entry.mated !== mated ||
      entry.model !== name ||
      emptyStand(entry.value) !== emptyStand(value) ||
      entry.mass !== mass ||
      (saved && !matches(saved, entry.state))
    ) {
      const state = saved ?? entry?.state ?? initialBody(board, p)
      if (!saved && !entry && isPivotBody(p)) {
        const pose = poseOf(board, p)
        state.position = new T.Vector3().setFromMatrixPosition(pose).toArray()
        state.rotation = new T.Quaternion().setFromRotationMatrix(pose).toArray()
      }
      if (entry) this.world.remove(entry.body)
      const pose = (this.poses.get(p.id) ?? new T.Matrix4()).copy(bodyMatrix(state)).multiply(bearing)
      const { body, articulate, moveAttachments } = this.world.spawn(
        name,
        pose,
        mass,
        value,
        state,
        fittings ?? (mounts ? localFittings(board, p) : []),
        p.panel,
        props,
        mated,
      )
      const toModel = new T.Matrix4().makeTranslation(...props.center).invert()
      entry = {
        mated,
        mounts,
        model: name,
        base: p.model,
        body,
        value,
        articulate,
        moveAttachments,
        bearing,
        mass,
        state,
        toModel,
        cell,
      }
      this.loose.set(p.id, entry)
      this.poses.set(p.id, pose)
      changed = true
    }
    if (fittings && entry.moveAttachments(fittings)) changed = true
    if (!sameDrive(entry.value, value)) {
      entry.articulate(value)
      entry.value = value
      changed = true
    }
    if (!entry.bearing.equals(bearing)) {
      entry.bearing = bearing
      const pose = this.poses.get(p.id)!.copy(bodyMatrix(entry.state)).multiply(bearing)
      this.world.move(entry.body, pose.clone().multiply(entry.toModel.clone().invert()))
      changed = true
    }
    surface(entry.body, loosePart)
    return changed
  }

  private resizeSlab({ cols, rows, noBase }: Board) {
    if (this.slab) this.world.remove(this.slab)
    this.slab = undefined
    if (noBase) return
    // The plate extends half a pitch past each outer post, from the ground to y=0.
    this.slab = this.world.addBox(
      new T.Vector3(cols * 6, -groundY / 2, rows * 6),
      new T.Matrix4().makeTranslation((cols - 1) * 6, groundY / 2, (rows - 1) * 6),
    )
  }

  private clearSlab() {
    if (!this.slab) return
    for (const [id, entry] of this.loose) {
      const lift = this.world.slabLift(entry.body, this.slab)
      if (!lift) continue
      const [x, y, z] = entry.state.position
      entry.state = { ...entry.state, position: [x, y + lift, z] }
      const pose = this.poses.get(id)!.setPosition(...entry.state.position)
      this.world.move(entry.body, pose.clone().multiply(entry.toModel.clone().invert()))
    }
  }

  private attachStuds(board: Board) {
    this.world.clearHinges()
    for (const { part, socket, panel, post, axis } of studPivots(board)) {
      const child = this.loose.get(part.id)
      const free = panel && this.loose.get(panel.id)
      const support = panel ? (free?.body ?? this.fixed.get(panel.id)?.[0].body) : this.slab
      if (!child || !support) continue
      const at = post.clone()
      if (free) at.applyMatrix4(free.toModel)
      else if (!panel) at.sub(new T.Vector3((board.cols - 1) * 6, groundY / 2, (board.rows - 1) * 6))
      this.world.hinge(child.body, support, socket.clone().applyMatrix4(child.toModel), at, axis)
    }
  }

  private sync(board: Board) {
    if (board.gravity !== this.previous?.gravity) this.world.setGravity(board.gravity ?? 1)
    // A simulation tick shares the immutable placement list with its
    // predecessor. Only driven parts and loose bodies need synchronizing.
    const edited = board.parts !== this.previous?.parts
    const resized =
      board.noBase !== this.previous?.noBase ||
      board.cols !== this.previous?.cols ||
      board.rows !== this.previous?.rows
    const recable = resized || board.gravity !== this.previous?.gravity
    let changed = resized
    if (resized) this.resizeSlab(board)
    if (edited && this.prune(board)) changed = true
    const { host } = carriedParts(board)
    for (const p of board.parts) {
      // A lead running between moving frames is simulated by the rope and
      // distance limit. A fixed compound here would pin one end in space.
      if (crossLead(board, p) || carriedMount(board, p) || (host.has(p.id) && !p.ejected)) continue
      const rotor = board.runtime?.rotors[p.id]
      if (
        !edited &&
        !(recable && flexible(p)) &&
        !p.mount &&
        board.runtime?.cords?.[p.id] === this.previous?.runtime?.cords?.[p.id] &&
        !p.loose &&
        !isPivotBody(p) &&
        !p.ejected &&
        !rotor &&
        !this.previous?.runtime?.rotors[p.id] &&
        board.runtime?.instruments?.[p.id] === this.previous?.runtime?.instruments?.[p.id]
      )
        continue
      const value = angleOf(board, p) ?? spinOf(board, p) ?? animate(0, p, undefined, 0)
      const bearing = rotor && !builtIn(p) ? rotor : undefined
      if (!p.loose && !isPivotBody(p) && !host.has(p.id) && this.mount(board, p, value, !!bearing))
        changed = true
      if (
        (p.loose || p.ejected || isPivotBody(p)) &&
        this.syncLoose(board, p, value, p.ejected ? undefined : bearing)
      )
        changed = true
    }
    if (edited || this.world.detached) this.attachStuds(board)
    // Wake sleeping parts before testing contacts with the new slab.
    if (changed) for (const { body } of this.loose.values()) this.world.activate(body)
    if (
      !this.previous ||
      this.previous.noBase ||
      board.cols > this.previous.cols ||
      board.rows > this.previous.rows
    )
      this.clearSlab()
    this.previous = board
  }

  // Project a contact impulse onto the moving head's actual degree of
  // freedom. A rack has a translation axis and no moment arm.
  private reactions(board: Board, impulses: Map<Part, number>) {
    const shafts = new Map<number, { part: Part; pivot?: T.Vector3; axis: T.Vector3 }>()
    const rig = interfaces(board.parts)
    for (const p of board.parts) {
      const entries = this.fixed.get(p.id)
      if (!entries || !board.runtime?.rotors[p.id] || (!rig.members.has(p.id) && !enabled(board, p))) continue
      const root = entries[0].pose
      if (!builtIn(p)) {
        const pivot = new T.Vector3().setFromMatrixPosition(root)
        const axis = axes[p.axis ?? 'y'].clone().transformDirection(root)
        for (const e of entries) shafts.set(e.body.GetUserData(), { part: p, pivot, axis })
      } else
        bindings(adapterModel(board, p) ?? modelOf(board, p), p.empty).forEach((m, i) => {
          if (m.channel === 'travel' && m.axis) {
            const axis = new T.Vector3(...m.axis).transformDirection(root)
            shafts.set(entries[i + 1].body.GetUserData(), { part: p, axis })
            return
          }
          if (m.channel !== 'spin' || !m.pivot || !m.axis) return
          const pivot = new T.Vector3(...m.at).add(new T.Vector3(...m.pivot)).applyMatrix4(root)
          const axis = new T.Vector3(...m.axis)
            .transformDirection(root)
            .multiplyScalar(m.degPerUnit / (servo(p) ? 1 : 360))
          shafts.set(entries[i + 1].body.GetUserData(), { part: p, pivot, axis })
        })
    }
    if (!shafts.size) return
    return (id: number, point: V3, normal: V3, impulse: number) => {
      const joint = shafts.get(id)
      if (!joint) return
      const direction = new T.Vector3(...normal)
      if (joint.pivot) direction.crossVectors(new T.Vector3(...point).sub(joint.pivot), direction)
      const reaction = direction.dot(joint.axis) * impulse * inertiaScale
      impulses.set(joint.part, (impulses.get(joint.part) ?? 0) + reaction)
    }
  }

  advance(
    board: Board,
    dt: number,
    forces: Record<string, Wrench> = {},
    impulses?: Map<Part, number>,
    constrain?: (bodies: Record<string, BodyState>) => void,
  ): Record<string, BodyState> {
    const starts = new Map<Mounted, T.Matrix4>()
    if (impulses)
      for (const entries of this.fixed.values())
        for (const entry of entries) if (entry.moving) starts.set(entry, entry.pose)
    // Cable spans may add many native bodies for a single inventory item.
    // Grow only before a step, preserving the last completed checkpoint.
    if (board !== this.previous) {
      let scene = board
      for (;;) {
        try {
          this.sync(scene)
          break
        } catch (error) {
          if (!(error instanceof BodyCapacityError)) throw error
          const bodies = Object.fromEntries([...this.loose].map(([id, e]) => [id, e.state]))
          scene = {
            ...board,
            runtime: {
              rotors: {},
              reeds: {},
              ...scene.runtime,
              bodies: { ...bodies, ...scene.runtime?.bodies },
            },
          }
          this.dispose()
          this.capacity *= 2
          this.world = createEntityWorld(this.engine, this.capacity)
          this.world.addGround()
          starts.clear()
        }
      }
    }
    if (!this.loose.size) return {}
    const collect = impulses ? this.reactions(board, impulses) : undefined
    // Splitting Jolt steps requires interpolating kinematic transforms
    // too. Reaching the final pose on step one would double impact speed.
    const midpoints = new Map<Mounted, T.Matrix4>()
    if (collect)
      for (const entries of this.fixed.values())
        for (const entry of entries) {
          const from = starts.get(entry)
          if (!from || from === entry.pose) continue
          const q = new T.Quaternion()
            .setFromRotationMatrix(from)
            .slerp(new T.Quaternion().setFromRotationMatrix(entry.pose), 0.5)
          const at = new T.Vector3()
            .setFromMatrixPosition(from)
            .lerp(new T.Vector3().setFromMatrixPosition(entry.pose), 0.5)
          midpoints.set(entry, new T.Matrix4().makeRotationFromQuaternion(q).setPosition(at))
        }
    const ticks = this.world.step(
      dt,
      (half) => {
        for (const [entry, mid] of midpoints) this.world.move(entry.body, half === 0 ? mid : entry.pose)
        for (const [id, { body }] of this.loose)
          if (Object.hasOwn(forces, id)) this.world.apply(body, forces[id])
      },
      collect,
    )
    const result: Record<string, BodyState> = Object.create(null)
    for (const [id, entry] of this.loose) {
      if (ticks) {
        const { body, toModel, bearing } = entry
        const worldPose = this.world.pose(body, this.poses.get(id)!).multiply(toModel)
        const pose = bearing === origin ? worldPose : worldPose.clone().multiply(bearing.clone().transpose())
        entry.state = {
          position: new T.Vector3().setFromMatrixPosition(pose).toArray(),
          rotation: new T.Quaternion().setFromRotationMatrix(pose).normalize().toArray(),
          velocity: components(body.GetLinearVelocity()),
          angular: components(body.GetAngularVelocity()),
        }
      }
      result[id] = entry.state
    }
    if (ticks) {
      constrain?.(result)
      projectStuds(board, result)
      // Feed constraint corrections back into the native bodies. Rebuilding
      // their shapes would discard contact manifolds and hinge state.
      for (const [id, entry] of this.loose) {
        const state = result[id]
        if (state === entry.state) continue
        entry.state = state
        const pose = this.poses.get(id)!.copy(bodyMatrix(state)).multiply(entry.bearing)
        this.world.restore(entry.body, pose.clone().multiply(entry.toModel.clone().invert()), state)
      }
    }
    return result
  }

  update(board: Board, dt: number) {
    this.advance(board, dt)
  }

  dispose() {
    this.world.dispose()
    this.slab = undefined
    this.poses.clear()
    this.loose.clear()
    this.fixed.clear()
    this.previous = undefined
  }
}

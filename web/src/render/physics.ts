import { flexible, cablePieces } from '../cables'
import type Ammo from 'ammojs3'
import * as T from 'three'
import { enabled, inertiaScale, servo } from '../mechanics'
import { interfaces } from '../interfaces'
import { visualBounds } from '../board'
import { carriedMount, localFittings, mountIndex } from '../mounts'
import { bindings, colliders, initialBody, massProp, skin } from '../geometry/colliders'
import { angleOf, modelOf } from '../partState'
import { bindStand, standBinding, standSpec } from '../stands'
import { bodyMatrix, builtIn, frictionOf, massOf, poseOf, restitutionOf, spinOf } from '../worldModel'
import { animate, bind } from './models'
import type { Board, BodyState, Part, V3, Wrench } from '../types'

type Bullet = typeof Ammo

// The test fixture supplies the actual installed WASM bytes. Vite emits the
// same binary as a local, fingerprinted asset for the browser and offline app.
export async function loadBullet(wasmBinary?: Uint8Array): Promise<Bullet> {
  const { default: factory } = await import('ammojs3/dist/ammo.wasm.js')
  if (wasmBinary) return factory.call({}, { wasmBinary })
  const { default: url } = await import('ammojs3/dist/ammo.wasm.wasm?url')
  return factory.call({}, { locateFile: () => url })
}

interface Body {
  shape: Ammo.btCollisionShape
  motion: Ammo.btDefaultMotionState
  rigid: Ammo.btRigidBody
  release: () => void
}

const origin = new T.Matrix4()
const axes = { x: new T.Vector3(1, 0, 0), y: new T.Vector3(0, 1, 0), z: new T.Vector3(0, 0, 1) }
const components = (v: Ammo.btVector3): V3 => [v.x(), v.y(), v.z()]

// Most heads use one scalar. A detached stand has two different transforms
// in the same rigid body, and the insert can be removed independently.
type Drive = number | { frame: T.Matrix4; insert?: T.Matrix4 }
function sameDrive(a: Drive, b: Drive) {
  if (typeof a === 'number' || typeof b === 'number') return a === b
  return a.frame.equals(b.frame) && (a.insert ? !!b.insert && a.insert.equals(b.insert) : !b.insert)
}
const emptyStand = (drive: Drive) => typeof drive !== 'number' && !drive.insert

// The world owns its native resources. Bullet borrows compound children for
// the lifetime of the shape, and owns all transform and velocity views.
export function createEntityWorld(a: Bullet) {
  const config = new a.btDefaultCollisionConfiguration()
  const dispatcher = new a.btCollisionDispatcher(config)
  const broadphase = new a.btDbvtBroadphase()
  const solver = new a.btSequentialImpulseConstraintSolver()
  const world = new a.btDiscreteDynamicsWorld(dispatcher, broadphase, solver, config)
  const vector = new a.btVector3(0, -30, 0)
  const zero = new a.btVector3(0, 0, 0)
  const upper = new a.btVector3(0, 0, 0)
  const rotation = new a.btQuaternion(0, 0, 0, 1)
  const start = new a.btTransform()
  const q = new T.Quaternion()
  const bodies = new Set<Body>()
  let index = 0
  world.setGravity(vector)
  function setGravity(scale: number) {
    for (const body of bodies) if (!body.rigid.isStaticObject()) body.rigid.activate(true)
    vector.setValue(0, -30 * scale, 0)
    world.setGravity(vector)
  }
  let fraction = 0
  let disposed = false

  function transform(pose: T.Matrix4) {
    const e = pose.elements
    vector.setValue(e[12], e[13], e[14])
    q.setFromRotationMatrix(pose)
    rotation.setValue(q.x, q.y, q.z, q.w)
    start.setIdentity()
    start.setOrigin(vector)
    start.setRotation(rotation)
    return start
  }

  function add(
    shape: Ammo.btCollisionShape,
    pose: T.Matrix4,
    mass: number,
    release: () => void,
    inertia?: V3,
    kinematic = false,
  ): Body {
    const motion = new a.btDefaultMotionState(transform(pose))
    vector.setValue(0, 0, 0)
    if (inertia) vector.setValue(...inertia)
    else if (mass > 0) shape.calculateLocalInertia(mass, vector)
    const info = new a.btRigidBodyConstructionInfo(mass, motion, shape, vector)
    const rigid = new a.btRigidBody(info)
    a.destroy(info)
    rigid.setUserIndex(++index)
    rigid.setFriction(0.9)
    if (kinematic) {
      rigid.setCollisionFlags(2) // CF_KINEMATIC_OBJECT
      rigid.setActivationState(4) // DISABLE_DEACTIVATION
    }
    world.addRigidBody(rigid)
    const body = { shape, motion, rigid, release }
    bodies.add(body)
    return body
  }

  function addBox(half: T.Vector3, pose: T.Matrix4, mass = 0, velocity?: T.Vector3): Body {
    vector.setValue(half.x, half.y, half.z)
    const shape = new a.btBoxShape(vector)
    const body = add(shape, pose, mass, () => a.destroy(shape))
    if (velocity) {
      vector.setValue(velocity.x, velocity.y, velocity.z)
      body.rigid.setLinearVelocity(vector)
    }
    return body
  }

  // Keep free parts in reach even at zero gravity. The collision tray is a
  // single static body with a plate and five invisible travel limits.
  function tray(cols: number, rows: number, height: number, w = cols * 6, d = rows * 6) {
    const shape = new a.btCompoundShape()
    const children: Ammo.btBoxShape[] = []
    const h = height / 2
    function panel(x: number, y: number, z: number, dx: number, dy: number, dz: number) {
      vector.setValue(dx, dy, dz)
      const box = new a.btBoxShape(vector)
      children.push(box)
      shape.addChildShape(transform(new T.Matrix4().makeTranslation(x, y, z)), box)
    }
    panel(0, -1, 0, cols * 6, 1, rows * 6)
    panel(0, height + 2, 0, w, 2, d)
    for (const sign of [-1, 1]) {
      panel(sign * (w + 2), h, 0, 2, h, d)
      panel(0, h, sign * (d + 2), w, h, 2)
    }
    return add(shape, new T.Matrix4().makeTranslation((cols - 1) * 6, 0, (rows - 1) * 6), 0, () => {
      a.destroy(shape)
      for (const box of children) a.destroy(box)
    })
  }

  // Fixed assemblies have independently driven heads. A detached part carries
  // its entire assembly as one rigid compound centered at its center of mass.
  function compound(model: string, value?: Drive, fittings: ReturnType<typeof localFittings> = []) {
    const shape = new a.btCompoundShape()
    const children: Ammo.btCollisionShape[] = []
    const local = new T.Matrix4()
    const offset = new T.Vector3()
    const empty = value !== undefined && emptyStand(value)
    const pieces = colliders(model, empty)
    if (value !== undefined) offset.fromArray(massProp(model, empty).center)
    const at = new T.Vector3()
    function place({ binding, center }: (typeof pieces)[number], v: Drive) {
      local.identity()
      if (binding) {
        if (typeof v === 'number') bind(local, origin, binding, v)
        else local.copy(binding.channel === 'standFrame' ? v.frame : v.insert!)
      }
      at.copy(center).applyMatrix4(local).sub(offset)
      local.extractRotation(local).setPosition(at)
      return transform(local)
    }
    // A fitting carried by a free tool belongs to that same collision body.
    // A separate fixed collider here would push its own host away every tick.
    function addPiece(piece: (typeof pieces)[number], frame?: T.Matrix4) {
      const { half, points, binding } = piece
      if (binding && value === undefined) return
      const scale = binding?.bindingType === 'scale' && typeof value === 'number' ? 1 + value : 1
      let child: Ammo.btCollisionShape
      if (points) {
        const hull = new a.btConvexHullShape()
        hull.setMargin(skin)
        for (const point of points) {
          vector.setValue(point.x, point.y, point.z)
          hull.addPoint(vector)
        }
        child = hull
      } else {
        vector.setValue(half.x, half.y, half.z)
        child = new a.btBoxShape(vector)
      }
      if (scale !== 1) {
        vector.setValue(scale, scale, scale)
        child.setLocalScaling(vector)
      }
      if (frame) {
        at.copy(piece.center).applyMatrix4(frame).sub(offset)
        local.extractRotation(frame).setPosition(at)
        shape.addChildShape(transform(local), child)
      } else shape.addChildShape(place(piece, value ?? 0), child)
      children.push(child)
    }
    for (const piece of pieces) addPiece(piece)
    for (const fitting of fittings)
      for (const piece of colliders(fitting.model)) addPiece(piece, fitting.pose)
    return {
      shape,
      articulate(v: Drive) {
        // Detached compounds include all children in generated order.
        pieces.forEach((piece, i) => {
          if (!piece.binding) return
          if (piece.binding.bindingType === 'scale' && typeof v === 'number') {
            vector.setValue(1 + v, 1 + v, 1 + v)
            children[i].setLocalScaling(vector)
          }
          shape.updateChildTransform(i, place(piece, v), i === pieces.length - 1)
        })
      },
      release() {
        a.destroy(shape)
        for (const child of children) a.destroy(child)
      },
    }
  }

  // The immutable, mounted geometry is shared across copies of a model.
  const fixed = new Map<string, ReturnType<typeof compound>>()
  function mount(model: string, pose: T.Matrix4, moving: boolean) {
    if (!fixed.has(model)) fixed.set(model, compound(model))
    return add(fixed.get(model)!.shape, pose, 0, () => {}, undefined, moving)
  }
  function move(body: Body, pose: T.Matrix4) {
    body.motion.setWorldTransform(transform(pose))
    if (!body.rigid.isKinematicObject()) {
      body.rigid.setCenterOfMassTransform(start)
      world.updateSingleAabb(body.rigid)
    }
  }

  // An old checkpoint or a resize can leave a body entirely beyond the
  // new walls. Shift only the overhanging axes, keeping the launch, spin
  // and elevation intact. Center an oversized accessory on a narrow tray.
  function contain(body: Body, board: Board, travel?: { x: boolean; z: boolean }) {
    body.rigid.getAabb(vector, upper)
    function correction(low: number, high: number, count: number) {
      const min = -6 - low
      const max = count * 12 - 6 - high
      // Oversized bodies already meet the wider physical walls during travel.
      if (min > max) return travel ? 0 : (min + max) / 2
      return T.MathUtils.clamp(0, min, max)
    }
    const dx = travel && !travel.x ? 0 : correction(vector.x(), upper.x(), board.cols)
    const dz = travel && !travel.z ? 0 : correction(vector.z(), upper.z(), board.rows)
    if (!dx && !dz) return
    const offset = new T.Vector3(dx, 0, dz)
    const matrix = pose(body, new T.Matrix4())
    matrix.elements[12] += dx
    matrix.elements[14] += dz
    move(body, matrix)
    if (travel) {
      const v = body.rigid.getLinearVelocity()
      const bounce = -body.rigid.getRestitution()
      vector.setValue(dx * v.x() < 0 ? bounce * v.x() : v.x(), v.y(), dz * v.z() < 0 ? bounce * v.z() : v.z())
      body.rigid.setLinearVelocity(vector)
    }
    return offset
  }

  function spawn(
    model: string,
    pose: T.Matrix4,
    mass: number,
    value: Drive,
    state: BodyState,
    fittings: ReturnType<typeof localFittings>,
  ) {
    const props = massProp(model, emptyStand(value))
    const inertia = props.inertia.map((v) => (v * mass) / props.mass) as V3
    const { shape, release, articulate } = compound(model, value, fittings)
    const body = add(
      shape,
      pose.clone().multiply(new T.Matrix4().makeTranslation(...props.center)),
      mass,
      release,
      inertia,
    )
    vector.setValue(...state.velocity)
    body.rigid.setLinearVelocity(vector)
    vector.setValue(...state.angular)
    body.rigid.setAngularVelocity(vector)
    return { body, articulate }
  }
  function apply({ rigid }: Body, { force, torque }: Wrench) {
    if (Math.hypot(...force, ...torque) < 1e-7) return
    rigid.activate(true)
    vector.setValue(...force)
    rigid.applyForce(vector, zero)
    vector.setValue(...torque)
    rigid.applyTorque(vector)
  }
  function remove(body: Body) {
    if (!bodies.delete(body)) return
    world.removeRigidBody(body.rigid)
    a.destroy(body.rigid)
    a.destroy(body.motion)
    body.release()
  }
  function pose(body: Body, out: T.Matrix4) {
    const t = body.rigid.getWorldTransform()
    const v = t.getOrigin()
    t.getBasis().getRotation(rotation)
    q.set(rotation.x(), rotation.y(), rotation.z(), rotation.w()).normalize()
    return out.makeRotationFromQuaternion(q).setPosition(v.x(), v.y(), v.z())
  }
  function contacts(
    collect: (id: number, point: Ammo.btVector3, normal: Ammo.btVector3, impulse: number) => void,
  ) {
    for (let i = 0; i < dispatcher.getNumManifolds(); i++) {
      const m = dispatcher.getManifoldByIndexInternal(i)
      for (let j = 0; j < m.getNumContacts(); j++) {
        const point = m.getContactPoint(j)
        const impulse = point.getAppliedImpulse()
        if (!impulse) continue
        const normal = point.get_m_normalWorldOnB()
        collect(m.getBody0().getUserIndex(), point.getPositionWorldOnA(), normal, impulse)
        collect(m.getBody1().getUserIndex(), point.getPositionWorldOnB(), normal, -impulse)
      }
    }
  }
  function step(dt: number, beforeTick?: (half?: number) => void, afterTick?: () => void) {
    fraction += T.MathUtils.clamp(dt * 60, 0, 5)
    const ticks = Math.floor(fraction)
    fraction -= ticks
    for (let i = 0; i < ticks; i++) {
      if (afterTick) {
        // A brief impact can end before the second contact manifold.
        for (let half = 0; half < 2; half++) {
          beforeTick?.(half)
          world.stepSimulation(1 / 120, 1, 1 / 120)
          afterTick()
        }
      } else {
        beforeTick?.()
        world.stepSimulation(1 / 60, 5, 1 / 120)
      }
    }
    return ticks
  }
  function dispose() {
    if (disposed) return
    disposed = true
    for (const body of bodies) remove(body)
    for (const model of fixed.values()) model.release()
    fixed.clear()
    for (const resource of [
      start,
      rotation,
      vector,
      zero,
      upper,
      world,
      solver,
      broadphase,
      dispatcher,
      config,
    ])
      a.destroy(resource)
  }
  return {
    addBox,
    contacts,
    tray,
    mount,
    move,
    spawn,
    contain,
    apply,
    setGravity,
    remove,
    pose,
    step,
    dispose,
    get bodyCount() {
      return bodies.size
    },
  }
}

interface Loose {
  mounts?: string
  model: string
  base: string
  body: Body
  value: Drive
  articulate: (value: Drive) => void
  bearing: T.Matrix4
  mass: number
  state: BodyState
  toModel: T.Matrix4
  cell: boolean
}
interface Mounted {
  model: string
  body: Body
  pose: T.Matrix4
  moving: boolean
}

function surface(body: Body, part: Part) {
  body.rigid.setFriction(frictionOf(part))
  body.rigid.setRestitution(restitutionOf(part))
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

export class BoardPhysics {
  readonly poses = new Map<string, T.Matrix4>()
  private world: ReturnType<typeof createEntityWorld>
  private loose = new Map<string, Loose>()
  private fixed = new Map<string, Mounted[]>()
  private floor?: Body
  private ceiling = 0
  private wallX = 0
  private wallZ = 0
  private previous?: Board

  constructor(a: Bullet) {
    this.world = createEntityWorld(a)
  }

  get bodyCount() {
    return this.world.bodyCount
  }

  private prune(board: Board) {
    let changed = false
    const next = new Map(board.parts.map((p) => [p.id, p]))
    for (const [id, entry] of this.loose) {
      const p = next.get(id)
      if (p && (entry.cell ? p.ejected : p.loose && p.model === entry.base)) continue
      this.world.remove(entry.body)
      this.loose.delete(id)
      this.poses.delete(id)
      changed = true
    }
    for (const [id, entries] of this.fixed) {
      const p = next.get(id)
      if (p && !p.loose && !carriedMount(board, p) && !(p.mount && p.model === 'adapters')) continue
      for (const entry of entries) this.world.remove(entry.body)
      this.fixed.delete(id)
      changed = true
    }

    return changed
  }

  private mount(board: Board, p: Part, value: number, movingRoot: boolean) {
    let changed = false
    const model = modelOf(board, p)
    const root = poseOf(board, p)
    const entries = this.fixed.get(p.id) ?? []
    const mount = (index: number, name: string, pose: T.Matrix4, moving: boolean) => {
      let entry = entries[index]
      if (!entry || entry.model !== name || entry.moving !== moving) {
        if (entry) this.world.remove(entry.body)
        const body = this.world.mount(name, pose, moving)
        entry = entries[index] = { body, pose, model: name, moving }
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
      for (const piece of cablePieces(board, p)) {
        if (piece.channel.startsWith('end:')) mount(i++, piece.name, piece.pose, true)
        else {
          // Bullet has no instance scaling. Tile the unit collider along the link.
          const pose = piece.pose.clone(),
            axis = new T.Vector3().setFromMatrixColumn(pose, 2)
          const count = Math.ceil(axis.length())
          pose.scale(new T.Vector3(1, 1, 1 / axis.length()))
          const center = new T.Vector3().setFromMatrixPosition(pose)
          for (let j = 0; j < count; j++)
            mount(
              i++,
              piece.name,
              pose.clone().setPosition(center.clone().addScaledVector(axis, (j + 0.5) / count - 0.5)),
              true,
            )
        }
      }
      while (entries.length > i) {
        this.world.remove(entries.pop()!.body)
        changed = true
      }
      this.fixed.set(p.id, entries)
      return changed
    }
    mount(0, model, root, movingRoot)
    const heads = bindings(model, p.empty)
    heads.forEach((m, i) => {
      const pose = standBinding(m.channel)
        ? bindStand(new T.Matrix4(), root, m, p, board)
        : bind(new T.Matrix4(), root, m, value)
      mount(i + 1, m.part, pose, true)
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
      : angle
    const loosePart = cell ? { ...p, model: name, mass: undefined } : p
    const mass = massOf(loosePart)
    const saved = board.runtime?.bodies[p.id]
    const children = mountIndex(board).children.get(p.id)
    const mounts = children && !cell ? JSON.stringify(children.map((q) => [q.model, q.mount])) : undefined
    let entry = this.loose.get(p.id)
    // A driven shaft rotates the assembly relative to its free support.
    // Keep that prescribed rotation separate from the Bullet snapshot.
    const bearing = rotor ? new T.Matrix4().makeRotationAxis(axes[p.axis ?? 'y'], rotor.angle) : origin
    if (
      !entry ||
      entry.mounts !== mounts ||
      entry.model !== name ||
      emptyStand(entry.value) !== emptyStand(value) ||
      entry.mass !== mass ||
      (saved && !matches(saved, entry.state))
    ) {
      const state = saved ?? entry?.state ?? initialBody(board, p)
      if (entry) this.world.remove(entry.body)
      const pose = (this.poses.get(p.id) ?? new T.Matrix4()).copy(bodyMatrix(state)).multiply(bearing)
      const { body, articulate } = this.world.spawn(
        name,
        pose,
        mass,
        value,
        state,
        mounts ? localFittings(board, p) : [],
      )
      const toModel = new T.Matrix4().makeTranslation(...massProp(name, emptyStand(value)).center).invert()
      entry = {
        mounts,
        model: name,
        base: p.model,
        body,
        value,
        articulate,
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
    if (changed || board.cols !== this.previous?.cols || board.rows !== this.previous?.rows) {
      const offset = this.world.contain(entry.body, board)
      if (offset) {
        const position = offset.add(new T.Vector3(...entry.state.position)).toArray()
        entry.state = { ...entry.state, position }
        this.poses.get(p.id)!.setPosition(...position)
      }
    }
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

  private syncTray(board: Board) {
    let ceiling = 144,
      wallX = board.cols * 6,
      wallZ = board.rows * 6
    for (const p of board.parts) {
      ceiling = Math.max(ceiling, p.y + 96)
      if (!p.loose) continue
      // A detached part wider than the entire plate would wedge between
      // the invisible travel limits. Leave it room to land on the actual slab.
      const box = visualBounds(p)
      wallX = Math.max(wallX, (box[3] - box[0]) / 2 + 0.1)
      wallZ = Math.max(wallZ, (box[5] - box[2]) / 2 + 0.1)
    }
    const resize =
      board.cols !== this.previous?.cols ||
      board.rows !== this.previous?.rows ||
      ceiling !== this.ceiling ||
      wallX !== this.wallX ||
      wallZ !== this.wallZ
    if (!resize) return false

    this.ceiling = ceiling
    this.wallX = wallX
    this.wallZ = wallZ
    if (this.floor) this.world.remove(this.floor)
    this.floor = this.world.tray(board.cols, board.rows, ceiling, wallX, wallZ)
    // Bullet multiplies the two restitution coefficients on contact.
    this.floor.rigid.setRestitution(1)
    return true
  }

  private sync(board: Board) {
    if (board.gravity !== this.previous?.gravity) this.world.setGravity(board.gravity ?? 1)
    // A simulation tick shares the immutable placement list with its
    // predecessor. Only driven parts and loose bodies need synchronizing.
    const edited = board.parts !== this.previous?.parts
    const resized = board.cols !== this.previous?.cols || board.rows !== this.previous?.rows
    let changed = (edited || resized) && this.syncTray(board)
    if (edited && this.prune(board)) changed = true
    for (const p of board.parts) {
      if (carriedMount(board, p) || (p.mount && p.model === 'adapters')) continue
      const rotor = board.runtime?.rotors[p.id]
      if (
        !edited &&
        !p.mount &&
        board.runtime?.cords?.[p.id] === this.previous?.runtime?.cords?.[p.id] &&
        !p.loose &&
        !p.ejected &&
        !rotor &&
        !this.previous?.runtime?.rotors[p.id] &&
        board.runtime?.instruments?.[p.id] === this.previous?.runtime?.instruments?.[p.id]
      )
        continue
      const value = angleOf(board, p) ?? spinOf(board, p) ?? animate(0, p, undefined, 0)
      const bearing = rotor && !builtIn(p) ? rotor : undefined
      if (!p.loose && this.mount(board, p, value, !!bearing)) changed = true
      if ((p.loose || p.ejected) && this.syncLoose(board, p, value, p.ejected ? undefined : bearing))
        changed = true
    }
    // A sleeping body may have lost its support.
    if (changed) for (const { body } of this.loose.values()) body.rigid.activate(true)
    this.previous = board
  }

  // Convert the solver's normal impulse at the contact point into a signed
  // angular impulse at the actual pivot, including counter-rotating pinions.
  private reactions(board: Board, impulses: Map<Part, number>) {
    const shafts = new Map<number, { part: Part; pivot: T.Vector3; axis: T.Vector3 }>()
    const rig = interfaces(board.parts)
    for (const p of board.parts) {
      const entries = this.fixed.get(p.id)
      if (!entries || !board.runtime?.rotors[p.id] || (!rig.members.has(p.id) && !enabled(board, p))) continue
      const root = entries[0].pose
      if (!builtIn(p)) {
        const pivot = new T.Vector3().setFromMatrixPosition(root)
        const axis = axes[p.axis ?? 'y'].clone().transformDirection(root)
        for (const e of entries) shafts.set(e.body.rigid.getUserIndex(), { part: p, pivot, axis })
      } else
        bindings(modelOf(board, p), p.empty).forEach((m, i) => {
          if (m.channel !== 'spin' || !m.pivot || !m.axis) return
          const pivot = new T.Vector3(...m.at).add(new T.Vector3(...m.pivot)).applyMatrix4(root)
          const axis = new T.Vector3(...m.axis)
            .transformDirection(root)
            .multiplyScalar(m.degPerUnit / (servo(p) ? 1 : 360))
          shafts.set(entries[i + 1].body.rigid.getUserIndex(), { part: p, pivot, axis })
        })
    }
    if (!shafts.size) return
    return () =>
      this.world.contacts((id, point, normal, impulse) => {
        const joint = shafts.get(id)
        if (!joint) return
        const arm = new T.Vector3(...components(point)).sub(joint.pivot)
        const torque = arm.cross(new T.Vector3(...components(normal))).dot(joint.axis)
        impulses.set(joint.part, (impulses.get(joint.part) ?? 0) + torque * impulse * inertiaScale)
      })
  }

  advance(
    board: Board,
    dt: number,
    forces: Record<string, Wrench> = {},
    impulses?: Map<Part, number>,
  ): Record<string, BodyState> {
    const starts = new Map<Mounted, T.Matrix4>()
    if (impulses)
      for (const entries of this.fixed.values())
        for (const entry of entries) if (entry.moving) starts.set(entry, entry.pose)
    if (board !== this.previous) this.sync(board)
    if (!this.loose.size) return {}
    const collect = impulses ? this.reactions(board, impulses) : undefined
    // Splitting Bullet steps requires interpolating kinematic transforms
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
    // A very wide accessory can push a shared wall past the edge of the
    // slab. Keep smaller pieces over the floor on just those widened axes.
    const travel = { x: this.wallX > board.cols * 6, z: this.wallZ > board.rows * 6 }
    const result: Record<string, BodyState> = Object.create(null)
    for (const [id, entry] of this.loose) {
      if (ticks) {
        const { body, toModel, bearing } = entry
        if (travel.x || travel.z) this.world.contain(body, board, travel)
        const worldPose = this.world.pose(body, this.poses.get(id)!).multiply(toModel)
        const pose = bearing === origin ? worldPose : worldPose.clone().multiply(bearing.clone().transpose())
        entry.state = {
          position: new T.Vector3().setFromMatrixPosition(pose).toArray(),
          rotation: new T.Quaternion().setFromRotationMatrix(pose).normalize().toArray(),
          velocity: components(body.rigid.getLinearVelocity()),
          angular: components(body.rigid.getAngularVelocity()),
        }
      }
      result[id] = entry.state
    }
    return result
  }

  update(board: Board, dt: number) {
    this.advance(board, dt)
  }

  dispose() {
    this.world.dispose()
    this.poses.clear()
    this.loose.clear()
    this.fixed.clear()
    this.previous = undefined
  }
}

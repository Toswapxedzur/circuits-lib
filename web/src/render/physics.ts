import { matedPosts } from '../contactPlane'
import { crossLead, flexible, mountedCablePieces } from '../cables'
import type Ammo from 'ammojs3'
import * as T from 'three'
import { enabled, inertiaScale, servo } from '../mechanics'
import { interfaces } from '../interfaces'
import type { Panel } from '../panels'
import { isPivotBody } from '../studTypes'
import { projectStuds, studPivots } from '../studPhysics'
import { carriedParts, panelMass } from '../panelPayload'
import { groundY } from '../scenery'
import { adapterModel, carriedMount, localFittings, mountIndex } from '../mounts'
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

  function addGround() {
    vector.setValue(0, 1, 0)
    const plane = new a.btStaticPlaneShape(vector, groundY)
    const ground = add(plane, origin, 0, () => a.destroy(plane))
    // Bullet multiplies both coefficients. Preserve the falling part's bounce.
    ground.rigid.setRestitution(1)
  }

  // Fixed assemblies have independently driven heads. A detached part carries
  // its entire assembly as one rigid compound centered at its center of mass.
  function compound(
    model: string,
    value?: Drive,
    fittings: Fittings = [],
    panel?: Panel,
    center?: V3,
    mated = '',
  ) {
    const shape = new a.btCompoundShape()
    const children: Ammo.btCollisionShape[] = []
    const local = new T.Matrix4()
    const offset = new T.Vector3()
    const empty = value !== undefined && emptyStand(value)
    const pieces = colliders(model, empty, panel)
    let stud: Ammo.btCollisionShape | undefined
    if (center) offset.fromArray(center)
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
    function addPiece(piece: (typeof pieces)[number], frame?: T.Matrix4, mask = mated) {
      const { half, points, binding } = piece
      if (binding && (value === undefined || frame)) return
      const scale = binding?.bindingType === 'scale' && typeof value === 'number' ? 1 + value : 1
      let child: Ammo.btCollisionShape
      const post = panel && !frame && piece.volume === 9
      if (post && stud) child = stud
      else if (
        piece.stud?.kind === 'post' &&
        mask.includes('|' + piece.center.x + ',' + piece.center.z + '|')
      ) {
        // The receiver has a 3-unit aperture and a thin contact sheet.
        // Keep a solid pivot core, with clearance for Bullet's contact skin.
        vector.setValue(half.x - skin, half.y - 2 * skin, half.z - skin)
        child = new a.btCylinderShape(vector)
      } else if (points) {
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
        if (post) stud = child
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
    const attached = fittings.map((fitting) => {
      const begin = children.length
      const pieces = colliders(fitting.model).filter((piece) => !piece.binding)
      for (const piece of pieces) addPiece(piece, fitting.pose, fitting.mated ?? '')
      return { begin, pieces, pose: fitting.pose }
    })
    return {
      shape,
      // Keep the same contact manifold while carried heads turn. Ignore
      // roundoff from converting world poses back into the panel frame.
      moveAttachments(next: ReturnType<typeof localFittings>) {
        let updated = false
        attached.forEach((group, index) => {
          const frame = next[index].pose
          if (frame.elements.every((v, i) => Math.abs(v - group.pose.elements[i]) < 1e-6)) return
          group.pose = frame
          group.pieces.forEach((piece, i) => {
            at.copy(piece.center).applyMatrix4(frame).sub(offset)
            local.extractRotation(frame).setPosition(at)
            shape.updateChildTransform(group.begin + i, transform(local), i === group.pieces.length - 1)
          })
          updated = true
        })
        return updated
      },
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
        for (const child of new Set(children)) a.destroy(child)
      },
    }
  }

  // The immutable, mounted geometry is shared across copies of a model.
  const fixed = new Map<string, ReturnType<typeof compound>>()
  function mount(model: string, pose: T.Matrix4, moving: boolean, panel?: Panel, mated = '') {
    if (panel) {
      const { shape, release } = compound('baseboard', undefined, [], panel)
      return add(shape, pose, 0, release)
    }
    const key = model + mated
    if (!fixed.has(key)) fixed.set(key, compound(model, undefined, [], undefined, undefined, mated))
    return add(fixed.get(key)!.shape, pose, 0, () => {}, undefined, moving)
  }
  function move(body: Body, pose: T.Matrix4) {
    body.motion.setWorldTransform(transform(pose))
    if (!body.rigid.isKinematicObject()) {
      body.rigid.setCenterOfMassTransform(start)
      world.updateSingleAabb(body.rigid)
    }
  }

  // A new slab can appear through a grounded part. Test the actual compound
  // against the slab: a rotated part's enclosing box may overlap a clear edge.
  const upper = new a.btVector3(0, 0, 0)
  const contact = new a.ConcreteContactResultCallback()
  let depth = 0
  contact.addSingleResult = (pointer) => {
    // Ammo passes a raw pointer to callbacks despite the generated declaration.
    const api = a as Bullet & {
      wrapPointer(p: unknown, type: typeof a.btManifoldPoint): Ammo.btManifoldPoint
    }
    depth = Math.max(depth, -api.wrapPointer(pointer, a.btManifoldPoint).getDistance())
    return 0
  }
  function slabLift(body: Body, slab: Body) {
    body.rigid.getAabb(vector, upper)
    let high = -vector.y()
    if (high <= 0 || upper.y() <= groundY) return 0
    const center = body.rigid.getWorldTransform().getOrigin()
    const y = center.y()
    function penetration(lift: number) {
      center.setY(y + lift)
      depth = 0
      world.contactPairTest(body.rigid, slab.rigid, contact)
      return depth
    }
    // Ignore ordinary contact slop on a restored stack. A penetration normal
    // can point sideways or down, so find clearance along the vertical axis.
    if (penetration(0) < 0.001) return 0
    let low = 0
    try {
      while (high - low > 0.0001) {
        const mid = (low + high) / 2
        if (penetration(mid) > 0) low = mid
        else high = mid
      }
      return high
    } finally {
      center.setY(y)
    }
  }

  function spawn(
    model: string,
    pose: T.Matrix4,
    mass: number,
    value: Drive,
    state: BodyState,
    fittings: Fittings,
    panel?: Panel,
    props = massProp(model, emptyStand(value), panel),
    mated = '',
  ) {
    const inertia = props.inertia.map((v) => (v * mass) / props.mass) as V3
    const { shape, release, articulate, moveAttachments } = compound(
      model,
      value,
      fittings,
      panel,
      props.center,
      mated,
    )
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
    return { body, articulate, moveAttachments }
  }
  function restore(body: Body, pose: T.Matrix4, state: BodyState) {
    move(body, pose)
    vector.setValue(...state.velocity)
    body.rigid.setLinearVelocity(vector)
    vector.setValue(...state.angular)
    body.rigid.setAngularVelocity(vector)
  }
  function apply({ rigid }: Body, { force, torque }: Wrench) {
    if (Math.hypot(...force, ...torque) < 1e-7) return
    rigid.activate(true)
    vector.setValue(...force)
    rigid.applyForce(vector, zero)
    vector.setValue(...torque)
    rigid.applyTorque(vector)
  }
  // Both axes are in the corresponding rigid body's principal frame.
  // Native constraints borrow the bodies and must go first on every rebuild.
  const hinges = new Set<Ammo.btHingeConstraint>()
  const linked = new Set<Body>()
  let detached = false
  function hinge(part: Body, panel: Body, socket: T.Vector3, post: T.Vector3, axis: T.Vector3) {
    const local = new a.btVector3(socket.x, socket.y, socket.z)
    const remote = new a.btVector3(post.x, post.y, post.z)
    const normal = new a.btVector3(axis.x, axis.y, axis.z)
    vector.setValue(0, 1, 0)
    const joint = new a.btHingeConstraint(part.rigid, panel.rigid, local, remote, vector, normal, true)
    a.destroy(normal)
    a.destroy(remote)
    a.destroy(local)
    // Large boards and small parts can have very different inertias.
    joint.setOverrideNumSolverIterations(40)
    world.addConstraint(joint, true)
    hinges.add(joint)
    linked.add(part)
    linked.add(panel)
  }

  function clearHinges() {
    for (const joint of hinges) {
      world.removeConstraint(joint)
      a.destroy(joint)
    }
    hinges.clear()
    linked.clear()
    detached = false
  }

  function remove(body: Body) {
    if (!bodies.delete(body)) return
    if (linked.has(body)) {
      clearHinges()
      detached = true
    }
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
    a.destroy(contact)
    a.destroy(upper)
    for (const resource of [start, rotation, vector, zero, world, solver, broadphase, dispatcher, config])
      a.destroy(resource)
  }
  return {
    addBox,
    hinge,
    clearHinges,
    restore,
    contacts,
    addGround,
    slabLift,
    mount,
    move,
    spawn,
    apply,
    setGravity,
    remove,
    pose,
    step,
    dispose,
    get detached() {
      return detached
    },
    get bodyCount() {
      return bodies.size
    },
  }
}

type Fittings = (ReturnType<typeof localFittings>[number] & { mated?: string })[]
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

function cableFittings(board: Board, p: Part) {
  const result: ReturnType<typeof localFittings> = []
  for (const piece of mountedCablePieces(board, p)) {
    const pose = piece.pose.clone()
    if (piece.channel.startsWith('end:')) result.push({ model: piece.name, pose })
    else {
      // Bullet has no instance scaling. Tile the unit collider along the link.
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
    const value = angleOf(board, p) ?? spinOf(board, p) ?? animate(0, p, undefined, 0)
    for (const m of bindings(model, p.empty)) {
      const pose = standBinding(m.channel)
        ? bindStand(new T.Matrix4(), root, m, p, board)
        : bind(new T.Matrix4(), root, m, value)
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

  constructor(a: Bullet) {
    this.world = createEntityWorld(a)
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
    const mount = (index: number, name: string, pose: T.Matrix4, moving: boolean) => {
      let entry = entries[index]
      const mated = index === 0 ? matedPosts(board, p) : ''
      if (!entry || entry.model !== name || entry.moving !== moving || entry.mated !== mated) {
        if (entry) this.world.remove(entry.body)
        const body = this.world.mount(name, pose, moving, p.panel, mated)
        entry = entries[index] = { body, pose, model: name, moving, mated }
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
    mount(0, p.panel ? JSON.stringify(p.panel) : model, root, movingRoot)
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
    // Keep that prescribed rotation separate from the Bullet snapshot.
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
    this.slab.rigid.setRestitution(1)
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
    if (changed) for (const { body } of this.loose.values()) body.rigid.activate(true)
    if (
      !this.previous ||
      this.previous.noBase ||
      board.cols > this.previous.cols ||
      board.rows > this.previous.rows
    )
      this.clearSlab()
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
    constrain?: (bodies: Record<string, BodyState>) => void,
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
    const result: Record<string, BodyState> = Object.create(null)
    for (const [id, entry] of this.loose) {
      if (ticks) {
        const { body, toModel, bearing } = entry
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
    this.poses.clear()
    this.loose.clear()
    this.fixed.clear()
    this.previous = undefined
  }
}

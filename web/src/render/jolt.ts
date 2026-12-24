import type Jolt from 'jolt-physics'
import * as T from 'three'
import { colliders, massProp, skin } from '../geometry/colliders'
import type { localFittings } from '../mounts'
import type { Panel } from '../panels'
import { groundY } from '../scenery'
import type { BodyState, V3, Wrench } from '../types'
import { bind } from './models'

export type Engine = typeof Jolt
export type Body = Jolt.Body
export type Drive = number | { primary: number; secondary: number } | { frame: T.Matrix4; insert?: T.Matrix4 }
export type Fittings = (ReturnType<typeof localFittings>[number] & { mated?: string })[]
export const emptyStand = (drive: Drive) => typeof drive !== 'number' && 'frame' in drive && !drive.insert
export const components = (v: Jolt.Vec3 | Jolt.RVec3): V3 => [v.GetX(), v.GetY(), v.GetZ()]

// One WASM module per worker, separate native worlds for independent rooms.
// The compat distribution embeds the binary in the lazy offline chunk.
let ready: Promise<Engine> | undefined
export function loadJolt(): Promise<Engine> {
  return (ready ??= import('jolt-physics').then(({ default: init }) => init()))
}

const identity = new T.Matrix4()
const halfStep = 1 / 120
export class BodyCapacityError extends Error {}
function createSystem(a: Engine, capacity: number) {
  const settings = new a.JoltSettings()
  settings.mMaxWorkerThreads = 0
  settings.mMaxBodies = capacity
  // The WASM step has a fixed scratch allocator. Growing mostly static
  // cable spans must not exhaust it with unused contact workspaces.
  settings.mMaxBodyPairs = Math.min(capacity * 4, 16384)
  settings.mMaxContactConstraints = Math.min(capacity * 2, 8192)
  const pairs = new a.ObjectLayerPairFilterTable(2)
  pairs.EnableCollision(0, 1)
  pairs.EnableCollision(1, 1)
  const layers = new a.BroadPhaseLayerInterfaceTable(2, 2)
  for (let i = 0; i < 2; i++) {
    const layer = new a.BroadPhaseLayer(i)
    layers.MapObjectToBroadPhaseLayer(i, layer)
    a.destroy(layer)
  }
  // JoltInterface takes ownership of all three filters.
  settings.mObjectLayerPairFilter = pairs
  settings.mBroadPhaseLayerInterface = layers
  settings.mObjectVsBroadPhaseLayerFilter = new a.ObjectVsBroadPhaseLayerFilterTable(layers, 2, pairs, 2)
  const world = new a.JoltInterface(settings)
  a.destroy(settings)
  return world
}

export function createEntityWorld(a: Engine, capacity = 1024) {
  const world = createSystem(a, capacity)
  const system = world.GetPhysicsSystem()
  const api = system.GetBodyInterface()
  const tuning = system.GetPhysicsSettings()
  tuning.mPenetrationSlop = 0.0003
  tuning.mNumVelocitySteps = 20
  tuning.mNumPositionSteps = 5
  system.SetPhysicsSettings(tuning)
  const active = a.EActivation_Activate,
    silent = a.EActivation_DontActivate
  const bodies = new Set<Body>()
  const vec = new a.Vec3(0, -30, 0),
    other = new a.Vec3(),
    pos = new a.RVec3(),
    rot = new a.Quat()
  const q = new T.Quaternion()
  const scale = new a.Vec3(1, 1, 1),
    base = new a.RVec3(0, 0, 0)
  const fixed = new Map<string, Jolt.Shape>()
  const linked = new Set<Body>()
  const hinges = new Set<Jolt.Constraint>()
  const excluded = new Set<string>()
  const targets = new Map<Body, T.Matrix4>()
  let index = 0,
    fraction = 0,
    detached = false,
    disposed = false
  system.SetGravity(vec)
  function setGravity(factor: number) {
    vec.Set(0, -30 * factor, 0)
    system.SetGravity(vec)
    for (const body of bodies) if (body.IsDynamic()) api.ActivateBody(body.GetID())
  }
  function transform(m: T.Matrix4) {
    const e = m.elements
    pos.Set(e[12], e[13], e[14])
    q.setFromRotationMatrix(m).normalize()
    rot.Set(q.x, q.y, q.z, q.w)
  }
  function add(shape: Jolt.Shape, m: T.Matrix4, mass = 0, inertia?: V3, kinematic = false) {
    transform(m)
    const motion = mass ? a.EMotionType_Dynamic : kinematic ? a.EMotionType_Kinematic : a.EMotionType_Static
    const def = new a.BodyCreationSettings(shape, pos, rot, motion, mass ? 1 : 0)
    def.mUserData = ++index
    // Checkpoints bound each component. Jolt limits the whole vector.
    def.mMaxLinearVelocity = Math.sqrt(3) * 1e6
    def.mMaxAngularVelocity = Math.sqrt(3) * 1e5
    def.mFriction = 0.9
    def.mLinearDamping = def.mAngularDamping = 0
    if (mass) {
      def.mOverrideMassProperties = inertia
        ? a.EOverrideMassProperties_MassAndInertiaProvided
        : a.EOverrideMassProperties_CalculateInertia
      const props = def.mMassPropertiesOverride
      props.mMass = mass
      if (inertia) {
        vec.Set(...inertia)
        props.mInertia.SetDiagonal3(vec)
      }
    }
    const body = api.CreateBody(def)
    a.destroy(def)
    if (!a.getPointer(body)) {
      if (bodies.size < capacity) throw Error('Jolt body allocation failed')
      throw new BodyCapacityError('Too many rigid bodies')
    }
    api.AddBody(body.GetID(), mass ? active : silent)
    bodies.add(body)
    return body
  }
  function box(x: number, y: number, z: number) {
    vec.Set(x, y, z)
    return new a.BoxShape(vec, Math.min(skin, x / 2, y / 2, z / 2))
  }
  function addBox(half: T.Vector3, m: T.Matrix4, mass = 0, velocity?: T.Vector3) {
    const body = add(box(half.x, half.y, half.z), m, mass)
    if (velocity) {
      vec.Set(...velocity.toArray())
      body.SetLinearVelocity(vec)
    }
    return body
  }
  function addGround() {
    vec.Set(0, 1, 0)
    const plane = new a.Plane(vec, -groundY)
    // Passing undefined here selects the short overload and truncates the ground.
    add(new a.PlaneShape(plane, a.wrapPointer(0, a.PhysicsMaterial), 1e8), identity)
    a.destroy(plane)
  }
  // Create returns a borrowed result. Hold the shape until its new owner
  // has acquired it, even when Jolt folds a single-child compound.
  function build(settings: Jolt.ShapeSettings) {
    const result = settings.Create()
    try {
      if (!result.IsValid()) throw Error('Invalid Jolt collider: ' + result.GetError().c_str())
      const shape = result.Get()
      shape.AddRef()
      return shape
    } finally {
      result.Clear()
      a.destroy(settings)
    }
  }
  const tireTag = 0x74797265
  let hasTires = false
  function compound(
    model: string,
    value?: Drive,
    fittings: Fittings = [],
    panel?: Panel,
    center?: V3,
    mated = '',
    scale?: T.Vector3,
  ) {
    const settings = new a.StaticCompoundShapeSettings()
    const local = new T.Matrix4(),
      size = new T.Vector3(),
      at = new T.Vector3()
    const offset = new T.Vector3(...(center ?? []))
    let stud: Jolt.Shape | undefined
    let count = 0
    function append(name: string, mask: string, frame?: T.Matrix4) {
      // Visual octagons roll on circular treads. Only these subshapes
      // replace isotropic skid friction with the wheel/shaft solver.
      const caster = name === '$head_motion_29'
      if (caster || name === '$head_motion_road' || name === '$head_motion_rail') {
        const half = caster ? 4 : name === '$head_motion_rail' ? 2.5 : 4.5
        const child = new a.CylinderShape(half, caster ? 9 : 12, 0.03)
        child.SetUserData(tireTag)
        hasTires = true
        local.copy(frame ?? identity)
        at.set(caster ? 5 : 0, caster ? -14 : 20, 0)
          .applyMatrix4(local)
          .sub(offset)
        local.extractRotation(local)
        q.setFromRotationMatrix(local)
          .multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), Math.PI / 2))
          .normalize()
        rot.Set(q.x, q.y, q.z, q.w)
        vec.Set(at.x, at.y, at.z)
        settings.AddShapeShape(vec, rot, child, count++)
        return
      }
      // A detached caster carries its fork angle with it. The moving tread
      // is still a single cylinder, just like the panel-mounted assembly.
      const looseCaster =
        name === 'motion_29' && !frame && value && typeof value !== 'number' && 'primary' in value
      if (looseCaster)
        append('$head_motion_29', '', new T.Matrix4().makeRotationY(value.secondary * 2 * Math.PI))
      for (const piece of colliders(
        name,
        value !== undefined && !frame && emptyStand(value),
        frame ? undefined : panel,
      )) {
        const { binding, points, half } = piece
        if (binding && (value === undefined || frame || (looseCaster && binding.channel === 'spin'))) continue
        local.copy(frame ?? identity)
        if (binding && value !== undefined) {
          if (typeof value === 'number') bind(local, identity, binding, value)
          else if ('primary' in value)
            bind(local, identity, binding, binding.channel === 'spin' ? value.primary : value.secondary)
          else local.copy(binding.channel === 'standFrame' ? value.frame : value.insert!)
        }
        at.copy(piece.center).applyMatrix4(local).sub(offset)
        size.setFromMatrixScale(local)
        if (Math.min(size.x, size.y, size.z) < 1e-6) continue
        local.extractRotation(local)
        q.setFromRotationMatrix(local).normalize()
        rot.Set(q.x, q.y, q.z, q.w)
        let child: Jolt.Shape
        const post = panel && !frame && piece.volume === 9
        if (post && stud) child = stud
        else if (
          piece.stud?.kind === 'post' &&
          mask.includes('|' + piece.center.x + ',' + piece.center.z + '|')
        ) {
          child = new a.CylinderShape(half.y - 2 * skin, half.x - skin, 0)
        } else if (points) {
          // A flat quad has zero volume. Give it the same contact skin
          // as the planar box faces without filling the bounding box.
          const n = new T.Vector3()
            .subVectors(points[1], points[0])
            .cross(new T.Vector3().subVectors(points[2], points[0]))
            .normalize()
            .multiplyScalar(skin)
          const hull = new a.ConvexHullShapeSettings()
          hull.mMaxConvexRadius = 0
          for (const point of points)
            for (const side of [-1, 1]) {
              vec.Set(
                (point.x + side * n.x) * size.x,
                (point.y + side * n.y) * size.y,
                (point.z + side * n.z) * size.z,
              )
              hull.mPoints.push_back(vec)
            }
          child = build(hull)
        } else {
          child = box(half.x * size.x, half.y * size.y, half.z * size.z)
          if (post) stud = child
        }
        vec.Set(at.x, at.y, at.z)
        settings.AddShapeShape(vec, rot, child, count++)
        if (points) child.Release()
      }
    }
    append(model, mated, scale && new T.Matrix4().makeScale(scale.x, scale.y, scale.z))
    for (const fit of fittings) append(fit.model, fit.mated ?? '', fit.pose)
    if (!count) {
      a.destroy(settings)
      return build(new a.EmptyShapeSettings())
    }
    const shape = build(settings)
    // Jolt computes a volume-weighted COM. Preserve the mass-weighted
    // model frame used for grips, pins, inertia and saved checkpoints.
    const com = shape.GetCenterOfMass()
    vec.Set(-com.GetX(), -com.GetY(), -com.GetZ())
    const centered = new a.OffsetCenterOfMassShape(shape, vec)
    centered.AddRef()
    shape.Release()
    return centered
  }
  function mount(model: string, m: T.Matrix4, moving: boolean, panel?: Panel, mated = '', scale?: T.Vector3) {
    if (panel || scale) {
      const shape = compound(panel ? 'baseboard' : model, undefined, [], panel, undefined, mated, scale)
      try {
        return add(shape, m, 0, undefined, moving)
      } finally {
        shape.Release()
      }
    }
    const key = model + mated
    if (!fixed.has(key)) fixed.set(key, compound(model, undefined, [], undefined, undefined, mated))
    return add(fixed.get(key)!, m, 0, undefined, moving)
  }
  function move(body: Body, m: T.Matrix4) {
    if (body.IsKinematic()) {
      targets.set(body, m)
      return
    }
    transform(m)
    api.SetPositionAndRotation(body.GetID(), pos, rot, body.IsDynamic() ? active : silent)
  }
  function restore(body: Body, m: T.Matrix4, state: BodyState) {
    transform(m)
    vec.Set(...state.velocity)
    other.Set(...state.angular)
    api.SetPositionRotationAndVelocity(body.GetID(), pos, rot, vec, other)
  }
  function spawn(
    model: string,
    m: T.Matrix4,
    mass: number,
    value: Drive,
    state: BodyState,
    fittings: Fittings,
    panel?: Panel,
    props = massProp(model, emptyStand(value), panel),
    mated = '',
  ) {
    const inertia = props.inertia.map((v) => (v * mass) / props.mass) as V3
    const shape = compound(model, value, fittings, panel, props.center, mated)
    let body: Body
    try {
      body = add(shape, m.clone().multiply(new T.Matrix4().makeTranslation(...props.center)), mass, inertia)
    } finally {
      shape.Release()
    }
    vec.Set(...state.velocity)
    other.Set(...state.angular)
    api.SetLinearAndAngularVelocity(body.GetID(), vec, other)
    function refresh() {
      const next = compound(model, value, fittings, panel, props.center, mated)
      api.SetShape(body.GetID(), next, false, active)
      next.Release()
    }
    return {
      body,
      articulate(next: Drive) {
        value = next
        refresh()
      },
      moveAttachments(next: Fittings) {
        if (
          next.every((f, i) =>
            f.pose.elements.every((v, j) => Math.abs(v - fittings[i].pose.elements[j]) < 1e-6),
          )
        )
          return false
        fittings = next
        refresh()
        return true
      },
    }
  }

  function apply(body: Body, { force, torque }: Wrench) {
    if (Math.hypot(...force, ...torque) < 1e-7) return
    vec.Set(...force)
    other.Set(...torque)
    api.AddForceAndTorque(body.GetID(), vec, other, active)
  }
  function pair(x: number, y: number) {
    return x < y ? x + ':' + y : y + ':' + x
  }
  function hinge(part: Body, panel: Body, socket: T.Vector3, post: T.Vector3, axis: T.Vector3) {
    const h = new a.HingeConstraintSettings()
    h.mSpace = a.EConstraintSpace_LocalToBodyCOM
    h.mPoint1.Set(...socket.toArray())
    h.mPoint2.Set(...post.toArray())
    h.mHingeAxis1.Set(0, 1, 0)
    h.mHingeAxis2.Set(...axis.toArray())
    h.mNormalAxis1.Set(1, 0, 0)
    h.mNormalAxis2.Set(
      ...new T.Vector3(Math.abs(axis.x) < 0.9 ? 1 : 0, 0, Math.abs(axis.x) < 0.9 ? 0 : 1)
        .projectOnPlane(axis)
        .normalize()
        .toArray(),
    )
    h.mNumVelocityStepsOverride = 40
    const joint = h.Create(part, panel)
    system.AddConstraint(joint)
    a.destroy(h)
    hinges.add(joint)
    linked.add(part)
    linked.add(panel)
    excluded.add(pair(part.GetUserData(), panel.GetUserData()))
    api.InvalidateContactCache(part.GetID())
  }
  function clearHinges() {
    for (const joint of hinges) system.RemoveConstraint(joint)
    hinges.clear()
    linked.clear()
    excluded.clear()
    detached = false
  }
  const moving = new Set<Body>()
  function remove(body: Body) {
    if (!bodies.delete(body)) return
    if (linked.has(body)) {
      clearHinges()
      detached = true
    }
    targets.delete(body)
    moving.delete(body)
    const id = body.GetID()
    api.RemoveBody(id)
    api.DestroyBody(id)
  }
  function pose(body: Body, out: T.Matrix4) {
    const r = body.GetRotation()
    q.set(r.GetX(), r.GetY(), r.GetZ(), r.GetW()).normalize()
    return out.makeRotationFromQuaternion(q).setPosition(...components(body.GetPosition()))
  }
  // Test the rotated compound itself, including holes near the board edge.
  const settings = new a.CollideShapeSettings(),
    hit = new a.CollideShapeClosestHitCollisionCollector(),
    filter = new a.ShapeFilter()
  function slabLift(body: Body, slab: Body) {
    const bounds = body.GetWorldSpaceBounds()
    let high = -bounds.mMin.GetY(),
      low = 0
    if (high <= 0 || bounds.mMax.GetY() <= groundY) return 0
    const [x, y, z] = components(body.GetCenterOfMassPosition())
    const t = body.GetCenterOfMassTransform()
    const target = slab.GetTransformedShape()
    function penetration(lift: number) {
      pos.Set(x, y + lift, z)
      t.SetTranslation(pos)
      hit.Reset()
      target.CollideShape(body.GetShape(), scale, t, settings, base, hit, filter)
      return hit.HadHit() ? hit.mHit.mPenetrationDepth : 0
    }
    if (penetration(0) < 0.001) return 0
    while (high - low > 0.0001) {
      const mid = (low + high) / 2
      if (penetration(mid) > 0) low = mid
      else high = mid
    }
    return high
  }
  type Collect = (id: number, point: V3, normal: V3, impulse: number) => void
  let collect: Collect | undefined
  const estimate = new a.CollisionEstimationResult()
  const listener = new a.ContactListenerJS()
  listener.OnContactValidate = (p1, p2) => {
    if (
      excluded.size &&
      excluded.has(pair(a.wrapPointer(p1, a.Body).GetUserData(), a.wrapPointer(p2, a.Body).GetUserData()))
    )
      return a.ValidateResult_RejectAllContactsForThisBodyPair
    return a.ValidateResult_AcceptAllContactsForThisBodyPair
  }
  listener.OnContactRemoved = () => {}
  // Contact callbacks run before the solve. Estimate each normal impulse
  // using Jolt's material response, then return the moment to the shaft.
  listener.OnContactAdded = listener.OnContactPersisted = (p1, p2, m, s) => {
    if (!collect && !hasTires) return
    const first = a.wrapPointer(p1, a.Body),
      second = a.wrapPointer(p2, a.Body)
    const manifold = a.wrapPointer(m, a.ContactManifold)
    if (
      hasTires &&
      (first.GetShape().GetSubShapeUserData(manifold.mSubShapeID1) === tireTag ||
        second.GetShape().GetSubShapeUserData(manifold.mSubShapeID2) === tireTag)
    ) {
      const material = a.wrapPointer(s, a.ContactSettings)
      material.mCombinedFriction = 0
      material.mCombinedRestitution = 0
    }
    if (!collect || (!first.IsKinematic() && !second.IsKinematic())) return
    world.sEstimateCollisionResponse(first, second, manifold, estimate, a.wrapPointer(s, a.ContactSettings))
    const impulses = estimate.mContactImpulse,
      normal = components(manifold.mWorldSpaceNormal)
    for (let i = 0; i < impulses.size(); i++) {
      const value = impulses.at(i)
      if (!value) continue
      if (first.IsKinematic())
        collect(first.GetUserData(), components(manifold.GetWorldSpaceContactPointOn1(i)), normal, -value)
      if (second.IsKinematic())
        collect(second.GetUserData(), components(manifold.GetWorldSpaceContactPointOn2(i)), normal, value)
    }
  }
  system.SetContactListener(listener)
  const zero = new a.Vec3(0, 0, 0)
  function tick(dt: number, steps: number) {
    for (const body of moving)
      if (!targets.has(body)) api.SetLinearAndAngularVelocity(body.GetID(), zero, zero)
    moving.clear()
    for (const [body, target] of targets) {
      transform(target)
      api.MoveKinematic(body.GetID(), pos, rot, dt)
      moving.add(body)
    }
    targets.clear()
    world.Step(dt, steps)
  }
  function step(dt: number, beforeTick?: (half?: number) => void, reactions?: Collect) {
    fraction += T.MathUtils.clamp(dt * 60, 0, 5)
    const ticks = Math.floor(fraction)
    fraction -= ticks
    collect = reactions
    try {
      for (let i = 0; i < ticks; i++) {
        if (reactions) {
          for (let half = 0; half < 2; half++) {
            beforeTick?.(half)
            tick(halfStep, 1)
          }
        } else {
          beforeTick?.()
          tick(1 / 60, 2)
        }
      }
    } finally {
      collect = undefined
    }
    return ticks
  }
  function dispose() {
    if (disposed) return
    disposed = true
    clearHinges()
    for (const body of bodies) remove(body)
    for (const shape of fixed.values()) shape.Release()
    fixed.clear()
    for (const item of [
      world,
      listener,
      estimate,
      settings,
      hit,
      filter,
      zero,
      vec,
      other,
      pos,
      rot,
      scale,
      base,
    ])
      a.destroy(item)
  }
  return {
    addBox,
    hinge,
    clearHinges,
    restore,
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
    activate: (body: Body) => api.ActivateBody(body.GetID()),
    get detached() {
      return detached
    },
    get bodyCount() {
      return bodies.size
    },
  }
}

import type Ammo from 'ammojs3'
import * as T from 'three'
import { isHolder } from '../board'
import metadata from '../geometry/metadata.json'
import type { Board, Part } from '../types'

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
  shape: Ammo.btBoxShape
  motion: Ammo.btDefaultMotionState
  rigid: Ammo.btRigidBody
}

// Equivalent of display.entity.EntityWorld and WorldClock. The world owns all
// native allocations. Transforms and their basis/origin views belong to Bullet.
export function createEntityWorld(a: Bullet) {
  const config = new a.btDefaultCollisionConfiguration()
  const dispatcher = new a.btCollisionDispatcher(config)
  const broadphase = new a.btDbvtBroadphase()
  const solver = new a.btSequentialImpulseConstraintSolver()
  const world = new a.btDiscreteDynamicsWorld(dispatcher, broadphase, solver, config)
  const vector = new a.btVector3(0, -30, 0)
  const rotation = new a.btQuaternion(0, 0, 0, 1)
  const start = new a.btTransform()
  const q = new T.Quaternion()
  const bodies = new Set<Body>()
  world.setGravity(vector)
  function setGravity(scale: number) {
    // Bullet updates the acceleration of active bodies on setGravity.
    for (const body of bodies) if (!body.rigid.isStaticObject()) body.rigid.activate(true)
    vector.setValue(0, -30 * scale, 0)
    world.setGravity(vector)
  }
  let fraction = 0
  let disposed = false

  function addBox(half: T.Vector3, pose: T.Matrix4, mass = 0, velocity?: T.Vector3): Body {
    vector.setValue(half.x, half.y, half.z)
    const shape = new a.btBoxShape(vector)
    const [x, y, z] = pose.elements.slice(12, 15)
    vector.setValue(x, y, z)
    q.setFromRotationMatrix(pose)
    rotation.setValue(q.x, q.y, q.z, q.w)
    start.setIdentity()
    start.setOrigin(vector)
    start.setRotation(rotation)
    const motion = new a.btDefaultMotionState(start)
    vector.setValue(0, 0, 0)
    if (mass > 0) shape.calculateLocalInertia(mass, vector)
    const info = new a.btRigidBodyConstructionInfo(mass, motion, shape, vector)
    const rigid = new a.btRigidBody(info)
    a.destroy(info)
    rigid.setFriction(0.9)
    world.addRigidBody(rigid)
    const body = { shape, motion, rigid }
    bodies.add(body)
    if (velocity) {
      vector.setValue(velocity.x, velocity.y, velocity.z)
      rigid.activate(true)
      rigid.setLinearVelocity(vector)
    }
    return body
  }
  function remove(body: Body) {
    if (!bodies.delete(body)) return
    world.removeRigidBody(body.rigid)
    a.destroy(body.rigid)
    a.destroy(body.motion)
    a.destroy(body.shape)
  }
  function pose(body: Body, out: T.Matrix4) {
    const t = body.rigid.getWorldTransform()
    const v = t.getOrigin()
    t.getBasis().getRotation(rotation)
    q.set(rotation.x(), rotation.y(), rotation.z(), rotation.w()).normalize()
    return out.makeRotationFromQuaternion(q).setPosition(v.x(), v.y(), v.z())
  }
  function step(dt: number) {
    fraction += T.MathUtils.clamp(dt * 60, 0, 5)
    const ticks = Math.floor(fraction)
    fraction -= ticks
    for (let i = 0; i < ticks; i++) world.stepSimulation(1 / 60, 5, 1 / 120)
    return ticks
  }
  function dispose() {
    if (disposed) return
    disposed = true
    for (const body of bodies) remove(body)
    for (const resource of [start, rotation, vector, world, solver, broadphase, dispatcher, config])
      a.destroy(resource)
  }
  return {
    addBox,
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

const specs = new Map(metadata.map((m) => [m.model, m]))
function boxFor(model: string) {
  const b = specs.get(model)!.collision
  const box = new T.Box3(new T.Vector3().fromArray(b), new T.Vector3().fromArray(b, 3))
  return {
    half: box.getSize(new T.Vector3()).multiplyScalar(0.5),
    center: new T.Matrix4().makeTranslation(box.getCenter(new T.Vector3())),
  }
}
const cell = boxFor('battery_cell')
const openHolder = (p?: Part) => p?.ejected && isHolder(p.model)
const toModel = cell.center.clone().invert()
const placement = (p: Part) =>
  new T.Matrix4().makeRotationY((p.turn * Math.PI) / 2).setPosition(p.x, p.y, p.z)

export class BoardPhysics {
  readonly poses = new Map<string, T.Matrix4>()
  private world: ReturnType<typeof createEntityWorld>
  private loose = new Map<string, Body>()
  private fixed = new Map<string, { part: Part; body: Body }>()
  private floor?: Body
  private previous?: Board

  constructor(a: Bullet) {
    this.world = createEntityWorld(a)
  }

  get bodyCount() {
    return this.world.bodyCount
  }

  private eject(p: Part, board: Board) {
    // The real tray is taller than the demo slab. Start clear of the seated
    // cells and kick along the holder, reversing near the far board edge.
    const heading = new T.Vector3(1, 0, 0).applyMatrix4(new T.Matrix4().makeRotationY((p.turn * Math.PI) / 2))
    const reverse = heading.x * (p.x - 6 * (board.cols - 1)) + heading.z * (p.z - 6 * (board.rows - 1)) > 0
    const velocity = heading.multiplyScalar(reverse ? -13 : 13).setY(9)
    const y = specs.get('battery')!.visual[4] + cell.half.y + 1
    const pose = placement(p).multiply(new T.Matrix4().makeTranslation(reverse ? -6 : 6, y, 3.5))
    this.poses.set(p.id, pose)
    this.loose.set(p.id, this.world.addBox(cell.half, pose.clone().multiply(cell.center), 1.2, velocity))
  }

  private sync(board: Board) {
    if (board.gravity !== this.previous?.gravity) this.world.setGravity(board.gravity ?? 1)
    const next = new Map(board.parts.map((p) => [p.id, p]))
    const resize = board.cols !== this.previous?.cols || board.rows !== this.previous?.rows
    let changed = resize
    for (const [id, body] of this.loose) {
      const p = next.get(id)
      if (openHolder(p)) continue
      this.world.remove(body)
      this.loose.delete(id)
      this.poses.delete(id)
      changed = true
    }
    if (resize) {
      if (this.floor) this.world.remove(this.floor)
      this.floor = this.world.addBox(
        new T.Vector3((board.cols + 2) * 6, 1, (board.rows + 2) * 6),
        new T.Matrix4().makeTranslation((board.cols - 1) * 6, -1, (board.rows - 1) * 6),
      )
    }
    for (const [id, { part, body }] of this.fixed) {
      const p = next.get(id)
      if (
        p &&
        p.model === part.model &&
        p.turn === part.turn &&
        p.x === part.x &&
        p.y === part.y &&
        p.z === part.z
      )
        continue
      this.world.remove(body)
      this.fixed.delete(id)
      changed = true
    }
    for (const p of board.parts) {
      if (!this.fixed.has(p.id)) {
        const { half, center } = boxFor(p.model)
        const body = this.world.addBox(half, placement(p).multiply(center))
        this.fixed.set(p.id, { part: p, body })
        changed = true
      }
      if (openHolder(p) && !this.loose.has(p.id)) this.eject(p, board)
    }
    // A sleeping body may have lost its support.
    if (changed) for (const b of this.loose.values()) b.rigid.activate(true)
    this.previous = board
  }

  update(board: Board, dt: number) {
    if (board !== this.previous) this.sync(board)
    if (!this.loose.size || !this.world.step(dt)) return
    for (const [id, body] of this.loose) {
      this.world.pose(body, this.poses.get(id)!).multiply(toModel)
    }
  }

  dispose() {
    this.world.dispose()
    this.poses.clear()
    this.loose.clear()
    this.fixed.clear()
    this.previous = undefined
  }
}

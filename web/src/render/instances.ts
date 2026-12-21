import * as T from 'three'
import type { Board, Part, Readings } from '../types'
import { appearance } from './optics'
import { animate, bind, type Binding, type Models } from './models'

interface Instance {
  part: Part
  root: T.Matrix4
  pose: T.Matrix4
  binding?: Binding
  dynamic?: boolean
  value: number
}
type Group = { mesh: T.InstancedMesh; instances: Instance[]; moving: boolean }

// Each mesh has one reusable instance buffer. Placement edits remap the slots,
// but ordinary frames only touch moving subparts, even on a large board.
export class Instances {
  readonly scene = new T.Scene()
  readonly bounds = new T.Box3()
  private groups = new Map<T.BufferGeometry, Group>()
  private pickable: T.InstancedMesh[] = []
  private parts?: Part[]
  private cols = 0
  private rows = 0
  private slab?: T.Mesh
  private posts?: T.InstancedMesh
  private selected = new T.Box3Helper(new T.Box3(), 0x000000)
  private values = new Map<string, number>()
  private frames = new Map<Part, string>()
  private lastReadings?: Readings

  constructor(
    private models: Models,
    private solid: T.Material,
    private glass: T.Material,
    private plate: T.Material,
  ) {
    const line = this.selected.material as T.LineBasicMaterial
    line.transparent = true
    line.opacity = 0.55
    line.depthWrite = false
    this.selected.renderOrder = 3
    this.scene.add(this.selected)
  }

  private base({ cols, rows }: Board) {
    this.cols = cols
    this.rows = rows
    if (!this.slab) {
      this.slab = new T.Mesh(this.models.get('$cell')!.solid, this.plate)
      this.scene.add(this.slab)
    }
    this.slab.scale.set(cols + 2, 1, rows + 2)
    this.slab.position.set((cols - 1) * 6, 0, (rows - 1) * 6)
    if (this.posts) {
      this.scene.remove(this.posts)
      this.posts.dispose()
    }
    const posts = (this.posts = new T.InstancedMesh(this.models.get('$stud')!.solid, this.plate, cols * rows))
    const pose = new T.Matrix4()
    for (let i = 0; i < posts.count; i++)
      posts.setMatrixAt(i, pose.makeTranslation((i % cols) * 12, 0, Math.floor(i / cols) * 12))
    posts.renderOrder = 1
    this.scene.add(posts)
  }

  private rebuild(board: Board, readings: Readings, entities?: ReadonlyMap<string, T.Matrix4>) {
    const pending = new Map<T.BufferGeometry, { material: T.Material; instances: Instance[] }>()
    this.parts = board.parts
    this.frames.clear()
    this.bounds.min.set(-18, -2, -18)
    this.bounds.max.set(board.cols * 12 + 6, 1, board.rows * 12 + 6)
    const values = new Map<string, number>()
    const box = new T.Box3()
    const register = (name: string, instance: Instance) => {
      const model = this.models.get(name)!
      for (const g of [model.solid, model.glass]) {
        if (!g) continue
        if (!pending.has(g))
          pending.set(g, { material: g === model.solid ? this.solid : this.glass, instances: [] })
        pending.get(g)!.instances.push(instance)
        // Keep the ortho fit stable as the rotor turns or a capacitor swells.
        box.copy(g.boundingBox!).applyMatrix4(instance.pose)
        if (instance.binding) {
          const part = instance.part
          if (part.model === 'generator' || part.model === 'fan') {
            // Full swept bounds of the offset crank handle and the wide fan.
            const radius = part.model === 'generator' ? 26 : 18
            box.min.x = part.x - radius
            box.min.z = part.z - radius
            box.max.x = part.x + radius
            box.max.z = part.z + radius
          } else box.expandByScalar(8)
        }
        if (instance.dynamic) box.expandByScalar(3)
        this.bounds.union(box)
      }
    }
    for (const part of board.parts) {
      if (!this.models.has(part.model)) continue
      const root = new T.Matrix4()
        .makeRotationY((part.turn * Math.PI) / 2)
        .setPosition(part.x, part.y, part.z)
      const cell = entities?.get(part.id)
      const frame = appearance(part, readings[part.id])
      if (frame) this.frames.set(part, frame)
      register(cell ? '$openHolder' : (frame ?? part.model), { part, root, pose: root, value: 0 })
      if (cell) register('battery_cell', { part, root: cell, pose: cell.clone(), value: 0, dynamic: true })
      for (const binding of this.models.get(part.model)!.movables) {
        const value = animate(this.values.get(part.id) ?? 0, part, readings[part.id], 0)
        values.set(part.id, value)
        register(binding.part, {
          part,
          root,
          pose: bind(new T.Matrix4(), root, binding, value),
          binding,
          value,
        })
      }
    }
    this.values = values
    for (const [g, { mesh }] of this.groups) {
      if (!pending.has(g) || pending.get(g)!.instances.length > mesh.instanceMatrix.count) {
        this.scene.remove(mesh)
        mesh.dispose()
        this.groups.delete(g)
      }
    }
    this.pickable = []
    for (const [g, { material, instances }] of pending) {
      const size = instances.length
      let group = this.groups.get(g)
      if (!group) {
        const mesh = new T.InstancedMesh(g, material, T.MathUtils.ceilPowerOfTwo(size))
        if (material === this.solid)
          mesh.layers.enable(1) // shadow casters
        else mesh.renderOrder = 2
        mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
        group = { mesh, instances, moving: false }
        this.groups.set(g, group)
        this.scene.add(mesh)
      }
      group.instances = instances
      group.moving = instances.some((item) => item.binding || item.dynamic)
      const mesh = group.mesh
      mesh.count = size
      instances.forEach((item, i) => mesh.setMatrixAt(i, item.pose))
      mesh.instanceMatrix.needsUpdate = true
      mesh.boundingSphere = null
      this.pickable.push(mesh)
    }
  }

  update(
    board: Board,
    readings: Readings,
    selected: string | null,
    dt: number,
    running = true,
    entities?: ReadonlyMap<string, T.Matrix4>,
  ) {
    const resized = board.cols !== this.cols || board.rows !== this.rows
    if (resized) this.base(board)
    let dirty = resized || board.parts !== this.parts
    // Readings usually change far more often than artwork. Rebatch only on
    // crossing a lit threshold or the next position of a moving meter strip.
    if (!dirty && readings !== this.lastReadings) {
      for (const [part, frame] of this.frames) {
        if (appearance(part, readings[part.id]) !== frame) {
          dirty = true
          break
        }
      }
    }
    this.lastReadings = readings
    if (dirty) this.rebuild(board, readings, entities)
    const selection = this.selected.box.makeEmpty()
    const box = new T.Box3()
    const moved = new Set<Instance>()
    for (const { mesh, instances, moving } of this.groups.values()) {
      if (!selected && !moving) continue
      let upload = false
      for (let i = 0; i < instances.length; i++) {
        const entry = instances[i]
        const { binding, part, pose } = entry
        if (entry.dynamic) {
          if (!pose.equals(entry.root)) {
            pose.copy(entry.root)
            mesh.setMatrixAt(i, pose)
            this.bounds.union(box.copy(mesh.geometry.boundingBox!).applyMatrix4(pose))
            upload = true
          }
          continue
        }
        if (binding) {
          // A fan can have both solid and translucent geometry. Advance once.
          if (!moved.has(entry)) {
            const v = animate(
              entry.value,
              part,
              readings[part.id],
              !running && binding.channel === 'spin' ? 0 : dt,
            )
            if (v !== entry.value) {
              entry.value = v
              this.values.set(part.id, v)
              bind(pose, entry.root, binding, v)
              moved.add(entry)
            }
          }
          if (moved.has(entry)) {
            mesh.setMatrixAt(i, pose)
            upload = true
          }
        }
        if (part.id === selected) selection.union(box.copy(mesh.geometry.boundingBox!).applyMatrix4(pose))
      }
      if (upload) {
        mesh.instanceMatrix.needsUpdate = true
        mesh.boundingSphere = null
        if (mesh.material === this.solid) dirty = true
      }
    }
    this.selected.visible = !selection.isEmpty()
    if (this.selected.visible) selection.expandByScalar(0.12)
    return dirty
  }

  pick(ray: T.Raycaster) {
    const hit = ray.intersectObjects(this.pickable, false)[0]
    if (!hit || hit.instanceId === undefined) return null
    const group = this.groups.get((hit.object as T.InstancedMesh).geometry)!
    const entry = group.instances[hit.instanceId]
    const { model, id } = entry.part
    let channel = entry.dynamic ? 'ejected' : entry.binding?.channel
    if (model === 'voltmeter' || model === 'ammeter') {
      const p = hit.point.clone().applyMatrix4(entry.root.clone().invert())
      // The 9 × 7 scale window includes the fixed pointer, never the badge.
      if (p.y >= 6.999 && p.x >= -1.5 && p.x <= 7.5 && Math.abs(p.z) <= 3.5) channel = 'scale'
    }
    return { id, point: hit.point, channel }
  }

  dispose() {
    for (const { mesh } of this.groups.values()) mesh.dispose()
    this.selected.dispose()
    this.posts?.dispose()
    this.scene.clear()
  }
}

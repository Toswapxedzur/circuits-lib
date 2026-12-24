import { isColorLed } from '../ledColors'
import { initialPlate, panelOf } from '../panels'
import { panelSkin, shadePanel } from './baseboard'
import { PanelMeshes } from './panelMeshes'
import type { LinkMotion } from './linkMotion'
import { heads, sourceSize } from '../illumination'
import { brightness, emission, lightSourceId, paths } from '../lightPaths'
import { drive } from '../emitterPower'
import { digitFrame } from '../functional'
import { selectionVolume } from './selection'
import { flexible, mountedCablePieces, crossLead } from '../cables'
import type { Highlight, Silhouette } from './contour'
import * as T from 'three'
import { modelOf, casterAngle, angleOf, renderedModel } from '../partState'
import { adapterModel } from '../mounts'
import { isOptic } from '../opticalParts'
import { surfaceOf } from '../opticalMaterials'
import { opticalChanged, opticalVector } from './surfaceAppearance'
import { standSpec, standBinding, bindStand } from '../stands'
import { fanSpeed } from '../fields'
import type { Board, Part, Readings } from '../types'
import { cellPose, poseOf, spinOf } from '../worldModel'
import { appearance, detectorColor, detectorMask } from './optics'
import { animate, bind, type Binding, type Models } from './models'

type Group = { mesh: T.InstancedMesh; instances: Instance[] }
const batchKey = (g: T.BufferGeometry, m: T.Material) => g.id + ':' + m.id
type Display = {
  poses?: ReadonlyMap<string, T.Matrix4>
  links?: LinkMotion
  gains?: Map<string, number>
  smooth?: boolean
  direct?: string
}
const manualControls = new Set(['switch', 'press', 'varres_bar', 'varres_clock', 'varres_tee'])
function linksFor(board: Board, p: Part, display: Display) {
  const pieces = mountedCablePieces(board, p, display.links?.pieces(board, p))
  const override = display.poses?.get(p.id)
  if (!override) return pieces
  const offset = override.clone().multiply(poseOf(board, p).invert())
  return pieces.map((piece) => ({ ...piece, pose: piece.pose.clone().premultiply(offset) }))
}
type Cells = ReadonlyMap<string, T.Matrix4>

function looseCell(board: Board, part: Part, entities?: Cells) {
  if (!board.runtime && entities?.has(part.id)) return entities.get(part.id)!
  return cellPose(board, part)!
}

// The opaque and glass slots of one piece share exactly one transform.
class Instance {
  readonly slots: { mesh: T.InstancedMesh; index: number }[] = []
  readonly pose: T.Matrix4
  constructor(
    readonly part: Part,
    readonly root: T.Matrix4,
    readonly binding?: Binding,
    public value = 0,
    readonly cell = false,
    readonly channel?: string,
    public swivel = 0,
  ) {
    this.pose = binding ? bind(new T.Matrix4(), root, binding, value, swivel) : root
  }
}

const alternate = new Set(['relay', 'limit', 'solenoid', 'fuse', 'breaker', 'bell', 'signal'])
function frameOf(board: Board, part: Part, readings: Readings) {
  if (part.model === 'digit') return digitFrame(part, readings)
  const model = renderedModel(part, modelOf(board, part))
  if (model !== part.model || alternate.has(model)) return model
  return appearance(part, readings[part.id])
}

function channelValue(
  board: Board,
  part: Part,
  binding: Binding,
  previous: number,
  readings: Readings,
  dt: number,
) {
  const angle = angleOf(board, part, binding.channel)
  if (angle !== undefined) return angle
  if (binding.channel === 'spin') {
    // A solver angle of zero is as authoritative as any other angle. Keep
    // rate-based animation for previews and shafts outside the solver.
    const turns = spinOf(board, part)
    if (turns !== undefined) return turns
    if (part.model === 'fan') return (previous + (fanSpeed(board, part, readings) * dt) / (2 * Math.PI)) % 1
  }
  return animate(previous, part, readings[part.id], dt)
}

// Local coordinates in the baked submesh, before its bearing transform.
// A face is always depth-tested as part of its original mesh.
function emittingFace(name: string, p: Part) {
  if (p.mount && name === 'guide') return new T.Vector4(19.5, 3, 0, 2.5)
  if (p.mount && name === 'tree') return new T.Vector4(0, 39, 0, 10)
  const half = sourceSize(p)
  if (name === '$spotlight' || name === '$laser') {
    const head = name === '$spotlight' ? heads.spotlight : heads.laser
    return new T.Vector4(0, head.height, head.front, half)
  }
  if (p.model === 'signal' && name !== p.model)
    return new T.Vector4(name === '$red_signal' ? -6 : name === '$green_signal' ? 6 : 0, 10.5, 3.5, half)
  if (p.model.startsWith('lamp') || isColorLed(p.model) || p.model === 'rgb')
    return new T.Vector4(0, p.model === 'rgb' ? 9 : 6, 0, half)
}
const sensors = new Set(['photo', 'photodiode', 'solar_panel'])

function extent(box: T.Box3, geometry: T.BufferGeometry, item: Instance) {
  box.copy(geometry.boundingBox!)
  // Keep the ortho fit stable as a mounted rotor turns or a capacitor swells.
  if (item.binding && (item.part.model === 'generator' || item.part.model === 'fan')) {
    const radius = item.part.model === 'generator' ? 26 : 18
    box.min.x = box.min.z = -radius
    box.max.x = box.max.z = radius
    return box.applyMatrix4(item.root)
  }
  box.applyMatrix4(item.pose)
  if (item.binding) box.expandByScalar(8)
  if (item.cell) box.expandByScalar(3)
  return box
}

// Each mesh has one reusable instance buffer. Placement edits remap the slots,
// but ordinary frames only touch moving subparts, even on a large board.
export class Instances {
  readonly scene = new T.Scene()
  readonly bounds = new T.Box3()
  readonly shadowBounds = new T.Box3()
  private fixedBounds = new T.Box3()
  private mobile = new Set<Instance>()
  private mounted = new Set<string>()
  private mountedCables = new Set<string>()
  private groups = new Map<string, Group>()
  private pickable: T.InstancedMesh[] = []
  private parts?: Part[]
  private cols = 0
  private rows = 0
  private base?: PanelMeshes
  private plateTint?: string
  private panels = new Map<string, { part: Part; meshes: PanelMeshes }>()

  private values = new Map<string, number>()
  private frames = new Map<Part, string>()
  private lastReadings?: Readings
  private lastBoard?: Board
  private pieces = new Map<string, Instance[]>()
  private animated: Instance[] = []
  private colors?: Map<string, number[]>
  private gains?: Map<string, number>
  private overrides = new Set<string>()
  private detectors: Instance[] = []
  private emitters: Instance[] = []
  private ejected: Instance[] = []
  private variants = new Map<string, T.ShaderMaterial>()

  private luminous(base: T.Material, face: T.Vector4, name: string) {
    if (!(base instanceof T.ShaderMaterial)) return base
    const key = 'emitter:' + base.id + ':' + name + ':' + face.toArray().join(',')
    let m = this.variants.get(key)
    if (!m) {
      m = new T.ShaderMaterial({
        vertexShader: base.vertexShader,
        fragmentShader: base.fragmentShader,
        uniforms: { ...base.uniforms, aperture: { value: face } },
        defines: {
          ...base.defines,
          EMITTER: 1,
          ...(name === 'tree' && { TREE_TIPS: 1 }),
          ...(name === 'guide' && { GUIDE_END: 1 }),
        },
        transparent: base.transparent,
        depthWrite: base.depthWrite,
      })
      this.variants.set(key, m)
    }
    return m
  }

  private material(item: Instance, name: string, translucent: boolean) {
    const p = item.part
    if (sensors.has(p.model) || p.model === 'color_sensor') return translucent ? this.glass : this.solid
    const mirror = name === '$mirror' || name === 'mirror_insert'
    const base =
      translucent && !mirror ? this.glass : p.material === 'glass' && !item.cell ? this.clear : this.solid
    if (item.cell || !(base instanceof T.ShaderMaterial)) return base
    const panel = name.startsWith('panel_insert_')
    // The optics controls target the insert. Leave the stand and its moving
    // frame, as well as the separate metal cell in an opened holder, alone.
    const optic = isOptic(p.model) || !!standSpec(p.model) || name === 'tree' || name === 'guide'
    if (optic && !translucent) return base
    if (
      !panel &&
      p.opacity === undefined &&
      p.reflectivity === undefined &&
      p.roughness === undefined &&
      p.absorption === undefined &&
      p.refractiveIndex === undefined &&
      p.color === undefined &&
      p.splitRatio === undefined
    )
      return base

    const s = surfaceOf(p)
    const initial = surfaceOf({
      ...p,
      opacity: undefined,
      reflectivity: undefined,
      roughness: undefined,
      absorption: undefined,
      refractiveIndex: undefined,
      color: undefined,
      splitRatio: undefined,
    })
    const custom = opticalChanged(s, initial)
    if (!panel && !custom && s.opacity === initial.opacity && s.color === initial.color) return base
    const window = optic && translucent && !panel && !mirror
    const transparentBase = panel || p.material === 'glass' ? 0.32 : 0
    const key = [
      base.id,
      transparentBase,
      window,
      custom,
      s.color,
      s.opacity,
      s.reflectivity,
      s.roughness,
      s.absorption,
      s.refractiveIndex,
    ].join(':')
    let variant = this.variants.get(key)
    if (!variant) {
      // Retain the artist's edge highlights on clear glass. An actual lens
      // already has a translucent atlas, so increase its coverage in GLSL.
      const transmitted = (1 - s.opacity) * (1 - s.reflectivity) * (1 - s.absorption)
      const opacity = window ? 1 : 1 - (1 - transparentBase) * transmitted
      const transparent = (translucent && !mirror) || opacity < 1
      const coverage = 1 - (1 - s.opacity) * (1 - s.absorption)
      variant = new T.ShaderMaterial({
        vertexShader: base.vertexShader,
        fragmentShader: base.fragmentShader,
        defines: window ? { OPTIC_WINDOW: 1 } : {},
        uniforms: {
          ...base.uniforms,
          opacity: { value: opacity },
          tint: { value: new T.Color().setStyle(s.color, T.LinearSRGBColorSpace) },
          optical: { value: opticalVector(custom ? s : undefined) },
          ...(window && { windowCoverage: { value: coverage } }),
        },
        transparent,
        depthWrite: !transparent,
      })
      this.variants.set(key, variant)
    }
    return variant
  }

  constructor(
    private models: Models,
    private solid: T.Material,
    private glass: T.Material,
    private plate: T.Material,
    private clear: T.Material = glass,
  ) {}

  private syncBase(board: Board) {
    this.cols = board.cols
    this.rows = board.rows
    this.base?.dispose()
    this.base = undefined
    if (!board.noBase) {
      this.base = new PanelMeshes(panelOf(initialPlate(board)), this.models, this.plate, true)
      this.base.addTo(this.scene, new T.Matrix4())
    }
  }

  private syncPanel(board: Board, part: Part) {
    const panel = panelOf(part)
    let item = this.panels.get(part.id)
    if (!item || item.meshes.panel !== panel) {
      item?.meshes.dispose()
      const skin = panelSkin(board, part, this.plate)
      item = { part, meshes: new PanelMeshes(panel, this.models, skin) }
      this.panels.set(part.id, item)
      item.meshes.addTo(this.scene, poseOf(board, part))
    } else {
      item.part = part
      item.meshes.move(poseOf(board, part))
      shadePanel(item.meshes.material, board, part, this.plate.userData.displayTint)
    }
    if (!part.loose) this.fixedBounds.union(item.meshes.bounds)
  }

  private rebuild(board: Board, readings: Readings, display: Display, entities?: Cells) {
    const pending = new Map<
      string,
      { geometry: T.BufferGeometry; material: T.Material; casts: boolean; instances: Instance[] }
    >()
    this.parts = board.parts
    this.frames.clear()
    this.pieces.clear()
    this.emitters.length = this.ejected.length = this.animated.length = this.detectors.length = 0
    this.mobile.clear()
    this.mounted.clear()
    this.mountedCables.clear()
    this.fixedBounds.makeEmpty()
    if (this.base) this.fixedBounds.copy(this.base.bounds)
    if (this.panels.size) {
      const ids = new Set(board.parts.filter((p) => p.model === 'baseboard').map((p) => p.id))
      for (const [id, { meshes }] of this.panels) {
        if (ids.has(id)) continue
        meshes.dispose()
        this.panels.delete(id)
      }
    }
    const values = new Map<string, number>()
    const box = new T.Box3()
    const register = (name: string, instance: Instance) => {
      const model = this.models.get(name)!
      if (
        (instance.binding && standBinding(instance.binding.channel)) ||
        instance.cell ||
        instance.channel?.startsWith('bend:') ||
        (instance.channel?.startsWith('end:') && crossLead(board, instance.part)) ||
        (instance.binding && instance.part.model.startsWith('motion_')) ||
        instance.part.mount ||
        instance.part.boardId ||
        instance.part.studs ||
        instance.part.loose ||
        board.runtime?.rotors[instance.part.id]
      )
        this.mobile.add(instance)
      const face = emittingFace(name, instance.part)
      if (face) this.emitters.push(instance)
      for (const g of [model.solid, model.glass]) {
        if (!g) continue
        if (sensors.has(instance.part.model)) detectorMask(g, instance.part.model)
        const base = this.material(instance, name, g === model.glass)
        const material = face ? this.luminous(base, face, name) : base
        const key = batchKey(g, material)
        if (!pending.has(key)) {
          const casts =
            g === model.solid ||
            isOptic(instance.part.model) ||
            instance.binding?.channel === 'standInsert' ||
            name === 'collimator'
          pending.set(key, { geometry: g, material, casts, instances: [] })
        }
        pending.get(key)!.instances.push(instance)
        if (!this.mobile.has(instance)) this.fixedBounds.union(extent(box, g, instance))
      }
    }
    for (const part of board.parts) {
      if (part.model === 'baseboard') {
        this.syncPanel(board, part)
        continue
      }
      if (!this.models.has(part.model)) continue
      if (flexible(part)) {
        if (part.boardId || crossLead(board, part)) this.mountedCables.add(part.id)
        this.pieces.set(
          part.id,
          linksFor(board, part, display).map((piece) => {
            const instance = new Instance(part, piece.pose.clone(), undefined, 0, false, piece.channel)
            register(piece.name, instance)
            return instance
          }),
        )
        continue
      }
      const root = display.poses?.get(part.id)?.clone() ?? poseOf(board, part)
      if (part.mount || part.boardId) this.mounted.add(part.id)
      const frame = frameOf(board, part, readings)
      if (frame) this.frames.set(part, frame)
      const channel = part.mount?.port === 'insert' ? (frame ? 'standInsert' : 'yaw') : undefined
      const body = new Instance(part, root, undefined, 0, false, channel)
      const pieces = [body]
      this.pieces.set(part.id, pieces)
      if (sensors.has(part.model)) this.detectors.push(body)
      const adapter = adapterModel(board, part)
      register(adapter ?? frame ?? part.model, body)
      if (part.ejected) {
        const pose = looseCell(board, part, entities)
        const cell = new Instance(part, pose.clone(), undefined, 0, true)
        this.ejected.push(cell)
        register('battery_cell', cell)
      }
      const rig = adapter ?? (standSpec(part.model) && frame ? frame : part.model)
      for (const binding of this.models.get(rig)!.movables) {
        const insert = binding.channel === 'standInsert'
        if (insert && part.empty) continue
        const prior = this.values.get(part.id)
        const value =
          display.smooth && manualControls.has(part.model) && prior !== undefined
            ? prior
            : channelValue(board, part, binding, prior ?? 0, readings, 0)
        values.set(part.id, value)
        // The pinion and wheel share the drive angle but only the handle takes hand input.
        const handle = binding.part === 'cranklaser_dynamo_lever' ? 'crank' : undefined
        const item = new Instance(part, root, binding, value, false, handle, casterAngle(board, part))
        pieces.push(item)
        this.animated.push(item)
        if (standBinding(binding.channel)) bindStand(item.pose, root, binding, part, board)
        const stand = standSpec(part.model)
        register(
          insert && stand?.tube ? 'tube_insert_' + stand.width + '_' + (part.power ?? 2) : binding.part,
          item,
        )
      }
    }
    this.values = values
    for (const [key, { mesh }] of this.groups) {
      if (!pending.has(key) || pending.get(key)!.instances.length > mesh.instanceMatrix.count) {
        this.scene.remove(mesh)
        mesh.dispose()
        this.groups.delete(key)
      }
    }
    const used = new Set(Array.from(pending.values(), (g) => g.material))
    for (const [key, m] of this.variants)
      if (!used.has(m)) {
        m.dispose()
        this.variants.delete(key)
      }
    this.pickable = []
    for (const [key, { geometry, material, casts, instances }] of pending) {
      const size = instances.length
      let group = this.groups.get(key)
      if (!group) {
        const mesh = new T.InstancedMesh(geometry, material, T.MathUtils.ceilPowerOfTwo(size))
        if (material.transparent) mesh.renderOrder = 2
        if (casts) mesh.layers.enable(1)
        mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
        mesh.instanceMatrix.onUpload(() => mesh.instanceMatrix.clearUpdateRanges())
        group = { mesh, instances }
        this.groups.set(key, group)
        this.scene.add(mesh)
      }
      group.instances = instances
      const mesh = group.mesh
      mesh.count = size
      mesh.instanceMatrix.clearUpdateRanges()
      mesh.instanceMatrix.addUpdateRange(0, size * 16)
      instances.forEach((item, index) => {
        item.slots.push({ mesh, index })
        mesh.setMatrixAt(index, item.pose)
      })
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
    entities?: Cells,
    colors?: Map<string, number[]>,
    display: Display = {},
  ) {
    if (this.plateTint !== this.plate.userData.displayTint) {
      this.plateTint = this.plate.userData.displayTint
      for (const { part, meshes } of this.panels.values())
        shadePanel(meshes.material, board, part, this.plateTint)
    }
    const resized =
      board.cols !== this.cols || board.rows !== this.rows || board.noBase !== this.lastBoard?.noBase
    if (resized) this.syncBase(board)
    const readingsChanged = readings !== this.lastReadings
    const snapshotChanged = board.runtime !== this.lastBoard?.runtime
    let rebuild = resized || board.parts !== this.parts || board.gravity !== this.lastBoard?.gravity
    // Readings usually change far more often than artwork. Rebatch only on
    // crossing a lit threshold or the next position of a moving meter strip.
    if (!rebuild && (readingsChanged || snapshotChanged)) {
      for (const [part, frame] of this.frames) {
        if (frameOf(board, part, readings) !== frame) {
          rebuild = true
          break
        }
      }
    }
    const box = new T.Box3()
    const sphere = new T.Sphere()
    const changed = new Set<Instance>()
    const edits = this.overrides
    if (display.poses?.size) for (const id of display.poses.keys()) edits.add(id)
    if (!rebuild && (snapshotChanged || edits.size || display.links?.changed.size)) {
      const before = this.lastBoard?.runtime?.cords,
        after = board.runtime?.cords
      const ids = new Set(display.links?.changed)
      if (snapshotChanged) for (const id of this.mountedCables) ids.add(id)
      if (!display.links && before !== after) {
        for (const id of [...Object.keys(before ?? {}), ...Object.keys(after ?? {})])
          if (before?.[id] !== after?.[id]) ids.add(id)
      }
      for (const id of edits) ids.add(id)
      for (const id of ids) {
        const items = this.pieces.get(id)
        if (!items?.length || !flexible(items[0].part)) continue
        const next = linksFor(board, items[0].part, display)
        if (items.length !== next.length) {
          rebuild = true
          changed.clear()
          break
        }
        items.forEach((item, i) => {
          if (!item.pose.equals(next[i].pose)) {
            item.pose.copy(next[i].pose)
            changed.add(item)
          }
        })
      }
    }
    if (!rebuild && (snapshotChanged || entities)) {
      for (const cell of this.ejected) {
        const pose = looseCell(board, cell.part, entities)
        if (!cell.pose.equals(pose)) {
          cell.pose.copy(pose)
          changed.add(cell)
        }
      }
    }
    if (rebuild) this.rebuild(board, readings, display, entities)
    else if (snapshotChanged || edits.size) {
      // Include removed bodies so resetting a simulation restores design poses.
      // A mounted piece may move with its host's instruments or with a
      // parent further up the chain, without having a body of its own.
      const ids = new Set(this.mounted)
      for (const id of edits) ids.add(id)
      for (const state of [this.lastBoard?.runtime, board.runtime]) {
        if (!state) continue
        for (const id in state.bodies) ids.add(id)
        for (const id in state.rotors) ids.add(id)
      }
      for (const id of ids) {
        const pieces = this.pieces.get(id)
        if (!pieces) continue
        const { part, root } = pieces[0]
        if (flexible(part)) continue
        const pose = display.poses?.get(id) ?? poseOf(board, part)
        if (root.equals(pose)) continue
        root.copy(pose)
        for (const item of pieces) {
          this.mobile.add(item)
          changed.add(item)
        }
      }
    }
    const movedPanelCandidates = rebuild || snapshotChanged || edits.size > 0
    edits.clear()
    if (display.poses) for (const id of display.poses.keys()) edits.add(id)
    if (
      rebuild ||
      readingsChanged ||
      board !== this.lastBoard ||
      colors !== this.colors ||
      display.gains !== this.gains
    ) {
      this.gains = display.gains
      this.colors = colors
      for (const { part, slots } of this.emitters) {
        const rgb = emission(part, board)
        const source = lightSourceId(board, part)
        const power =
          part.loose || board.runtime?.tripped?.[part.id] || !readings[source]
            ? 0
            : (display.gains?.get(source) ?? drive(part.model, readings[source])) * brightness(part)
        const color = rgb ? new T.Color().fromArray(rgb).multiplyScalar(power) : new T.Color(0, 0, 0)
        if (part.model === 'tree' || part.model === 'guide')
          color.fromArray(
            colors ? (colors.get(part.id) ?? [0, 0, 0]) : paths(board).accessoryColor(part, readings),
          )
        for (const { mesh, index } of slots) {
          mesh.setColorAt(index, color)
          mesh.instanceColor!.needsUpdate = true
        }
      }
      for (const { part, slots } of this.detectors) {
        const color = colors
          ? new T.Color().fromArray(colors.get(part.id) ?? [0, 0, 0])
          : detectorColor(board, part, readings)
        for (const { mesh, index } of slots) {
          mesh.setColorAt(index, color)
          mesh.instanceColor!.needsUpdate = true
        }
      }
    }
    this.lastReadings = readings
    this.lastBoard = board
    for (const item of this.animated) {
      const binding = item.binding!
      if (standBinding(binding.channel)) {
        if (!rebuild && (snapshotChanged || changed.has(item))) {
          const pose = bindStand(new T.Matrix4(), item.root, binding, item.part, board)
          if (!pose.equals(item.pose)) {
            item.pose.copy(pose)
            changed.add(item)
          }
        }
        continue
      }
      const step = !running && binding.channel === 'spin' ? 0 : dt
      let value = channelValue(board, item.part, binding, item.value, readings, step)
      if (
        display.smooth &&
        display.direct !== item.part.id &&
        manualControls.has(item.part.model) &&
        Math.abs(value - item.value) > 0.001
      ) {
        // A click changes the circuit immediately. Only the moving contact
        // eases to its new stop, retargeting from wherever it is on screen.
        value += (item.value - value) * Math.exp(-dt / (item.part.model === 'press' ? 0.014 : 0.023))
      }
      const swivel = casterAngle(board, item.part)
      if (value === item.value && item.swivel === swivel && !changed.has(item)) continue
      item.swivel = swivel
      item.value = value
      this.values.set(item.part.id, value)
      bind(item.pose, item.root, binding, value, swivel)
      changed.add(item)
    }
    let dirty = rebuild
    for (const item of changed) {
      for (const { mesh, index } of item.slots) {
        mesh.setMatrixAt(index, item.pose)
        // A culled batch may go several updates without a GPU upload.
        // Keep any pending full upload, and bound repeated partial writes.
        const buffer = mesh.instanceMatrix
        if (!rebuild && buffer.updateRanges[0]?.count !== mesh.count * 16) {
          if (buffer.updateRanges.length >= mesh.count) {
            buffer.clearUpdateRanges()
            buffer.addUpdateRange(0, mesh.count * 16)
          } else buffer.addUpdateRange(index * 16, 16)
        }
        mesh.instanceMatrix.needsUpdate = true
        // A conservative expansion keeps a moving slot pickable without a
        // second pass over every stationary copy in a large shared batch.
        if (mesh.boundingSphere && mesh.geometry.boundingSphere)
          mesh.boundingSphere.union(sphere.copy(mesh.geometry.boundingSphere).applyMatrix4(item.pose))
        if (mesh.layers.isEnabled(1)) dirty = true
      }
    }
    let movedPanel = false
    if (movedPanelCandidates) {
      for (const { part, meshes } of this.panels.values()) {
        if (meshes.move(display.poses?.get(part.id) ?? poseOf(board, part))) movedPanel = true
      }
    }
    if (rebuild || changed.size || movedPanel) {
      this.bounds.copy(this.fixedBounds)
      for (const { meshes } of this.panels.values()) this.bounds.union(meshes.bounds)
      for (const item of this.mobile)
        for (const { mesh } of item.slots) this.bounds.union(extent(box, mesh.geometry, item))
      // A departing body can travel indefinitely. Keep sub-stud precision
      // around the workbench without clipping the visible world or picking.
      // An empty scene still needs a finite frame for shadows and thumbnails.
      if (this.bounds.isEmpty()) {
        this.bounds.min.set(-6, -2, -6)
        this.bounds.max.set(6, 1, 6)
      }
      if (this.fixedBounds.isEmpty()) this.shadowBounds.copy(this.bounds)
      else this.shadowBounds.copy(this.fixedBounds).expandByScalar(192).intersect(this.bounds)
    }
    return dirty || movedPanel
  }

  silhouette({ id, channel }: Highlight): Silhouette[] {
    const panel = id === '$base' ? this.base : this.panels.get(id)?.meshes
    if (panel) return panel.silhouette()
    const pieces =
      channel === 'ejected' ? this.ejected.filter((i) => i.part.id === id) : (this.pieces.get(id) ?? [])
    return pieces.flatMap((item) => {
      const raised = channel === 'raised' || channel === 'scale' || channel === 'pad'
      if (
        raised
          ? !!item.binding
          : channel && channel !== 'ejected' && (item.channel ?? item.binding?.channel) !== channel
      )
        return []
      return item.slots.map(({ mesh }) => ({
        geometry: mesh.geometry,
        pose: item.pose,
        raised,
        pad: channel === 'pad',
      }))
    })
  }
  touching(camera: T.Camera, a: T.Vector2, b: T.Vector2) {
    const touches = selectionVolume(camera, a, b)
    const ids = new Set<string>()
    for (const { mesh, instances } of this.groups.values()) {
      for (const item of instances) {
        if (!ids.has(item.part.id) && touches(mesh.geometry, item.pose)) ids.add(item.part.id)
      }
    }
    for (const [id, { meshes }] of this.panels) if (meshes.touches(touches)) ids.add(id)
    return [...ids]
  }
  pick(ray: T.Raycaster, skip?: string, cycle = 0, includeBase = false) {
    const hits = ray.intersectObjects(this.pickable, false)
    const ids = new Set<string>()
    const stack = hits.filter((h) => {
      const mesh = h.object as T.InstancedMesh<T.BufferGeometry, T.Material>
      const id = this.groups.get(batchKey(mesh.geometry, mesh.material))!.instances[h.instanceId!].part.id
      if (id === skip || ids.has(id)) return false
      ids.add(id)
      return true
    })
    // Keep the implicit plate selectable for editor clicks only. Existing
    // ray queries for attachments still treat gaps between parts as empty.
    const sheets: { id: string; distance: number; point: T.Vector3; local?: T.Vector3 }[] = []
    if (includeBase && this.base && skip !== '$base') {
      const hit = this.base.hit(ray)
      if (hit) sheets.push({ id: '$base', distance: hit.distance, point: hit.point })
    }
    for (const [id, { meshes }] of this.panels) {
      if (skip === id) continue
      const hit = meshes.hit(ray)
      if (hit) sheets.push({ id, ...hit })
    }
    let index = cycle % (stack.length + sheets.length)
    let j = 0
    for (const sheet of sheets.sort((a, b) => a.distance - b.distance)) {
      while (j < stack.length && stack[j].distance <= sheet.distance) j++
      if (j > index) break
      if (j === index) return { id: sheet.id, point: sheet.point, local: sheet.local, channel: undefined }
      index--
    }
    const hit = stack[index]
    if (!hit || hit.instanceId === undefined) return null
    const mesh = hit.object as T.InstancedMesh<T.BufferGeometry, T.Material>
    const group = this.groups.get(batchKey(mesh.geometry, mesh.material))!
    const entry = group.instances[hit.instanceId]
    const { model, id } = entry.part
    let channel = entry.cell ? 'ejected' : (entry.channel ?? entry.binding?.channel)
    if (model === 'wet' && !entry.part.loose) {
      const local = hit.point.clone().applyMatrix4(entry.root.clone().invert())
      if (Math.abs(local.x) <= 7.501 && local.y > 4.001) channel = 'pad'
    } else if (model === 'voltmeter' || model === 'ammeter') {
      const p = hit.point.clone().applyMatrix4(entry.root.clone().invert())
      // The 9 × 7 scale window includes the fixed pointer, never the badge.
      if (p.y >= 6.999 && p.x >= -1.5 && p.x <= 7.5 && Math.abs(p.z) <= 3.5) channel = 'scale'
    } else if (
      !channel &&
      !entry.part.mount &&
      !entry.part.loose &&
      hit.point.clone().applyMatrix4(entry.root.clone().invert()).y > 5.001 &&
      ![
        'press',
        'switch',
        'varres_clock',
        'varres_bar',
        'varres_tee',
        'spotlight',
        'laser',
        'mirror',
        'splitter',
        'lens',
      ].includes(model)
    )
      channel = 'raised'
    // The visible pose can be one solver tick behind. Pick the material
    // point on the drawn surface before mapping it onto the live body.
    const local =
      entry.cell ||
      entry.part.studs ||
      entry.part.loose ||
      entry.part.boardId ||
      (this.overrides.has(id) && !flexible(entry.part))
        ? hit.point.clone().applyMatrix4((entry.cell ? entry.pose : entry.root).clone().invert())
        : undefined
    return { id, point: hit.point, channel, local }
  }

  dispose() {
    for (const { mesh } of this.groups.values()) mesh.dispose()
    for (const m of this.variants.values()) m.dispose()
    this.variants.clear()

    this.base?.dispose()
    for (const { meshes } of this.panels.values()) meshes.dispose()
    this.panels.clear()
    this.scene.clear()
  }
}

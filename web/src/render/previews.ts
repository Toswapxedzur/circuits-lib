import { flexible, cablePieces, endPoint, leadOf, local, placedCable } from '../cables'
import * as T from 'three'
import type { Board, Part } from '../types'
import { adapterModel, mountAnchor, mountIndex } from '../mounts'
import { casterAngle, angleOf, modelOf, renderedModel } from '../partState'
import { previewScene } from '../pivotDrag'
import { heading } from '../studTypes'
import { poseOf, spinOf } from '../worldModel'
import { isOptic, opticYaw } from '../opticalParts'
import { bindStand, standBinding, standSpec } from '../stands'
import { animate, bind, type Models } from './models'
import { appearance } from './optics'
import { vertex, preview } from './shader'
import { panelOf } from '../panels'
import { PanelMeshes } from './panelMeshes'
import { panelSkin, shadePanel } from './baseboard'

const axis = new T.Vector3(0, 1, 0)
const origin = new T.Matrix4()
const size = 256

// A moving panel starts at its placement coordinates in a card or ghost.
// Do not drag along the old runtime body when resolving its child parts.
function previewHosts(parts: Part[]) {
  return parts.map((p) => (p.model === 'baseboard' && p.loose ? { ...p, loose: false } : p))
}

function previewPose(board: Board, p: Part) {
  return poseOf(board, p.loose ? { ...p, loose: false } : p)
}

// Keep all interpolation in the renderer. The board and pointer always use the
// exact candidate, even if the user releases during the first frame of a turn.
// A fresh target starts from the currently displayed value. Dividing by
// remaining time gives the same quadratic ease-out at any frame rate.
class Ease {
  private remaining = 0

  advance(dt: number, duration: number, changed: boolean) {
    if (changed) this.remaining = duration
    const before = this.remaining
    this.remaining = Math.max(0, before - dt)
    return before ? 1 - (this.remaining / before) ** 2 : 1
  }
}

class GhostMotion {
  private readonly reduced =
    typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)')
  private readonly local = new T.Vector3()
  private readonly offset = new T.Vector3()
  private readonly goal = new T.Vector3()
  private readonly rotation = new T.Quaternion()
  private readonly translation = new Ease()
  private readonly turn = new Ease()
  private age = 0

  get pivot() {
    return this.local.clone()
  }

  get opacity() {
    return 0.5 - 0.24 * Math.max(0, 1 - this.age / 0.08) ** 2
  }

  advance(
    scene: T.Scene,
    pose: T.Matrix4,
    anchor: T.Vector3 | undefined,
    dt: number,
    mounted: boolean,
    fresh: boolean,
  ) {
    const { position, quaternion } = scene
    const immediate = dt <= 0 || (this.reduced && this.reduced.matches)
    this.age = immediate ? 1 : (fresh ? 0 : this.age) + dt
    const goal = anchor ?? new T.Vector3().setFromMatrixPosition(pose)
    const local = anchor ? anchor.clone().applyMatrix4(pose.clone().invert()) : new T.Vector3()
    const rotation = new T.Quaternion().setFromRotationMatrix(pose).normalize()
    const moving = fresh || !goal.equals(this.goal) || local.distanceToSquared(this.local) > 1e-12
    const turning = fresh || !rotation.equals(this.rotation)
    this.local.copy(local)
    this.goal.copy(goal)
    this.rotation.copy(rotation)
    const elapsed = immediate ? 1 : dt
    const k = this.translation.advance(elapsed, mounted ? 0.1 : 0.065, moving)
    const spin = this.turn.advance(elapsed, mounted ? 0.1 : 0.13, turning)
    // Interpolate the grabbed point or mating socket, so the rest of the
    // assembly describes a rigid arc around it even across the angle seam.
    position.add(this.offset.copy(local).applyQuaternion(quaternion)).lerp(goal, k)
    quaternion.slerp(rotation, spin)
    position.sub(this.offset.copy(local).applyQuaternion(quaternion))
    return immediate
  }
}

// An individual clip can move while the cable origin stays still. Let the
// rope solver follow the interpolated pins so the jacket remains connected.
function followLead(p: Part, board: Board, previous: Part, old: Board, k: number, spin: number): Part {
  const lead = leadOf(p)
  const prior = leadOf(previous)
  let moving = false
  const ends = lead.ends.map((e, i) => {
    const a = endPoint(previous, i, old.parts, old)
    const b = endPoint(p, i, board.parts, board)
    const turn = prior.ends[i].turn ?? 0
    const delta = T.MathUtils.euclideanModulo((e.turn ?? 0) - turn + 2, 4) - 2
    if (a.distanceToSquared(b) < 1e-5 && Math.abs(delta) < 1e-4) return e
    moving = true
    return { at: local(p, a.lerp(b, k)), turn: turn + delta * spin }
  })
  const bends = lead.bends?.map((b, i) => {
    const a = prior.bends?.[i]
    if (!a || !b) return b
    const start = new T.Vector3(...a)
    const end = new T.Vector3(...b)
    if (start.distanceToSquared(end) < 1e-5) return b
    moving = true
    return start.lerp(end, k).toArray()
  })
  return moving ? { ...p, lead: { ...lead, ends, bends } } : p
}

// Ghost and inventory cards use the actual scene geometry, sharing the atlas
// and WebGL context. No canvas resizing or visible camera changes for readback.
export class Previews {
  private panels = new Map<T.Scene, Map<string, PanelMeshes>>()
  private cache = new Map<string, string>()
  private target = new T.WebGLRenderTarget(size, size)
  private scene = new T.Scene()
  private cards = new T.Scene()
  private lastBoard?: Board
  private lastGroup?: Part[]
  private groupLayout?: Board
  private last?: Part
  private tint = new T.Vector4()
  private material: T.ShaderMaterial
  private depth: T.ShaderMaterial
  private card: T.ShaderMaterial
  private pane: T.ShaderMaterial
  private motion = new GhostMotion()
  private clipMove = new Ease()
  private clipTurn = new Ease()
  private clipTarget?: Part

  constructor(
    private gl: T.WebGLRenderer,
    private models: Models,
    atlas: T.Texture,
    octant: { value: number },
    private clouds?: T.Texture,
  ) {
    const uniforms = { atlas: { value: atlas }, octant, tint: { value: this.tint } }
    const spec = { vertexShader: vertex, fragmentShader: preview, uniforms }
    this.material = new T.ShaderMaterial({ ...spec, transparent: true, depthWrite: false })
    this.depth = new T.ShaderMaterial({ ...spec, colorWrite: false })
    this.card = new T.ShaderMaterial({
      ...spec,
      uniforms: {
        ...uniforms,
        octant: { value: 0 },
        tint: { value: new T.Vector4(1, 1, 1, 1) },
      },
      transparent: true,
    })
    // The panel's neutral texture gets its transparency from the material.
    this.pane = new T.ShaderMaterial({
      ...spec,
      uniforms: { ...this.card.uniforms, tint: { value: new T.Vector4(1, 1, 1, 0.32) } },
      transparent: true,
    })
  }

  private clear(scene: T.Scene, next?: Part[]) {
    const panels = this.panels.get(scene)
    if (panels) {
      // A drag may retarget every frame. Keep the panel batches and their
      // shader while the host's shape is unchanged.
      const keep = new Set(next?.filter((p) => p.model === 'baseboard').map((p) => p.id))
      for (const [id, panel] of panels) {
        if (keep.has(id)) continue
        panel.dispose()
        panels.delete(id)
      }
      if (!panels.size) this.panels.delete(scene)
    }
    scene.clear()
  }

  private populate(scene: T.Scene, part: Part, material: T.Material, root = origin, board?: Board) {
    const add = (name: string, pose: T.Matrix4) => {
      const model = this.models.get(name)!
      for (const g of [model.solid, model.glass])
        if (g) {
          const pane =
            scene === this.cards &&
            (name === 'glass_insert' || (name.startsWith('panel_insert_') && part.model !== 'mirror_insert'))
          const mesh = new T.Mesh(g, pane ? this.pane : material)
          mesh.matrixAutoUpdate = false
          mesh.matrix.multiplyMatrices(root, pose)
          mesh.renderOrder = g === model.glass ? 1 : 0
          scene.add(mesh)
        }
    }
    if (board && part.model === 'baseboard') {
      if (!this.panels.has(scene)) this.panels.set(scene, new Map())
      const batch = this.panels.get(scene)!
      const shape = panelOf(part)
      let meshes = batch.get(part.id)
      if (!meshes || meshes.panel !== shape) {
        meshes?.dispose()
        const tint = scene === this.cards ? new T.Vector4(1, 1, 1, 1) : this.tint
        const skin = panelSkin(board, part, material, tint, this.clouds)
        meshes = new PanelMeshes(shape, this.models, skin)
        batch.set(part.id, meshes)
      } else shadePanel(meshes.material, board, part)
      meshes.addTo(scene, root)
      return
    }
    if (board && flexible(part)) {
      const inv = new T.Matrix4().makeRotationY(heading(part)).setPosition(part.x, part.y, part.z).invert()
      for (const piece of cablePieces(board, part, scene !== this.cards))
        add(piece.name, inv.clone().multiply(piece.pose))
      return
    }
    // Retain the selected mid-scale meter art on the inventory cards.
    const fitting = board && adapterModel(board, part)
    const base = renderedModel(part, board ? modelOf(board, part) : part.model)
    add(fitting ?? (scene === this.cards ? base : (appearance(part) ?? base)), origin)
    for (const binding of this.models.get(fitting ?? (standSpec(part.model) ? base : part.model))!.movables) {
      if (standBinding(binding.channel)) {
        const insert = binding.channel === 'standInsert'
        if (insert && part.empty) continue
        const asset =
          insert && part.power !== undefined && standSpec(part.model)?.tube
            ? binding.part.replace(/_2$/, '_' + part.power)
            : binding.part
        add(asset, bindStand(new T.Matrix4(), origin, binding, part, board))
        continue
      }
      const value =
        board && part.model.startsWith('motion_')
          ? (angleOf(board, part, binding.channel) ?? spinOf(board, part))
          : undefined
      add(
        binding.part,
        bind(
          new T.Matrix4(),
          origin,
          binding,
          value ?? animate(0, part, undefined, 0),
          casterAngle(board, part),
        ),
      )
    }
  }

  // The final pointer ray may produce fresh IDs or a different destination.
  // Bind its IDs to the last displayed pose before drawing the next ghost.
  release(parts: Part[]) {
    if (!this.last || this.last.model !== parts[0]?.model) return
    const pose = new T.Matrix4()
      .makeRotationFromQuaternion(this.scene.quaternion)
      .setPosition(this.scene.position)
    return { parts, pose, pivot: this.motion.pivot }
  }

  ghost(
    camera: T.Camera,
    p: Part | null,
    valid: boolean,
    dt: number,
    board: Board,
    group?: Part[],
    pivot?: T.Vector3,
    poses?: ReadonlyMap<string, T.Matrix4>,
  ) {
    if (!p || (p.model !== 'baseboard' && !this.models.has(p.model))) {
      if (this.panels.has(this.scene)) this.clear(this.scene)
      this.last = undefined
      this.lastBoard = this.groupLayout = undefined
      this.lastGroup = undefined
      return
    }
    const last = this.last
    const groupChanged = group !== this.lastGroup || (!!group && board !== this.lastBoard)
    let layout = board
    if (group && (group.length > 1 || !flexible(p))) {
      // Resolve mounts against their moved hosts, even when the old assembly
      // is still on the board under the shadow.
      if (groupChanged || !this.groupLayout) {
        const moving = new Set(group.map((q) => q.id))
        this.groupLayout = {
          ...board,
          parts: [...previewHosts(group), ...board.parts.filter((q) => !moving.has(q.id))],
        }
      }
      layout = this.groupLayout
    } else this.groupLayout = undefined
    layout = previewScene(layout, group ?? [p])
    const pose = previewPose(layout, p)
    const anchor =
      mountAnchor(layout, p) ??
      (pivot
        ? new T.Vector3().setFromMatrixPosition(pose).add(pivot)
        : p.panel
          ? new T.Vector3((p.panel.cols - 1) * 6, 0, (p.panel.rows - 1) * 6).applyMatrix4(pose)
          : undefined)
    let previous = last
    const fresh = p.model !== last?.model
    if (fresh) {
      // Start dragging from the real part. A fresh tool starts at the pointer.
      previous = mountIndex(board).byId.get(p.id)
      if (previous?.model === p.model) {
        const start = poses?.get(p.id) ?? poseOf(board, previous)
        this.scene.position.setFromMatrixPosition(start)
        this.scene.quaternion.setFromRotationMatrix(start)
      } else {
        this.scene.position.setFromMatrixPosition(pose)
        this.scene.quaternion.setFromRotationMatrix(pose)
      }
    }
    const immediate = this.motion.advance(this.scene, pose, anchor, dt, !!p.mount, fresh)
    if (!immediate && !group && !pivot && flexible(p) && previous?.model === p.model && p !== previous) {
      const changed = fresh || this.clipTarget !== p
      this.clipTarget = p
      p = followLead(
        p,
        board,
        previous,
        previous === last ? this.lastBoard! : board,
        this.clipMove.advance(dt, 0.065, changed),
        this.clipTurn.advance(dt, 0.13, changed),
      )
    }
    if (
      groupChanged ||
      p.mount?.host !== last?.mount?.host ||
      (p.mount && board.parts !== this.lastBoard?.parts) ||
      (flexible(p) && (p !== last || board.parts !== this.lastBoard?.parts)) ||
      fresh ||
      p.panel !== last.panel ||
      p.color !== last.color ||
      p.opacity !== last.opacity ||
      p.reflectivity !== last.reflectivity ||
      p.absorption !== last.absorption ||
      p.roughness !== last.roughness ||
      p.refractiveIndex !== last.refractiveIndex ||
      p.caseCells !== last.caseCells ||
      p.ejected !== last.ejected ||
      p.control !== last.control ||
      p.empty !== last.empty ||
      p.power !== last.power ||
      p.pan !== last.pan ||
      p.tilt !== last.tilt
    ) {
      this.clear(this.scene, group ?? [p])
      const inv = pose.clone().invert()
      for (const q of group ?? [p]) {
        const relative = q === p ? origin : previewPose(layout, q).premultiply(inv)
        this.populate(this.scene, q, this.material, relative, layout)
      }
    }
    this.lastBoard = board
    this.lastGroup = group
    this.last = p
    this.tint.set(1, valid ? 1 : 0.18, valid ? 1 : 0.15, this.motion.opacity * (valid ? 1 : 1.4))
    // Draw the translucent shell last so lower layers remain visible
    // through the old part or another plate.
    this.gl.clearDepth()
    this.scene.overrideMaterial = this.depth
    this.gl.render(this.scene, camera)
    this.scene.overrideMaterial = null
    this.gl.render(this.scene, camera)
  }

  private prepareCard(model: string, vertical: boolean, assembly?: Part[]) {
    const scene = this.cards
    const part: Part = { id: '', model, x: 0, y: 0, z: 0, turn: 0 }
    // Neutralise the pane yaw in the inventory to keep its face visible.
    if (vertical && isOptic(model)) part.control = 0.5
    this.clear(scene, assembly ?? [part])
    if (assembly?.length) {
      const board: Board = { mode: '3d', cols: 1, rows: 1, parts: previewHosts(assembly), title: '' }
      const { x, y, z } = assembly[0]
      const offset = new T.Matrix4().makeTranslation(-x, -y, -z)
      for (const q of assembly)
        this.populate(scene, q, this.card, previewPose(board, q).premultiply(offset), board)
    } else {
      // The raycast and thumbnail use the same empty bays and mounted clips.
      const board: Board = { mode: '3d', cols: 1, rows: 1, title: '', parts: [] }
      if (model === 'battery' || model === 'battery_3v') part.caseCells = true
      const shown = flexible(part) ? { ...placedCable(board, part), x: 0, z: 0 } : part
      this.populate(scene, shown, this.card, origin, board)
    }
    // A single fixed isometric camera keeps all ten slots aligned.
    const cam = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 500)
    if (vertical) cam.position.set(-1, 1, -1)
    else if (isOptic(model)) {
      // Upright panes are nearly edge-on in the overhead strip view.
      cam.position.set(0.4, 0.45, 1).applyAxisAngle(axis, T.MathUtils.degToRad(opticYaw(part)))
    } else if (standSpec(model) || model === 'collimator') {
      cam.position.set(0.4, 0.45, 1)
    } else cam.position.set(0.29, 1, 0.66)
    const extent =
      assembly || model === 'baseboard'
        ? new T.Box3().setFromObject(scene).getSize(new T.Vector3()).length()
        : 0
    cam.far = 500 + extent * 6
    cam.position.normalize().multiplyScalar(200 + extent * 2)
    cam.lookAt(0, 0, 0)
    cam.updateMatrixWorld()
    const box = new T.Box3().setFromObject(scene, true).applyMatrix4(cam.matrixWorldInverse)
    const center = box.getCenter(new T.Vector3())
    const half = Math.max(box.max.x - center.x, box.max.y - center.y) * 1.04
    cam.left = center.x - half
    cam.right = center.x + half
    cam.top = center.y + half
    cam.bottom = center.y - half
    cam.updateProjectionMatrix()
    scene.updateMatrixWorld()
    return cam
  }

  // Reuse the exact inventory projection, even for a rotated saved assembly.
  grab(model: string, vertical: boolean, ndc: T.Vector2, assembly?: Part[]) {
    if (model !== 'baseboard' && !this.models.has(model)) return
    const cam = this.prepareCard(model, vertical, assembly)
    const ray = new T.Raycaster()
    ray.setFromCamera(ndc, cam)
    const panels = this.panels.get(this.cards)
    if (!panels) return ray.intersectObjects(this.cards.children, false)[0]?.point
    const pieces = this.cards.children.filter((child) => !(child instanceof T.InstancedMesh))
    let first: { point: T.Vector3; distance: number } | undefined = ray.intersectObjects(pieces, false)[0]
    for (const panel of panels.values()) {
      const hit = panel.hit(ray)
      if (hit && (!first || hit.distance < first.distance)) first = hit
    }
    return first?.point
  }
  thumbnail(model: string, vertical = false, assembly?: Part[]) {
    const key = (vertical ? 'v' : 'h') + model + (assembly ? JSON.stringify(assembly) : '')
    if (this.cache.has(key)) return this.cache.get(key)!
    if (model !== 'baseboard' && !this.models.has(model)) return ''
    const scene = this.cards,
      cam = this.prepareCard(model, vertical, assembly)
    const clear = this.gl.getClearColor(new T.Color())
    const alpha = this.gl.getClearAlpha()
    const pixels = new Uint8Array(size * size * 4)
    this.gl.setRenderTarget(this.target)
    this.gl.setClearColor(0, 0)
    this.gl.clear()
    this.gl.render(scene, cam)
    this.gl.readRenderTargetPixels(this.target, 0, 0, size, size, pixels)
    this.gl.setRenderTarget(null)
    this.gl.setClearColor(clear, alpha)
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = size
    const ctx = canvas.getContext('2d')!
    const image = ctx.createImageData(size, size)
    // WebGL readback is bottom-first and alpha-premultiplied after blending.
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const i = ((size - 1 - y) * size + x) * 4,
          j = (y * size + x) * 4
        if (!pixels[i + 3]) continue
        for (let c = 0; c < 3; c++) image.data[j + c] = (pixels[i + c] * 255) / pixels[i + 3]
        image.data[j + 3] = pixels[i + 3]
      }
    ctx.putImageData(image, 0, 0)
    const url = canvas.toDataURL()
    if (!assembly) this.cache.set(key, url)
    return url
  }

  dispose() {
    this.clear(this.scene)
    this.clear(this.cards)
    this.cache.clear()
    this.material.dispose()
    this.card.dispose()
    this.pane.dispose()
    this.depth.dispose()
    this.target.dispose()
  }
}

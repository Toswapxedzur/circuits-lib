import { flexible, cablePieces, placedCable } from '../cables'
import * as T from 'three'
import type { Board, Part } from '../types'
import { adapterModel } from '../mounts'
import { poseOf } from '../worldModel'
import { isOptic, opticYaw } from '../opticalParts'
import { bindStand, standBinding, standSpec } from '../stands'
import { animate, bind, type Models } from './models'
import { appearance } from './optics'
import { vertex, preview } from './shader'

const axis = new T.Vector3(0, 1, 0)
const origin = new T.Matrix4()
const size = 256

function previewPose(board: Board, p: Part) {
  return p.mount
    ? poseOf(board, p)
    : new T.Matrix4().makeRotationY((p.turn * Math.PI) / 2).setPosition(p.x, p.y, p.z)
}

// Ghost and inventory cards use the actual scene geometry, sharing the atlas
// and WebGL context. No canvas resizing or visible camera changes for readback.
export class Previews {
  private cache = new Map<string, string>()
  private target = new T.WebGLRenderTarget(size, size)
  private scene = new T.Scene()
  private cards = new T.Scene()
  private lastLayout?: Part[]
  private wasGroup = false
  private last?: Part
  private tint = new T.Vector4()
  private material: T.ShaderMaterial
  private depth: T.ShaderMaterial
  private card: T.ShaderMaterial
  private pane: T.ShaderMaterial
  private position = new T.Vector3()
  private rotation = new T.Quaternion()

  constructor(
    private gl: T.WebGLRenderer,
    private models: Models,
    atlas: T.Texture,
    octant: { value: number },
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

  private populate(scene: T.Scene, part: Part, material: T.Material, root = origin, board?: Board) {
    const add = (name: string, pose: T.Matrix4) => {
      const model = this.models.get(name)!
      for (const g of [model.solid, model.glass])
        if (g) {
          const pane = scene === this.cards && name.startsWith('panel_insert_')
          const mesh = new T.Mesh(g, pane ? this.pane : material)
          mesh.matrixAutoUpdate = false
          mesh.matrix.multiplyMatrices(root, pose)
          mesh.renderOrder = g === model.glass ? 1 : 0
          scene.add(mesh)
        }
    }
    if (board && flexible(part)) {
      const inv = new T.Matrix4()
        .makeRotationY((part.turn * Math.PI) / 2)
        .setPosition(part.x, part.y, part.z)
        .invert()
      for (const piece of cablePieces(board, part, scene !== this.cards))
        add(piece.name, inv.clone().multiply(piece.pose))
      return
    }
    // Retain the selected mid-scale meter art on the inventory cards.
    const fitting = board && adapterModel(board, part)
    add(fitting ?? (scene === this.cards ? part.model : (appearance(part) ?? part.model)), origin)
    for (const binding of this.models.get(part.model)!.movables) {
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
      add(binding.part, bind(new T.Matrix4(), origin, binding, animate(0, part, undefined, 0)))
    }
  }

  ghost(
    camera: T.Camera,
    p: Part | null,
    valid: boolean,
    dt: number,
    board: Board,
    group?: Part[],
    pivot?: T.Vector3,
  ) {
    if (!p || !this.models.has(p.model)) {
      this.last = undefined
      return
    }
    const last = this.last
    const k =
      !p.mount && p.model === last?.model && !matchMedia('(prefers-reduced-motion: reduce)').matches
        ? 1 - Math.exp(-dt * 22)
        : 1
    if (
      group ||
      p.mount ||
      last?.mount ||
      (flexible(p) && (p !== last || board.parts !== this.lastLayout)) ||
      this.wasGroup ||
      p.model !== last?.model ||
      p.control !== last.control ||
      p.empty !== last.empty ||
      p.power !== last.power ||
      p.pan !== last.pan ||
      p.tilt !== last.tilt
    ) {
      this.scene.clear()
      const inv = new T.Matrix4()
        .makeRotationY((p.turn * Math.PI) / 2)
        .setPosition(p.x, p.y, p.z)
        .invert()
      let layout = board
      if (group && (group.length > 1 || !flexible(p))) {
        // Every mount in the preview must find the moved host, even when
        // its old position is still visible on the board during the drag.
        const moving = new Set(group.map((q) => q.id))
        layout = { ...board, parts: [...group, ...board.parts.filter((q) => !moving.has(q.id))] }
      }
      for (const q of group ?? [p]) {
        const pose = previewPose(layout, q)
        this.populate(this.scene, q, this.material, pose.premultiply(inv), layout)
      }
      this.wasGroup = !!group
    }
    this.lastLayout = board.parts
    this.last = p
    this.scene.position.set(p.x, p.y, p.z)
    this.scene.quaternion.slerp(this.rotation.setFromAxisAngle(axis, (p.turn * Math.PI) / 2), k)
    // Turn smoothly about the snapped grab. Translation never trails the
    // mouse, even when dropping halfway through the turn.
    if (pivot)
      this.scene.position
        .add(pivot)
        .sub(
          this.position
            .copy(pivot)
            .applyQuaternion(this.rotation.invert())
            .applyQuaternion(this.scene.quaternion),
        )
    this.tint.set(1, valid ? 1 : 0.45, valid ? 1 : 0.4, 0.5)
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
    scene.clear()
    if (assembly?.length) {
      const board: Board = { mode: '3d', cols: 1, rows: 1, parts: assembly, title: '' }
      const { x, y, z } = assembly[0]
      const offset = new T.Matrix4().makeTranslation(-x, -y, -z)
      for (const q of assembly)
        this.populate(scene, q, this.card, previewPose(board, q).premultiply(offset), board)
    } else if (flexible(part)) {
      // The inventory and its raycast must use mounted clip positions too.
      const board: Board = { mode: '3d', cols: 1, rows: 1, title: '', parts: [] }
      const cable = { ...placedCable(board, part), x: 0, z: 0 }
      this.populate(scene, cable, this.card, origin, board)
    } else this.populate(scene, part, this.card)
    // A single fixed isometric camera keeps all ten slots aligned.
    const cam = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 500)
    if (vertical) cam.position.set(-1, 1, -1)
    else if (isOptic(model)) {
      // Upright panes are nearly edge-on in the overhead strip view.
      cam.position.set(0.4, 0.45, 1).applyAxisAngle(axis, T.MathUtils.degToRad(opticYaw(part)))
    } else if (standSpec(model) || model === 'collimator') {
      cam.position.set(0.4, 0.45, 1)
    } else cam.position.set(0.29, 1, 0.66)
    const extent = assembly ? new T.Box3().setFromObject(scene).getSize(new T.Vector3()).length() : 0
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
    if (!this.models.has(model)) return
    const cam = this.prepareCard(model, vertical, assembly)
    const ray = new T.Raycaster()
    ray.setFromCamera(ndc, cam)
    return ray.intersectObjects(this.cards.children, false)[0]?.point
  }
  thumbnail(model: string, vertical = false, assembly?: Part[]) {
    const key = (vertical ? 'v' : 'h') + model + (assembly ? JSON.stringify(assembly) : '')
    if (this.cache.has(key)) return this.cache.get(key)!
    if (!this.models.has(model)) return ''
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
    this.cache.clear()
    this.material.dispose()
    this.card.dispose()
    this.pane.dispose()
    this.depth.dispose()
    this.target.dispose()
  }
}

import * as T from 'three'
import { panelRects, type Panel } from '../panels'
import { opticalPanel } from '../opticalPanel'
import type { Models } from './models'
import type { Silhouette } from './contour'

// Reuse the baked baseboard cell and post. The rigid world transform lives
// on the two batches so a rotating board never rewrites its stud buffers.
export class PanelMeshes {
  readonly body: T.Mesh
  readonly studs: T.InstancedMesh
  readonly bounds = new T.Box3()
  private localBounds = new T.Box3()
  private posed = false

  constructor(
    readonly panel: Panel,
    models: Models,
    readonly material: T.Material,
    private implicit = false,
  ) {
    const { cols, rows, faces } = panel
    const regions = panelRects(panel)
    const holes = new Set(panel.holes)
    const cell = models.get('$cell')!.solid
    // The implicit sheet is a single static slab at the world origin.
    this.body = implicit ? new T.Mesh(cell, material) : new T.InstancedMesh(cell, material, regions.length)
    this.studs = new T.InstancedMesh(models.get('$stud')!.solid, material, (cols * rows - holes.size) * faces)
    const m = new T.Matrix4()
    let i = 0
    for (const box of regions) {
      m.makeScale(box.cols, 1, box.rows).setPosition(
        (box.x * 2 + box.cols - 1) * 6,
        0,
        (box.z * 2 + box.rows - 1) * 6,
      )
      if (this.body instanceof T.InstancedMesh) this.body.setMatrixAt(i++, m)
      else this.body.matrix.copy(m)
    }
    i = 0
    for (let j = 0; j < rows * cols; j++) {
      if (holes.has(j)) continue
      const x = (j % cols) * 12,
        z = Math.floor(j / cols) * 12
      this.studs.setMatrixAt(i++, m.makeTranslation(x, 0, z))
      if (faces === 2) this.studs.setMatrixAt(i++, m.makeRotationX(Math.PI).setPosition(x, -2, z))
    }
    this.studs.renderOrder = 1
    for (const mesh of [this.body, this.studs]) {
      mesh.matrixAutoUpdate = false
      mesh.layers.enable(1)
      if (!(mesh instanceof T.InstancedMesh)) {
        mesh.geometry.computeBoundingBox()
        this.localBounds.copy(mesh.geometry.boundingBox!).applyMatrix4(mesh.matrix)
        mesh.matrixWorldNeedsUpdate = true
        continue
      }
      mesh.computeBoundingBox()
      this.localBounds.union(mesh.boundingBox!)
      mesh.boundingSphere = mesh.boundingBox!.getBoundingSphere(new T.Sphere())
    }
  }

  addTo(scene: T.Scene, pose: T.Matrix4) {
    scene.add(this.body, this.studs)
    this.move(pose)
  }

  move(pose: T.Matrix4) {
    if (this.posed && this.studs.matrix.equals(pose)) return false
    this.posed = true
    for (const mesh of [this.body, this.studs]) {
      if (this.implicit && mesh === this.body) continue
      mesh.matrix.copy(pose)
      mesh.matrixWorldNeedsUpdate = true
    }
    this.bounds.copy(this.localBounds).applyMatrix4(pose)
    return true
  }

  silhouette(): Silhouette[] {
    return [this.body, this.studs].map((mesh) => ({
      geometry: mesh.geometry,
      pose: mesh.matrix,
      batch: mesh instanceof T.InstancedMesh ? mesh : undefined,
    }))
  }

  touches(test: (g: T.BufferGeometry, pose: T.Matrix4) => boolean) {
    const pose = new T.Matrix4()
    for (const mesh of [this.body, this.studs]) {
      if (!(mesh instanceof T.InstancedMesh)) {
        if (test(mesh.geometry, mesh.matrix)) return true
        continue
      }
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, pose)
        if (test(mesh.geometry, pose.premultiply(mesh.matrix))) return true
      }
    }
    return false
  }

  // Raycast only the cells crossed by the pointer. Testing every triangle
  // of 100,000 studs on each hover would dominate even an empty scene.
  hit(pointer: T.Raycaster) {
    if (!pointer.ray.intersectsBox(this.bounds)) return
    const ray = pointer.ray.clone().applyMatrix4(this.studs.matrix.clone().invert())
    const sheet = opticalPanel(this.panel)
    const scratch = new T.Vector3()
    // Use a finite bound even for a camera ray so a horizontal direction
    // has a defined vertical extent at the end of the traversal.
    const far = Math.min(
      pointer.far,
      ray.origin.distanceTo(sheet.bounds.getCenter(scratch)) + sheet.bounds.getSize(scratch).length(),
    )
    let distance = Infinity
    sheet.visit(ray, far, scratch, new T.Box3(), (box) => {
      if (ray.intersectBox(box, scratch)) {
        const t = ray.origin.distanceTo(scratch)
        if (t >= pointer.near && t <= far) distance = Math.min(distance, t)
      }
    })
    if (Number.isFinite(distance)) {
      const local = ray.at(distance, scratch)
      return { distance, local, point: local.clone().applyMatrix4(this.studs.matrix) }
    }
  }

  dispose() {
    for (const mesh of [this.body, this.studs]) {
      mesh.removeFromParent()
      if (mesh instanceof T.InstancedMesh) mesh.dispose()
    }
    if (!this.implicit) this.material.dispose()
  }
}

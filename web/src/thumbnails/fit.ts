import { Box3, PerspectiveCamera, Vector3 } from 'three'

// The renderer already includes the slab, stacked parts and swept bounds of
// moving handles. Fit that box in camera space, without the editor HUD insets.
export function fitThumbnail(camera: PerspectiveCamera, bounds: Box3, aspect: number, seconds = 0) {
  const center = bounds.getCenter(new Vector3())
  const half = bounds.getSize(new Vector3()).multiplyScalar(0.5)
  const sideways = aspect < 1 ? half.x > half.z * 1.1 : half.z > half.x * 1.1
  const yaw = (sideways ? -1.34 : -0.23) + 0.12 * Math.sin(seconds * 0.85)
  camera.position.setFromSphericalCoords(1, Math.PI / 2 - 0.91, yaw).add(center)
  camera.lookAt(center)
  camera.clearViewOffset()
  camera.fov = 33
  camera.aspect = aspect
  camera.zoom = 1
  const inverse = camera.quaternion.clone().invert()
  const corners: Vector3[] = []
  const tan = Math.tan((camera.fov * Math.PI) / 360)
  let distance = 0
  for (const x of [-half.x, half.x])
    for (const y of [-half.y, half.y])
      for (const z of [-half.z, half.z]) {
        const corner = new Vector3(x, y, z).applyQuaternion(inverse)
        corners.push(corner)
        distance = Math.max(
          distance,
          corner.z + Math.max(Math.abs(corner.x) / aspect, Math.abs(corner.y)) / tan,
        )
      }
  camera.position.sub(center).multiplyScalar(distance).add(center)
  camera.near = distance * 0.01
  camera.far = distance * 3
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()

  // The near edge projects larger than the far edge. Center the actual
  // projected silhouette and leave the same clearance at either side.
  const projected = new Box3()
  for (const p of corners) {
    p.z -= distance
    projected.expandByPoint(p.applyMatrix4(camera.projectionMatrix))
  }
  const size = projected.getSize(new Vector3())
  const mid = projected.getCenter(new Vector3())
  camera.zoom = (2 * 0.91) / Math.max(size.x, size.y)
  camera.setViewOffset(aspect, 1, (aspect * mid.x * camera.zoom) / 2, (-mid.y * camera.zoom) / 2, aspect, 1)
}

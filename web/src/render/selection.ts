import { Box3, Frustum, Matrix4, Vector3, type BufferGeometry, type Camera, type Vector2 } from 'three'

// Crop the camera frustum to the marquee. Test the exact instanced triangles
// (including cable links and moving subparts), even if their centres are offscreen.
export function selectionVolume(camera: Camera, a: Vector2, b: Vector2) {
  const sx = 2 / Math.max(1e-7, Math.abs(a.x - b.x)),
    sy = 2 / Math.max(1e-7, Math.abs(a.y - b.y))
  const crop = new Matrix4()
    .makeScale(sx, sy, 1)
    .setPosition((-(a.x + b.x) * sx) / 2, (-(a.y + b.y) * sy) / 2, 0)
  const frustum = new Frustum().setFromProjectionMatrix(
    crop.multiply(camera.projectionMatrix).multiply(camera.matrixWorldInverse),
  )
  const bounds = new Box3()
  // Clip in world coordinates so a triangle crossing the near plane cannot
  // select objects behind the camera. A sliver or a shared edge is enough.
  const pool = () => Array.from({ length: 12 }, () => new Vector3())
  let poly = pool(),
    next = pool()
  return (geometry: BufferGeometry, pose: Matrix4) => {
    if (!geometry.boundingBox) geometry.computeBoundingBox()
    if (!frustum.intersectsBox(bounds.copy(geometry.boundingBox!).applyMatrix4(pose))) return false
    const vertices = geometry.getAttribute('position'),
      index = geometry.index
    for (let i = 0; i < (index?.count ?? vertices.count); i += 3) {
      for (let k = 0; k < 3; k++)
        poly[k].fromBufferAttribute(vertices, index ? index.getX(i + k) : i + k).applyMatrix4(pose)
      let n = 3
      for (const plane of frustum.planes) {
        let count = 0
        let p = poly[n - 1],
          d = plane.distanceToPoint(p)
        for (let k = 0; k < n; k++) {
          const q = poly[k],
            e = plane.distanceToPoint(q)
          if (d < 0 !== e < 0) next[count++].lerpVectors(p, q, d / (d - e))
          if (e >= 0) next[count++].copy(q)
          p = q
          d = e
        }
        if (!count) {
          n = 0
          break
        }
        ;[poly, next] = [next, poly]
        n = count
      }
      if (n) return true
    }
    return false
  }
}

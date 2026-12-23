import { Box3, Ray, Vector3 } from 'three'
import { panelRects, type Panel } from './panels'

// Local to the first stud. Intact sheets need one box regardless of size.
// Cut sheets point each occupied cell to its fitted rectangle. The same
// immutable geometry can be reused while a loose board tumbles.
const sheets = new WeakMap<Panel, OpticalPanel>()
export function opticalPanel(panel: Panel) {
  let sheet = sheets.get(panel)
  if (!sheet) sheets.set(panel, (sheet = new OpticalPanel(panel)))
  return sheet
}

export class OpticalPanel {
  readonly bounds: Box3
  private slab: Box3
  private cells?: Box3[]

  constructor(private panel: Panel) {
    const { cols, rows, faces } = panel
    this.slab = new Box3(new Vector3(-6, -2, -6), new Vector3(cols * 12 - 6, 0, rows * 12 - 6))
    this.bounds = this.slab.clone()
    this.bounds.max.y = 1
    if (faces === 2) this.bounds.min.y = -3
    if (panel.holes?.length) {
      const cells = new Array<Box3>(cols * rows)
      for (const r of panelRects(panel)) {
        const min = new Vector3(r.x * 12 - 6, -2, r.z * 12 - 6)
        const box = new Box3(min, new Vector3(min.x + r.cols * 12, 0, min.z + r.rows * 12))
        for (let j = r.z; j < r.z + r.rows; j++) {
          const first = j * cols + r.x
          cells.fill(box, first, first + r.cols)
        }
      }
      this.cells = cells
    }
  }

  // Studs and adjacent rectangles belong to one material. Skip internal
  // interfaces when computing entry, exit and the bulk optical filter.
  contains(p: Vector3) {
    if (!this.bounds.containsPoint(p)) return false
    const { cols, rows } = this.panel
    const i = Math.min(cols - 1, Math.round(p.x / 12))
    const j = Math.min(rows - 1, Math.round(p.z / 12))
    if (this.cells && !this.cells[j * cols + i]) return false
    return (p.y >= -2 && p.y <= 0) || (Math.abs(p.x - i * 12) <= 1.5 && Math.abs(p.z - j * 12) <= 1.5)
  }

  // Traverse only cells crossed within the four-pixel layer. Even a grazing
  // ray visits at most cols + rows cells. The caller owns all scratch space.
  visit(ray: Ray, range: number, probe: Vector3, post: Box3, test: (box: Box3) => void) {
    if (!this.cells) test(this.slab)
    const { cols, rows, faces } = this.panel
    const { origin, direction } = ray
    const endY = origin.y + range * direction.y
    const top = Math.max(origin.y, endY) >= 0 && Math.min(origin.y, endY) <= 1
    const bottom = faces === 2 && Math.max(origin.y, endY) >= -3 && Math.min(origin.y, endY) <= -2
    if (!top && !bottom && !this.cells) return
    if (this.bounds.containsPoint(origin)) probe.copy(origin)
    else if (!ray.intersectBox(this.bounds, probe) || origin.distanceToSquared(probe) > range * range) return
    // Stop when the ray leaves the plate's vertical extent.
    if (direction.y) {
      const farY = direction.y > 0 ? 1 : this.bounds.min.y
      range = Math.min(range, (farY - origin.y) / direction.y)
    }
    let i = Math.max(0, Math.min(cols - 1, Math.round(probe.x / 12)))
    let j = Math.max(0, Math.min(rows - 1, Math.round(probe.z / 12)))
    const dx = Math.sign(direction.x)
    const dz = Math.sign(direction.z)
    let tx = dx ? (12 * i + dx * 6 - origin.x) / direction.x : Infinity
    let tz = dz ? (12 * j + dz * 6 - origin.z) / direction.z : Infinity
    let last: Box3 | undefined
    while (i >= 0 && i < cols && j >= 0 && j < rows) {
      const rect = this.cells ? this.cells[j * cols + i] : this.slab
      if (rect) {
        if (this.cells && rect !== last) test(rect)
        last = rect
        const x = i * 12
        const z = j * 12
        if (top) {
          post.min.set(x - 1.5, 0, z - 1.5)
          post.max.set(x + 1.5, 1, z + 1.5)
          test(post)
        }
        if (bottom) {
          post.min.set(x - 1.5, -3, z - 1.5)
          post.max.set(x + 1.5, -2, z + 1.5)
          test(post)
        }
      }
      if ((!dx && !dz) || Math.min(tx, tz) > range) break
      if (tx < tz) {
        i += dx
        tx += 12 / Math.abs(direction.x)
      } else {
        j += dz
        tz += 12 / Math.abs(direction.z)
      }
    }
  }
}

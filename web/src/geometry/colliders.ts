import * as T from 'three'
import type { Board, BodyState, Part, V3 } from '../types'
import { bind, type Binding } from '../render/models'
import { defaultPanel, panelRects, type Panel } from '../panels'
import geometry from './optical.json'
import metadata from './metadata.json'

interface Geometry {
  boxes: number[][]
  panes?: number[][]
  quads?: number[][][]
  movable: Binding[]
}
const models = geometry as unknown as Record<string, Geometry>

// Give zero-thickness panels a contact skin on either side. Keep the original
// apertures, socket openings, cable bends and rotor outlines in the compound.
export const skin = 0.04
export function bindings(model: string, empty = false) {
  if (model === 'baseboard') return []
  const all = models[model].movable
  return empty ? all.filter((m) => m.channel !== 'standInsert') : all
}
interface Piece {
  center: T.Vector3
  half: T.Vector3
  volume: number
  points?: T.Vector3[]
  binding?: Binding
}
const pieces = new Map<string, Piece[]>()
const shapeKey = (model: string, empty: boolean) => (empty ? model + ':empty' : model)
// A panel is sized per instance. Keep cells missing from both skins and
// use one broad support per contiguous solid rectangle, even for large sheets.
const panelShapes = new WeakMap<Panel, Piece[]>()
function panelPieces(panel: Panel) {
  const cached = panelShapes.get(panel)
  if (cached) return cached
  const result: Piece[] = []
  const stud = new T.Vector3(1.5, 0.5, 1.5)
  for (const { x, z, cols, rows } of panelRects(panel)) {
    result.push({
      center: new T.Vector3(12 * x + 6 * (cols - 1), -1, 12 * z + 6 * (rows - 1)),
      half: new T.Vector3(6 * cols, 1, 6 * rows),
      volume: 288 * cols * rows,
    })
    for (let j = z; j < z + rows; j++)
      for (let i = x; i < x + cols; i++) {
        result.push({ center: new T.Vector3(i * 12, 0.5, j * 12), half: stud, volume: 9 })
        if (panel.faces === 2)
          result.push({ center: new T.Vector3(i * 12, -2.5, j * 12), half: stud, volume: 9 })
      }
  }
  panelShapes.set(panel, result)
  return result
}

export function colliders(model: string, empty = false, panel: Panel = defaultPanel) {
  if (model === 'baseboard') return panelPieces(panel)
  const key = shapeKey(model, empty)
  const cached = pieces.get(key)
  if (cached) return cached
  const result: Piece[] = []
  function add(shape: Geometry, binding?: Binding) {
    for (const b of [...shape.boxes, ...(shape.panes ?? [])]) {
      const box = new T.Box3(new T.Vector3().fromArray(b), new T.Vector3().fromArray(b, 3))
      const half = box
        .getSize(new T.Vector3())
        .multiplyScalar(0.5)
        .max(new T.Vector3(skin, skin, skin))
      result.push({
        center: box.getCenter(new T.Vector3()),
        half,
        volume: 8 * half.x * half.y * half.z,
        binding,
      })
    }
    for (const quad of shape.quads ?? []) {
      const points = quad.map((v) => new T.Vector3().fromArray(v))
      const [a, b, c, d] = points
      const area = new T.Triangle(a, b, c).getArea() + new T.Triangle(a, c, d).getArea()
      if (!area) continue
      const box = new T.Box3().setFromPoints(points)
      const center = box.getCenter(new T.Vector3())
      const half = box.getSize(new T.Vector3()).multiplyScalar(0.5)
      for (const v of points) v.sub(center)
      result.push({ center, half, points, volume: area * 2 * skin, binding })
    }
  }
  add(models[model])
  for (const m of bindings(model, empty)) add(models[m.part], m)
  pieces.set(key, result)
  return result
}

interface MassProperties {
  center: V3
  volume: number
  mass: number
  inertia: V3
}
const properties = new WeakMap<Piece[], MassProperties>()
const identity = new T.Matrix4()

// Inertia about the local axes through the center of mass at rest. Thin
// surfaces count as shells. Keep mass constant as a moving head turns.
// The default density matches the original 1.2-mass cell including its nub.
export function massProp(model: string, empty = false, panel?: Panel): MassProperties {
  const key = colliders(model, empty, panel)
  const cached = properties.get(key)
  if (cached) return cached
  const center = new T.Vector3()
  let volume = 0
  const parts = key.map(({ center: c, half, binding, volume: v }) => {
    const at = c.clone()
    if (binding) at.applyMatrix4(bind(new T.Matrix4(), identity, binding, 0))
    center.addScaledVector(at, v)
    volume += v
    return { at, half, v }
  })
  center.divideScalar(volume)
  const density = 1.2 / 652
  const inertia: V3 = [0, 0, 0]
  for (const { at, half, v } of parts) {
    const { x, y, z } = at.sub(center)
    const xx = x * x + half.x ** 2 / 3
    const yy = y * y + half.y ** 2 / 3
    const zz = z * z + half.z ** 2 / 3
    inertia[0] += v * density * (yy + zz)
    inertia[1] += v * density * (xx + zz)
    inertia[2] += v * density * (xx + yy)
  }
  const result = { center: center.toArray(), volume, mass: volume * density, inertia }
  properties.set(key, result)
  return result
}

const specs = new Map(metadata.map((m) => [m.model, m]))
const launchHeight = specs.get('battery')!.visual[4] - specs.get('battery_cell')!.visual[1] + 1
const up = new T.Vector3(0, 1, 0)

export function initialBody(board: Board, p: Part): BodyState {
  const rotation = new T.Quaternion().setFromAxisAngle(up, (p.turn * Math.PI) / 2 + (p.yaw ?? 0))
  const position = new T.Vector3(p.x + (p.panelOffset?.[0] ?? 0), p.y, p.z + (p.panelOffset?.[1] ?? 0))
  if (p.free && p.releaseRotation) rotation.fromArray(p.releaseRotation).normalize()
  let velocity: V3 = p.impulse ?? [0, 0, 0]
  if (p.ejected) {
    // Start clear of the open bay and launch along the tray toward the board.
    const heading = new T.Vector3(1, 0, 0).applyQuaternion(rotation)
    const reverse = heading.x * (p.x - 6 * (board.cols - 1)) + heading.z * (p.z - 6 * (board.rows - 1)) > 0
    velocity = heading
      .multiplyScalar(reverse ? -13 : 13)
      .setY(9)
      .toArray()
    position.add(new T.Vector3(reverse ? -6 : 6, launchHeight, 3.5).applyQuaternion(rotation))
  } else if (!p.free && !p.studs && p.model !== 'baseboard') position.y += 12
  return { position: position.toArray(), rotation: rotation.toArray(), velocity, angular: [0, 0, 0] }
}

import { t } from '../i18n'
import type { Vector3 } from 'three'
import { catalog, devices, terminals } from '../board'
import { expanded } from '../expansion'
import { wireCurrents } from '../flat/circuit'
import { drive } from '../emitterPower'
import { paths } from '../lightPaths'
import type { Board, Part, Reading, Readings } from '../types'

export const layers = {
  off: () => t('No overlay', '关闭图层'),
  current: () => t('Current', '电流'),
  voltage: () => t('Voltage', '电压'),
  heat: () => t('Heat', '热损耗'),
  field: () => t('Magnetic field', '磁场'),
  light: () => t('Optical paths', '光路'),
}
export type Layer = keyof typeof layers
export type Project = (x: number, y: number, z: number) => [number, number] | null
type Point = [number, number, number]
type Mark =
  | { kind: 'arrow'; at: Point; to: Point; value: number }
  | { kind: 'ray'; at: Point; to: Point; value: number; color: string }
  | { kind: 'voltage' | 'heat' | 'field'; at: Point; value: number }

const specs = new Map(catalog.map((c) => [c.model, c]))

// Only show modeled resistive losses. A capacitor charging and a battery
// delivering power are not dissipating their full terminal V × I as heat.
export function loss(p: Part, r: Reading) {
  const spec = specs.get(p.model)
  if (!spec) return
  if (spec.kind === 'RESISTOR' || spec.kind === 'DIODE') return Math.max(0, r.voltage * r.current)
  if (spec.kind === 'CAPACITOR' || spec.kind === 'BATTERY')
    return r.current ** 2 * (p.params?.[1] ?? spec.params[1] ?? 0)
}

function rays(board: Board, readings: Readings) {
  const marks: Mark[] = []
  if (board.mode !== '3d') return marks
  const guide = paths(board)
  // Routes share their prefix points. Draw each such segment once, even
  // when a splitter illuminates several detectors or one ray scatters.
  const seen = new Map<Vector3, Map<Vector3, Mark>>()
  const mark = (a: Vector3, b: Vector3, value: number, color: number[]) => {
    let ends = seen.get(a)
    if (!ends) {
      ends = new Map()
      seen.set(a, ends)
    }
    const existing = ends.get(b)
    if (existing) {
      existing.value = Math.max(existing.value, value)
      return
    }
    const ray: Mark = {
      kind: 'ray',
      at: a.toArray(),
      to: b.toArray(),
      value,
      color: 'rgb(' + color.map((c) => Math.round(255 * c)).join(',') + ')',
    }
    ends.set(b, ray)
    marks.push(ray)
  }
  for (const p of board.parts) {
    const gain = drive(p.model, readings[p.id])
    if (p.loose || p.model !== 'laser' || !gain) continue
    for (const { origin, point, power, color, pencil } of guide.segments(p)) {
      if (!pencil) continue
      mark(origin, point, power * gain, color)
    }
  }
  const parts = new Map(board.parts.map((p) => [p.id, p]))
  for (const { id: receiver, optical: sensor } of devices(board)) {
    if (!sensor) continue
    const p = parts.get(receiver)!
    // The first point on a daylight path is the numerical offset at
    // the pane. Begin the overlay at the first actual optical interface.
    for (const { points, color, weight } of guide.skyRoutes(p))
      for (let j = 2; j < points.length; j++) mark(points[j - 1], points[j], weight, color)
    // Draw each actual leg through apertures and off reflecting surfaces.
    for (const { id } of sensor.links) {
      const gain = drive(guide.model(id), readings[id])
      if (!gain) continue
      for (const { points, color, weight } of guide.routes(p, id)) {
        for (let j = 1; j < points.length; j++) {
          mark(points[j - 1], points[j], weight * gain, color)
        }
      }
    }
  }
  return marks
}

export function overlay(board: Board, readings: Readings, layer: Layer) {
  if (layer === 'light') return rays(board, readings)
  const marks: Mark[] = []
  if (layer === 'off') return marks
  const wires =
    board.mode === '2d' && (layer === 'current' || layer === 'field')
      ? wireCurrents(board, readings)
      : undefined
  for (const p of board.parts) {
    const r = readings[p.id]
    const y = board.mode === '3d' ? p.y + 4 : 0
    const at: Point = [p.x, y, p.z]
    if (layer === 'voltage') {
      if (r) marks.push({ kind: layer, at, value: r.voltage })
    } else if (layer === 'heat') {
      const watts = r && loss(p, r)
      if (watts && watts > 1e-9) marks.push({ kind: layer, at, value: watts })
    } else {
      const coords = terminals(p)
      const branches = expanded(board, p, coords) ?? [{ id: p.id, xz: coords }]
      for (const { id, xz: pins } of branches) {
        const current = readings[id]?.current ?? wires?.get(id)
        if (!current || Math.abs(current) < 1e-9 || specs.get(p.model)?.kind === 'TRANSISTOR') continue
        if (pins.length < 4) continue
        const i = p.model === 'varres_tee' ? 4 : 2
        const a: Point = [pins[0], y, pins[1]],
          b: Point = [pins[i], y, pins[i + 1]]
        if (layer === 'current') {
          marks.push({
            kind: 'arrow',
            at: current > 0 ? a : b,
            to: current > 0 ? b : a,
            value: Math.abs(current),
          })
        } else {
          // Local right-hand-rule markers on either side of a straight branch.
          // Sign is +Y out of the board. No material or coil model is assumed.
          const dx = b[0] - a[0],
            dz = b[2] - a[2],
            length = Math.hypot(dx, dz)
          if (!length) continue
          for (const side of [-1, 1]) {
            const offset = (side * Math.min(5, length / 3)) / length
            marks.push({
              kind: 'field',
              value: current * side,
              at: [(a[0] + b[0]) / 2 + dz * offset, y, (a[2] + b[2]) / 2 - dx * offset],
            })
          }
        }
      }
    }
  }
  return marks
}

export function draw(ctx: CanvasRenderingContext2D, marks: Mark[], project: Project) {
  const { width, height } = ctx.canvas
  ctx.clearRect(0, 0, width, height)
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.font = 'bold 12px system-ui'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const occupied = new Set<string>()
  for (const mark of marks) {
    const point = project(...mark.at)
    if (!point) continue
    const [x, y] = point
    const strength = Math.min(1, Math.log1p(Math.abs(mark.value) * 1000) / 5)
    ctx.globalAlpha = 1
    if (mark.kind === 'arrow' || mark.kind === 'ray') {
      const end = project(...mark.to)
      if (!end) continue
      const [tx, ty] = end,
        angle = Math.atan2(ty - y, tx - x)
      const span = Math.hypot(tx - x, ty - y)
      if (span < 6) continue
      ctx.save()
      ctx.translate(x, y)
      ctx.rotate(angle)
      const ray = mark.kind === 'ray'
      const tip = ray ? span : span * 0.7
      ctx.beginPath()
      ctx.moveTo(ray ? 0 : span * 0.3, 0)
      ctx.lineTo(tip, 0)
      if (!ray) {
        const size = Math.min(7, span / 5)
        ctx.moveTo(tip - size, -size * 0.7)
        ctx.lineTo(tip, 0)
        ctx.lineTo(tip - size, size * 0.7)
      }
      if (ray) ctx.globalAlpha = 0.2 + 0.8 * strength
      ctx.lineWidth = 5 + strength * 1.5
      ctx.strokeStyle = '#11213b9e'
      ctx.stroke()
      ctx.lineWidth -= 3
      ctx.strokeStyle = ray ? mark.color : '#7beeff'
      ctx.stroke()
      if (ray) {
        ctx.beginPath()
        ctx.arc(tip, 0, 4, 0, 2 * Math.PI)
        ctx.fillStyle = mark.color
        ctx.fill()
      }
      ctx.restore()
    } else if (mark.kind === 'voltage') {
      const key = Math.round(x / 55) + ',' + Math.round(y / 22)
      if (occupied.has(key)) continue
      occupied.add(key)
      const value = Number(mark.value.toPrecision(3)) + ' V'
      const w = ctx.measureText(value).width + 14
      ctx.beginPath()
      ctx.roundRect(x - w / 2, y - 10, w, 20, 10)
      ctx.fillStyle = '#152742eb'
      ctx.fill()
      ctx.fillStyle = '#f0f5ff'
      ctx.fillText(value, x, y)
    } else if (mark.kind === 'heat') {
      const radius = 10 + 22 * strength
      const glow = ctx.createRadialGradient(x, y, 0, x, y, radius)
      glow.addColorStop(0, '#fff3ae')
      glow.addColorStop(0.4, '#ff7b41d9')
      glow.addColorStop(1, '#ff313100')
      ctx.globalAlpha = 0.15 + 0.85 * strength
      ctx.fillStyle = glow
      ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2)
    } else {
      ctx.beginPath()
      ctx.arc(x, y, 8, 0, Math.PI * 2)
      ctx.fillStyle = '#14253bed'
      ctx.fill()
      ctx.lineWidth = 1.8
      ctx.strokeStyle = mark.value > 0 ? '#86e8ff' : '#ffba90'
      ctx.stroke()
      ctx.beginPath()
      if (mark.value > 0) ctx.arc(x, y, 1.5, 0, Math.PI * 2)
      else {
        ctx.moveTo(x - 3, y - 3)
        ctx.lineTo(x + 3, y + 3)
        ctx.moveTo(x + 3, y - 3)
        ctx.lineTo(x - 3, y + 3)
      }
      ctx.stroke()
    }
  }
}

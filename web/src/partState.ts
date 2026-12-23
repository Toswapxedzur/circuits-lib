import type { Board, Part, PhysicalState } from './types'
import { mountIndex } from './mounts'
import { insertFrame } from './opticalParts'
import { standSpec } from './stands'

// The drawings have one illuminated lens per frame. Ties favour the more
// restrictive aspect so the lens and its corresponding light agree.
export function signalColor(board: Board, p: Part) {
  const reading = board.runtime?.instruments?.[p.id]
  if (!reading) return
  let color: 'red' | 'amber' | 'green' | undefined
  let brightest = 0
  for (const lens of ['red', 'amber', 'green'] as const) {
    const strength = reading[lens] ?? 0
    if (strength > brightest) {
      color = lens
      brightest = strength
    }
  }
  return color
}

export function actuated(runtime: PhysicalState | undefined, id: string) {
  return (runtime?.instruments?.[id]?.pose ?? 0) > 0.5
}

// A manual reset can arrive before the solver's next snapshot.
export function latched(p: Part, state?: Record<string, number>) {
  return !!state?.tripped && Boolean(state.reset) === !!p.reset
}

// Discrete states use the matching baked pose for rendering, contact and shade.
export function modelOf(board: Board, p: Part): string {
  if (p.mount?.port === 'insert') {
    const host = mountIndex(board).byId.get(p.mount.host)
    const spec = host && standSpec(host.model)
    if (spec)
      return p.model === 'tube_insert' ? 'tube_insert_' + spec.width + '_2' : 'panel_insert_' + spec.width
  }
  if (p.empty && standSpec(p.model)) {
    const child = mountIndex(board)
      .children.get(p.id)
      ?.find((q) => q.mount?.port === 'insert')
    if (child) return insertFrame(p, child.model) ?? p.model
  }
  if (p.model === 'cover' && p.mount && board.parts.some((q) => q.id === p.mount!.host && q.caseCells))
    return '$caseLid'
  if (p.caseCells) return '$emptyCase'
  if (p.model === 'battery_cell' && p.mount) return '$seatedCell'
  if (p.ejected) return '$openHolder'
  switch (p.model) {
    case 'limit':
      return (p.control ?? 0) > 0.5 || actuated(board.runtime, p.id) ? '$on_limit' : p.model
    case 'knife':
    case 'rocker':
    case 'selector':
      return (p.control ?? 0) > 0.5 ? '$on_' + p.model : p.model
    case 'relay':
    case 'solenoid':
    case 'bell':
      return actuated(board.runtime, p.id) ? '$on_' + p.model : p.model
    case 'fuse':
    case 'breaker':
      return latched(p, board.runtime?.instruments?.[p.id]) ? '$on_' + p.model : p.model
    case 'signal': {
      const color = signalColor(board, p)
      return color ? '$' + color + '_signal' : p.model
    }
    default:
      return p.model
  }
}

// All powers share one aperture and collider. The baked window curvature
// changes only the rendered mesh, on the board and in placement previews.
export function renderedModel(p: Part, model: string) {
  return p.model === 'tube_insert' && p.power !== undefined
    ? (model === 'tube_insert' ? 'tube_insert_12_2' : model).replace(/_2$/, '_' + p.power)
    : model
}

// Positive tilt aims up. The head starts level and stays aimed without power.
export const elevation = (p: Part) => (p.control ?? 25 / 65) * 65 - 25

// These bindings take degrees. Unrelated shafts keep their own turn units.
export function angleOf(board: Board, p: Part): number | undefined {
  switch (p.model) {
    case 'electromagnet':
      return elevation(p)
    case 'gate':
      return 90 * (board.runtime?.instruments?.[p.id]?.pose ?? 0)
    case 'anemometer':
      return board.runtime?.instruments?.[p.id]?.angle ?? 0
    case 'servo_compact':
    case 'servo_heavy':
    case 'servo_b':
    case 'servo_f': {
      const shaft = board.runtime?.rotors[p.id]
      return shaft ? (shaft.angle * 180) / Math.PI : 90 * (board.runtime?.instruments?.[p.id]?.pose ?? 0)
    }
    case 'compass':
      return board.runtime?.instruments?.[p.id]?.heading ?? 0
  }
}

import type { Board, Part, PhysicalState } from './types'
import { mountIndex } from './mounts'
import { insertFrame } from './opticalParts'
import { clutchOutput, sliderTravel } from './driveKit'
import { interfaces } from './interfaces'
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

// Fork steering is in radians. The tire's rolling angle is independent.
export function casterAngle(board: Board | undefined, p: Part) {
  return p.model === 'motion_29' ? (board?.runtime?.instruments?.[p.id]?.swivel ?? 0) : 0
}

// Resolve in each drawing's native units. An absent override delegates
// to the rotor (turns) or the part's usual manual animation.
export function angleOf(board: Board, p: Part, channel?: string): number | undefined {
  switch (p.model) {
    case 'motion_slide': {
      const travel = board.runtime?.rotors[p.id]?.angle
      if (travel !== undefined) return travel
      // Placement and clearance run before the first solver snapshot.
      const link = interfaces(board.parts).kit?.slides.find(({ slide }) => slide.id === p.id)
      return link ? link.sign * sliderTravel(board.runtime?.rotors[link.crank.id]?.angle ?? 0) : 0
    }
    case 'motion_29':
      if (channel === 'swivel') return casterAngle(board, p) / (2 * Math.PI)
      return
    case 'motion_3':
      // Linear drives store displacement directly in model pixels.
      return board.runtime?.rotors[p.id]?.angle ?? 0
    case 'motion_5':
      if (channel === 'clutchOut') return clutchOutput(board, p) / (2 * Math.PI)
      return
    case 'motion_shaft2':
      if (channel !== 'brake') return
      return board.runtime?.instruments?.[p.id]?.pose ?? 0
    case 'motion_27':
    case 'motion_39':
      return board.runtime?.instruments?.[p.id]?.pose ?? 0
    case 'motion_34':
      return Math.max(p.control ?? 0, board.runtime?.instruments?.[p.id]?.pose ?? 0)
    case 'motion_42':
      // An occupied turnout can stay locked despite a change of command.
      return board.runtime?.instruments?.[p.id]?.pose ?? p.control ?? 0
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

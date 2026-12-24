import { isColorLed } from './ledColors'
export type V3 = [number, number, number]
export interface BodyState {
  position: V3
  rotation: [number, number, number, number]
  velocity: V3
  angular: V3
}
export interface Wrench {
  force: V3
  torque: V3
}
export interface RotorState {
  angle: number
  speed: number
  torque: number
}
export interface PhysicalState {
  instruments?: Record<string, Record<string, number>>
  bodies: Record<string, BodyState>
  rotors: Record<string, RotorState>
  cords?: Record<string, number>
  tripped?: Record<string, true>
  reeds: Record<string, boolean>
}
export const drivePrograms = ['manual', 'inputs', 'line', 'avoid'] as const
export interface PhysicalPart {
  program?: (typeof drivePrograms)[number]
  out1?: number
  out2?: number
  caseCells?: boolean
  mount?: { host: string; port: string; u?: number; v?: number; w?: number; twist?: number }
  free?: boolean
  releaseRotation?: BodyState['rotation']
  grab?: { local: V3; target: V3; turn: number }
  pan?: number
  tilt?: number
  empty?: boolean
  reset?: boolean
  color?: string
  reflectivity?: number
  roughness?: number
  opacity?: number
  absorption?: number
  power?: number
  fibre?: { target: string; width: 1 | 2 | 3 | 4; links: number }
  loose?: boolean
  tripCurrent?: number
  mass?: number
  friction?: number
  restitution?: number
  impulse?: V3
  material?: 'plastic' | 'steel' | 'rubber' | 'wood' | 'glass'
  joint?: 'shaft' | 'gear' | 'hinge' | 'spring'
  driver?: string
  ratio?: number
  axis?: 'x' | 'y' | 'z'
  inertia?: number
  load?: number
  stiffness?: number
  motor?: boolean
  magnetic?: number
  coil?: number
  area?: number
  lift?: number
  filter?: 'red' | 'green' | 'blue'
  tint?: 'red' | 'green' | 'blue' | 'white'
  brightness?: number
  beamWidth?: number // Full emission angle in degrees.
  sourceSize?: number // Emitting half-width in board units.
  refractiveIndex?: number
}
export const airOptions = ['clear', 'normal', 'haze', 'fog'] as const
export interface PhysicalBoard {
  runtime?: PhysicalState
  air?: (typeof airOptions)[number] // Omitted on legacy boards, equivalent to normal.
  plateReflectivity?: number
  plateRoughness?: number
  plateOpacity?: number
  plateAbsorption?: number
  plateIndex?: number
  plateFilter?: string
  pressure?: number // kPa at board level
  wind?: V3
  waterLevel?: number
  flow?: V3
  showFields?: boolean
}

// Only emitters with a defined beam angle also accept a source half-width.
export function beamWidthRange(model: string): readonly [number, number] | undefined {
  if (isColorLed(model)) return [1, 180]
  switch (model) {
    case 'lamp':
    case 'lamp_3v':
    case 'lamp_6v':
      return [1, 360]
    case 'signal':
    case 'rgb':
      return [1, 180]
    case 'laser':
      return [0, 10]
    case 'spotlight':
      return [16, 64]
  }
}

export const limits = {
  pan: [-90, 90],
  tilt: [-60, 60],
  reflectivity: [0, 1],
  roughness: [0, 1],
  opacity: [0, 1],
  absorption: [0, 1],
  sourceSize: [0.1, 6],
  plateReflectivity: [0, 1],
  plateRoughness: [0, 1],
  plateOpacity: [0, 1],
  plateAbsorption: [0, 1],
  plateIndex: [1, 2.5],
  power: [-3, 3],
  tripCurrent: [0.000001, 1000],
  mass: [0.05, 50],
  friction: [0, 2],
  restitution: [0, 1],
  impulse: [-120, 120],
  ratio: [0.05, 20],
  inertia: [0.000001, 100],
  load: [0, 10],
  stiffness: [0, 100],
  magnetic: [-5, 5],
  coil: [0, 2000],
  area: [0, 10],
  lift: [-4, 4],
  brightness: [0, 2],
  refractiveIndex: [1, 2.5],
  pressure: [30, 120],
  wind: [-100, 100],
  flow: [-100, 100],
  waterLevel: [-20, 100],
} as const

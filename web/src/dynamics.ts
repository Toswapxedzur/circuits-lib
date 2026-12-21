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
  tripped?: Record<string, true>
  reeds: Record<string, boolean>
}
export interface PhysicalPart {
  pan?: number
  tilt?: number
  empty?: boolean
  reset?: boolean
  color?: string
  reflectivity?: number
  opacity?: number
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
  refractiveIndex?: number
}
export interface PhysicalBoard {
  runtime?: PhysicalState
  wind?: V3
  waterLevel?: number
  flow?: V3
  showFields?: boolean
}

export const limits = {
  pan: [-90, 90],
  tilt: [-60, 60],
  reflectivity: [0, 1],
  opacity: [0, 1],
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
  wind: [-100, 100],
  flow: [-100, 100],
  waterLevel: [-20, 100],
} as const

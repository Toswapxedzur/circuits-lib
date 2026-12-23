import type { BoardFinish } from './baseboard'
import type { PhysicalBoard, PhysicalPart, PhysicalState } from './dynamics'
export type * from './dynamics'
export type { StudJoint } from './studTypes'
export type Kind =
  | 'NONE'
  | 'CONDUCTOR'
  | 'RESISTOR'
  | 'DIODE'
  | 'CAPACITOR'
  | 'BATTERY'
  | 'SOLAR'
  | 'TRANSISTOR'
export interface Device {
  nodes?: string[]
  plane?: string
  emitter?: string
  id: string
  xz: number[]
  kind: Kind
  params: number[]
  optical?: {
    kind: 'photo' | 'photodiode' | 'solar_panel'
    base: number
    links: { id: string; weight: number }[]
  }
}
export interface Reading {
  current: number
  voltage: number
  charge?: number
  light?: number
}
export type Readings = Record<string, Reading>
export interface Part extends PhysicalPart {
  studs?: import('./studTypes').StudJoint[]
  // Extra yaw around local +Y, in radians. Quarter turns keep their exact integer basis.
  yaw?: number
  panelOffset?: [number, number]
  panel?: import('./panels').Panel
  boardId?: string
  under?: true
  id: string
  model: string
  x: number
  y: number
  z: number
  turn: number
  // World units, 12 per post, +Y up. turn = right handed positive quarter turns around Y.
  // control: 0..1 for adjustable parts and switch; params overrides the default physical params.
  control?: number
  // Transient pointer input. Existing authored generator setpoints have no marker.
  cranking?: true
  focalLength?: number
  splitRatio?: number
  params?: number[]
  group?: string
  lead?: import('./cables').Lead
  locked?: boolean
  rigid?: boolean
  ejected?: boolean
  oriented?: boolean
  pivot?: [number, number]
  angle?: number
  // Schematic only: flat x,z terminal coordinates in terminal order.
  pins?: number[]
}
export interface Board extends PhysicalBoard {
  noBase?: true
  title: string
  cols: number
  rows: number
  mode: '3d' | '2d'
  finish?: BoardFinish
  ambient?: number
  gravity?: number
  temperature?: number
  sun?: [number, number, number]
  parts: Part[]
}
export type Charges = Record<string, number>
export interface Frame {
  lighting?: import('./render/lightingFrame').LightingFrame
  runtime?: PhysicalState
  readings: Readings
  ms: number
  tick: number
}
export interface EditorProps {
  lighting?: Frame['lighting']
  previewReadings?: Readings
  runtime?: PhysicalState
  board: Board
  change: (next: Board, group?: string) => void
  selected: string | null
  select: (id: string | null) => void
  tool: string
  setTool: (id: string) => void
  readings: Readings
  running: boolean
  turn: number
  terminal: number
  notice: (message: string) => void
  resetView: number
}

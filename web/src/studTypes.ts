import type { Part } from './types'

// Address in a face's design grid. The world position follows the panel body.
// An omitted boardId refers to the original slab.
export type StudJoint = { pin: number; boardId?: string; under?: true; x: number; y: number; z: number }
// A new connection must be within half a stud spacing. Treat numerical
// noise at a shared boundary as contact, not interpenetration.
export const captureRadius = 6
export const placementEpsilon = 1e-6

export function isPivotBody(p: Part) {
  const a = p.studs
  return !!a?.length && (a.length === 1 || a.some((q) => q.boardId !== a[0].boardId))
}
export function heading(p: Part) {
  return (p.turn * Math.PI) / 2 + (p.yaw ?? 0)
}
export const wrapYaw = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle))

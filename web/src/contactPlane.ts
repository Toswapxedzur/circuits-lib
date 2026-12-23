import type { Device, Part } from './types'

// Stacked studs share a node within a face. Coincident design coordinates
// on another board or its reverse side have no electrical contact.
export function planeOf(p: Part) {
  return p.boardId ? p.boardId + (p.under ? ':bottom' : ':top') : ''
}
export function pinKey(xz: number[], i: number, plane = '') {
  return (plane ? plane + '|' : '') + Math.round(xz[i] / 2) * 2 + ',' + Math.round(xz[i + 1] / 2) * 2
}
export function deviceKey(d: Device, i: number, xz = d.xz) {
  return pinKey(xz, i, d.plane)
}

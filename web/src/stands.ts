import { MathUtils, Matrix4 } from 'three'
import type { Binding } from './render/models'
import type { Board, Part } from './types'
import { poseOf } from './worldModel'

// Model pixels above the board bottom, from the selected square stand study.
export const standWidths = [6, 8, 10, 12, 16, 20, 24] as const
const panelHeight = [11.5, 11.5, 11.5, 11.5, 13.5, 15.5, 17.5]
const tubeHeight = [17.5, 17.5, 17.5, 17.5, 21.5, 25.5, 28.5]
type Stand = { width: number; pivot: number; pan: boolean; tilt: boolean; tube: boolean }
const stands = new Map<string, Stand>()
for (const [i, width] of standWidths.entries()) {
  for (const family of ['panel_h', 'panel_v', 'panel_dual', 'tube']) {
    const tube = family === 'tube'
    stands.set(family + '_' + width, {
      width,
      pivot: tube ? tubeHeight[i] : panelHeight[i],
      pan: family !== 'panel_v',
      tilt: family !== 'panel_h',
      tube,
    })
  }
}

export const standSpec = (model: string) => stands.get(model)
export function standModel(model: string, width: number) {
  const next = model.replace(/_\d+$/, '_' + width)
  return stands.has(model) && stands.has(next) ? next : model
}

export function standAngles(p: Part, board?: Board) {
  const spec = standSpec(p.model)
  const live = board?.runtime?.instruments?.[p.id]
  return {
    pan: spec?.pan ? MathUtils.clamp(live?.pan ?? p.pan ?? 0, -90, 90) : 0,
    tilt: spec?.tilt ? MathUtils.clamp(live?.tilt ?? p.tilt ?? 0, -60, 60) : 0,
  }
}

export const standBinding = (channel: string) => channel === 'standFrame' || channel === 'standInsert'
const motion = new Matrix4()
export function bindStand(
  out: Matrix4,
  root: Matrix4,
  binding: Pick<Binding, 'channel'>,
  p: Part,
  board?: Board,
) {
  const { pan, tilt } = standAngles(p, board)
  out.copy(root).multiply(motion.makeRotationY(MathUtils.degToRad(pan)))
  // The insert pitches about the local axle carried by the uprights.
  if (binding.channel === 'standInsert' && tilt) {
    const y = standSpec(p.model)!.pivot
    out
      .multiply(motion.makeTranslation(0, y, 0))
      .multiply(motion.makeRotationX(MathUtils.degToRad(-tilt)))
      .multiply(motion.makeTranslation(0, -y, 0))
  }
  return out
}

// Optical frame for a mounted accessory. +Z points out of the front window.
export function standPose(board: Board, p: Part) {
  return bindStand(new Matrix4(), poseOf(board, p), { channel: 'standInsert' }, p, board).multiply(
    motion.makeTranslation(0, standSpec(p.model)!.pivot, 0),
  )
}

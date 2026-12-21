// Private regression input for solver parity and screenshot checks.
import type { Board, Part } from '../src/types'
export function sweep(): Board {
  const parts: Part[] = []
  function put(model: string, x: number, z: number, turn = 0, y = 0, id = model) {
    const p: Part = { id, model, x, y, z, turn }
    parts.push(p)
    return p
  }
  for (const [x, model] of [
    [48, 'laser'],
    [120, 'slowmotor'],
  ] as const) {
    put('battery', x, 6, 0, 0, model + '_source')
    put(model, x, 24)
    for (const dx of [-12, 12]) put('wire_3', x + dx, 12, 3, 5, model + dx)
  }
  const mirror = put('mirror', 48, 60)
  mirror.driver = 'slowmotor'
  mirror.joint = 'gear'
  mirror.ratio = 0.1
  Object.assign(put('photodiode', 144, 60), { filter: 'red', control: 0 })
  put('magnet', 48, 84)
  put('reed', 48, 108)
  return { mode: '3d', title: 'Rotating mirror', ambient: 0.32, cols: 15, rows: 11, parts }
}

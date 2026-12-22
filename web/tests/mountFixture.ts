import type { Board, Part } from '../src/types'
import { settleMounts } from '../src/mounts'
export function mountFixture(live = true): Board {
  const parts: Part[] = []
  function add(model: string, x: number, z: number, id = model, mount?: Part['mount']) {
    const part: Part = { id, model, x, y: 0, z, turn: 0, mount }
    parts.push(part)
    return part
  }
  add('led', 24, 24)
  add('photodiode', 108, 24)
  add('lamp', 24, 72)
  add('holder', 24, 72, 'holder', { port: 'optic', host: 'lamp', twist: 0 })
  add('tree', 24, 72, 'tree', { port: 'crown', host: 'holder', twist: 0 })
  add('laser', 72, 36)
  add('guide', 72, 36, 'guide', { port: 'optic', host: 'laser', twist: 0 })
  add('base_yellow', 120, 84).material = 'steel'
  add('magnet', 120, 84, 'magnet', { port: 'face', host: 'base_yellow', u: 3.4, v: 0, twist: 0 })
  if (live) {
    const p = add('probe', 60, 96)
    Object.assign(p, { free: true, loose: true, y: 4 })
    add('hooks', 60, 96, 'hooks', { port: 'rod', host: 'probe', u: 7.75, twist: 0.4 })
  } else {
    add('hooks', 72, 48, 'hooks', { port: 'rod', host: 'guide', u: 7.75, twist: 0.4 })
    add('adapters', 24, 24, 'cap', { port: 'optic', host: 'led' })
    add('adapters', 108, 24, 'receiver', { port: 'optic', host: 'photodiode' })
    parts[0].fibre = { target: 'photodiode', width: 3, links: 26 }
    add('radio', 24, 108)
    add('speaker', 120, 108)
  }
  return settleMounts({ mode: '3d', title: 'Mounts', cols: 13, rows: 11, parts })
}

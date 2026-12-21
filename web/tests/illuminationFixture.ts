import { opticsLab } from '../src/opticsLab'
import type { Board } from '../src/types'

// Test-only fixture. Four copies of the lab's switched supply.
export function illuminationFixture(air: Board['air'] = 'normal'): Board {
  const parts = ['spotlight', 'lamp', 'led_green', 'laser'].flatMap((model, index) => {
    const supply = opticsLab().parts.slice(0, 8)
    for (const p of supply) {
      p.id = 's' + index + '-' + p.id
      p.x += 72 * index
    }
    const p = supply[7]
    p.model = model
    p.brightness = model === 'laser' ? 1 : 1.6
    if (model === 'spotlight') {
      p.control = (25 - (Math.atan2(9, 36) * 180) / Math.PI) / 65
      p.beamWidth = 24
      p.tint = 'white'
    } else if (model === 'laser') p.control = (25 - (Math.atan2(5, 36) * 180) / Math.PI) / 65
    else delete p.control
    return supply
  })
  parts.push(
    { model: 'mirror', id: 'left', x: 24, y: 0, z: 60, turn: 0 },
    { model: 'splitter', id: 'right', x: 240, y: 0, z: 60, turn: 0, control: 0.75 },
    { model: 'photodiode', id: 'receiver', x: 216, y: 0, z: 60, turn: 0, control: 0 },
  )
  return { title: 'Light transport', mode: '3d', cols: 23, rows: 9, parts, ambient: 0.46, air }
}

import type { Board, Part } from '../src/types'
import { leadOf } from '../src/cables'
import { settleMounts } from '../src/mounts'

// Same 5 V source, driving either a nine-terminal controller or a
// turnout's elevated, shelf-mounted coil. The two plugs must stay on
// their real pins even after the stand is moved.
export function controlKitFixture(points = false): Board {
  const parts: Part[] = []
  const put = (id: string, model: string, x: number, z: number, y = 0): Part => {
    const part = { id, model, x, y, z, turn: 0 }
    parts.push(part)
    return part
  }
  if (points) {
    put('stand', 'motion_railway1', 72, 108)
    put('turnout', 'motion_42', 72, 108).mount = { host: 'stand', port: 'track' }
    put('control', 'motion_27', 84, 48).mount = { host: 'turnout', port: 'points' }
    for (const x of [72, 96]) for (let y = 0; y < 20; y += 5) put('post' + x + '_' + y, 'wire_1', x, 24, y)
    put('supply', 'jack', 84, 24, 20)
  } else {
    Object.assign(put('control', 'motion_73', 48, 42), { program: 'manual', out1: -0.65, out2: 0.8 })
    put('supply', 'jack', 48, 72)
  }
  const j = put('cable', 'jumper', points ? 84 : 48, points ? 36 : 60)
  j.lead = {
    ends: leadOf(j).ends.map((e, i) => ({
      ...e,
      target: i % 2 ? 'control' : 'supply',
      pin: i < 2 ? 0 : points || i === 2 ? 1 : 4,
    })),
  }
  return settleMounts({
    title: points ? 'Turnout control' : 'Program control',
    mode: '3d',
    rows: 19,
    cols: 24,
    parts,
  })
}

export function railLineFixture(): Board {
  return settleMounts({
    mode: '3d',
    title: 'Supported railway',
    cols: 32,
    rows: 20,
    parts: [
      { id: 'stand', model: 'motion_railway1', x: 48, y: 0, z: 96, turn: 0 },
      {
        id: 'track',
        model: 'motion_railway0',
        x: 48,
        y: 40,
        z: 96,
        turn: 0,
        mount: { host: 'stand', port: 'track' },
      },
      { id: 'sensor', model: 'motion_28', x: 96, y: 0, z: 84, turn: 0 },
      { id: 'deck', model: 'motion_48', x: 204, y: 0, z: 96, turn: 0 },
    ],
  })
}

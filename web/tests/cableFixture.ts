import type { Board, Part } from '../src/types'
import { leadOf } from '../src/cables'
export function cableFixture(): Board {
  const battery: Part = { id: 'pack', model: 'battery', group: 'assembly', x: 36, y: 0, z: 18, turn: 0 }
  const lamp: Part = { id: 'load', model: 'lamp', group: 'assembly', x: 36, y: 0, z: 48, turn: 0 }
  const jumper: Part = { id: 'leads', model: 'jumper', x: 36, y: 0, z: 36, turn: 0, group: 'assembly' }
  jumper.lead = {
    ends: leadOf(jumper).ends.map((e, i) => ({ ...e, target: i % 2 ? 'load' : 'pack', pin: i < 2 ? 0 : 1 })),
  }
  return { title: 'Jumper loop', mode: '3d', rows: 12, cols: 12, parts: [battery, lamp, jumper] }
}

export function studFixture() {
  const b = cableFixture()
  b.title = 'Stud loop'
  b.parts[2].lead = {
    ends: [-12, 12].flatMap((x) =>
      [-24, 12].map((z) => ({ at: [x, 2, z] as [number, number, number], stud: true as const })),
    ),
  }
  return b
}

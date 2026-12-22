import type { Board, Part } from '../src/types'

// Independent 5 V supplies. The servo signal wires bridge SIG to supply.
export function fieldFixture(): Board {
  const parts: Part[] = []
  function add(id: string, model: string, x: number, z: number, y = 0, turn = 0) {
    parts.push({ id, model, x, y, z, turn })
  }
  const models = ['color_sensor', 'anemometer', 'barometer', 'rangefinder', 'servo_compact', 'servo_heavy']
  for (const [i, model] of models.entries()) {
    const x = 24 + (i % 3) * 72,
      z = i < 3 ? 30 : 126
    const back = model === 'color_sensor'
    const pin = z + (back ? -6 : 6)
    const dz = model === 'rangefinder' ? -18 : back ? -12 : 12
    add(model, model, x, z)
    add(model + '_power', 'jack', x, pin + 2 * dz)
    for (const dx of [-12, 12])
      add(model + '_' + dx, model === 'rangefinder' ? 'wire_4' : 'wire_3', x + dx, pin + dz, 5, 3)
    if (model.startsWith('servo_')) add(model + '_command', 'wire_2', x - 6, pin, 10)
  }
  add('target', 'battery', 24, 198)
  return {
    title: 'Field instruments',
    mode: '3d',
    cols: 17,
    rows: 19,
    parts,
    wind: [0, 0, 60],
    pressure: 93,
    ambient: 0.6,
    sun: [0, 1, 0],
  }
}

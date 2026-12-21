import type { Board, Part } from '../src/types'

// Wired regression fixture for the browser, native server and WASM worker.
export function bench(): Board {
  const parts: Part[] = []
  function place(model: string, x: number, z: number, turn = 0, y = 0, id = model) {
    const p: Part = { model, x, z, turn, y, id }
    parts.push(p)
    return p
  }
  function power(model: string, x: number, z: number, supply = 'jack', twoRows = false) {
    const source = place(supply, x, z, 0, 0, model + '_source')
    place(model, x, z + 24 + (twoRows ? 6 : 0))
    for (const dx of [-12, 12]) place('wire_3', x + dx, z + 12, 3, 5, model + dx)
    return source
  }
  power('laser', 24, 0)
  parts.find((p) => p.model === 'laser')!.fibre = { target: 'tube_12', width: 3, links: 20 }
  Object.assign(place('tube_12', 60, 102), { pan: 8, tilt: -2, power: 2 })
  Object.assign(place('panel_dual_20', 66, 150), {
    pan: -32,
    tilt: 4,
    color: '#ff985e',
    opacity: 0.1,
    reflectivity: 0.55,
  })
  power('signal', 84, 0, 'coin', true)
  power('scope', 144, 0, 'wave', true).control = 0.46
  power('gate', 192, 0)
  power('electromagnet', 120, 72)
  place('compass', 120, 120)
  power('winch', 180, 72)
  place('servo_b', 180, 138)
  place('knife', 120, 156).control = 1
  place('relay', 24, 150)
  return { title: 'Fibre and instruments', cols: 19, rows: 15, mode: '3d', ambient: 1, parts }
}

// Rising and falling edges and an independent RL step on the same tick.
export function transitions(): Board {
  const b = bench()
  b.parts = b.parts.filter((p) => /^(signal|scope|gate)/.test(p.id))
  for (const p of b.parts) {
    if (p.id === 'signal_source') {
      p.model = 'wave'
      p.control = 1
    }
    if (p.model === 'gate') p.model = 'inductor'
  }
  b.title = 'Waveforms and winding current'
  return b
}

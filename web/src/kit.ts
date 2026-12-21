import type { Board } from './types'
import { catalog, terminals } from './board'

// Keep matching ratings and accessories together in the drawer.
export const families = {
  Power: 'battery battery_3v battery_cell generator solar_panel motor slowmotor fan',
  Light: 'lamp lamp_3v lamp_6v led led_green rgb laser spotlight mirror splitter lens',
  Instruments: 'voltmeter ammeter digit',
  Controls: 'switch press touch tilt vibration reed photo photodiode ir varres_bar varres_clock varres_tee',
  Wires: 'wire_1 wire_2 wire_3 wire_4 wire_5 wire_6 wire_7 tee_blue',
  Electronics:
    'diode transistor_npn transistor_pnp ic resistor resistor_1k resistor_5k1 resistor_10k resistor_100k capacitor_small capacitor_medium capacitor_big capacitor_small_10 capacitor_medium_100 capacitor_big_470 film20 film100',
  Sound: 'speaker mic piezo radio recording music alarm space amp',
  Accessories:
    'tree holder guide fiber adapters rotor probe jumper audio wire hooks magnet cover base_yellow',
}
export const physical = Object.values(families).join(' ').split(' ')
export const schematic = catalog.filter((c) => !c.web).map((c) => c.model)

// Explicit shelf order keeps large pieces at the back, and leaves space
// for the optical tree, the crank sweep and the longer snap wires.
const shelves = [
  'tree holder generator solar_panel speaker battery battery_3v battery_cell motor slowmotor',
  'adapters guide fan spotlight laser lamp lamp_3v lamp_6v led led_green',
  'rotor fiber rgb digit ammeter voltmeter varres_bar varres_clock varres_tee',
  'jumper audio wire hooks cover magnet probe base_yellow tee_blue',
  'tilt vibration reed touch photo photodiode ir switch press mic',
  'recording music alarm space amp radio ic piezo transistor_npn transistor_pnp',
  'diode resistor resistor_1k resistor_5k1 resistor_10k resistor_100k film20 film100 capacitor_small capacitor_small_10',
  'capacitor_medium capacitor_medium_100 capacitor_big capacitor_big_470 wire_1 wire_2 wire_3 wire_4',
  'wire_5 wire_6 wire_7 mirror splitter lens',
]

export function collection(): Board {
  const parts = shelves.flatMap((line, row) => {
    const ids = line.split(' ')
    return ids.map((model, i) => {
      const p = { id: model, model, x: 0, y: 0, z: 0, turn: 0 }
      const [x = 0, z = 0] = terminals(p)
      // Half-pitch parts sit between posts, including the two-row holders.
      p.x = Math.round(2 + (i * 36) / (ids.length - 1) + x / 12) * 12 - x
      p.z = Math.round(2 + row * 3 + Number(row > 0) + z / 12) * 12 - z
      return p
    })
  })
  return { title: 'Complete kit', mode: '3d', cols: 43, rows: 29, parts }
}

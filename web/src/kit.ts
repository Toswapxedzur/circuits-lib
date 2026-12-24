import { ledModels } from './ledColors'
import type { Board, Part } from './types'
import { catalog, terminals } from './board'
import { isFibreSource, isFibreTarget } from './fibre'
import { standWidths } from './stands'

const standRow = (model: string) => standWidths.map((width) => model + '_' + width).join(' ')

const motion = (keys: string) =>
  keys
    .split(' ')
    .map((key) => 'motion_' + key)
    .join(' ')

// Keep matching ratings and accessories together in the drawer.
export const families = {
  Power: 'battery battery_3v battery_cell coin jack generator solar_panel transformer fuse breaker',
  Light: 'laser spotlight ' + ledModels.join(' ') + ' rgb lamp lamp_3v lamp_6v signal',
  Optics:
    'collimator photodiode mirror splitter lens optic_base mirror_insert lens_insert splitter_insert glass_insert tube_insert ' +
    standRow('tube'),
  Panels: 'baseboard ' + standWidths.map((w) => `panel_h_${w} panel_v_${w} panel_dual_${w}`).join(' '),
  Motion:
    'motor slowmotor fan servo_compact servo_heavy servo_b servo_f solenoid electromagnet gate pump winch motion_16 motion_39',
  Structure: motion('frame1 frame0 frame2 frame3 frame4 15 12 13 14'),
  Transmission: motion('bearing axle hub shaft0 6 18 gear 3 2 pulley belt shaft1 5 shaft2 crank rod slide'),
  Vehicles: motion('road 29 kart1 rail 21 22'),
  Railway: motion('railway1 railway0 41 44 42 43 48 27 28 23'),
  Instruments: 'voltmeter ammeter digit scope wave counter compass',
  Controls:
    'switch press touch knife rocker limit selector relay varres_bar varres_clock varres_tee motion_31 motion_73',
  Sensors:
    'tilt vibration reed photo ir fork motion range wet color_sensor rangefinder anemometer barometer motion_32 motion_33 motion_34 motion_35 motion_36 motion_77 motion_78 motion_79',
  Wires: 'wire_1 wire_2 wire_3 wire_4 wire_5 wire_6 wire_7 tee_blue',
  Electronics:
    'diode bridge transistor_npn transistor_pnp ic inductor crystal resistor resistor_1k resistor_5k1 resistor_10k resistor_100k trim capacitor_small capacitor_medium capacitor_big capacitor_small_10 capacitor_medium_100 capacitor_big_470 film20 film100',
  Sound: 'speaker mic piezo bell radio recording music alarm space amp',
  Accessories:
    'tree holder guide rotor probe jumper audio wire hooks magnet cover base_yellow fiber adapters',
}
export const physical = Object.values(families).join(' ').split(' ')
// This filter also includes the original six sensors and servos.
const originalMotion = [
  'servo_compact',
  'servo_heavy',
  'color_sensor',
  'rangefinder',
  'anemometer',
  'barometer',
]
export const physicsKit = physical.filter((m) => m.startsWith('motion_') || originalMotion.includes(m))
export const schematic = catalog.filter((c) => !c.web).map((c) => c.model)
// These are endpoints. The inspector fits the cable and both adapters together.
export const fibreEnds = physical.filter((m) => isFibreSource(m) || isFibreTarget(m))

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
  'wire_5 mirror wire_6 splitter wire_7 lens optic_base',
  'relay electromagnet solenoid transformer fuse breaker signal gate',
  'bell knife limit rocker selector coin jack inductor',
  'trim bridge crystal fork motion range wet collimator',
  'servo_b servo_f pump winch scope wave counter compass',
  'color_sensor rangefinder anemometer barometer servo_compact servo_heavy',
  ledModels.filter((m) => m !== 'led' && m !== 'led_green').join(' '),
  standRow('panel_h'),
  standRow('panel_v'),
  standRow('panel_dual'),
  standRow('tube'),
]

export function collection(): Board {
  const parts: Part[] = shelves.flatMap((line, row) => {
    const ids = line.split(' ')
    // The largest lens tube overhangs its base by more than one pitch.
    const depth = 2 + row * 3 + Number(row > 0) + Number(row === shelves.length - 1)
    return ids.map((model, i) => {
      const p = { id: model, model, x: 0, y: 0, z: 0, turn: 0 }
      const [x = 0, z = 0] = terminals(p)
      // Half-pitch parts sit between posts, including the two-row holders.
      p.x = Math.round(2 + (i * 36) / (ids.length - 1) + x / 12) * 12 - x
      p.z = Math.round(depth + z / 12) * 12 - z
      return p
    })
  })
  for (const [model, host] of [
    ['mirror_insert', 'optic_base'],
    ['lens_insert', 'panel_dual_8'],
    ['splitter_insert', 'panel_dual_12'],
    ['glass_insert', 'panel_dual_16'],
    ['tube_insert', 'tube_12'],
  ]) {
    const p = parts.find((q) => q.id === host)!
    if (host !== 'optic_base') p.empty = true
    parts.push({ id: model, model, mount: { host, port: 'insert' }, turn: 0, x: p.x, y: p.y, z: p.z })
  }
  parts.push({
    id: 'baseboard',
    model: 'baseboard',
    x: -72,
    y: 0,
    z: 12,
    turn: 0,
    panel: { cols: 4, rows: 3, finish: 'clear', faces: 1, fixed: true },
  } as import('./types').Part)
  return { title: 'Complete kit', mode: '3d', cols: 43, rows: 62, parts }
}

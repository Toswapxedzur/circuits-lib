import type { Board, Part } from './types'

// Three independent power sources, each with a live experiment. Coordinates
// are in board posts and layers, so each bridge rests on real terminals.
export function showcase(): Board {
  const parts: Part[] = []
  function put(model: string, col: number, row: number, turn = 0, layer = 0, control?: number) {
    const id = model + '-' + parts.length
    const part: Part = { id, model, x: 12 * col, y: 5 * layer, z: 12 * row, turn }
    if (control !== undefined) part.control = control
    parts.push(part)
  }
  function forks(left: number, right: number, row: number) {
    put('tee_blue', left, row, 3)
    put('tee_blue', right, row, 1)
  }
  function links(left: number, right: number, row: number) {
    put('wire_2', left + 0.5, row)
    put('wire_2', right - 0.5, row)
  }

  // Solar motor. The voltmeter reads the drop across the motor while
  // the series dial trades motor speed for resistance.
  links(0, 4, 3)
  forks(0, 4, 6)
  links(0, 4, 8)
  put('solar_panel', 2, 1.5, 0, 1)
  put('switch', 0, 4, 3, 1, 1)
  put('varres_clock', 4, 4, 3, 1, 0.03)
  put('motor', 2, 6, 0, 1)
  put('wire_2', 0, 7.5, 3, 1)
  put('wire_2', 4, 7.5, 3, 1)
  put('voltmeter', 2, 8, 0, 1)

  // Battery distribution. The ammeter sees all three parallel loads:
  // paired running lights, a variable-speed fan and a switched lamp.
  forks(6, 14, 2)
  forks(6, 14, 5)
  links(8, 12, 1)
  put('resistor', 10, 2)
  put('wire_1', 9, 5)
  put('wire_1', 11, 5)
  put('switch', 7, 8, 0, 0, 1)
  put('lamp_6v', 10, 8)
  put('varres_clock', 13, 8, 0, 0, 0.09)
  put('switch', 7, 1, 0, 1, 1)
  put('battery', 10, 0.5, 2, 1)
  put('ammeter', 13, 1, 0, 1)
  put('led_green', 8, 2, 2, 1)
  put('led', 12, 2, 2, 1)
  for (const col of [6, 14]) {
    put('wire_2', col, 3.5, 3, 1)
    put('wire_3', col, 7, 3, 1)
  }
  put('switch', 8, 5, 0, 1, 1)
  put('varres_bar', 12, 5, 0, 1, 0.04)
  put('wire_2', 8.5, 8, 0, 1)
  put('wire_2', 11.5, 8, 0, 1)
  put('fan', 10, 5, 0, 2)

  // Hand generator. The spotlight and the laser circuit share a switch
  // and blocking diode. Both heads point out over the front of the board.
  links(16, 20, 2)
  forks(16, 20, 5)
  links(16, 20, 8)
  put('generator', 18, 1.5, 0, 1, 0.8)
  put('switch', 16, 3, 3, 1, 1)
  put('diode', 20, 3, 1, 1)
  put('spotlight', 18, 5, 0, 1, 0.84)
  put('rgb', 16, 7, 3, 1, 0.56)
  put('varres_bar', 20, 7, 3, 1, 0.1)
  put('laser', 18, 8, 0, 1, 0.46)
  return { title: 'Power lab', cols: 21, rows: 9, mode: '3d', parts }
}

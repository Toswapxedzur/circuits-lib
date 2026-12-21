import type { Board, Part } from './types'

export function opticsLab(): Board {
  const parts: Part[] = []
  function put(model: string, col: number, row: number, turn = 0, layer = 0, control?: number) {
    const part: Part = { id: model + '-' + parts.length, model, x: 12 * col, y: 5 * layer, z: 12 * row, turn }
    if (control !== undefined) part.control = control
    parts.push(part)
    return part
  }

  // Matching, independently switched sources at the back of the board.
  function source(col: number, model: string) {
    for (const row of [0, 2]) {
      put('wire_2', col - 1.5, row)
      put('wire_2', col + 1.5, row)
    }
    put('battery', col, 0.5, 0, 1)
    put('switch', col - 2, 1, 3, 1, 1)
    put('wire_3', col + 2, 1, 3, 1)
    return put(model, col, 2, 0, 1)
  }
  const laser = source(2, 'laser')
  const spot = source(8, 'spotlight')
  spot.control = (25 - 21) / 65

  // No electrical connection to either source. The ammeter measures the
  // green LED current as the photoresistor moves between dark and light.
  const sensor = put('photo', 2, 6, 0, 0, 0)
  put('battery', 2, 8.5)
  put('led_green', 1, 7, 1, 1)
  put('ammeter', 3, 7, 3, 1)

  // Aim from the laser pivot to the centre of the sensing surface.
  const angle = Math.atan2(sensor.y + 8 - (laser.y + 11.5), sensor.z - laser.z)
  laser.control = (25 + (angle * 180) / Math.PI) / 65

  // Park the movable screen beside the light pool. Drag it to (2, 4)
  // to interrupt the beam without disconnecting either circuit.
  put('speaker', 9, 8)
  return { title: 'Optics lab', cols: 11, rows: 10, mode: '3d', parts }
}

// Web kit overlays the desktop art while keeping every original editor ID.
import { readFileSync } from 'node:fs'
const read = (name) => JSON.parse(readFileSync(new URL('../art/' + name + '.json', import.meta.url)))
export const art = read('models')
export const pixels = read('sprites')
export const { labels } = read('selection')
export const roles = {
  WIRE: 'wire_1 wire_3 wire_4 wire_5 wire_6 wire_7',
  MOTOR: 'fan slowmotor',
  BATTERY: 'generator mic battery_3v',
  LED: 'laser rgb led_green',
  LAMP: 'spotlight lamp_3v lamp_6v',
  SWITCH: 'vibration touch reed tilt ir',
  CAPACITOR: 'film20 film100 capacitor_small_10 capacitor_medium_100 capacitor_big_470',
  RESISTOR: 'ammeter voltmeter varres_tee photo piezo resistor_1k resistor_5k1 resistor_10k resistor_100k',
  SOLAR: 'photodiode',
  NONE: 'digit radio recording music alarm space amp base_yellow probe jumper audio wire fiber tree holder guide adapters hooks magnet cover rotor mirror splitter lens',
}

Object.assign(art, read('optical-models'))
Object.assign(pixels, read('optical-sprites'))
Object.assign(labels, { mirror: 'Mirror', splitter: 'Beam splitter', lens: 'Focusing lens' })

function variant(id, base, label) {
  if (label) labels[id] = label
  art[id] = { ...structuredClone(art[base]), id }
}
variant('battery_3v', 'battery', 'Battery · 3 V')
for (const v of [3, 6]) {
  variant('lamp_' + v + 'v', 'lamp', 'Lamp · ' + v + ' V')
  variant('lit_lamp_' + v + 'v', 'lit_lamp')
}
for (const [size, uf] of [
  ['small', 10],
  ['medium', 100],
  ['big', 470],
]) {
  variant('capacitor_' + size + '_' + uf, 'capacitor_' + size, uf + ' µF')
}

// Reuse the approved pixel shading and transparency for the green lens and
// the rating variants. Only the die, lens and resistor bands change hue.
function recolor(id, index, color) {
  const faces = art[id].elements[index].faces
  for (const [face, src] of Object.entries(faces)) {
    const key = 'art_' + id + '_' + index + '_' + face
    pixels[key] = pixels[src].map((row) =>
      row.replace(/.{8}/g, (pixel) => color(pixel.slice(0, 6)) + pixel.slice(6)),
    )
    faces[face] = key
  }
}
for (const prefix of ['', 'lit_']) {
  const id = prefix + 'led_green'
  variant(id, prefix + 'led', prefix ? undefined : 'Green LED')
  for (const index of [16, 17]) recolor(id, index, (rgb) => rgb.slice(4) + rgb.slice(0, 2) + rgb.slice(2, 4))
}
const red = '77122A 8E1122 A4131E B81919 D72B1C EE4927 FF7544'.split(' ')
const brown = '331C18 412018 512916 59331A 784526 986235 B58048'.split(' ')
const green = '075137 09633B 0B7848 09894C 21AE65 31CC7A 5CE791'.split(' ')
const orange = '8D300F AD3C0B C8520C DB6811 EE8016 FF9B2D FFBD60'.split(' ')
const yellow = '886010 A67E10 C69212 DFAF16 F5C72C FFE04C FFF47A'.split(' ')
for (const [id, label, multiplier] of [
  ['resistor_1k', '1 kΩ', red],
  ['resistor_5k1', '5.1 kΩ', red],
  ['resistor_10k', '10 kΩ', orange],
  ['resistor_100k', '100 kΩ', yellow],
]) {
  variant(id, 'resistor', 'R · ' + label)
  if (id === 'resistor_5k1') recolor(id, 16, (c) => green[brown.indexOf(c)] ?? c)
  // Two significant digits, multiplier and the existing gold tolerance.
  // Draw the second digit on the next tan pixel, mirroring the back face.
  const tan = '805337 9E6C43 B98B59 D1AD73 E4C48A F5DBA0 FFEBC0'.split(' ')
  const black = '1D1D27 24242F 2B2A36 303038 3B3D49 4D5160 686F80'.split(' ')
  const second = id === 'resistor_5k1' ? brown : black
  const faces = art[id].elements[17].faces
  for (const face of ['up', 'down', 'south', 'north']) {
    const key = 'art_' + id + '_digit_' + face
    pixels[key] = pixels[faces[face]].map((row) => {
      const col = face === 'north' ? 0 : 8
      const color = second[tan.indexOf(row.slice(col, col + 6))]
      if (!color) throw Error('Unexpected band shading in ' + id)
      return row.slice(0, col) + color + row.slice(col + 6)
    })
    faces[face] = key
  }
  recolor(id, 18, (c) => multiplier[red.indexOf(c)] ?? c)
}

// Preserve the original ids for existing files. Expanded circuits are
// compiled from registered sockets by the shared simulation worker.
const expansion = []
for (const family of ['expansion', 'square', 'fibre', 'field']) {
  const names = read(family + '-labels')
  for (const id of Object.keys(names)) {
    if (labels[id]) throw Error('Duplicate part ' + id)
    expansion.push(id)
  }
  Object.assign(art, read(family + '-models'))
  Object.assign(pixels, read(family + '-sprites'))
  Object.assign(labels, names)
}
roles.EXPANSION = expansion.join(' ')

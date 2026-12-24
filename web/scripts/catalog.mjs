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
  LED: 'laser rgb',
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

// Reuse the approved pixel shading and transparency for the LED lenses and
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
// Turn the selected six-step opal and seven-step lit artwork into
// colour ramps once, retaining its mould lines, highlights and glass alpha.
const leds = JSON.parse(readFileSync(new URL('../src/geometry/led.json', import.meta.url)))
for (const [id, { finish }] of Object.entries(leds)) {
  if (id === 'led') continue
  roles.LED += ' ' + id
  variant(id, 'led', finish[0].toUpperCase() + finish.slice(1) + ' LED')
  variant('lit_' + id, 'lit_led')
}
for (const [model, { rgb }] of Object.entries(leds)) {
  for (const prefix of ['', 'lit_']) {
    const id = prefix + model
    for (const index of [16, 17]) {
      recolor(id, index, (pixel) => {
        // The unlit artwork is grey. The lit artwork ranges from deep red
        // through orange to white, so its green channel orders the highlights.
        const level = parseInt(pixel.slice(2, 4), 16) / 255
        const value = prefix ? Math.min(1, 0.78 + 1.8 * level) : 0.85 * level
        const gloss = prefix ? level ** 1.7 * 0.93 : level ** 6 * 0.35
        return rgb
          .map((v) => {
            const channel = Math.round(255 * ((1 - gloss) * value * v + gloss))
            return channel.toString(16).padStart(2, '0')
          })
          .join('')
      })
    }
  }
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

// Separate the existing cell artwork from its tray at bake time. A free
// cell has a different shell. The fitted variant uses the actual bay size.
const tray = art.battery.elements
const inserts = tray.slice(-10)
if (inserts.some(({ from, to }) => from[1] < 4 || from[0] < -8.5 || to[0] > 8.5 || from[2] === to[2]))
  throw Error('Check the two battery inserts before building the case')
art.$emptyCase = { ...art.battery, id: '$emptyCase', elements: tray.slice(0, -10) }
art.$seatedCell = {
  ...art.battery_cell,
  id: '$seatedCell',
  elements: inserts.slice(0, 5).map((e) => ({
    ...e,
    from: [e.from[0], e.from[1] - 7, e.from[2] - 3.5],
    to: [e.to[0], e.to[1] - 7, e.to[2] - 3.5],
  })),
}

// The emitter's plate is nine pixels across. Each cheek sits flush on a
// side wall, with a one-pixel shoulder resting on the top face. Keep the
// full seven-pixel light well open until the tree ferrule starts at y=13.
const clamp = art.holder
const walls = []
for (const side of [-1, 1]) {
  const offset = side < 0 ? 0 : 6
  function wall(i, x0, y0, z0, x1, y1, z1) {
    walls.push({
      ...clamp.elements[offset + i],
      from: [side < 0 ? -x1 : x0, y0, z0],
      to: [side < 0 ? -x0 : x1, y1, z1],
    })
  }
  wall(0, 4.5, 0, -2.5, 5.5, 4, 2.5)
  wall(1, 3.5, 4, -2.5, 5.5, 6, 2.5)
  wall(2, 3.5, 6, -3.5, 5.5, 13, 3.5)
  wall(2, 2.5, 13, -2.5, 5.5, 18, 2.5)
  walls.push({
    ...clamp.elements[offset + 3],
    from: [-3.5, 6, side < 0 ? -5.5 : 3.5],
    to: [3.5, 13, side < 0 ? -3.5 : 5.5],
  })
  walls.push({
    ...clamp.elements[offset + 3],
    from: [-3.5, 13, side < 0 ? -5.5 : 2.5],
    to: [3.5, 18, side < 0 ? -2.5 : 5.5],
  })
  wall(4, 3.5, 13, -3.5, 4.5, 18, -2.5)
  wall(5, 3.5, 13, 2.5, 4.5, 18, 3.5)
}
clamp.elements = walls
for (const b of [clamp.collision, clamp.visual]) {
  b.from = [-5.5, 0, -5.5]
  b.to = [5.5, 18, 5.5]
}

// A nine-wide wire centered on x=±12 reaches the edge at ±7.5. Keep
// the legacy battery untouched and leave room for both terminal runs on
// the new case, including the lid. Preserve the contact and base geometry.
function width(e, max, original) {
  const shift = ([x, y, z]) => [(x * max) / original, y, z]
  return { ...e, from: shift(e.from), to: shift(e.to) }
}
art.$emptyCase.elements = art.$emptyCase.elements.map((e) =>
  e.from[1] >= 4 && Math.abs(e.from[0]) <= 8.5 ? width(e, 7.25, 8.5) : e,
)
art.$seatedCell.elements = art.$seatedCell.elements.map((e) => width(e, 7.25, 8.5))
art.$caseLid = {
  ...art.cover,
  id: '$caseLid',
  elements: art.cover.elements.map((e) => width(e, 7.45, e.from[1] === 6 ? 10.5 : 9.5)),
}

// Detachable optics reuse the approved sockets and windows. The kit shows
// the 12 px glass and tube, with the installed width set by the stand.
// Keep the fully opaque mirror art in its own draw batch so editing the
// reflective coating cannot make the metal rim and foot transparent.
for (const e of art.$mirror.elements) if (e.aperture) e.translucent = true
variant('optic_base', 'mirror', 'Empty optical base')
art.optic_base.movables = []
art.optic_base.collision = art.optic_base.visual = { from: [-4.5, 1, -4.5], to: [4.5, 3, 4.5] }
roles.NONE += ' optic_base'
for (const [id, base, label] of [
  ['mirror_insert', '$mirror', 'Mirror insert'],
  ['lens_insert', '$lens', 'Lens insert'],
  ['splitter_insert', '$splitter', 'Beam splitter insert'],
  ['glass_insert', 'panel_insert_12', 'Glass panel insert'],
  ['tube_insert', 'tube_insert_12_2', 'Lens tube insert'],
]) {
  variant(id, base, label)
  const pane = art[id]
  pane.connectors = []
  pane.collision = pane.visual = {
    from: [0, 1, 2].map((i) => Math.min(...pane.elements.map((e) => e.from[i]))),
    to: [0, 1, 2].map((i) => Math.max(...pane.elements.map((e) => e.to[i]))),
  }
  roles.NONE += ' ' + id
}

const kit = JSON.parse(readFileSync(new URL('../src/motionKit.json', import.meta.url)))
Object.assign(art, read('motion-models'))
Object.assign(pixels, read('motion-sprites'))
for (const [id, { name, contacts }] of Object.entries(kit)) {
  if (labels[id]) throw Error('Duplicate model ' + id)
  labels[id] = name[0].toUpperCase() + name.slice(1)
  roles[contacts.length ? 'EXPANSION' : 'NONE'] += ' ' + id
}

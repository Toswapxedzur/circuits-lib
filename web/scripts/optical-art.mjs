// Offline web kit models. Each pixel is a board unit. The plane metadata
// comes from the same glass outlines as the atlas and the picking meshes.
import { writeFileSync } from 'node:fs'

const paint = {
  steel: '42566F 60768E 8096AE A5B7C9 C6D7E8',
  graphite: '192839 26384D 394F6D 4D6989 6E86A5',
  brass: '915313 C57911 E7A621 FFCD40 FFEA7A',
  teal: '0A5662 097780 138E98 1CB1B6 56DADE',
  silver: '739CBC 8EB3CD B5D5E7 DAF4FE F6FDFF',
  quartz: '4C96C3 64BCDC 93D7EE BDEFFF E5FBFF',
  aqua: '2688AE 35AECE 59CCE5 8DEBF6 E6FBFF',
}
const faces = ['east', 'west', 'up', 'down', 'south', 'north']

const art = {}
const pixels = {}
function opticalArt() {
  function block(from, to, material) {
    const [w, h, d] = to.map((v, i) => v - from[i])
    const palette = paint[material].split(' ')
    const translucent = material === 'quartz' || material === 'aqua'
    const surface = {}
    for (const [index, name] of faces.entries()) {
      const [x, y] = index < 2 ? [h, d] : index < 4 ? [w, d] : [w, h]
      const id = ['optic', material, name, x, y].join('_')
      surface[name] = id
      if (pixels[id]) continue
      pixels[id] = Array.from({ length: y }, (_, j) => {
        let line = ''
        for (let i = 0; i < x; i++) {
          const light = (i + j + 1) / (x + y)
          let shade = Math.floor(light * 2 + [1, 0, 2, 0, 1, 1][index] + ((i + j) % 2) * 0.5)
          let alpha = translucent ? '88' : 'FF'
          if (index >= 4 && (translucent || material === 'silver')) {
            const glint = i - j
            if (glint === -3 || glint === -2 || glint === 4) {
              shade = 4
              alpha = translucent ? 'C8' : 'FF'
            }
          }
          line += palette[shade] + alpha
        }
        return line
      })
    }
    return { from, to, faces: surface, translucent }
  }
  for (const [id, rim] of [
    ['mirror', 'graphite'],
    ['splitter', 'brass'],
    ['lens', 'teal'],
  ]) {
    const optic = '$' + id
    const lens = id === 'lens'
    const bounds = lens ? 7 : 8
    const collision = { from: [-bounds, 1, -bounds], to: [bounds, lens ? 16 : 18, bounds] }
    art[id] = {
      id,
      connectors: [],
      collision,
      visual: collision,
      elements: [
        block([-4.5, 1, -4.5], [4.5, 2, 4.5], 'graphite'),
        block([-3.5, 2, -3.5], [3.5, 3, 3.5], 'steel'),
      ],
      movables: [
        {
          part: optic,
          at: [0, 0, 0],
          bindingType: 'rotate',
          channel: 'yaw',
          axis: [0, 1, 0],
          pivot: [0, 0, 0],
          degPerUnit: 1,
        },
      ],
      quads: [],
    }
    const elements = []
    const frame = (x, y, u, v) => elements.push(block([x, y, -1.5], [u, v, 1.5], rim))
    // Trace at the optical mid-plane. The surrounding bracket is opaque.
    const pane = (x, y, u, v, depth, material) =>
      elements.push({ ...block([x, y, -depth], [u, v, depth], material), aperture: true })
    if (lens) {
      // A stepped, biconvex clear aperture centred two units below a level
      // laser. The offset bends a horizontal beam down toward a photoresistor.
      frame(-3.5, 3, 3.5, 4)
      frame(-3.5, 15, 3.5, 16)
      for (const s of [-1, 1]) {
        const side = (x, y, u, v) => (s > 0 ? frame(x, y, u, v) : frame(-u, y, -x, v))
        side(3.5, 4, 5.5, 6)
        side(3.5, 13, 5.5, 15)
        side(5.5, 6, 6.5, 13)
      }
      pane(-5.5, 6, -3.5, 13, 0.5, 'aqua')
      pane(3.5, 6, 5.5, 13, 0.5, 'aqua')
      pane(-3.5, 4, -1.5, 15, 1.5, 'aqua')
      pane(1.5, 4, 3.5, 15, 1.5, 'aqua')
      pane(-1.5, 4, 1.5, 15, 2.5, 'aqua')
    } else {
      frame(-2.5, 3, 2.5, 5)
      frame(-7.5, 5, 7.5, 6)
      frame(-7.5, 17, 7.5, 18)
      frame(-7.5, 6, -6.5, 17)
      frame(6.5, 6, 7.5, 17)
      pane(-6.5, 6, 6.5, 17, 0.5, id === 'mirror' ? 'silver' : 'quartz')
    }
    art[optic] = { id: optic, elements, movables: [], quads: [] }
  }
}

opticalArt()
function save(name, entries) {
  const rows = Object.entries(entries).map(
    ([key, value]) => JSON.stringify(key) + ': ' + JSON.stringify(value),
  )
  writeFileSync(
    new URL('../art/optical-' + name + '.json', import.meta.url),
    '{\n  ' + rows.join(',\n  ') + '\n}\n',
  )
}
save('sprites', pixels)
save('models', art)

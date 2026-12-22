// Offline equivalent of PartAtlas + PartMesh. The authoritative inputs are the
// desktop game's committed model and sprite resources, including their UV order.
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { art, pixels } from './catalog.mjs'
import { motion } from './motion.mjs'
import { PNG } from 'pngjs'

const resources = fileURLToPath(new URL('../../display/src/main/resources/', import.meta.url))
const out = fileURLToPath(new URL('../public/generated/', import.meta.url))
const source = resources + 'models/parts/'
const models = new Map()
for (const path of readdirSync(source).sort()) {
  if (!path.endsWith('.json')) continue
  const model = JSON.parse(readFileSync(source + path, 'utf8'))
  if (model.id + '.json' !== path) throw Error('Wrong model id in ' + path)
  models.set(model.id, model)
}

for (const [id, model] of Object.entries(art)) models.set(id, model)
motion(models)

// The supplied digit face shows all seven segments. Preserve the original
// edges and use the three dim segment shades from its numbered frames.
const unlit = structuredClone(models.get('digit'))
const face = unlit.elements.find((e) => e.faces.up === 'art_689').faces
const dim = { '16CBF0FF': '303543FF', '59F4FFFF': '383E4DFF', B8FFFFFF: '424958FF' }
pixels.$digit_off = pixels[face.up].map((row) => row.replace(/.{8}/g, (color) => dim[color] ?? color))
face.up = '$digit_off'
models.set('$digit_off', unlit)

// Parts.buildBattery ends with two calls to oneBattery. Only the +Z bay is
// emptied on ejection. Validate the five boxes making up that cell before
// baking the alternate holder, preserving the original model and tray walls.
const holder = models.get('battery')
const inBay = ({ from, to }) => from[1] >= 4 && from[2] >= 0.5 && to[2] <= 6.5 && to[2] > from[2]
const seated = holder.elements.filter(inBay)
if (seated.length !== 5 || seated.some((e) => e.from[0] < -7.5 || e.to[0] > 8.5)) {
  throw Error('Battery tray changed. Check the seated-cell geometry in Parts.oneBattery.')
}
models.set('$openHolder', { ...holder, elements: holder.elements.filter((e) => !inBay(e)) })

const faces = ['east', 'west', 'up', 'down', 'south', 'north']
// The two SnapBaseBoard.seedBoxes() are registered in Java instead of model JSON.
// Same order as ModelJson.FACE_KEY. Names are PartMesh.Box.faceSprite(0..5).
function boardModel(id, from, to, sprites) {
  const spriteMap = Object.fromEntries(faces.map((face, i) => [face, sprites[i]]))
  models.set(id, { elements: [{ from, to, faces: spriteMap }], movables: [], quads: [] })
}
boardModel(
  '$cell',
  [-6, -2, -6],
  [6, 0, 6],
  [
    'sp517bccf20d1a7a30_2x12',
    'sp248b7dea5b17531_2x12',
    'sp3b95a1ae8cd344b2_12x12',
    'sp74c8ec0e414674b3_12x12',
    'sp2e0c5e99a2274934_12x2',
    'sp6fc1b13ff31da835_12x2',
  ],
)
boardModel(
  '$stud',
  [-1.5, 0, -1.5],
  [1.5, 1, 1.5],
  [
    'sp7d49fece540ea0aa_1x3',
    'sp346e1e971d58992b_1x3',
    'sp6db5278b4f29f9ac_3x3',
    'sp26eff5b7e297082d_3x3',
    'sp6031b7685e018eae_3x1',
    'sp1b8ff11f9563602f_3x1',
  ],
)

const sprites = new Map()
function sprite(name) {
  if (!sprites.has(name)) {
    const rows = pixels[name]
    if (rows) {
      const width = rows[0].length / 8
      if (!Number.isInteger(width) || rows.some((r) => r.length !== width * 8))
        throw Error('Broken artwork: ' + name)
      sprites.set(name, { width, height: rows.length, data: Buffer.from(rows.join(''), 'hex') })
    } else sprites.set(name, PNG.sync.read(readFileSync(resources + 'textures/parts/' + name + '.png')))
  }
  return sprites.get(name)
}

// Keep the approved grids and silhouette, but bake optical plastic in the
// transparent pass. The connector collar remains solid. Clone shared paint
// first so a strand never changes a texture on a different component.
function translucentOptics(id, alpha, select = () => true) {
  const model = structuredClone(models.get(id))
  function glaze(sprite) {
    const key = '$clear_' + alpha + '_' + sprite
    pixels[key] ??= pixels[sprite].map((row) =>
      row.replace(/(.{6})(..)/g, (_, rgb, a) =>
        rgb + Math.round((parseInt(a, 16) * alpha) / 255).toString(16).padStart(2, '0'),
      ),
    )
    return key
  }
  for (const e of model.elements) {
    if (!select(e)) continue
    e.translucent = true
    for (const face in e.faces) e.faces[face] = glaze(e.faces[face])
  }
  for (const q of model.quads) {
    q.translucent = true
    q.sprite = glaze(q.sprite)
  }
  models.set(id, model)
}
translucentOptics('guide', 100)
translucentOptics('tree', 145, (e) => e.from[1] >= 8)
translucentOptics('fiber', 112)

const resolved = new Map()
function resolve(id, stack = []) {
  if (resolved.has(id)) return resolved.get(id)
  const model = models.get(id)
  if (!model || stack.includes(id)) throw Error('Missing or cyclic model: ' + [...stack, id].join(' → '))
  const parent = model.parent && resolve(model.parent, [...stack, id])
  const elements = [...(parent?.elements ?? []), ...model.elements]
  const quads = [...(parent?.quads ?? []), ...model.quads]
  for (const element of elements) {
    for (const [face, name] of Object.entries(element.faces)) {
      if (!faces.includes(face)) throw Error('Unknown face in ' + id)
      const tex = sprite(name)
      // A single scaled cell gives an identical continuous surface because
      // SnapBaseBoard has no grain. Fail if the source ever changes to a pattern.
      if (id === '$cell' && tex.data.some((v, i) => v !== tex.data[i % 4])) {
        throw Error('Board cells now have a pattern. Tile these faces individually.')
      }
    }
  }
  for (const q of quads) sprite(q.sprite)
  for (const m of model.movables) resolve(m.part, [...stack, id])
  resolved.set(id, { elements, quads, movables: model.movables })
  return resolved.get(id)
}
for (const id of models.keys()) resolve(id)

// Tall shelves first. A one-pixel gutter duplicates each edge and corner so
// sampling the exact edge of a nearest-filtered face cannot pick up its neighbour.
const width = 1024
let x = 1,
  y = 1,
  shelf = 0
for (const tex of [...sprites.values()].sort((a, b) => b.height - a.height)) {
  if (tex.width + 2 > width) throw Error('Sprite larger than atlas')
  if (x + tex.width >= width) {
    x = 1
    y += shelf
    shelf = 0
  }
  tex.x = x
  tex.y = y
  x += tex.width + 2
  shelf = Math.max(shelf, tex.height + 2)
}
const height = 2 ** Math.ceil(Math.log2(y + shelf - 1))
// One stacked texture. A skylight octant change only needs a uniform update.
const octants = ['', '_nw', '_se', '_sw']
const atlas = new PNG({ width, height: height * octants.length })
for (const [name, tex] of sprites)
  for (const [row, suffix] of octants.entries()) {
    // The selected hand-painted grids stay fixed under dynamic scene lighting.
    const image =
      suffix && !pixels[name]
        ? PNG.sync.read(readFileSync(resources + 'textures/parts/' + name + suffix + '.png'))
        : tex
    if (image.width !== tex.width || image.height !== tex.height) throw Error('Octant size mismatch: ' + name)
    for (let j = -1; j <= tex.height; j++)
      for (let i = -1; i <= tex.width; i++) {
        const v = Math.min(Math.max(0, j), tex.height - 1)
        const u = Math.min(Math.max(0, i), tex.width - 1)
        const offset = 4 * (v * tex.width + u)
        image.data.copy(atlas.data, 4 * ((row * height + tex.y + j) * width + tex.x + i), offset, offset + 4)
      }
  }

// CCW from outside, [p00,p10,p11,p01] with bits 0..2 selecting high X/Y/Z.
const corners = [
  [1, 3, 7, 5],
  [4, 6, 2, 0],
  [6, 7, 3, 2],
  [0, 1, 5, 4],
  [4, 5, 7, 6],
  [1, 0, 2, 3],
]
const eps = 1e-4
function covered(box, boxes, axis, high) {
  const plane = high ? box.to[axis] : box.from[axis]
  return boxes.some((other) => {
    if (other === box || Math.abs((high ? other.from : other.to)[axis] - plane) > eps) return false
    return [0, 1, 2].every(
      (k) => k === axis || (other.from[k] <= box.from[k] + eps && other.to[k] >= box.to[k] - eps),
    )
  })
}

const chunks = []
let byteOffset = 0
function bake(boxes, quads) {
  const vertices = [],
    indices = []
  function emit(points, name, both = false) {
    const tex = sprites.get(name)
    const a = points[1].map((v, i) => v - points[0][i])
    const b = points[3].map((v, i) => v - points[0][i])
    const n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
    const len = Math.hypot(...n)
    if (!len) throw Error('Degenerate face ' + name)
    const base = vertices.length / 8
    for (const [i, point] of points.entries()) {
      const u = tex.x + (i === 1 || i === 2 ? tex.width : 0)
      const v = tex.y + (i >= 2 ? tex.height : 0)
      vertices.push(...point, n[0] / len, n[1] / len, n[2] / len, u / width, v / height)
    }
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3)
    if (both) indices.push(base, base + 2, base + 1, base, base + 3, base + 2)
  }
  for (const box of boxes) {
    for (let i = 0; i < 6; i++) {
      const name = box.faces[faces[i]]
      if (!name || covered(box, boxes, i >> 1, !(i % 2))) continue
      emit(
        corners[i].map((mask) => box.from.map((v, k) => (mask & (1 << k) ? box.to[k] : v))),
        name,
      )
    }
  }
  for (const q of quads) emit(q.corners, q.sprite, true)
  if (!indices.length) return undefined
  const count = vertices.length / 8
  const descriptor = { byteOffset, count, indices: indices.length }
  const data = new Float32Array(vertices)
  const index = count > 65535 ? new Uint32Array(indices) : new Uint16Array(indices)
  chunks.push(Buffer.from(data.buffer), Buffer.from(index.buffer))
  byteOffset += data.byteLength + index.byteLength
  return descriptor
}

const manifest = {}
for (const [id, { elements, quads, movables }] of resolved) {
  manifest[id] = {
    solid: bake(
      elements.filter((e) => !e.translucent),
      quads.filter((q) => !q.translucent),
    ),
    glass: bake(
      elements.filter((e) => e.translucent),
      quads.filter((q) => q.translucent),
    ),
    movables,
  }
}
mkdirSync(out, { recursive: true })
function save(file, bytes) {
  // Avoid an unnecessary dev-server refresh when a second build or test run
  // bakes the same assets while a circuit is open.
  try {
    if (readFileSync(out + file).equals(bytes)) return
  } catch (err) {
    if (err.code !== 'ENOENT') throw err
  }
  writeFileSync(out + file, bytes)
}
save('atlas.png', PNG.sync.write(atlas))
save('parts.bin', Buffer.concat(chunks))
save('parts.json', Buffer.from(JSON.stringify(manifest)))
console.log(
  'Baked ' +
    models.size +
    ' models from ' +
    sprites.size +
    ' sprites × 4 sky directions into a ' +
    width +
    '×' +
    atlas.height +
    ' atlas.',
)

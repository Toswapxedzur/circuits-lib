// Preserve desktop registration and append web-only parts from the selected series.
// No approximation from vertex positions, and no model parsing during play.
import { readFileSync, writeFileSync } from 'node:fs'

import { art, labels, roles } from './catalog.mjs'

const display = new URL('../../display/src/main/', import.meta.url)
const bridge = readFileSync(new URL('java/com/minecart/display/snap/SnapModelBridge.java', display), 'utf8')
const registry = [...bridge.matchAll(/new Comp\("([^"]*)",\s*"([^"]+)",\s*Electrical\.(\w+)\)/g)]
if (!registry.length || registry.length !== bridge.match(/new Comp\(/g)?.length) {
  throw Error('SnapModelBridge catalog format changed. Update the metadata generator.')
}

function box({ from, to }) {
  return [...from, ...to]
}

const desktop = new Set(registry.map(([, id]) => id))
for (const [role, ids] of Object.entries(roles))
  for (const id of ids.split(' ')) registry.push(['', id, labels[id], role])
const rows = []
const included = new Set()
for (const [, model, label, electrical] of registry) {
  if (!model) continue // Cursor
  if (!label || !art[model] || included.has(model)) throw Error('Check registration for ' + model)
  included.add(model)
  const file = new URL('resources/models/parts/' + model + '.json', display)
  const { connectors, collision, visual } = art[model]
  if (desktop.has(model)) {
    const original = JSON.parse(readFileSync(file, 'utf8'))
    for (const key of ['connectors', 'collision', 'visual']) {
      if (JSON.stringify(original[key]) !== JSON.stringify(art[model][key]))
        throw Error('Desktop geometry changed: ' + model + '/' + key)
    }
  }
  connectors.sort((a, b) => a.terminal - b.terminal)
  const pins = connectors.flatMap(({ at: [x, y, z], terminal }, index) => {
    if (y !== 0 || terminal !== index) throw Error('Unexpected terminal position or index in ' + model)
    return [x, z]
  })
  // Parts.buildWire mounts by its ends but conducts at every top stud.
  const length = /^wire_([3-7])$/.exec(model)
  const studs = length
    ? Array.from({ length: Number(length[1]) }, (_, i) => [pins[0] + i * 12, 0]).flat()
    : art[model].studs
  rows.push(
    JSON.stringify({
      model,
      label,
      electrical,
      web: !desktop.has(model) || undefined,
      pins,
      studs,
      collision: box(collision),
      visual: box(visual ?? collision),
    }),
  )
}
for (const model of Object.keys(labels)) if (!included.has(model)) throw Error('Missing ' + model)
writeFileSync(
  new URL('../src/geometry/metadata.json', import.meta.url),
  '[\n  ' + rows.join(',\n  ') + '\n]\n',
)

// Bake the same boxes and controlled pivots used by the visual meshes. Ray
// queries also work before any WebGL context or texture has been loaded.
const { motion } = await import('./motion.mjs')
const models = new Map(Object.entries(art))
motion(models)
const shapes = {}
const used = new Set([
  ...included,
  '$emptyCase',
  '$seatedCell',
  '$caseLid',
  '$motion_hub_carrier',
  '$motion_crank_bearing',
])
for (const id of models.keys()) if (/^\$fibre_(spot|laser|lamp|eye|led|tube)/.test(id)) used.add(id)
for (const id of models.keys()) if (/^\$(cord_|on_|red_|amber_|green_)/.test(id)) used.add(id)
for (const id of used) for (const m of models.get(id).movables ?? []) used.add(m.part)
for (const id of used) {
  const model = models.get(id)
  const boxes = model.elements.filter((e) => !e.aperture && !e.visualOnly).map(box)
  const panes = model.elements
    .filter((e) => e.aperture)
    .map(({ from, to }) => [
      from[0],
      from[1],
      id === 'collimator' ? from[2] : 0,
      to[0],
      to[1],
      id === 'collimator' ? to[2] : 0,
    ])
  const movable = model.movables ?? []
  const quads = model.quads?.map((q) => {
    const points = q.corners.map((point) => point.map(Math.fround))
    // Triangle UVs repeat the middle corner. Hulls need the first three vertices to span a face.
    if (points[1].every((v, i) => v === points[2][i])) points[2] = points[3]
    return points
  })
  shapes[id] = {
    boxes,
    panes: panes.length ? panes : undefined,
    movable,
    quads: quads?.length ? quads : undefined,
  }
}
const battery = shapes.battery
shapes.$openHolder = {
  ...battery,
  boxes: battery.boxes.filter((b) => !(b[1] >= 4 && b[2] >= 0.5 && b[5] <= 6.5 && b[5] > b[2])),
}
writeFileSync(
  new URL('../src/geometry/optical.json', import.meta.url),
  '{\n' +
    Object.entries(shapes)
      .map(([id, shape]) => '  ' + JSON.stringify(id) + ':' + JSON.stringify(shape))
      .join(',\n') +
    '\n}\n',
)

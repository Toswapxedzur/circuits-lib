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
    : undefined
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

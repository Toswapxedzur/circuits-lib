// Register the same parts (in deck order) and stud coordinates as the desktop.
// No approximation from vertex positions, and no model parsing during play.
import { readFileSync, writeFileSync } from 'node:fs'

const display = new URL('../../display/src/main/', import.meta.url)
const bridge = readFileSync(new URL('java/com/minecart/display/snap/SnapModelBridge.java', display), 'utf8')
const registry = [...bridge.matchAll(/new Comp\("([^"]*)",\s*"([^"]+)",\s*Electrical\.(\w+)\)/g)]
if (!registry.length || registry.length !== bridge.match(/new Comp\(/g)?.length) {
  throw Error('SnapModelBridge catalog format changed. Update the metadata generator.')
}

function box({ from, to }) {
  return [...from, ...to]
}

const rows = []
for (const [, model, label, electrical] of registry) {
  if (!model) continue // Cursor
  const file = new URL('resources/models/parts/' + model + '.json', display)
  const { connectors, collision, visual } = JSON.parse(readFileSync(file, 'utf8'))
  connectors.sort((a, b) => a.terminal - b.terminal)
  const pins = connectors.flatMap(({ at: [x, y, z], terminal }, index) => {
    if (y !== 0 || terminal !== index) throw Error('Unexpected terminal position or index in ' + model)
    return [x, z]
  })
  rows.push(
    JSON.stringify({
      model,
      label,
      electrical,
      pins,
      collision: box(collision),
      visual: box(visual ?? collision),
    }),
  )
}
writeFileSync(
  new URL('../src/geometry/metadata.json', import.meta.url),
  '[\n  ' + rows.join(',\n  ') + '\n]\n',
)

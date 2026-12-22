// Split the approved artwork at its bearings before baking. No positions, UVs
// or face pixels change. The runtime only animates these registered subparts.
export function motion(models) {
  // Preserve the authored connectors and their UVs. Each flexible span uses
  // its own insulation sprite on a unit link, transformed by the rope solver.
  const layouts = { wire: [0, 5, 10], jumper: [0, 5, 10, 15, 20], audio: [0, 7, 8, 13, 18] }
  for (const [name, starts] of Object.entries(layouts)) {
    const model = models.get(name)
    for (let i = 1; i < starts.length; i++) {
      const id = '$cord_' + name + (i - 1)
      models.set(id, {
        id,
        elements: model.elements.slice(starts[i - 1], starts[i]),
        movables: [],
        quads: [],
      })
    }
    const sprites = { wire: [0], jumper: [0, 30], audio: [0, 12, 24] }
    sprites[name].forEach((index, i) => {
      const id = '$cord_link_' + name + i
      const faces = Object.fromEntries(
        ['east', 'west', 'up', 'down', 'south', 'north'].map((face) => [face, model.quads[index].sprite]),
      )
      models.set(id, {
        id,
        elements: [{ from: [-0.5, -0.5, -0.5], to: [0.5, 0.5, 0.5], faces }],
        quads: [],
        movables: [],
      })
    })
  }
  function bearing(name, first, count, height = 0) {
    const model = models.get(name)
    if (model.elements.length !== first + count || model.movables?.length)
      throw Error('Check the moving assembly on ' + name)
    const part = '$' + name
    const elements = model.elements.splice(first)
    models.set(part, { id: part, elements, quads: [], movables: [] })
    model.movables = [
      {
        part,
        at: [0, 0, 0],
        bindingType: 'rotate',
        channel: height ? 'tilt' : 'spin',
        axis: height ? [-1, 0, 0] : [0, 1, 0],
        pivot: [0, height, 0],
        degPerUnit: height ? 1 : 360,
      },
    ]
  }
  bearing('slowmotor', 22, 2)
  bearing('fan', 19, 8)
  bearing('laser', 22, 6, 11.5)
  bearing('spotlight', 22, 7, 15.5)

  // One reusable billboard for the light halos and laser preview. Its shader
  // uses the local corners directly and does not sample the placeholder UV.
  const corners = [
    [-1, -1, 0],
    [1, -1, 0],
    [1, 1, 0],
    [-1, 1, 0],
  ]
  const sprite = models.get('laser').elements[0].faces.up
  models.set('$light', { id: '$light', elements: [], quads: [{ corners, sprite }], movables: [] })
}

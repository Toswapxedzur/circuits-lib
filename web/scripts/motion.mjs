// Split the approved artwork at its bearings before baking. No positions, UVs
// or face pixels change. The runtime only animates these registered subparts.
export function motion(models) {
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

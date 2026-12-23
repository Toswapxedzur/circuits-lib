import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'
import * as T from 'three'
import { fitShadow } from '../src/render'
import { Instances } from '../src/render/instances'
import { activeSources } from '../src/render/lights'
import { animate, bind, decodeModels } from '../src/render/models'
import type { Board, Part, Readings } from '../src/types'

const web = fileURLToPath(new URL('../', import.meta.url))
execFileSync(process.execPath, [web + 'scripts/assets.mjs'])
const models = decodeModels(
  JSON.parse(readFileSync(web + 'public/generated/parts.json', 'utf8')),
  new Uint8Array(readFileSync(web + 'public/generated/parts.bin')).buffer,
)
const part = (model: string, x = 0): Part => ({ id: model, model, x, y: 0, z: 0, turn: 0 })
const board = (...parts: Part[]): Board => ({ cols: 64, rows: 10, title: '', mode: '3d', parts })

test('the resistor retains desktop winding and selected C artwork in all four skylights', () => {
  const read: (bytes: Buffer) => { data: Buffer; width: number; height: number } = createRequire(
    import.meta.url,
  )('pngjs').PNG.sync.read
  const atlas = read(readFileSync(web + 'public/generated/atlas.png'))
  const source = JSON.parse(readFileSync(web + 'art/models.json', 'utf8')).resistor
  const rows: string[] = JSON.parse(readFileSync(web + 'art/sprites.json', 'utf8'))[
    source.elements[1].faces.up
  ]
  const g = models.get('resistor')!.solid!
  const position = g.getAttribute('position'),
    uv = g.getAttribute('uv')
  const corner = (i: number) => new T.Vector3().fromBufferAttribute(position, i)
  let first = 0
  while (
    first < position.count &&
    (!corner(first).equals(new T.Vector3(-16.5, 4, 4.5)) || g.getAttribute('normal').getY(first) !== 1)
  )
    first += 4
  assert.ok(first < position.count)
  assert.deepEqual(corner(first + 1).toArray(), [16.5, 4, 4.5])
  assert.deepEqual(corner(first + 3).toArray(), [-16.5, 4, -4.5])
  for (let row = 0; row < 4; row++) {
    const face = { width: 33, height: 9, data: Buffer.from(rows.join(''), 'hex') }
    const x = uv.getX(first) * atlas.width
    const y = ((uv.getY(first) + row) * atlas.height) / 4
    assert.equal((uv.getX(first + 1) - uv.getX(first)) * atlas.width, face.width)
    assert.equal(((uv.getY(first + 3) - uv.getY(first)) * atlas.height) / 4, face.height)
    for (let i = 0; i < face.height; i++) {
      const start = 4 * ((y + i) * atlas.width + x)
      assert.deepEqual(
        atlas.data.subarray(start, start + face.width * 4),
        face.data.subarray(i * face.width * 4, (i + 1) * face.width * 4),
      )
    }
  }
})

test('each committed part keeps its visual bounds, channels and indexed faces', () => {
  const folder = web + '../display/src/main/resources/models/parts/'
  for (const file of readdirSync(folder).filter((f) => f.endsWith('.json'))) {
    const source = JSON.parse(readFileSync(folder + file, 'utf8'))
    const model = models.get(source.id === 'fan' ? 'motor_rotor' : source.id)!
    const bindings = model.movables.map((b) => ({
      ...b,
      part: b.part === 'motor_rotor' ? 'fan' : b.part.replace(/^(selection_)?[A-D]_/, ''),
    }))
    assert.deepEqual(bindings, source.movables)
    const box = new T.Box3()
    for (const g of [model.solid, model.glass]) {
      if (!g) continue
      box.union(g.boundingBox!)
      const uv = g.getAttribute('uv'),
        normal = g.getAttribute('normal'),
        index = g.getIndex()!
      for (let i = 0; i < uv.count; i++) {
        assert.ok(uv.getX(i) > 0 && uv.getX(i) < 1 && uv.getY(i) > 0 && uv.getY(i) < 1, file)
        assert.ok(Math.abs(new T.Vector3().fromBufferAttribute(normal, i).length() - 1) < 1e-6, file)
      }
      for (let i = 0; i < index.count; i++) assert.ok(index.getX(i) < uv.count, file)
    }
    assert.deepEqual(box.min.toArray(), source.visual.from, file)
    assert.deepEqual(box.max.toArray(), source.visual.to, file)
  }
  assert.ok(models.get('led')!.glass && models.get('motor_rotor')!.glass)
  assert.equal(models.get('resistor')!.glass, undefined)
})

test('movable bindings preserve the desktop controls, charge easing and current-driven rate', () => {
  const slider = models.get('varres_bar')!.movables[0]
  const root = new T.Matrix4().makeRotationY(Math.PI / 2).setPosition(12, 5, 24)
  const v = animate(0, { ...part('varres_bar'), control: 1 }, undefined, 0.016)
  const point = new T.Vector3().setFromMatrixPosition(bind(new T.Matrix4(), root, slider, v))
  assert.deepEqual(point.toArray(), [12.5, 11, 19.5])
  const spin = animate(0.9, part('motor'), { current: -0.05, voltage: 5 }, 0.1)
  assert.ok(Math.abs(spin - 0.35) < 1e-8)
  assert.equal(animate(spin, part('motor'), undefined, 0.1), spin)
  const cap = part('capacitor_big')
  const charge = { charge: -1, current: 0, voltage: 1 }
  assert.equal(animate(0, cap, charge, 0.01), 0.08)
  assert.equal(animate(0, cap, charge, 0.1), 0.4)
  assert.equal(animate(0.4, cap, undefined, 0.1), 0)
})

test('a ray hits the moving knob separately from the base, buffers survive edits and shadow invalidation stops at rest', () => {
  const scene = new Instances(
    models,
    new T.MeshBasicMaterial(),
    new T.MeshBasicMaterial(),
    new T.MeshBasicMaterial(),
  )
  const sw = part('switch', 12)
  const circuit = board(sw, { ...sw, id: 'another', x: 60 })
  assert.ok(scene.update(circuit, {}, null, 0.016))
  const pick = (x: number) => scene.pick(new T.Raycaster(new T.Vector3(x, 100, 0.5), new T.Vector3(0, -1, 0)))
  assert.equal(pick(10.5)?.channel, 'slide')
  assert.equal(pick(0)?.id, 'switch')
  assert.equal(pick(0)?.channel, undefined)
  assert.equal(pick(58.5)?.id, 'another')
  assert.equal(pick(36), null)
  assert.equal(scene.update(circuit, {}, 'switch', 0.016), false)
  const batch = scene.scene.children.find((m) => m instanceof T.InstancedMesh && m.count === 2)
  assert.ok(batch)
  assert.ok(scene.update(board({ ...sw, control: 1 }), {}, null, 0.016))
  assert.ok(scene.scene.children.includes(batch))
  assert.equal(pick(14.5)?.channel, 'slide')
  assert.equal(pick(10.5)?.channel, undefined)
  assert.equal(pick(58.5), null)
  const motor = board(part('motor'))
  scene.update(motor, {}, null, 0.1)
  assert.equal(scene.update(motor, { motor: { current: 0.01, voltage: 1 } }, null, 0.1, false), false)
  assert.equal(scene.update(motor, { motor: { current: 0.01, voltage: 1 } }, null, 0.1), true)
  assert.equal(scene.update(motor, {}, null, 0.1), false)
  scene.dispose()
})

test('open holder keeps the second bay, while a tilted cell renders, casts shadows and picks back to the holder', () => {
  const scene = new Instances(
    models,
    new T.MeshBasicMaterial(),
    new T.MeshBasicMaterial(),
    new T.MeshBasicMaterial(),
  )
  const source = { ...part('battery', 24), ejected: true }
  const circuit = board(source, part('battery_cell', 120))
  const pose = new T.Matrix4().makeRotationZ(0.41).setPosition(54, 12, 0)
  const loose = new Map([[source.id, pose]])
  scene.update(circuit, {}, null, 0.016, false, loose)
  const pick = (x: number, z: number) =>
    scene.pick(new T.Raycaster(new T.Vector3(x, 100, z), new T.Vector3(0, -1, 0)))
  assert.equal(pick(24, -3.5)?.point.y, 10)
  assert.equal(pick(24, 3.5)?.point.y, 4)
  assert.equal(pick(54, 0)?.channel, 'ejected')
  assert.equal(pick(54, 0)?.id, source.id)
  assert.equal(pick(120, 0)?.id, 'battery_cell')
  const batch = scene.scene.children.find(
    (m) => m instanceof T.InstancedMesh && m.geometry === models.get('battery_cell')!.solid,
  )
  assert.ok(batch?.layers.isEnabled(1))
  assert.equal(scene.update(circuit, {}, null, 0.016, false, loose), false)
  pose.setPosition(88, 8, 0)
  assert.equal(scene.update(circuit, {}, null, 0.016, false, loose), true)
  assert.equal(pick(54, 0), null)
  assert.equal(pick(88, 0)?.channel, 'ejected')
  pose.setPosition(50000, 8, 0)
  scene.update(circuit, {}, null, 0.016, false, loose)
  assert.ok(scene.bounds.max.x > 50000)
  assert.ok(scene.shadowBounds.max.x < 1000)
  assert.equal(pick(50000, 0)?.channel, 'ejected')
  scene.update(board({ ...source, ejected: false }), {}, null, 0.016)
  assert.equal(pick(88, 0), null)
  assert.equal(pick(24, 3.5)?.point.y, 10)
  scene.dispose()
})

test('the shadow camera covers all corners for each sky direction, including overhead', () => {
  const box = new T.Box3(new T.Vector3(-18, -2, -18), new T.Vector3(133, 50, 91))
  for (const [x, z] of [
    [1, 1],
    [-1, 1],
    [1, -1],
    [-1, -1],
    [0, 0],
  ]) {
    const matrix = fitShadow(new T.OrthographicCamera(), box, new T.Vector3(x, 1, z).normalize())
    const ndc = box.clone().applyMatrix4(matrix)
    for (const v of [...ndc.min.toArray(), ...ndc.max.toArray()]) assert.ok(Math.abs(v) <= 1.000001)
  }
})

test('10,000 repeated wires and their posts need one instance buffer each', () => {
  const scene = new Instances(
    models,
    new T.MeshBasicMaterial(),
    new T.MeshBasicMaterial(),
    new T.MeshBasicMaterial(),
  )
  const circuit = {
    ...board(),
    cols: 200,
    rows: 100,
    parts: Array.from({ length: 10000 }, (_, i) => ({
      ...part('wire_2', (i % 100) * 24 + 6),
      z: Math.floor(i / 100) * 12,
      id: String(i),
    })),
  }
  scene.update(circuit, {}, null, 0.016)
  const batches = scene.scene.children.filter((m) => m instanceof T.InstancedMesh)
  assert.deepEqual(
    batches.map((m) => m.count).sort((a, b) => a - b),
    [10000, 20000],
  )
  const versions = batches.map((m) => m.instanceMatrix.version)
  assert.equal(scene.update(circuit, {}, '9999', 0.016), false)
  assert.deepEqual(
    batches.map((m) => m.instanceMatrix.version),
    versions,
  )
  scene.dispose()
})

test('reverse LEDs stay dark and a crowded scene keeps every emitter', () => {
  const single = board(part('led'), part('wire_2'), part('resistor'))
  const readings: Readings = {
    led: { current: -0.01, voltage: -2 },
    wire_2: { current: 1, voltage: 0 },
    resistor: { current: 0.01, voltage: 1 },
  }
  assert.equal(activeSources(single, readings).length, 0)
  const [lit] = activeSources(single, { ...readings, led: { current: 0.01, voltage: 2 } })
  assert.equal(lit.range, 68)
  assert.equal(lit.gain, 0.5)
  const lamps = Array.from({ length: 40 }, (_, i) => ({ ...part('lamp', i * 18), id: String(i) }))
  const power = Object.fromEntries(lamps.map((p) => [p.id, { current: 0.01, voltage: 1 }]))
  assert.equal(activeSources(board(...lamps), power).length, 40)
  assert.equal(activeSources(board(...lamps.slice(0, 20)), power).length, 20)
})

test('the lever and its two gears stay in phase, and both new motor assemblies stop when paused', () => {
  const generator = { ...part('generator'), control: 1 }
  const crank = models.get('generator')!.movables
  assert.deepEqual(
    crank.map((b) => b.degPerUnit),
    [360, -540, 360],
  )
  const phase = animate(0.9, generator, undefined, 0.1)
  assert.equal(phase, 1.1)
  assert.ok(Math.abs(animate(1.9, generator, undefined, 0.1) - 0.1) < 1e-8)
  for (const binding of crank) {
    const a = bind(new T.Matrix4(), new T.Matrix4(), binding, phase)
    const b = bind(new T.Matrix4(), new T.Matrix4(), binding, phase + 2)
    assert.ok(a.elements.every((n, i) => Math.abs(n - b.elements[i]) < 1e-8))
  }
  const scene = new Instances(
    models,
    new T.MeshBasicMaterial(),
    new T.MeshBasicMaterial(),
    new T.MeshBasicMaterial(),
  )
  for (const p of [part('fan'), part('slowmotor'), generator]) {
    const b = board(p)
    const readings = { [p.id]: { current: -0.05, voltage: 5 } }
    scene.update(b, readings, null, 0, false)
    assert.equal(scene.update(b, readings, null, 0.01, false), false)
    assert.equal(scene.update(b, readings, null, 0.01, true), true)
  }
  scene.dispose()
})

test('actual current selects lit skins, meter artwork and the scale hit area without editing the board', () => {
  const scene = new Instances(
    models,
    new T.MeshBasicMaterial(),
    new T.MeshBasicMaterial(),
    new T.MeshBasicMaterial(),
  )
  const circuit = board(
    { ...part('ammeter'), turn: 1 },
    part('voltmeter', 36),
    part('led_green', 72),
    part('lamp_6v', 108),
    { ...part('digit', 144), control: 1 / 3 },
  )
  const visible = (name: string) =>
    scene.scene.children.some((m) => m instanceof T.InstancedMesh && m.geometry === models.get(name)!.solid)
  scene.update(circuit, {}, null, 0)
  for (const id of ['strip0_A', 'strip0_V', 'led_green', 'lamp_6v', '$digit_off']) assert.ok(visible(id))
  const on = { current: -0.05, voltage: 9 }
  const readings = { ammeter: on, voltmeter: on, led_green: { ...on, current: 0.05 }, lamp_6v: on, digit: on }
  assert.ok(scene.update(circuit, readings, null, 0))
  for (const id of ['strip4_A', 'strip8_V', 'lit_led_green', 'lit_lamp_6v', 'digit_3']) assert.ok(visible(id))
  assert.equal(scene.update(circuit, { ...readings }, null, 0), false)
  const pick = (x: number, z: number) =>
    scene.pick(new T.Raycaster(new T.Vector3(x, 100, z), new T.Vector3(0, -1, 0)))
  assert.equal(pick(0, -3)?.channel, 'scale')
  assert.equal(pick(-1, -6)?.channel, 'scale')
  assert.equal(pick(0, 5)?.channel, undefined)
  assert.equal(pick(0, 12)?.channel, undefined)
  assert.equal(pick(39, 1)?.channel, 'scale')
  assert.ok(scene.update(circuit, {}, null, 0))
  assert.equal(visible('lit_lamp_6v'), false)
  scene.dispose()
})

test('swiveling heads and their light sources share the same aperture at every stop', async () => {
  const { Optics } = await import('../src/render/optics')
  const scene = new T.Scene()
  const optics = new Optics(scene, models.get('$light')!.solid!)

  for (const [name, h, z] of [
    ['laser', 11.5, 3.5],
    ['spotlight', 15.5, 6.5],
  ] as const) {
    for (const control of [0, 25 / 65, 1]) {
      const p = { ...part(name, 12), control, turn: 1, y: 5 }
      const readings = { [p.id]: { current: 0.01, voltage: 4 } }
      const [lit] = activeSources(board(p), readings)
      const root = new T.Matrix4().makeRotationY(Math.PI / 2).setPosition(12, 5, 0)
      const binding = models.get(name)!.movables[0]
      const pose = bind(new T.Matrix4(), root, binding, animate(0, p, readings[p.id], 0.1))
      const aperture = new T.Vector3(0, h, z).applyMatrix4(pose)
      const source = new T.Vector3().setFromMatrixPosition(lit.pose)
      assert.ok(aperture.distanceTo(source) < 1e-5)
      optics.update(board(p), readings)
      const active = scene.children.filter((mesh) => mesh.visible)
      assert.equal(active.length, name === 'laser' ? 1 : 0)
      for (const mesh of active) {
        assert.ok(mesh instanceof T.InstancedMesh)
        const m = new T.Matrix4()
        mesh.getMatrixAt(0, m)
        assert.ok(aperture.distanceTo(new T.Vector3().setFromMatrixPosition(m)) < 1e-5)
      }
    }
  }
  optics.update(board(), {})
  assert.ok(scene.children.every((m) => !m.visible))
  optics.dispose()
})

test('the yaw handle and electrical aperture use the same packed optical head', async () => {
  const { paths } = await import('../src/lightPaths')
  const stage = new Instances(
    models,
    new T.MeshBasicMaterial(),
    new T.MeshBasicMaterial(),
    new T.MeshBasicMaterial(),
  )
  for (const model of ['mirror', 'splitter', 'lens']) {
    const optic = { ...part(model, 48), z: 48 }
    const source = { ...part('laser', 48), z: 12 }
    const circuit = board(source, optic)
    stage.update(circuit, {}, null, 0)
    const { center, normal } = paths(circuit).beam(source)!.aperture!
    const hit = stage.pick(
      new T.Raycaster(center.clone().addScaledVector(normal, 20), normal.clone().negate()),
    )
    assert.equal(hit?.id, model)
    assert.equal(hit?.channel, 'yaw')
    assert.ok(Math.abs(hit!.point.distanceTo(center) - (model === 'lens' ? 2.5 : 0.5)) < 1e-5)
    assert.ok(models.get('$' + model)!.glass)
    assert.ok(models.get('$' + model)!.solid)
  }
  stage.dispose()
})

test('baseboard resizes leave exactly half a socket pitch around every outer post', () => {
  const plate = new T.MeshBasicMaterial()
  const scene = new Instances(models, plate, plate, plate)
  for (const [cols, rows] of [
    [1, 1],
    [13, 10],
    [24, 14],
    [1, 8],
  ]) {
    scene.update({ ...board(), cols, rows }, {}, null, 0)
    const slab = scene.scene.children.find(
      (c) => c instanceof T.Mesh && c.geometry === models.get('$cell')!.solid,
    )!
    const studs = scene.scene.children.find(
      (c) => c instanceof T.InstancedMesh && c.geometry === models.get('$stud')!.solid,
    ) as T.InstancedMesh
    const box = new T.Box3().setFromObject(slab)
    assert.deepEqual(box.min.toArray(), [-6, -2, -6])
    assert.deepEqual(box.max.toArray(), [12 * cols - 6, 0, 12 * rows - 6])
    assert.equal(studs.count, cols * rows)
    const matrix = new T.Matrix4()
    studs.getMatrixAt(studs.count - 1, matrix)
    assert.deepEqual(new T.Vector3().setFromMatrixPosition(matrix).toArray(), [
      12 * (cols - 1),
      0,
      12 * (rows - 1),
    ])
  }
  scene.dispose()
  plate.dispose()
})

test('display overrides follow the drawn surface and clear without a new solver tick', () => {
  const scene = new Instances(
    models,
    new T.MeshBasicMaterial(),
    new T.MeshBasicMaterial(),
    new T.MeshBasicMaterial(),
  )
  const loose = { ...part('battery_cell', 12), free: true, loose: true }
  const circuit = board(loose)
  const pick = (x: number) => scene.pick(new T.Raycaster(new T.Vector3(x, 100, 0), new T.Vector3(0, -1, 0)))
  const drawn = new T.Matrix4().makeRotationY(0.5).setPosition(55, 14, 0)
  const poses = new Map([[loose.id, drawn]])
  scene.update(circuit, {}, null, 0.016, true, undefined, undefined, { poses })
  const hit = pick(56)!
  assert.ok(hit.local)
  assert.ok(hit.local.clone().applyMatrix4(drawn).distanceTo(hit.point) < 1e-6)
  poses.clear()
  scene.update(circuit, {}, null, 0.016, true, undefined, undefined, { poses })
  assert.equal(pick(56), null)
  assert.equal(pick(12)?.id, loose.id)
  scene.dispose()
})

test('a dragged slider tracks the pointer while a click animates the contact', () => {
  const scene = new Instances(
    models,
    new T.MeshBasicMaterial(),
    new T.MeshBasicMaterial(),
    new T.MeshBasicMaterial(),
  )
  const sw = part('switch', 12)
  const pick = (x: number) =>
    scene.pick(new T.Raycaster(new T.Vector3(x, 100, 0.5), new T.Vector3(0, -1, 0)))?.channel
  const on = board({ ...sw, control: 1 })
  scene.update(board(sw), {}, null, 0.016, true, undefined, undefined, { smooth: true })
  scene.update(on, {}, null, 0.001, true, undefined, undefined, { smooth: true })
  assert.equal(pick(10.5), 'slide')
  scene.update(on, {}, null, 0.001, true, undefined, undefined, { smooth: true, direct: sw.id })
  assert.equal(pick(14.5), 'slide')
  scene.dispose()
})

test('only the generator lever starts a hand stroke', () => {
  const scene = new Instances(
    models,
    new T.MeshBasicMaterial(),
    new T.MeshBasicMaterial(),
    new T.MeshBasicMaterial(),
  )
  scene.update(board(part('generator')), {}, null, 0.016)
  const pick = (x: number) =>
    scene.pick(new T.Raycaster(new T.Vector3(x, 100, -4.5), new T.Vector3(0, -1, 0)))
  assert.equal(pick(4)?.channel, 'crank')
  assert.equal(pick(-5)?.id, 'generator')
  assert.notEqual(pick(-5)?.channel, 'crank')
  scene.dispose()
})

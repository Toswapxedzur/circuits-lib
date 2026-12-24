import { interfaces } from '../src/interfaces'
import { stepRotors } from '../src/mechanics'
import { Ray, Vector3 } from 'three'
import test from 'node:test'
import assert from 'node:assert/strict'
import { validate, world, imported, exported } from '../src/worlds'
import { poseOf, reconcile } from '../src/worldModel'
import type { Board, Part } from '../src/types'
import {
  adapterModel,
  invalidMount,
  mountChoice,
  needsMount,
  settleMounts,
  validateMounts,
} from '../src/mounts'
import { motionSites, secondarySupports } from '../src/motionMount'

function part(key: string, id = key, x = 48, z = 48): Part {
  return { id, model: 'motion_' + key, x, y: 0, z, turn: 0 }
}
function build(...parts: Part[]): Board {
  return settleMounts({ mode: '3d', title: 'Motion', cols: 15, rows: 14, parts })
}
function mounted(key: string, host: string, port: string, id = key): Part {
  return { ...part(key, id), mount: { host, port } }
}
function post(x = 48, z = 48, id = 'a') {
  return [part('frame1', id + 'foot', x, z), mounted('frame0', id + 'foot', 'post0', id)]
}
function aim(board: Board, p: Part, host: string, port: string) {
  const site = motionSites(board, board.parts.find((q) => q.id === host)!, p.model).find(
    (s) => s.port === port,
  )!
  const at = new Vector3().setFromMatrixPosition(site.frame)
  const dir = new Vector3(0.1, -1, 0.2).normalize()
  return mountChoice(board, p, new Ray(at.addScaledVector(dir, -100), dir))
}
test('A retained road wheel stays on its post when the shaft is removed', () => {
  let b = build(part('frame1'))
  for (const [key, host, port] of [
    ['frame0', 'frame1', 'post0'],
    ['hub', 'frame0', 'cap0'],
    ['road', 'hub', 'wheel'],
    ['axle', 'hub', 'drive'],
  ]) {
    const p = part(key)
    assert.ok(needsMount(p.model))
    const hit = aim(b, p, host, port)
    assert.ok(hit.valid && hit.candidate, key + ' ' + hit.label)
    b = build(...b.parts, hit.candidate)
    validate(b)
  }
  assert.equal(adapterModel(b, b.parts[2]), '$motion_hub_carrier')
  const wheel = b.parts[3]
  assert.deepEqual([wheel.x, wheel.y, wheel.z], [48, 26, 59])
  const noDrive = settleMounts({ ...b, parts: b.parts.slice(0, 4) }, b)
  assert.deepEqual(poseOf(noDrive, wheel), poseOf(b, wheel))
  const saved = imported(JSON.parse(exported(world(noDrive))))
  assert.equal(saved.board.parts[3].mount?.host, 'hub')
  assert.throws(() => validateMounts(build(part('hub'))), /support/)
})
test('A belt needs two separate pulleys and releases when a post is removed', () => {
  const pulley = mounted('pulley', 'a', 'cap0', 'left')
  const one = build(...post(), pulley)
  assert.equal(aim(one, part('belt'), 'left', 'belt').valid, false)
  const both = build(...one.parts, ...post(108, 48, 'b'), mounted('pulley', 'b', 'cap0', 'right'))
  const reverse = aim(both, part('belt'), 'right', 'belt')
  assert.ok(reverse.valid && reverse.candidate)
  assert.equal(reverse.candidate.mount?.twist, Math.PI)
  assert.equal(reverse.markers.length, 2)
  const hit = aim(both, part('belt'), 'left', 'belt')
  assert.ok(hit.valid && hit.candidate, hit.label)
  const all = build(...both.parts, hit.candidate)
  validate(all)
  assert.deepEqual(
    secondarySupports(all, hit.candidate)?.map((p) => p.id),
    ['right'],
  )
  assert.ok(!aim(all, part('belt', 'other'), 'right', 'belt').valid)
  const removed = settleMounts({ ...all, parts: all.parts.filter((q) => q.id !== 'b') }, all)
  assert.deepEqual(
    removed.parts.map((q) => q.id),
    ['afoot', 'a', 'left', 'bfoot'],
  )
})
test('One post end is exclusive across cap indices and nesting cannot form a loop', () => {
  const cross = mounted('15', 'a', 'cap1')
  const next = mounted('frame0', '15', 'post0', 'high')
  const b = build(...post(), cross, next)
  validateMounts(b)
  assert.ok(invalidMount(b, mounted('gear', 'a', 'cap0')))
  assert.ok(invalidMount(b, mounted('frame0', '15', 'post1', 'duplicate')))
  const bad = { ...b, parts: b.parts.map((p) => (p.id === '15' ? mounted('15', 'high', 'cap1') : p)) }
  assert.throws(() => validateMounts(bad), /mount/)
  assert.throws(() => settleMounts(bad), /mount/)
})
test('A platform locates all four pillar ends and rejects a floating corner', () => {
  const parts = [...post(), ...post(48, 72, 'b'), ...post(72, 48, 'c'), ...post(72, 72, 'd')]
  const platform = mounted('14', 'a', 'cap0')
  parts[2].turn = 1
  parts[4].turn = 1
  const b = build(...parts, platform)
  validate(b)
  assert.deepEqual(
    secondarySupports(b, platform)?.map((p) => p.id),
    ['b', 'c', 'd'],
  )
  assert.throws(() => validateMounts(build(...parts.slice(0, -1), platform)), /mount/)
  assert.ok(invalidMount(b, mounted('gear', 'c', 'cap0')))
})
test('Axle pairs engage opposite ends of a universal or a coupling', () => {
  for (const key of ['6', 'shaft0']) {
    const b = build(...post(), ...(key === '6' ? post(48, 96, 'b') : []), mounted(key, 'a', 'cap0'))
    const shafts = ['drive', 'driveB'].map((port) => mounted('axle', key, port, port))
    const both = build(...b.parts, ...shafts)
    validate(both)
    const z = both.parts.slice(-2).map((p) => p.z)
    assert.equal(z[1] - z[0], key === '6' ? 66 : 48)
  }
})
test('Mounted carrier types seat on a real pillar and turn with the fitting', () => {
  for (const key of [
    'frame2',
    'frame3',
    'frame4',
    '15',
    '12',
    '3',
    '21',
    '22',
    '18',
    'gear',
    'shaft1',
    'crank',
    '2',
  ]) {
    const b = build(...post(), ...(key === '2' ? post(48, 96, 'b') : []))
    const hit = aim(b, part(key), 'a', 'cap0')
    assert.ok(hit.valid && hit.candidate, key + ' ' + hit.label)
    validate(build(...b.parts, hit.candidate))
  }
})
test('The crank pin runs between a raised bearing and slider', () => {
  const b = build(part('bearing'), part('slide', 'slide', 84, 60), mounted('crank', 'bearing', 'arm'))
  const hit = aim(b, part('rod'), 'crank', 'crank')
  assert.ok(hit.valid && hit.candidate, hit.label)
  validate(build(...b.parts, hit.candidate))
})
test('Every track seats on a stand, and only the turnout accepts points', () => {
  const base = build(part('railway1'))
  for (const key of ['railway0', '41', '42', '43', '44']) {
    const hit = aim(base, part(key), 'railway1', 'track')
    assert.ok(hit.valid && hit.candidate, key + ' ' + hit.label)
    const b = build(...base.parts, hit.candidate)
    validate(b)
    const points = mounted('27', key, 'points')
    assert.equal(invalidMount(b, points), key !== '42')
    if (key === '42') validate(build(...b.parts, points))
  }
})
test('Caster studs engage an open underside pair on a raised radio', () => {
  const foot = { ...part('foot'), model: 'wire_1' }
  const radio = { ...part('radio'), model: 'radio', x: 60, y: 30, z: 42 }
  const b = build(...Array.from({ length: 6 }, (_, i) => ({ ...foot, id: 'f' + i, y: 5 * i })), radio)
  const hit = aim(b, part('29'), 'radio', 'caster12')
  assert.ok(hit.valid && hit.candidate, hit.label)
  assert.equal(hit.candidate.y, 25)
  assert.equal(hit.candidate.x, 66)
  validate(build(...b.parts, hit.candidate))
})
test('Four captive bogie hubs place train wheels on the 39-pixel gauge', () => {
  let b = build(...post(), mounted('21', 'a', 'cap0'))
  for (let i = 0; i < 4; i++) {
    const hub = mounted('hub', '21', 'hub' + i, 'h' + i)
    const wheel = mounted('rail', hub.id, 'wheel', 'w' + i)
    b = build(...b.parts, hub, wheel)
    assert.ok(Math.abs(Math.abs(b.parts.at(-1)!.z - 48) - 19.5) < 1e-6)
  }
  validate(b)
})
test('A swivelling outlet moves its attached post while the fixed inlet stays put', () => {
  const b = build(...post(), mounted('frame4', 'a', 'cap1'), mounted('frame0', 'frame4', 'post2', 'out'))
  const runtime = reconcile(b)
  runtime.rotors.frame4.angle = Math.PI / 2
  const live = { ...b, runtime }
  const tip = (board: Board) => new Vector3(0, 28, 0).applyMatrix4(poseOf(board, b.parts[3]))
  assert.ok(tip(b).distanceTo(tip(live)) > 30)
  assert.deepEqual(poseOf(b, b.parts[1]), poseOf(live, b.parts[1]))
  assert.ok(invalidMount(b, mounted('frame4', 'a', 'cap2', 'invalid')))
})
test('Both servo sizes accept the axle on a vertical output', () => {
  for (const model of ['servo_compact', 'servo_heavy']) {
    const b = build({ ...part('servo'), model })
    const hit = aim(b, part('axle'), 'servo', 'drive')
    assert.ok(hit.valid && hit.candidate, model + ' ' + hit.label)
    const axis = new Vector3(0, 0, 1).transformDirection(poseOf(b, hit.candidate))
    assert.ok(axis.y > 0.99999)
    validate(build(...b.parts, hit.candidate))
  }
})
test('A detachably mounted belt cannot bind two independent moving frames', () => {
  const parts = [
    ...post(),
    mounted('pulley', 'a', 'cap0', 'left'),
    ...post(108, 48, 'b'),
    mounted('pulley', 'b', 'cap0', 'right'),
  ]
  parts[3].studs = [{ pin: 0, x: 96, y: 0, z: 48 }]
  const b = build(...parts)
  assert.equal(aim(b, part('belt'), 'left', 'belt').valid, false)
})
test('A mounted gear engages the guided rack at second-post height and travels to its stop', () => {
  const lower = post()
  const upper = post(60, 36, 'b')
  const base = build(
    ...lower,
    ...upper,
    { ...part('frame3', 'coupler'), mount: { host: 'b', port: 'cap1', twist: Math.PI / 2 } },
    mounted('frame0', 'coupler', 'post0', 'upper'),
  )
  const rack = aim(base, part('3'), 'a', 'cap0')
  assert.ok(rack.valid && rack.candidate, rack.label)
  const withRack = build(...base.parts, rack.candidate)
  const gear = aim(withRack, { ...part('gear'), turn: 3 }, 'upper', 'cap0')
  assert.ok(gear.valid && gear.candidate, gear.label)
  const b = build(...withRack.parts, gear.candidate)
  validate(b)
  assert.equal(gear.candidate.y - rack.candidate.y, 36)
  b.runtime = reconcile(b)
  for (let i = 0; i < 45; i++) b.runtime.rotors = stepRotors(b, {}, 1 / 60, { gear: 1 })
  assert.ok(Math.abs(b.runtime.rotors['3'].angle - 18) < 1e-5)
})
test('Turntable deck retains an outward-facing foot on one stud through rotation', () => {
  const supports = [...post(), ...post(48, 72, 'b'), ...post(72, 48, 'c'), ...post(72, 72, 'd')]
  supports[2].turn = 1
  supports[4].turn = 1
  const base = build(...supports, mounted('14', 'a', 'cap0'))
  const foot = aim(base, part('frame1', 'load'), '14', 'deck0')
  assert.ok(foot.valid && foot.candidate, foot.label)
  const b = build(...base.parts, foot.candidate, mounted('frame0', 'load', 'post0', 'payload'))
  validate(b)
  assert.ok(invalidMount(b, mounted('frame1', '14', 'deck0', 'other')))
  const q = b.parts.at(-1)!
  const runtime = reconcile(b)
  runtime.rotors['14'].angle = Math.PI / 2
  const before = new Vector3().setFromMatrixPosition(poseOf(b, q))
  const after = new Vector3().setFromMatrixPosition(poseOf({ ...b, runtime }, q))
  assert.ok(after.distanceTo(before) > 12)
  assert.equal(before.y, after.y)
})
test('A raised turntable takes an underside drive and preserves its deck', () => {
  const supports = [...post(), ...post(48, 72, 'b'), ...post(72, 48, 'c'), ...post(72, 72, 'd')]
  supports[2].turn = 1
  supports[4].turn = 1
  const low = build(...supports, mounted('14', 'a', 'cap0'))
  assert.equal(aim(low, part('axle'), '14', 'drive').valid, false)
  const raised = build(
    ...supports,
    ...['a', 'b', 'c', 'd'].flatMap((id) => [
      mounted('frame3', id, 'cap1', id + 'c'),
      mounted('frame0', id + 'c', 'post0', id + 'p'),
    ]),
    mounted('14', 'ap', 'cap0'),
  )
  const drive = aim(raised, part('axle'), '14', 'drive')
  assert.ok(drive.valid && drive.candidate, drive.label)
  const b = build(...raised.parts, drive.candidate)
  validate(b)
  assert.ok(
    interfaces(b.parts).edges.some(
      (e) => e.kind === 'shaft' && [e.a.id, e.b.id].includes('14') && [e.a.id, e.b.id].includes('axle'),
    ),
  )
  for (const key of ['frame1', '13', 'bearing', 'slide', 'kart1', 'railway1']) {
    const load = aim(b, part(key, 'load'), '14', 'deck0')
    assert.ok(load.valid && load.candidate, key + ' ' + load.label)
    validate(build(...b.parts, load.candidate))
  }
})

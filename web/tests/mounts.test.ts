import test from 'node:test'
import assert from 'node:assert/strict'
import { Quaternion, Ray, Vector3 } from 'three'
import { mountFixture } from './mountFixture'
import { hybridFixture } from './hybridFixture'
import type { Part, Board } from '../src/types'
import { validate } from '../src/worlds'
import { reconcile, poseOf } from '../src/worldModel'
import {
  mountAnchor,
  mountChoice,
  fibreChoice,
  settleMounts,
  descendants,
  turnMount,
  availableSocket,
} from '../src/mounts'
import { carryParts, drop } from '../src/construction'
import { endOf } from '../src/fibre'
const item = (b: Board, id: string) => b.parts.find((p) => p.id === id)!
const without = (b: Board, ...ids: string[]) => ({ ...b, parts: b.parts.filter((p) => !ids.includes(p.id)) })
const down = (at: Vector3) => new Ray(at.clone().add(new Vector3(0, 40, 0)), new Vector3(0, -1, 0))
const tool = (model: string): Part => ({ id: 'new', model, x: 0, y: 0, z: 0, turn: 0 })

test('hooks slide at arbitrary units on both rods, roll and obey clearance at the throat', () => {
  const b = mountFixture()
  validate(b)
  const p = item(b, 'hooks'),
    host = item(b, 'probe')
  const at = new Vector3(-3.625, 3, 0).applyMatrix4(poseOf(b, host))
  const ray = down(at)
  const a = mountChoice(b, p, ray, 0, 1.345)
  assert.ok(a.valid && a.candidate)
  assert.equal(a.markers.filter((m) => m.end).length, 2)
  const q = a.candidate
  assert.ok(Math.abs(q.mount!.u! + 3.625) < 1e-6 && Math.abs(q.mount!.twist! - 1.345) < 1e-6)
  const updated = drop(b, [q])
  validate(updated)
  assert.equal(mountChoice(updated, tool('hooks'), ray).valid, false)
  const grab = new Vector3(20, 7, 9)
  const offset = grab.clone().sub(mountAnchor(updated, q)!)
  const aimed = down(grab.clone().add(new Vector3(0.325, 0, 0)))
  aimed.origin.sub(offset)
  const rolled = mountChoice(updated, q, aimed, 0, 2.85).candidate!
  assert.ok(Math.abs(rolled.mount!.u! + 3.3) < 1e-6)
  assert.equal(rolled.mount?.host, 'probe')
  assert.ok(mountAnchor(updated, turnMount(q)!)!.distanceTo(at) < 1e-6)
  const onGuide = new Vector3(-8.8, 3, 0).applyMatrix4(poseOf(b, item(b, 'guide')))
  assert.equal(mountChoice(updated, q, down(onGuide)).candidate?.mount?.host, 'guide')
})
test('unplugging a fitted cable frees both ports, removing a cap or a concurrent link invalidates the first click', () => {
  const wired = mountFixture(false)
  validate(wired)
  const free = drop(wired, [{ ...item(wired, 'led'), fibre: undefined }])
  const ray = (id: string) => down(endOf(free, item(free, id)).at)
  const first = fibreChoice(free, ray('photodiode')).socket!
  assert.equal(first.id, 'photodiode')
  const choice = fibreChoice(free, ray('led'), first.id)
  assert.ok(choice.valid && choice.candidate?.fibre?.target === first.id)
  assert.equal(fibreChoice(wired, ray('led'), first.id).valid, false)
  assert.equal(availableSocket(wired, first.id, 'led'), true)
  const bare = settleMounts(without(wired, 'receiver'), wired)
  assert.ok(!item(bare, 'led').fibre)
  assert.equal(fibreChoice(bare, ray('led'), first.id).valid, false)
  assert.equal(mountChoice(free, tool('adapters'), ray('led')).valid, false)
  assert.equal(mountChoice({ ...free, parts: [] }, tool('adapters'), ray('led')).candidate, undefined)
})
test('assemblies retain their nested sockets on copy, block unsafe release and preserve locked children', () => {
  const b = mountFixture()
  const lamp = item(b, 'lamp')
  const parts = descendants(b, [lamp])
  const copy = carryParts(parts, false, b.parts).parts
  assert.equal(copy[2].mount!.host, copy[1].id)
  assert.equal(copy[1].mount!.host, copy[0].id)
  const moved = settleMounts(drop(b, [{ ...lamp, x: 36 }]), b)
  assert.equal(item(moved, 'tree').x, 36)
  assert.throws(() => settleMounts(drop(b, [{ ...lamp, loose: true }]), b))
  const locked = drop(b, [{ ...item(b, 'tree'), locked: true }])
  assert.throws(() => settleMounts(without(locked, 'lamp'), locked))
  assert.ok(!item(settleMounts(without(b, 'lamp'), b), 'tree'))
})
test('releasing a carried hook inherits the live mating frame and probe motion', () => {
  const b = mountFixture()
  const runtime = reconcile(b)
  Object.assign(runtime.bodies.probe, {
    position: [87, 29, 46],
    velocity: [2, 3, 4],
    rotation: new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), 0.75).toArray(),
  })
  const pose = poseOf({ ...b, runtime }, item(b, 'hooks'))
  const released = settleMounts(without(b, 'probe'), b)
  validate(released)
  const body = reconcile(released, runtime, b).bodies.hooks
  assert.ok(new Vector3(...body.position).distanceTo(new Vector3().setFromMatrixPosition(pose)) < 1e-6)
  assert.ok(new Quaternion(...body.rotation).angleTo(new Quaternion().setFromRotationMatrix(pose)) < 1e-6)
  assert.ok(new Vector3(...body.velocity).distanceTo(new Vector3(2, 3, 4)) < 1e-9)
})
test('a legacy shaft occupant, steel surface limits and a covered battery remain exclusive', () => {
  const b = hybridFixture()
  const seat = down(new Vector3(48, 28, 48))
  assert.ok(!mountChoice(b, tool('rotor'), seat).valid)
  const open = without(b, 'hub')
  const hub = mountChoice(open, tool('rotor'), seat).candidate!
  validate(drop(open, [hub]))
  assert.throws(() => validate(drop(b, [hub])))
  const cover = mountChoice(b, tool('cover'), down(new Vector3(48, 14, 30))).candidate!
  validate(drop(b, [cover]))
  assert.throws(() => validate(drop(b, [cover, { ...item(b, 'source'), ejected: true }])))
  const steel = mountFixture()
  const magnet = item(steel, 'magnet')
  const mounted = mountChoice(steel, magnet, down(new Vector3(125.375, 0, 83.7)), 0, 0.25).candidate!
  assert.equal(mounted.mount!.u, 5.375)
  assert.throws(() => validate(drop(steel, [{ ...magnet, mount: { ...magnet.mount!, u: 18 } }])))
})

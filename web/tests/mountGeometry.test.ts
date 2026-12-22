import assert from 'node:assert/strict'
import test from 'node:test'
import { Matrix4, Ray, Vector3 } from 'three'
import {
  constrainMount,
  mountDistance,
  mountFrame,
  projectMount,
  type MountShape,
} from '../src/mountGeometry'

const identity = new Matrix4()
const forward = new Vector3(0, 0, 1)
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-8, a + ' != ' + b)
const axis = { min: -5, max: 5 }

test('a point seat locks all translation while its own twist can be free or indexed', () => {
  const twist = { min: 0, max: Math.PI, detents: [0, Math.PI / 2, Math.PI] }
  const raw = { u: 5, twist: 1.4 }
  assert.deepEqual(constrainMount({ kind: 'point' }, raw), {})
  assert.deepEqual(constrainMount({ kind: 'point', twist: true }, raw), { twist: 1.4 })
  const frame = mountFrame({ kind: 'point', twist }, identity, raw)
  near(new Vector3(1, 0, 0).transformDirection(frame).y, 1)
  assert.equal(projectMount({ kind: 'point' }, identity, new Ray(forward, forward)), undefined)
})

test('pointing distinguishes parallel rods at a continuous local distance, even on a rotated host', () => {
  const shape: MountShape = { kind: 'line', u: axis, twist: true }
  const host = new Matrix4().makeRotationY(Math.PI / 2).setPosition(20, 3, 4)
  const ray = new Ray(new Vector3(21.75, 3.2, -10), forward)
  const hit = projectMount(shape, host, ray, { twist: 1 })!
  const other = projectMount(shape, host.clone().setPosition(20, 6, 4), ray)!
  near(hit.coords.u!, 1.75)
  near(hit.error, 0.2)
  near(hit.depth, 14)
  assert.equal(hit.coords.twist, 1)
  assert.ok(hit.error < other.error)
  const parallel = new Ray(new Vector3(0, 0, -10), forward)
  near(projectMount(shape, identity, parallel)!.coords.u!, -5)
  assert.deepEqual(
    constrainMount({ ...shape, u: { ...axis, step: 2 }, twist: undefined }, { u: 1.75, twist: 1 }),
    { u: 1 },
  )
})

test('the nearest segment supplies path tangent, arc length and clearance through a bend', () => {
  const shape: MountShape = { kind: 'path', points: [new Vector3(), forward, forward, new Vector3(6, 0, 1)] }
  const hit = projectMount(shape, identity, new Ray(new Vector3(2, 3, 1), new Vector3(0, -1, 0)))!
  near(hit.coords.u!, 3)
  near(hit.error, 0)
  near(mountDistance(hit.coords, { u: 0.5, twist: 1 }), 2.5)
  near(forward.clone().transformDirection(mountFrame(shape, identity, hit.coords)).x, 1)
  near(constrainMount(shape, { u: 100 }).u!, 7)
})

test('a bounded plane finds the nearest edge at grazing incidence and honors detents', () => {
  const shape: MountShape = { kind: 'plane', u: axis, v: axis }
  const ray = new Ray(new Vector3(-1, 3, -10), new Vector3(1, 0, 1).normalize())
  const hit = projectMount(shape, identity, ray)!
  near(hit.point.distanceTo(new Vector3(5, 3, 0)), 0)
  near(hit.error, Math.sqrt(8))
  const indexed = projectMount({ ...shape, v: { ...axis, detents: [-2, 4] } }, identity, ray)!
  near(indexed.coords.v!, 4)
  near(indexed.error, 3)
})

test('a box picks the first point along the ray in the host frame and supports interior positions', () => {
  const shape: MountShape = { kind: 'volume', u: axis, v: axis, w: axis }
  const host = new Matrix4().makeTranslation(4, 5, 9)
  const hit = projectMount(shape, host, new Ray(new Vector3(6, 4, 0), forward))!
  assert.deepEqual(hit.coords, { u: 2, v: -1, w: -5 })
  near(hit.depth, 4)
  near(mountDistance(hit.coords, { u: 2, v: 2, w: -1 }), 5)
  const pose = mountFrame(shape, host, { u: 2, v: 2, w: -1 })
  near(new Vector3().setFromMatrixPosition(pose).distanceTo(new Vector3(6, 7, 8)), 0)
})

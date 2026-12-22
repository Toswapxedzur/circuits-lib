import assert from 'node:assert/strict'
import test from 'node:test'
import { Matrix4, Vector3, Scene, BufferGeometry } from 'three'
import { paths, sourcePose, sourceSize } from '../src/lightPaths'
import type { Board, Part } from '../src/types'
import { Optics } from '../src/render/optics'
const spot: Part = { model: 'spotlight', id: 'spot', x: 48, y: 5, z: 24, turn: 0 }
const board = (...parts: Part[]): Board => ({ parts, title: 'Aperture', mode: '3d', rows: 24, cols: 24 })
function corners(points: Vector3[], extent: number) {
  for (const a of [-1, 1])
    for (const b of [-1, 1])
      assert.ok(
        points.some((p) => a * p.x > extent && b * p.y > extent),
        'missing corner ' + [a, b],
      )
}
test('spotlight fills all four corners in local space before and after tilt, including targeted rays', () => {
  const receiver: Part = { model: 'photodiode', id: 'receiver', x: 60, y: 12, z: 60, turn: 0 }
  for (const turn of [0, 1, 2, 3])
    for (const control of [0, 25 / 65, 1]) {
      const p = { ...spot, turn, control }
      const b = board(p, receiver)
      const guide = paths(b),
        inverse = sourcePose(p, new Matrix4(), b).invert()
      const rays = guide.segments(p).filter((r) => !r.depth)
      assert.ok(rays.length >= 1024)
      assert.ok(Math.abs(rays.reduce((s, r) => s + r.startPower, 0) - 40) < 1e-7)
      const slope = Math.tan((21 * Math.PI) / 180)
      const starts: Vector3[] = [],
        directions: Vector3[] = []
      for (const ray of rays) {
        const origin = ray.origin.clone().applyMatrix4(inverse)
        const dir = ray.point.clone().sub(ray.origin).transformDirection(inverse)
        assert.ok(dir.z > 0)
        dir.divideScalar(dir.z)
        assert.ok(Math.abs(origin.z) < 1e-6)
        assert.ok(Math.max(Math.abs(origin.x), Math.abs(origin.y)) <= 4.5)
        assert.ok(Math.abs(origin.x + 3 * dir.x) <= 4.5 && Math.abs(origin.y + 2 * dir.y) <= 4.5)
        assert.ok(Math.max(Math.abs(dir.x), Math.abs(dir.y)) <= slope + 1e-8)
        starts.push(origin)
        directions.push(dir)
      }
      corners(starts, 3.5)
      corners(directions, slope * 0.85)
      for (const z of [4, 24, 90])
        corners(
          starts.map((v, i) => v.clone().addScaledVector(directions[i], z)),
          (4.5 + slope * z) * 0.65,
        )
    }
})
test('powered emitters use real geometry and never spawn a source billboard', () => {
  for (const model of ['spotlight', 'led', 'led_green', 'rgb', 'lamp', 'lamp_3v', 'lamp_6v', 'laser']) {
    const p = { ...spot, model, sourceSize: 6 }
    const b = board(p),
      rays = paths(b)
        .segments(p)
        .filter((r) => !r.depth)
    const half = sourceSize(p) - (model === 'laser' ? 0.5 : 0)
    const center = new Vector3().setFromMatrixPosition(sourcePose(p, new Matrix4(), b))
    const starts = rays.map((r) => {
      const v = r.origin.clone().sub(center)
      return new Vector3(v.x, model === 'laser' || model === 'spotlight' ? v.y : v.z, 0)
    })
    corners(starts, 0.72 * half)
    for (const v of starts) assert.ok(Math.max(Math.abs(v.x), Math.abs(v.y)) <= half + 1e-6)
    const scene = new Scene(),
      quad = new BufferGeometry(),
      optics = new Optics(scene, quad)
    optics.update(b, { spot: { current: 0.02, voltage: 5 } })
    assert.equal(scene.children.length, model === 'laser' ? 1 : 0)
    optics.dispose()
    quad.dispose()
  }
})

test('each active signal lens is shaded by the housing above it', () => {
  const p = { ...spot, model: 'signal' }
  for (const lens of ['red', 'amber', 'green']) {
    const b = {
      ...board(p),
      runtime: { bodies: {}, rotors: {}, reeds: {}, instruments: { spot: { [lens]: 1 } } },
    }
    const rays = paths(b)
      .segments(p)
      .filter((r) => !r.depth)
    const blocked = rays.filter((r) => r.part === p && r.point.y > r.origin.y)
    assert.ok(blocked.length > 10 && blocked.length < rays.length / 2)
    for (const r of blocked) {
      assert.ok(Math.abs(r.point.y - p.y - 13) < 1e-6 && r.point.z <= p.z + 4.5 + 1e-6)
    }
    assert.ok(Math.abs(rays.reduce((sum, r) => sum + r.startPower, 0) - 48) < 1e-6)
  }
})

import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as T from 'three'
import { Players } from '../src/render/players'

test('D4 uses the authored pivots, animates clones independently and releases shared art once', async (t) => {
  // Load the actual eight GLBs through Three. Stand in only for browser I/O
  // and image decoding, which aren't available under Node.
  const fetch = globalThis.fetch
  t.mock.method(globalThis, 'fetch', async (request: Request | string) => {
    const url = new URL(typeof request === 'string' ? request : request.url)
    return url.protocol === 'file:' ? new Response(readFileSync(url)) : fetch(request)
  })
  let closed = 0
  class Bitmap {
    close() {
      closed++
    }
  }
  Object.assign(globalThis, {
    self: globalThis,
    ProgressEvent: Event,
    ImageBitmap: Bitmap,
    createImageBitmap: async () => new Bitmap(),
  })
  t.after(() => {
    for (const name of ['self', 'ProgressEvent', 'ImageBitmap', 'createImageBitmap'])
      Reflect.deleteProperty(globalThis, name)
  })

  const scene = new T.Scene()
  const solid = new T.ShaderMaterial({ uniforms: { ambientLight: { value: 1 } } })
  let ready!: () => void
  const players = new Players(scene, () => ready(), solid)
  const pose = { x: 4, y: 26, z: 5, yaw: Math.PI - 0.02, pitch: 0, flying: false, skin: 0 }
  for (let skin = 0; skin < 8; skin++) {
    pose.skin = skin
    const loaded = new Promise<void>((resolve) => {
      ready = resolve
    })
    players.update(pose, {}, 0)
    await loaded
    players.update(pose, {}, 0)
    assert.equal(scene.children.length, 1)
    const root = scene.children[0]
    assert.equal(root.children[0].children.length, 6)
    assert.deepEqual(root.position.toArray(), [4, 0, 5])
    const size = new T.Box3().setFromObject(root).getSize(new T.Vector3())
    assert.deepEqual(size.toArray().map(Math.round), [16, 31, 10])
    const head = root.getObjectByName('Head') as T.Mesh<T.BufferGeometry, T.ShaderMaterial>
    assert.equal(head.position.y, 21)
    assert.equal(head.material.uniforms.ambientLight, solid.uniforms.ambientLight)
    assert.equal(head.material.uniforms.atlas.value.magFilter, T.NearestFilter)
    assert.equal(head.material.uniforms.atlas.value.colorSpace, T.NoColorSpace)
  }
  const peer = { ...pose }
  players.update(pose, { peer }, 0.01)
  const [local, remote] = scene.children
  const arm = local.getObjectByName('Left_arm')!
  const idle = arm.rotation.x
  players.update(pose, { peer }, 0.1)
  assert.notEqual(arm.rotation.x, idle)
  Object.assign(pose, { x: 14, flying: true, pitch: 0.5, yaw: -Math.PI + 0.02 })
  players.update(pose, { peer: pose }, 0.1)
  assert.equal(local.position.x, 14)
  assert.ok(remote.position.x > 4 && remote.position.x < 14)
  assert.ok(Math.abs(remote.rotation.y - Math.PI * 2) < 0.02)
  assert.equal(local.getObjectByName('Head')!.rotation.x, -0.5)
  assert.ok(arm.rotation.x > 0.1)
  assert.equal(arm.rotation.x, -local.getObjectByName('Right_arm')!.rotation.x)
  assert.ok(local.getObjectByName('Left_leg')!.rotation.x < 0)
  assert.equal(players.update(undefined, {}, 0.01), false)
  assert.equal(scene.children.length, 0)
  players.dispose()
  assert.equal(closed, 8)
})

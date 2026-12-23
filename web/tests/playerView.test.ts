import assert from 'node:assert/strict'
import test from 'node:test'
import { PerspectiveCamera, Vector3 } from 'three'
import { framePlayer, nextPerspective, playerPose, type Perspective } from '../src/player'

test('cycling the views keeps the same player eye, restores aim and clears the shoulder', () => {
  const c = new PerspectiveCamera(50, 16 / 9, 0.1, 1000)
  const eye = new Vector3(18, 52, -22)
  for (const elevation of [-Math.PI / 2, 0, 0.75, Math.PI / 2, 2.8]) {
    let view: Perspective = 'first'
    framePlayer(c, eye, 1.2, elevation, view)
    const original = c.matrixWorld.clone()
    const positions = new Set<string>()
    for (const target of ['rear', 'front', 'side', 'first']) {
      view = nextPerspective(view)
      assert.equal(view, target)
      framePlayer(c, eye, 1.2, elevation, view)
      positions.add(c.position.toArray().join())
      if (view !== 'first') {
        const head = eye.clone().project(c)
        assert.ok(Math.abs(head.x) < 1 && Math.abs(head.y) < 1 && Math.abs(head.z) < 1)
        if (view === 'rear') {
          assert.ok(head.x < -0.1)
          if (elevation === 0)
            assert.ok(
              eye
                .clone()
                .add(new Vector3(0, -26, 0))
                .project(c).y > -0.8,
            )
        }
      }
    }
    assert.equal(positions.size, 4)
    assert.ok(original.equals(c.matrixWorld))
    assert.deepEqual(eye.toArray(), [18, 52, -22])
  }
})

test('a shared pose preserves the gaze across full camera rotations', () => {
  const c = new PerspectiveCamera()
  const eye = new Vector3(1, 2, 3)
  for (const elevation of [-8, 0, 2, 4, 21]) {
    const pose = playerPose(eye, 9, elevation, 7, true)
    framePlayer(c, eye, 9, elevation, 'first')
    const direction = c.getWorldDirection(new Vector3())
    framePlayer(c, eye, pose.yaw, -pose.pitch, 'first')
    assert.ok(c.getWorldDirection(new Vector3()).distanceTo(direction) < 1e-6)
    assert.equal(pose.skin, 7)
    assert.ok(pose.flying)
  }
})

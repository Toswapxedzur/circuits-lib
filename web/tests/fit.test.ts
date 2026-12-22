import test from 'node:test'
import assert from 'node:assert/strict'
import { Ray, Vector3 } from 'three'
import { invalidPlacementIndex, validPlacement, rotateSnap, devices } from '../src/board'
import { blockedEdit, fittedBounds, obstruction } from '../src/clearance'
import { drop, placement, groupPlacement } from '../src/construction'
import { exportDesktop } from '../src/geometry/desktop'
import { mountChoice, sealedCell, settleMounts } from '../src/mounts'
import { poseOf } from '../src/worldModel'
import { imported } from '../src/worlds'
import type { Part } from '../src/types'
import { fitFixture } from './fitFixture'
import { mountFixture } from './mountFixture'
const tool = (model: string): Part => ({ id: 'new', model, x: 48, y: 0, z: 36, turn: 0 })
const aim = (x: number, z: number) => new Ray(new Vector3(x, 90, z), new Vector3(0, -1, 0))
test('new cases are empty, fitted cells use two independent seats and leave the leads clear', () => {
  const b = fitFixture(0, false, false)
  const empty = { ...b, parts: [] }
  for (const name of ['battery', 'battery_3v']) {
    const p = placement(empty, name, 36, 60, 0, 0).part
    assert.equal(p.caseCells, true)
    assert.equal(devices(drop(empty, [p]))[0].kind, 'NONE')
    assert.throws(() => exportDesktop(drop(empty, [p])), /Use Export/)
  }
  const first = mountChoice(b, tool('battery_cell'), aim(48, 70))
  assert.ok(first.valid && first.candidate?.mount?.port === 'cellA')
  const second = mountChoice(
    drop(b, [first.candidate]),
    { ...tool('battery_cell'), id: 'second' },
    aim(48, 70),
  )
  assert.ok(second.valid && second.candidate?.mount?.port === 'cellB')
  assert.equal(second.candidate.turn, 2)
  const fitted = fitFixture()
  assert.equal(invalidPlacementIndex(fitted), -1)
  for (const p of fitted.parts) assert.equal(obstruction(fitted, p)?.id, undefined, p.id)
  const cell = fitted.parts.find((p) => p.id === 'cellA')!
  assert.ok(sealedCell(fitted, cell))
  const underLid = { ...fitted, parts: fitted.parts.filter((p) => p !== cell) }
  assert.ok(blockedEdit(underLid, fitted))
  assert.equal(mountChoice(underLid, tool('battery_cell'), aim(48, 70)).valid, false)
  assert.notDeepEqual(fittedBounds(fitted, cell), fittedBounds(fitted, { ...cell, mount: undefined }))
})
test('LED across the loaded tray is rejected in either placement order', () => {
  const b = fitFixture(2, false, false)
  const tray = { ...b, parts: b.parts.filter((p) => p.caseCells || p.mount) }
  const led = { ...tool('led'), y: 5, z: 60 }
  assert.equal(validPlacement(tray, led), false)
  assert.equal(groupPlacement(tray, [led]).valid, false)
  assert.ok(invalidPlacementIndex(drop(tray, [led])) >= 0)
  assert.equal(groupPlacement({ ...tray, parts: [led] }, tray.parts).valid, false)
})
test('keyed jaws close on the 9-wide plate after every quarter turn and capture from 14 units', () => {
  for (const model of ['led', 'led_green', 'lamp', 'lamp_3v', 'lamp_6v', 'rgb']) {
    const host = { ...tool(model), id: 'host' }
    let board = { ...fitFixture(), parts: [host] }
    const snap = mountChoice(board, tool('holder'), aim(62, 36))
    assert.ok(snap.valid && snap.candidate, model)
    assert.equal(mountChoice(board, tool('holder'), aim(70, 36)).candidate, undefined)
    board = drop(board, [snap.candidate])
    for (let i = 0; i < 4; i++) {
      const [light, clamp] = board.parts
      assert.deepEqual([light.x, light.z, light.turn], [48, 36, i])
      const local = poseOf(board, light).invert().multiply(poseOf(board, clamp))
      for (const x of [-4.5, 4.5])
        assert.ok(new Vector3(x, 0, 0).applyMatrix4(local).distanceTo(new Vector3(0, 0, -x)) < 1e-6)
      assert.equal(invalidPlacementIndex(board), -1)
      board = rotateSnap(board, light)
    }
  }
})
test('a clear port does not allow a solid through the clamp, its tree or a remounted subtree', () => {
  const b = fitFixture()
  const cross = { ...tool('wire_3'), id: 'cross', y: 15 }
  const bare = { ...b, parts: b.parts.filter((p) => p.id === 'light') }
  assert.ok(validPlacement(bare, cross))
  assert.equal(mountChoice(drop(bare, [cross]), tool('holder'), aim(48, 36)).valid, false)
  const high = { ...cross, y: 25 }
  const tree = b.parts.find((p) => p.model === 'tree')!
  assert.equal(validPlacement(b, high), false)
  const open = drop({ ...b, parts: b.parts.filter((p) => p !== tree) }, [high])
  assert.equal(mountChoice(open, tree, aim(48, 36)).valid, false)
  const other = { ...tool('led'), id: 'other', z: 84 }
  const blocked = drop(b, [other, { ...high, z: 84 }])
  assert.equal(mountChoice(blocked, b.parts.find((p) => p.model === 'holder')!, aim(48, 84)).valid, false)
})
test('previously saved hooks can reopen while new placements check the floor', () => {
  const fixture = mountFixture(false)
  const b = { ...fixture, parts: fixture.parts.filter((p) => ['laser', 'guide', 'hooks'].includes(p.id)) }
  const hook = b.parts.find((p) => p.model === 'hooks')!
  const old = settleMounts(drop(b, [{ ...hook, mount: { ...hook.mount!, twist: 0.4 } }]))
  assert.ok(invalidPlacementIndex(old) >= 0)
  assert.doesNotThrow(() =>
    imported({ format: 'circuitslib-1', board: old, tick: 0, charges: {}, running: false }),
  )
})

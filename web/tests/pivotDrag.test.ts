import assert from 'node:assert/strict'
import test from 'node:test'
import { Matrix4, PerspectiveCamera, Ray, Vector3 } from 'three'
import { anchorPoints } from '../src/board'
import { defaultPanel, panelOrigin } from '../src/panels'
import { reconcile } from '../src/worldModel'
import { bottomSocket, firstPivot, PivotDrag, previewScene } from '../src/pivotDrag'
import { heading } from '../src/studTypes'
import { viewport, type SceneProps } from '../src/viewport'
import type { Renderer } from '../src/render'
import type { Board, Part } from '../src/types'

const wire: Part = { id: 'rod', model: 'wire_6', x: 54, y: 5, z: 60, turn: 0 }
const down = (x: number, z: number) => new Ray(new Vector3(x, 90, z), new Vector3(0, -1, 0))
const near = (actual: number, expected: number) =>
  assert.ok(Math.abs(actual - expected) < 1e-6, actual + ' vs ' + expected)

test('on a rotated long wire only the first and last top contacts have bottom sockets', () => {
  const part = { ...wire, turn: 3, yaw: 0.412 }
  assert.deepEqual(
    [0, 1, 2, 3, 4, 5].map((pin) => bottomSocket(part, pin)),
    [0, -1, -1, -1, -1, 1],
  )
})

test('a long wire sweeps about either socket on an arbitrarily tilted underside', () => {
  const face = new Matrix4()
    .makeRotationX(2.9)
    .multiply(new Matrix4().makeRotationY(0.33))
    .setPosition(60, 8, 12)
  for (const i of [0, 1]) {
    const stud = firstPivot(wire, i)
    const drag = new PivotDrag(wire, stud, wire.turn)
    const direction = i ? -1 : 1
    const ray = down(stud.x + 48 * direction, stud.z - 36 * direction).applyMatrix4(face)
    drag.update(ray, face)
    near(drag.yaw, Math.atan2(3, 4))
    drag.turnBy(Math.PI / 2)
    drag.update(ray, face)
    near(drag.yaw, Math.atan2(3, 4) + Math.PI / 2)
  }
})

test('a picked handle stays on the original radial line across the angle seam', () => {
  const drag = new PivotDrag(wire, firstPivot(wire), 0, new Vector3(14, 8, 61), 0.4)
  drag.update(down(14, 59))
  near(drag.yaw, 0.4 - 2 * Math.atan(0.1))
  drag.update(down(24, 60))
  near(drag.yaw, 0.4 - 2 * Math.atan(0.1))
})

test('preview replaces only the moved poses and never edits the live scene', () => {
  const body = { position: [0, 0, 0], rotation: [0, 0, 0, 1], velocity: [0, 0, 0], angular: [0, 0, 0] }
  const board = { runtime: { bodies: { rod: body, other: body } } } as unknown as Board
  const next = previewScene(board, [wire])
  assert.equal(next.runtime?.bodies.rod, undefined)
  assert.equal(next.runtime?.bodies.other, body)
  assert.equal(board.runtime?.bodies.rod, body)
})

test('left drag sweeps a placement shadow to a 3–4–5 pair without rotating the camera', (t) => {
  let frame: FrameRequestCallback
  const root = new EventTarget()
  let release: (() => void) | undefined
  t.after(() => release?.())
  const globals = {
    window: root,
    Element: class {},
    HTMLElement: class {},
    document: {
      createElement: () => ({
        children: [] as unknown[],
        style: { setProperty() {} },
        append(x: unknown) {
          this.children.push(x)
        },
        remove() {},
      }),
      elementFromPoint: () => null,
    },
    requestAnimationFrame: (next: FrameRequestCallback) => {
      frame = next
      return 1
    },
    cancelAnimationFrame() {},
  }
  for (const [key, value] of Object.entries(globals)) {
    const old = Object.getOwnPropertyDescriptor(globalThis, key)
    Object.defineProperty(globalThis, key, { value, configurable: true })
    t.after(() => {
      if (old) Object.defineProperty(globalThis, key, old)
      else Reflect.deleteProperty(globalThis, key)
    })
  }
  const overlays: HTMLElement[] = []
  const canvas = Object.assign(new EventTarget(), {
    parentElement: {
      append(el: HTMLElement) {
        overlays.push(el)
      },
    },
    setPointerCapture() {},
    clientWidth: 800,
    clientHeight: 600,
    getBoundingClientRect: () => ({ width: 800, height: 600, left: 0, top: 0 }),
  }) as unknown as HTMLCanvasElement
  const board: Board = { mode: '3d', title: '', rows: 12, cols: 12, parts: [] }
  let placed: Part | undefined
  const props = {
    board,
    tool: wire.model,
    turn: 0,
    terminal: 0,
    select() {},
    change(b: Board) {
      placed = b.parts.find((p) => p.model === (props.tool || wire.model))
    },
    notice() {},
  } as unknown as SceneProps
  let shadow: Part | null = null
  let pick: { id: string; point: Vector3 } | null = null
  const renderer = {
    camera: new PerspectiveCamera(),
    dispose() {},
    draw(_: unknown, __: unknown, part: Part | null) {
      shadow = part
    },
    setOptions() {},
    pick() {
      return pick
    },
  } as unknown as Renderer
  const view = viewport(canvas, renderer, () => ({ ...props }))
  release = () => view.dispose()
  let now = performance.now()
  const tick = () => frame((now += 20))
  tick()
  view.view('top')
  const start = view.capture()!
  const at = (type: string, x: number, z: number) => {
    const [clientX, clientY] = view.projectPoint(x, 0, z)!
    canvas.dispatchEvent(Object.assign(new Event(type), { pointerId: 1, button: 0, clientX, clientY }))
    tick()
  }
  at('pointermove', 24, 60)
  at('pointerdown', 24, 60)
  at('pointermove', 72, 24)
  assert.ok(shadow)
  const shadowHeading = heading(shadow)
  at('pointerup', 72, 24)
  assert.ok(placed)
  near(heading(placed), Math.atan2(3, 4))
  near(heading(placed), shadowHeading)
  anchorPoints(placed).forEach((coord, i) => near(coord, [24, 60, 72, 24][i]))
  // A near terminal still snaps when the pointer goes past its stud.
  at('pointermove', 24, 60)
  at('pointerdown', 24, 60)
  at('pointermove', 105, 57)
  at('pointerup', 105, 57)
  near(heading(placed), 0)
  assert.equal((placed as Part).studs, undefined)
  // Alt keeps a deliberately unsnapped angle beside that exact pair.
  const alt = (on: boolean) =>
    root.dispatchEvent(
      Object.assign(new Event(on ? 'keydown' : 'keyup'), { code: 'AltLeft', key: 'Alt', altKey: on }),
    )
  at('pointermove', 24, 60)
  at('pointerdown', 24, 60)
  alt(true)
  at('pointermove', 72, 25)
  at('pointerup', 72, 25)
  near(heading(placed), Math.atan2(35, 48))
  assert.equal(placed.studs?.length, 1)
  alt(false)
  // Two separate plates under the same gesture bind their own posts.
  const panel: Part = { id: 'one', model: 'baseboard', x: 12, z: 48, y: 0, turn: 0, panel: defaultPanel }
  props.board = { ...board, noBase: true, parts: [panel, { ...panel, id: 'two', x: 72, z: 12 }] }
  tick()
  at('pointermove', 24, 60)
  at('pointerdown', 24, 60)
  at('pointermove', 72, 25)
  at('pointerup', 72, 25)
  near(heading(placed), Math.atan2(3, 4))
  assert.deepEqual(
    placed.studs?.map((j) => j.boardId),
    ['one', 'two'],
  )
  props.board = board
  tick()
  // Wheel input accumulates independently of the snapped preview.
  at('pointermove', 24, 60)
  const wheel = (deltaY: number) => {
    canvas.dispatchEvent(Object.assign(new Event('wheel'), { deltaY }))
    tick()
    assert.ok(shadow)
    return heading(shadow)
  }
  near(wheel(-1.2 / 0.18), 0)
  assert.equal((shadow as Part).studs, undefined)
  near(wheel(1.2 / 0.18 + 100), Math.PI / 10)
  assert.equal((shadow as Part).studs?.length, 1)
  near(wheel(100), Math.atan2(3, 4))
  assert.equal((shadow as Part).studs?.length, 2)
  at('pointerdown', 24, 60)
  at('pointerup', 24, 60)
  near(heading(placed), Math.atan2(3, 4))
  assert.equal(placed.studs?.length, 2)
  near(wheel(-200), 0)
  // Starting a drag cannot reset the underlying wheel angle to the snapped one.
  props.tool = 'wire_3'
  props.terminal = 1
  tick()
  at('pointermove', 60, 60)
  near(wheel(70), 0)
  at('pointerdown', 60, 60)
  near(wheel(30), Math.PI / 10)
  assert.equal((shadow as Part).studs?.[0].pin, 1)
  at('pointerup', 60, 60)
  near(heading(placed), Math.PI / 10)
  assert.deepEqual(placed.studs, [{ pin: 1, x: 60, y: 0, z: 60, boardId: undefined, under: undefined }])
  props.tool = wire.model
  props.terminal = 0
  tick()
  at('pointermove', 24, 60)
  props.rotation = { speed: 2, snap: false }
  near(wheel(100), Math.PI / 5)
  near(wheel(-100), 0)
  props.rotation = { speed: 0.25, snap: false }
  near(wheel(0.5), Math.PI / 8000)
  near(wheel(4.25), (4.75 * Math.PI) / 4000)
  near(wheel(-1), (3.75 * Math.PI) / 4000)
  near(wheel(96.25), Math.PI / 40)
  assert.equal((shadow as Part).studs?.length, 1)
  at('pointerdown', 24, 60)
  at('pointerup', 24, 60)
  near(heading(placed), Math.PI / 40)
  assert.deepEqual(view.capture(), start)
  props.rotation = undefined
  // Multi-root groups keep their quarter-turn path.
  props.carry = { move: false, parts: [wire, { ...wire, id: 'other', z: 84 }] }
  let spun = -1
  props.spin = (turn) => {
    spun = turn
  }
  tick()
  canvas.dispatchEvent(Object.assign(new Event('wheel'), { deltaY: 100 }))
  tick()
  assert.equal(spun, 1)
  props.carry = undefined
  tick()
  // With no support under the pointer the ghost disappears and dragging
  // can look around while the same wire is still equipped.
  at('pointermove', -30, 60)
  assert.equal(shadow, null)
  at('pointerdown', -30, 60)
  at('pointermove', -25, 60)
  at('pointerup', -25, 60)
  assert.notEqual(view.capture()!.yaw, start.yaw)
  // Already hinged components can pick up their second joint on release.
  view.restore(start)
  props.tool = ''
  const beam = { ...wire, y: 0 }
  props.board = { ...board, parts: [{ ...beam, studs: [firstPivot(beam)] }] }
  props.readings = {}
  pick = { id: wire.id, point: new Vector3(54, 0, 60) }
  at('pointerdown', 54, 60)
  pick = null
  at('pointermove', 48, 42)
  at('pointerup', 48, 42)
  near(heading(placed), Math.atan2(3, 4))
  assert.equal(placed.studs?.length, 2)
  assert.equal(placed.grab, undefined)
  // Explicit edits address bottom pin 1 on the six-post wire, even though
  // the visible contact at this end has top index 5.
  props.selected = wire.id
  const yaw = 0.54
  const tilted = {
    ...beam,
    x: 24 + 30 * Math.cos(yaw),
    z: 60 - 30 * Math.sin(yaw),
    yaw,
    studs: [firstPivot(beam)],
  }
  props.board = { ...board, parts: [tilted] }
  const [, , freeX, freeZ] = anchorPoints(tilted)
  const edits: Board[] = []
  props.change = (next) => {
    edits.push(next)
    props.board = next
  }
  const click = (x: number, z: number) => {
    at('pointerdown', x, z)
    at('pointerup', x, z)
  }
  const disconnect = overlays.find((el) => el.className === 'disconnect-terminal')!
  const end = () => {
    pick = { id: wire.id, point: new Vector3(freeX, 5, freeZ) }
    click(freeX, freeZ)
    pick = null
  }
  end()
  assert.equal(disconnect.hidden, true)
  at('pointermove', 72, 24)
  assert.ok(shadow)
  near(heading(shadow), Math.atan2(3, 4))
  const escape = Object.assign(new Event('keydown', { cancelable: true }), { key: 'Escape' })
  root.dispatchEvent(escape)
  tick()
  assert.ok(escape.defaultPrevented)
  assert.equal(shadow, null)
  assert.equal(edits.length, 0)
  end()
  click(120, 96)
  assert.equal(edits.length, 0)
  at('pointermove', 72, 24)
  const proposal = shadow
  click(72, 24)
  assert.equal(edits.length, 1)
  assert.deepEqual(edits[0].parts[0], proposal)
  pick = { id: wire.id, point: new Vector3(72, 5, 24) }
  click(72, 24)
  assert.equal(disconnect.hidden, false)
  disconnect.onclick!(new Event('click') as PointerEvent)
  tick()
  assert.equal(edits.length, 2)
  assert.deepEqual(
    edits[1].parts[0].studs?.map((s) => s.pin),
    [0],
  )
  pick = { id: wire.id, point: new Vector3(24, 5, 60) }
  click(24, 60)
  assert.equal(disconnect.hidden, false)
  disconnect.onclick!(new Event('click') as PointerEvent)
  tick()
  assert.equal(edits[2].parts[0].loose, true)
  assert.equal(edits[2].parts[0].free, true)
  click(24, 60)
  pick = null
  click(24, 60)
  assert.equal(edits[3].parts[0].studs?.[0].pin, 0)
  assert.ok(!edits[3].parts[0].loose && !edits[3].parts[0].free)
  // Dragging a selected socket still draws wire without starting a socket edit.
  props.board = { ...board, parts: [{ ...beam, model: 'resistor', x: 36 }] }
  pick = { id: wire.id, point: new Vector3(24, 5, 60) }
  at('pointerdown', 24, 60)
  pick = null
  at('pointermove', 24, 96)
  at('pointerup', 24, 96)
  assert.ok(edits[4].parts.some((p) => p.model.startsWith('wire_')))
  assert.equal(disconnect.hidden, true)
  props.selected = null
  // M moves an already displaced loose board without losing its local grip.
  const loose = { ...panel, loose: true, panel: { ...defaultPanel, fixed: false } }
  props.board = { ...board, noBase: true, parts: [loose] }
  props.runtime = reconcile(props.board)
  const body = props.runtime.bodies[loose.id]
  body.position = [60, 0, 60]
  body.rotation = [0, Math.SQRT1_2, 0, Math.SQRT1_2]
  let moved: Part | undefined
  props.change = (b) => {
    moved = b.parts[0]
  }
  root.dispatchEvent(Object.assign(new Event('keydown'), { code: 'KeyM', key: 'm' }))
  pick = { id: loose.id, point: new Vector3(60, 0, 48) }
  at('pointerdown', 60, 48)
  pick = null
  at('pointermove', 72, 72)
  at('pointerup', 72, 72)
  root.dispatchEvent(Object.assign(new Event('keyup'), { code: 'KeyM', key: 'm' }))
  assert.ok(moved)
  near(heading(moved), Math.PI / 2)
  const [x, z] = panelOrigin(moved)
  near(x, 72)
  near(z, 84)
})

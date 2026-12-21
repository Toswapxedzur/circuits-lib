import { t } from './i18n'
import { message } from './messages'
import { reconcile } from './worldModel'
import { Box3, MathUtils, Plane, Raycaster, Vector2, Vector3 } from 'three'
import type { Renderer } from './render'
import { isExpansion, anchorPoints, invalidPlacementIndex, momentary, snap, toggled, visualBounds } from './board'
import { isOptic, opticYaw } from './opticalParts'
import type { Board, EditorProps, Part } from './types'
import { loadGraphics, type CameraPosition, type Graphics } from './viewSettings'

export type View = 'fit' | 'top' | 'closer' | 'farther'
export interface SceneProps extends EditorProps {
  shadows: boolean
  flying: boolean
}
const clamp = MathUtils.clamp
const up = new Vector3(0, 1, 0)
const point = (e: PointerEvent) => new Vector2(e.clientX, e.clientY)
interface Gesture {
  pointer: number
  start: Vector2
  prev: Vector2
  moved: boolean
  kind: 'press' | 'slide' | 'spin' | 'tilt' | 'move' | 'look' | 'pan' | 'place'
  part?: Part
  anchor?: Vector3
  last?: number
  control?: number
}

export function viewport(canvas: HTMLCanvasElement, r: Renderer, props: () => SceneProps) {
  const camera = r.camera
  let graphics = loadGraphics()
  r.setOptions({ graphics })
  const target = new Vector3(),
    ray = new Raycaster()
  const keys = new Set<string>(),
    pointers = new Map<number, Vector2>()
  let yaw = 0,
    elevation = 0,
    distance = 0,
    width = 0,
    height = 0
  let gesture: Gesture | undefined, hover: Vector2 | undefined
  let preview: ReturnType<typeof snap> | undefined
  let prev: SceneProps | undefined,
    frame = 0,
    last = performance.now(),
    dirty = true
  // A meter can be watched by holding it or hovering just the scale.
  const watch = document.createElement('output')
  watch.className = 'surface meter-watch'
  watch.hidden = true
  canvas.parentElement!.append(watch)
  const meter = (p?: Part) => p?.model === 'voltmeter' || p?.model === 'ammeter'
  let watched: Part | undefined,
    hasMeter = false
  function readMeter(s: SceneProps, refresh: boolean) {
    if (prev?.board.parts !== s.board.parts) hasMeter = s.board.parts.some(meter)
    if (!hasMeter || !hover || s.board.mode !== '3d' || s.tool) watched = undefined
    else if (meter(gesture?.part)) watched = gesture!.part
    else if (refresh) {
      const hit = r.pick(project(hover))
      watched = hit?.channel === 'scale' ? s.board.parts.find((p) => p.id === hit.id) : undefined
    }
    if (!watched || !hover) {
      if (!watch.hidden) watch.hidden = true
      return
    }
    if (watch.hidden) watch.hidden = false
    const reading = s.readings[watched.id]
    const voltage = watched.model === 'voltmeter'
    const value = !reading ? '—' : voltage ? reading.voltage.toFixed(3) : (reading.current * 1000).toFixed(2)
    const text = value + (voltage ? ' V' : ' mA')
    if (watch.textContent !== text) watch.textContent = text
    if (refresh) {
      watch.style.left = clamp(hover.x, 72, width - 72) + 'px'
      watch.style.top = (hover.y > 66 ? hover.y - 56 : hover.y + 20) + 'px'
    }
  }
  function position() {
    const offset = new Vector3().setFromSphericalCoords(distance, Math.PI / 2 - elevation, yaw)
    camera.position.copy(target).add(offset)
    camera.lookAt(target)
    camera.updateMatrixWorld()
    dirty = true
  }
  function fit(top = false) {
    const { board } = props()
    width = canvas.clientWidth
    height = canvas.clientHeight
    const aspect = width / Math.max(1, height)
    yaw = top ? 0 : aspect < 0.85 && board.cols > board.rows ? -1.47 : -0.27
    elevation = top ? Math.PI / 2 - 0.0001 : aspect < 0.85 ? 1.08 : 0.89
    camera.clearViewOffset()
    camera.fov = 36
    camera.near = 0.25
    camera.far = 300000
    camera.aspect = aspect
    camera.updateProjectionMatrix()
    // The first socket stays at the origin. A valid part can extend past a
    // half-pitch edge, especially on a single row or column.
    const bounds = new Box3(new Vector3(-6, -2, -6), new Vector3(board.cols * 12 - 6, 1, board.rows * 12 - 6))
    const point = new Vector3()
    for (const part of board.parts) {
      const box = visualBounds(part)
      bounds.expandByPoint(point.fromArray(box))
      bounds.expandByPoint(point.fromArray(box, 3))
    }
    bounds.getCenter(target)
    target.y = Math.max(2, target.y)
    distance = 1
    position()
    // Fit all corners, accounting for perspective and the floating controls.
    const k = Math.tan((camera.fov * Math.PI) / 360)
    const w = k * aspect * (width < 640 ? 0.94 : 0.89),
      h = k * clamp(1 - 205 / height, 0.48, 0.82)
    const inverse = camera.quaternion.clone().invert()
    const corners = []
    for (const x of [bounds.min.x, bounds.max.x])
      for (const z of [bounds.min.z, bounds.max.z])
        for (const y of [bounds.min.y, bounds.max.y]) {
          const corner = new Vector3(x, y, z)
          corners.push(corner)
          const p = point.copy(corner).sub(target).applyQuaternion(inverse)
          distance = Math.max(distance, p.z + Math.max(Math.abs(p.x) / w, Math.abs(p.y) / h))
        }
    position()
    // Perspective makes the front edge larger. Center the projected footprint.
    for (const corner of corners) corner.project(camera)
    const { x: centerX, y: centerY } = bounds.setFromPoints(corners).getCenter(point)
    camera.setViewOffset(width, height, (width * centerX) / 2, (-height * centerY) / 2, width, height)
  }
  function zoom(ratio: number) {
    distance = clamp(distance * ratio, 22, 190000)
    position()
  }
  function view(v: View) {
    if (v === 'fit' || v === 'top') fit(v === 'top')
    else zoom(v === 'closer' ? 0.81 : 1 / 0.81)
  }
  function capture(): CameraPosition | undefined {
    if (!width || !height || !distance || props().board.mode !== '3d') return
    const v = camera.view
    return {
      target: target.toArray(),
      distance,
      yaw,
      elevation,
      // Preserve the off-axis projection used by fit, even after resizing.
      offset: v?.enabled ? [v.offsetX / v.fullWidth, v.offsetY / v.fullHeight] : [0, 0],
    }
  }
  function restore(saved: CameraPosition) {
    if (!width || !height || props().board.mode !== '3d') return
    target.fromArray(saved.target)
    yaw = saved.yaw
    elevation = saved.elevation
    distance = saved.distance
    camera.setViewOffset(width, height, saved.offset[0] * width, saved.offset[1] * height, width, height)
    position()
  }
  function projectPoint(x: number, y: number, z: number): [number, number] | null {
    if (!width || !height || props().board.mode !== '3d') return null
    const p = new Vector3(x, y, z).project(camera)
    if (!(Math.max(Math.abs(p.x), Math.abs(p.y), Math.abs(p.z)) <= 1)) return null
    const rect = canvas.getBoundingClientRect()
    return [rect.left + ((p.x + 1) * rect.width) / 2, rect.top + ((1 - p.y) * rect.height) / 2]
  }
  function project(pos: Vector2) {
    const ndc = new Vector2((pos.x / width) * 2 - 1, 1 - (pos.y / height) * 2)
    ray.setFromCamera(ndc, camera)
    return ndc
  }
  function plane(y: number) {
    return ray.ray.intersectPlane(new Plane(up, -y), new Vector3())
  }
  function previewAt(pos: Vector2) {
    const { tool, board, turn, terminal } = props()
    const g = gesture
    if (g?.kind === 'move' && g.moved && g.part && !g.part.locked) {
      const latest = board.parts.find((p) => p.id === g.part!.id)
      if (
        !latest ||
        latest.locked ||
        latest.turn !== g.part.turn ||
        latest.x !== g.part.x ||
        latest.y !== g.part.y ||
        latest.z !== g.part.z
      )
        return
      project(pos)
      const p = g.part,
        at = plane(g.anchor!.y)
      if (!at) return
      const [x, z] = anchorPoints(p)
      return snap(board, p.model, x + at.x - g.anchor!.x, z + at.z - g.anchor!.z, p.turn, 0, p.id)
    }
    if (!tool || (g && g.kind !== 'place')) return
    const hit = r.pick(project(pos))
    const support = hit && board.parts.find((p) => p.id === hit.id)
    const at = plane(support ? support.y + 5 : 0)
    if (at) return snap(board, tool, at.x, at.z, turn, terminal)
  }
  function control(p: Part, value: number) {
    const { board, change } = props()
    change(
      { ...board, parts: board.parts.map((q) => (q.id === p.id ? { ...q, control: value } : q)) },
      momentary(p.model) ? 'momentary' : 'control-' + p.id,
    )
  }
  function measure(g: Gesture, pos: Vector2) {
    project(pos)
    const p = g.part!
    if (g.kind === 'spin') {
      const at = plane(g.anchor!.y)
      if (!at) return
      return Math.atan2(p.z - at.z, at.x - p.x)
    }
    if (g.kind === 'tilt') {
      // Intersect the actual plane swept out by the grabbed point on the housing.
      const angle = (p.turn * Math.PI) / 2
      const normal = new Vector3(1, 0, 0).applyAxisAngle(up, angle)
      if (Math.abs(ray.ray.direction.dot(normal)) < 0.001) return
      const sweep = new Plane().setFromNormalAndCoplanarPoint(normal, g.anchor!)
      const at = ray.ray.intersectPlane(sweep, new Vector3())
      if (!at) return
      const h = p.model === 'laser' ? 11.5 : p.model === 'electromagnet' ? 12.5 : 15.5
      at.sub(new Vector3(p.x, p.y + h, p.z)).applyAxisAngle(up, -angle)
      return Math.atan2(at.y, at.z)
    }
    // Closest point on the slider axis through the exact surface grab.
    const axis = new Vector3(1, 0, 0).applyAxisAngle(up, (p.turn * Math.PI) / 2)
    const { origin, direction } = ray.ray
    const delta = origin.clone().sub(g.anchor!)
    const dot = axis.dot(direction)
    if (Math.abs(dot) < 0.9999) return (delta.dot(axis) - dot * delta.dot(direction)) / (1 - dot * dot)
  }
  function cancel() {
    if (gesture?.kind === 'press') control(gesture.part!, 0)
    gesture = undefined
    hover = undefined
    preview = undefined
    dirty = true
  }
  function at(e: PointerEvent) {
    return props().flying ? new Vector2(width / 2, height / 2) : point(e)
  }
  function down(e: PointerEvent) {
    e.preventDefault()
    canvas.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId, point(e))
    if (pointers.size > 1) {
      cancel()
      return
    }
    const s = props(),
      start = at(e)
    const hit = r.pick(project(start))
    const p = s.board.parts.find((q) => q.id === hit?.id)
    const g: Gesture = { pointer: e.pointerId, start, prev: start, moved: false, kind: 'look' }
    if (e.button === 1 || e.shiftKey) g.kind = 'pan'
    else if (e.button === 0) {
      if (s.tool) g.kind = 'place'
      else if (p && hit) {
        g.part = p
        g.anchor = hit.point
        g.kind = p.loose || hit.channel === 'ejected' ? 'look' : 'move'
        if (!e.altKey && !p.loose) {
          if (momentary(p.model)) {
            g.kind = 'press'
            control(p, 1)
          }
          if (
            hit.channel === 'slide' ||
            hit.channel === 'tilt' ||
            hit.channel === 'yaw' ||
            (hit.channel === 'spin' && p.model === 'varres_clock')
          ) {
            g.kind = hit.channel === 'yaw' ? 'spin' : hit.channel
            g.control =
              hit.channel === 'yaw'
                ? (opticYaw(p) + 90) / 180
                : (p.control ?? (hit.channel === 'tilt' ? 25 / 65 : 0))
            g.last = measure(g, start)
          }
        }
      }
    }
    gesture = g
    hover = start
    dirty = true
  }
  function pan(dx: number, dy: number) {
    const scale = (2 * distance * Math.tan((camera.fov * Math.PI) / 360)) / height
    target.add(new Vector3(-dx, 0, -dy / Math.sin(elevation)).applyAxisAngle(up, yaw).multiplyScalar(scale))
    position()
  }
  function look(dx: number, dy: number, fly: boolean) {
    yaw -= dx * 0.005
    elevation = clamp(elevation + dy * 0.005, fly ? -1.54 : 0.13, 1.569)
    if (fly)
      target
        .copy(camera.position)
        .sub(new Vector3().setFromSphericalCoords(distance, Math.PI / 2 - elevation, yaw))
    position()
  }
  function move(e: PointerEvent) {
    const pos = at(e)
    hover = pos
    dirty = true
    if (pointers.size > 1 && pointers.has(e.pointerId)) {
      const [a, b] = pointers.values()
      pointers.set(e.pointerId, pos)
      const [c, d] = pointers.values()
      zoom(a.distanceTo(b) / Math.max(1, c.distanceTo(d)))
      pan((c.x + d.x - a.x - b.x) / 2, (c.y + d.y - a.y - b.y) / 2)
      return
    }
    if (pointers.has(e.pointerId)) pointers.set(e.pointerId, pos)
    const g = gesture
    if (props().flying) {
      look(e.movementX, e.movementY, true)
      return
    }
    if (!g || g.pointer !== e.pointerId) return
    if (!g.moved && pos.distanceTo(g.start) < 3) return
    g.moved = true
    const { x, y } = pos.clone().sub(g.prev)
    if (g.kind === 'look') look(x, y, false)
    else if (g.kind === 'pan') pan(x, y)
    else if (g.kind === 'slide' || g.kind === 'spin' || g.kind === 'tilt') {
      const value = measure(g, pos)
      if (value !== undefined && g.last !== undefined) {
        const delta = value - g.last
        const sweep = Math.atan2(Math.sin(delta), Math.cos(delta))
        const v =
          g.kind === 'slide'
            ? delta / (g.part!.model === 'varres_tee' ? 10 : 4)
            : sweep / MathUtils.degToRad(isOptic(g.part!.model) ? 180 : g.kind === 'spin' ? 90 : 65)
        g.control = clamp(g.control! + v, 0, 1)
        control(g.part!, g.control)
      }
      g.last = value
    }
    g.prev = pos
  }
  function upEvent(e: PointerEvent) {
    pointers.delete(e.pointerId)
    const g = gesture
    if (!g || g.pointer !== e.pointerId) return
    const { board, change, select, setTool, notice } = props()
    const p = g.part
    if (g.kind === 'place' || (g.kind === 'move' && g.moved)) {
      const result = previewAt(at(e))
      if (p?.locked) notice(t('Unlock this part to move it', '请先解锁元件再移动'))
      else if (result) {
        const next: Board = {
          ...board,
          parts: p
            ? board.parts.map((q) => (q.id === p.id ? result.part : q))
            : [...board.parts, result.part],
        }
        if (!result.valid) notice(message(result.reason!))
        else if (p && invalidPlacementIndex(next) >= 0)
          notice(t('A part above needs this support', '上方的元件需要此处支撑'))
        else {
          change(next)
          select(p?.id ?? null)
        }
      }
    } else if (p) {
      if (!p.loose && toggled(p.model))
        control(p, g.moved ? Number(g.control! > 0.5) : Number((p.control ?? 0) <= 0.5))
      if (g.kind === 'press') control(p, 0)
      select(p.id)
    } else if (!g.moved) {
      select(null)
      if (e.button === 2) setTool('')
    }
    gesture = undefined
    dirty = true
    if (e.pointerType === 'touch') hover = undefined
  }
  const events = new AbortController()
  const options = { signal: events.signal }
  canvas.addEventListener('pointerdown', down, options)
  canvas.addEventListener('pointermove', move, options)
  canvas.addEventListener('pointerup', upEvent, options)
  canvas.addEventListener(
    'pointercancel',
    (e) => {
      pointers.delete(e.pointerId)
      cancel()
    },
    options,
  )
  canvas.addEventListener(
    'pointerleave',
    () => {
      if (!gesture) hover = undefined
    },
    options,
  )
  canvas.addEventListener('contextmenu', (e) => e.preventDefault(), options)
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      if (!props().flying) zoom(Math.exp(clamp(e.deltaY * (e.deltaMode ? 0.04 : 0.0015), -1, 1)))
    },
    { ...options, passive: false },
  )
  window.addEventListener(
    'keydown',
    (e) => {
      if (e.isComposing || e.keyCode === 229) return
      keys.add(e.code)
      if (e.key === 'Escape') cancel()
    },
    options,
  )
  window.addEventListener('keyup', (e) => keys.delete(e.code), options)
  window.addEventListener(
    'blur',
    () => {
      keys.clear()
      pointers.clear()
      cancel()
    },
    options,
  )
  let scene: Board | undefined
  let dynamic = false
  function tick(now: number) {
    const s = props()
    const dt = Math.min(0.1, (now - last) / 1000)
    last = now
    if (s.board.mode === '3d' && canvas.clientWidth && canvas.clientHeight) {
      const reset =
        prev?.resetView !== s.resetView || scene?.cols !== s.board.cols || scene?.rows !== s.board.rows
      if (reset) {
        cancel()
        pointers.clear()
      }
      if (reset || width !== canvas.clientWidth || height !== canvas.clientHeight) fit()
      if (s.flying) {
        if (!prev?.flying) camera.clearViewOffset()
        const dir = (a: string, b: string) => Number(keys.has(a)) - Number(keys.has(b))
        target.add(
          new Vector3(dir('KeyD', 'KeyA'), dir('Space', 'ShiftLeft'), dir('KeyS', 'KeyW'))
            .applyAxisAngle(up, yaw)
            .multiplyScalar(60 * dt),
        )
        position()
        hover = new Vector2(width / 2, height / 2)
      }
      if (prev?.shadows !== s.shadows) r.setOptions({ shadows: s.shadows })
      if (!hover) preview = undefined
      else if (
        dirty ||
        prev?.board !== s.board ||
        prev?.tool !== s.tool ||
        prev?.turn !== s.turn ||
        prev?.terminal !== s.terminal
      )
        preview = previewAt(hover)
      if (!scene || reset || prev?.board !== s.board || (dynamic && prev?.runtime !== s.runtime)) {
        const runtime = s.runtime ?? reconcile(s.board)
        scene = { ...s.board, runtime }
        dynamic =
          Object.keys(runtime.bodies).length > 0 ||
          Object.keys(runtime.rotors).length > 0 ||
          s.board.parts.some((p) => isExpansion(p.model) || p.model === 'reed' || p.tripCurrent !== undefined)
      }
      r.draw(scene, s.readings, preview?.part ?? null, preview?.valid ?? false, s.selected, dt, s.running)
    }
    readMeter(s, dirty || prev?.board !== s.board || prev?.tool !== s.tool)
    dirty = false
    prev = s
    frame = requestAnimationFrame(tick)
  }
  frame = requestAnimationFrame(tick)
  return {
    view,
    capture,
    restore,
    projectPoint,
    get graphics() {
      return graphics
    },
    setGraphics(next: Graphics) {
      graphics = next
      r.setOptions({ graphics })
    },
    dispose() {
      watch.remove()
      events.abort()
      cancelAnimationFrame(frame)
      r.dispose()
    },
  }
}

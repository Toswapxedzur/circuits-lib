import {
  onStud,
  connector,
  fitsStuds,
  studPins,
  audioHost,
  flexible,
  leadOf,
  local,
  lengths,
  validLeads,
} from './cables'
import { carryParts } from './construction'
import { network } from './net'
import { contacts, devices } from './board'
import {
  drop,
  groupPlacement,
  transform,
  placement,
  wireRun,
  type Carry,
  type Placement,
} from './construction'
import { potentials, powerInfo, terminalAt, terminalInfo } from './probes'
import { t } from './i18n'
import { message } from './messages'
import { reconcile } from './worldModel'
import { Box3, MathUtils, Plane, Raycaster, Vector2, Vector3 } from 'three'
import type { Renderer } from './render'
import {
  isExpansion,
  anchorPoints,
  invalidPlacementIndex,
  momentary,
  snap,
  toggled,
  visualBounds,
} from './board'
import { isOptic, opticYaw } from './opticalParts'
import type { Board, EditorProps, Part } from './types'
import { loadGraphics, type CameraPosition, type Graphics } from './viewSettings'

export type View = 'focus' | 'fit' | 'top' | 'closer' | 'farther'
export interface SceneProps extends EditorProps {
  inside?: string
  isolated?: string[]
  enter?: (p: Part) => void
  place?: (parts: Part[]) => void
  placed?: () => void
  dragMembers?: (p: Part) => Part[]
  selectMany?: (ids: string[], add?: boolean) => void
  saveSlot?: (n: number, parts: Part[]) => void
  selection?: string[]
  pickItem?: (p: Part) => void
  inspect?: (p: Part, mode: 'body' | 'object' | 'terminal', pin: number, add: boolean) => void
  spin?: (turn: number) => void
  carry?: Carry
  source?: Part
  blocked?: boolean
  shadows: boolean
  flying: boolean
}
const clamp = MathUtils.clamp
const up = new Vector3(0, 1, 0)
const point = (e: PointerEvent) => new Vector2(e.clientX, e.clientY)
interface Gesture {
  hit?: NonNullable<ReturnType<Renderer['pick']>>
  pin?: number
  wire?: number[]
  pointer: number
  start: Vector2
  prev: Vector2
  moved: boolean
  add?: boolean
  replace?: boolean
  clone?: boolean
  drag?: Part[]
  turn?: number
  kind:
    | 'box'
    | 'toggle'
    | 'cable'
    | 'wire'
    | 'cell'
    | 'press'
    | 'slide'
    | 'spin'
    | 'tilt'
    | 'move'
    | 'look'
    | 'pan'
    | 'place'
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
  const shiftHeld = () => keys.has('ShiftLeft') || keys.has('ShiftRight')
  let gesture: Gesture | undefined, hover: Vector2 | undefined
  let preview: Placement | undefined
  let prev: SceneProps | undefined,
    frame = 0,
    last = performance.now(),
    dirty = true
  let externalItem: { x: number; y: number; model: string; parts?: Part[] } | undefined
  let externalParts: Part[] | undefined
  let stack = 0,
    layer: number | undefined
  const box = document.createElement('div')
  box.className = 'select-box'
  box.hidden = true
  canvas.parentElement!.append(box)
  function external(item?: typeof externalItem) {
    if (item?.parts !== externalItem?.parts)
      externalParts = item?.parts ? carryParts(item.parts, false).parts : undefined
    externalItem = item
    hover = item ? new Vector2(item.x, item.y) : undefined
    dirty = true
  }
  function externalDrop() {
    if (!externalItem || !hover) return false
    const result = previewAt(hover)
    if (!result?.valid) {
      if (result?.reason) props().notice(message(result.reason))
      return false
    }
    props().change(drop(props().board, result.group ?? [result.part]))
    return true
  }
  function cycleStack() {
    if (!hover || gesture || props().tool) return
    const hit = r.pick(project(hover), undefined, ++stack)
    if (hit) props().select(hit.id)
    dirty = true
  }
  const hints = document.createElement('div')
  hints.className = 'board-hints'
  canvas.parentElement!.append(hints)
  let highlight: ReturnType<Renderer['pick']>
  let nodes: ReturnType<typeof potentials> | undefined
  let net: string[] = []
  function hintsAt(s: SceneProps, refresh: boolean) {
    if (!refresh && prev?.readings === s.readings) return
    if (prev?.board !== s.board || prev?.readings !== s.readings) nodes = undefined
    if (refresh)
      highlight = hover && !s.tool && !gesture && !s.blocked ? r.pick(project(hover), undefined, stack) : null
    net = []
    let used = 0
    function tag(text: string, x: number, y: number, kind = '') {
      let el = hints.children[used++] as HTMLElement
      if (!el) {
        el = document.createElement('output')
        hints.append(el)
      }
      el.className = kind
      el.textContent = text
      el.style.left = clamp(x, kind === 'post' ? 0 : 85, width - (kind === 'post' ? 0 : 85)) + 'px'
      el.style.top = clamp(y, 0, height - 16) + 'px'
    }
    if (preview && hover && gesture?.kind === 'cable') {
      if (!preview.valid) tag(message(preview.reason!), hover.x, hover.y - 38)
    } else if (preview && hover) {
      // Short construction guides through the actual placement anchor.
      const [gx, gz] = anchorPoints(preview.part)
      const gy = preview.part.y + 1
      for (const [dx, dz] of [
        [24, 0],
        [0, 24],
      ]) {
        const a = projectPoint(gx - dx, gy, gz - dz),
          b = projectPoint(gx + dx, gy, gz + dz)
        if (!a || !b) continue
        tag('', a[0], a[1], 'guide')
        const line = hints.children[used - 1] as HTMLElement
        line.style.setProperty('--angle', Math.atan2(b[1] - a[1], b[0] - a[0]) + 'rad')
        line.style.setProperty('--length', Math.hypot(b[1] - a[1], b[0] - a[0]) + 'px')
      }
      for (const part of preview.group ?? [preview.part]) {
        const pins = flexible(part) ? studPins(part) : contacts(part, false)
        for (let j = 0; j < pins.length; j += 2) {
          const pt = projectPoint(pins[j], part.y + 5, pins[j + 1])
          if (pt && preview.valid) tag('', pt[0], pt[1], 'post')
        }
      }
      tag(
        preview.valid
          ? t('Layer ', '层 ') + (1 + Math.round(preview.part.y / 5)) + ' · ' + preview.part.turn * 90 + '°'
          : message(preview.reason!),
        hover.x,
        hover.y - 38,
      )
    } else if (highlight && hover) {
      const p = s.board.parts.find((p) => p.id === highlight!.id)
      if (p) {
        const pin = terminalAt(p, highlight.point),
          r = s.readings[p.id]
        const text =
          pin >= 0
            ? terminalInfo(
                p,
                pin,
                s.board,
                (nodes ??= potentials({ ...s.board, runtime: s.runtime }, s.readings)),
              )
            : highlight.channel === 'scale' && r
              ? p.model === 'voltmeter'
                ? r.voltage.toFixed(3) + ' V'
                : (r.current * 1000).toFixed(2) + ' mA'
              : powerInfo(p, s.readings)
        if (text && p.id !== s.selected) tag(text, hover.x, hover.y - 38)
      }
    }
    if (keys.has('AltLeft') || keys.has('AltRight')) {
      const host = s.board.parts.find((p) => p.id === highlight?.id)
      if (host && highlight) {
        const pin = terminalAt(host, highlight.point)
        if (pin >= 0) net = network(devices(s.board, false, false), true)(host.id, pin).split(' ')
      }
      for (const p of s.board.parts) {
        const label = powerInfo(p, s.readings)
        const pt = label && projectPoint(p.x, visualBounds(p)[4] + 1, p.z)
        if (pt) tag(label, pt[0], pt[1], 'probe')
      }
    }
    while (hints.childElementCount > used) hints.lastElementChild!.remove()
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
  let zoomTarget: number | undefined
  function zoom(ratio: number) {
    zoomTarget = clamp((zoomTarget ?? distance) * ratio, 22, 190000)
  }
  function view(v: View) {
    if (v === 'focus' || v === 'top' || v === 'fit') zoomTarget = undefined
    if (v === 'focus') {
      const { board, selected, selection } = props()
      const parts = board.parts.filter((q) => q.id === selected || selection?.includes(q.id))
      if (!parts.length) return fit()
      const box = new Box3()
      for (const p of parts) {
        const bounds = visualBounds(p)
        box.expandByPoint(new Vector3().fromArray(bounds))
        box.expandByPoint(new Vector3().fromArray(bounds, 3))
      }
      box.getCenter(target)
      distance = Math.max(40, (box.getSize(new Vector3()).length() * 2.3) / Math.min(1, camera.aspect))
      camera.clearViewOffset()
      camera.updateProjectionMatrix()
      position()
    } else if (v === 'fit' || v === 'top') fit(v === 'top')
    else zoom(v === 'closer' ? 0.81 : 1 / 0.81)
  }
  function capture(): CameraPosition | undefined {
    if (!width || !height || !distance || props().board.mode !== '3d') return
    const v = camera.view
    return {
      target: target.toArray(),
      distance: zoomTarget ?? distance,
      yaw,
      elevation,
      // Preserve the off-axis projection used by fit, even after resizing.
      offset: v?.enabled ? [v.offsetX / v.fullWidth, v.offsetY / v.fullHeight] : [0, 0],
    }
  }
  function restore(saved: CameraPosition) {
    if (!width || !height || props().board.mode !== '3d') return
    zoomTarget = undefined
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
  function previewAt(pos: Vector2): Placement | undefined {
    const s = props(),
      board = s.board,
      tool = externalItem?.model ?? s.tool,
      turn = externalItem ? (externalParts?.[0].turn ?? 0) : s.turn,
      terminal = externalItem ? 0 : s.terminal
    const g = gesture
    if (g?.moved && g.part && g.kind === 'wire') {
      project(pos)
      const at = plane(g.part.y + 5)
      const pins = contacts(g.part, true),
        i = g.pin! * 2
      return at ? wireRun(board, pins[i], pins[i + 1], at.x, at.z) : undefined
    }
    if (g?.kind === 'cable' && g.moved && g.part) {
      const p = g.part
      if (p.locked || !board.parts.includes(p)) return
      const [kind, key] = g.hit!.channel!.split(':'),
        i = Number(key)
      const hit = r.pick(project(pos), p.id)
      const host = hit && board.parts.find((q) => q.id === hit.id)
      const lead = structuredClone(leadOf(p)),
        plug = p.model === 'audio' && i === 0
      const pin = host && hit ? terminalAt(host, hit.point) : -1
      const point = hit?.point.clone() ?? plane(kind === 'end' ? 2 : Math.max(0.55, g.anchor!.y))
      if (!point) return
      if (hit) point.y += kind === 'end' ? 1.5 : 0.55
      const at = local(p, point)
      if (kind === 'end') {
        const connect =
          host &&
          !host.loose &&
          !(p.model === 'audio' && i === 1) &&
          (plug ? audioHost(host) && pin < 0 : pin >= 0)
        const ground = plane(1)
        if (connect) lead.ends[i] = { at, target: host.id, pin: plug ? -1 : pin }
        else if (ground && connector(p, i) && (!host || flexible(host)))
          lead.ends[i] = onStud(p, ground.x, ground.z)
        else lead.ends[i] = { at }
      } else {
        lead.bends ??= Array(lengths(p).length).fill(null)
        lead.bends![i] = at
      }
      const part = { ...p, lead }
      if (!fitsStuds(board, part))
        return { part, valid: false, reason: 'Align all terminals with board posts' }
      const valid = validLeads(board, [part]) < 0
      return { part, valid, reason: valid ? undefined : t('Beyond cable length', '超过线长') }
    }
    if (g?.kind === 'move' && g.moved && g.part && (g.clone || !g.part.locked)) {
      const latest = board.parts.find((p) => p.id === g.part!.id)
      if (
        !latest ||
        (latest.locked && !g.clone) ||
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
      const group = g.drag ?? [p]
      if (!g.clone && group.some((q) => q.locked || !board.parts.includes(q))) return
      if (group.some((q) => q.loose)) return
      const dx = x + at.x - g.anchor!.x,
        dz = z + at.z - g.anchor!.z
      if (group.length === 1 && !g.clone && layer === undefined && p.y === 0 && !flexible(p)) {
        const result = snap(board, p.model, dx, dz, g.turn ?? p.turn, 0, p.id)
        if (result.valid && validLeads(drop(board, [result.part])) >= 0)
          return { ...result, valid: false, reason: t('Beyond cable length', '超过线长') }
        return result
      }
      return groupPlacement(
        board,
        transform(group, dx, dz, g.turn ?? p.turn).map((q) => ({ ...q, y: q.y + (layer ?? p.y) - p.y })),
      )
    }
    if (!tool || (g && g.kind !== 'place')) return
    const hit = r.pick(project(pos))
    const support = hit && board.parts.find((p) => p.id === hit.id)
    const at = plane(layer ?? (support ? support.y + 5 : 0))
    if (!at) return
    const carry = externalItem
        ? externalParts
          ? { parts: externalParts, move: false }
          : undefined
        : s.carry,
      source = externalItem ? undefined : s.source
    if (carry) {
      if (carry.move && carry.parts.some((p) => !board.parts.includes(p))) return
      const parts = transform(carry.parts, at.x, at.z, turn, terminal)
      const lowest = Math.min(...parts.map((q) => q.y))
      const dy =
        layer !== undefined
          ? layer - lowest
          : lowest === 0 && support && !parts.some((p) => p.lead?.ends.some((e) => e.stud))
            ? snap(board, parts[0].model, at.x, at.z, turn, terminal).part.y
            : 0
      return groupPlacement(board, dy ? parts.map((q) => ({ ...q, y: q.y + dy })) : parts)
    }
    if (g?.wire && g.moved && !g.replace) {
      const run = wireRun(board, g.wire[0], g.wire[1], at.x, at.z)
      if (run) return run
    }
    if (
      (g?.replace || keys.has('AltLeft') || keys.has('AltRight')) &&
      support &&
      !support.locked &&
      !support.loose &&
      !support.fibre &&
      !support.driver &&
      !support.lead
    ) {
      const [a, b] = anchorPoints(support)
      const replacement = placement(
        { ...board, parts: board.parts.filter((q) => q !== support) },
        tool,
        a,
        b,
        support.turn,
        0,
        source,
      ).part
      const candidate = { ...replacement, id: support.id, y: support.y, group: support.group }
      const matches = (top: boolean) =>
        JSON.stringify(contacts(candidate, top)) === JSON.stringify(contacts(support, top))
      if (matches(false) && matches(true) && contacts(candidate, false).length) {
        const result = groupPlacement(board, [candidate])
        return result
      }
      return { part: candidate, valid: false, reason: t('Different terminals', '接线柱不匹配') }
    }
    const result = placement(board, tool, at.x, at.z, turn, terminal, source)
    if (layer !== undefined && !flexible(result.part))
      return groupPlacement(board, [{ ...result.part, y: layer }])
    return result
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
    box.hidden = true
    canvas.parentElement?.classList?.remove('moving-item')
    layer = undefined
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
    if (e.button !== 0 && e.button !== 1) return
    e.preventDefault()
    // Return keyboard control to the board after clicking a toolbar button.
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    canvas.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId, point(e))
    if (pointers.size > 1) {
      cancel()
      return
    }
    const s = props(),
      start = at(e)
    const hit = r.pick(project(start), undefined, stack)
    const p = s.board.parts.find((q) => q.id === hit?.id)
    const g: Gesture = { pointer: e.pointerId, start, prev: start, moved: false, kind: 'look' }
    g.hit = hit ?? undefined
    g.add = e.ctrlKey || e.metaKey
    if (e.button === 0 && g.add) {
      g.kind = p ? 'toggle' : 'box'
      g.part = p
    } else if (e.button === 1 || e.shiftKey) g.kind = 'pan'
    else if (e.button === 0) {
      if (s.tool) {
        g.kind = 'place'
        g.replace = e.altKey
        if (/^wire_[1-7]$/.test(s.tool) && !s.carry) {
          const shadow = previewAt(start)
          if (shadow) g.wire = anchorPoints(shadow.part).slice(2 * s.terminal, 2 * s.terminal + 2)
        }
      } else if (p && hit) {
        g.part = p
        g.anchor = hit.point
        g.kind = p.loose || hit.channel === 'ejected' ? 'look' : 'move'
        g.pin = terminalAt(p, hit.point)
        g.clone = e.altKey
        const members = s.dragMembers?.(p) ?? [p]
        const ordered = [p, ...members.filter((q) => q !== p)]
        g.drag = g.clone ? carryParts(ordered, false, s.board.parts).parts : ordered
        if (g.clone && !p.loose) g.kind = 'move'
        if (
          !keys.has('KeyM') &&
          !e.altKey &&
          !p.loose &&
          (!p.group || p.group === s.inside) &&
          members.length === 1
        ) {
          if (flexible(p) && hit.channel) g.kind = 'cable'
          else if (g.pin >= 0 && !p.model.startsWith('wire_')) g.kind = 'wire'
          else if (hit.channel === 'ejected' || (p.model === 'battery' && hit.channel === 'raised'))
            g.kind = 'cell'
        }
        if (!keys.has('KeyM') && !e.altKey && !p.loose && hit.channel) {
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
    if (!gesture && hover && hover.distanceTo(pos) > 0) stack = 0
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
    // A click still places the held part. Dragging orbits without dropping
    // it, except for a deliberate straight-wire run.
    if (g.kind === 'place' && !g.wire) g.kind = 'look'
    if (g.kind === 'toggle') g.kind = 'box'
    g.moved = true
    const { x, y } = pos.clone().sub(g.prev)
    if (g.kind === 'box') {
      box.hidden = false
      Object.assign(box.style, {
        left: Math.min(pos.x, g.start.x) + 'px',
        top: Math.min(pos.y, g.start.y) + 'px',
        width: Math.abs(pos.x - g.start.x) + 'px',
        height: Math.abs(pos.y - g.start.y) + 'px',
      })
    }
    if (['move', 'cable', 'wire', 'cell'].includes(g.kind))
      canvas.parentElement?.classList?.add('moving-item')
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
    if (
      g.moved &&
      e.button === 0 &&
      document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-slot="0"],.float,.part-library')
    ) {
      cancel()
      return
    }
    if (g.kind === 'place' && !props().tool) {
      cancel()
      return
    }
    const { board, change, select, notice } = props()
    const p = g.part
    box.hidden = true
    canvas.parentElement?.classList?.remove('moving-item')
    const slot = Number(
      document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-slot]')?.dataset.slot,
    )
    if (slot && p && g.moved && ['move', 'wire', 'cell', 'cable'].includes(g.kind)) {
      props().saveSlot?.(slot, props().dragMembers?.(p) ?? [p])
    } else if (g.kind === 'toggle' && p) {
      props().inspect?.(p, 'body', -1, true)
    } else if (g.kind === 'box') {
      const end = at(e),
        ids = board.parts
          .filter((q) => {
            const c = projectPoint(q.x, q.y + 3, q.z)
            return (
              g.moved &&
              c &&
              (c[0] - end.x) * (c[0] - g.start.x) <= 0 &&
              (c[1] - end.y) * (c[1] - g.start.y) <= 0 &&
              (!props().isolated || props().isolated!.includes(q.id))
            )
          })
          .map((q) => q.id)
      props().selectMany?.(ids, g.add)
    } else if (g.clone && p && !g.moved) {
      props().pickItem?.(p)
    } else if (g.kind === 'cell' && p && g.moved && !p.locked) {
      change(drop(board, [{ ...p, ejected: !p.ejected }]))
    } else if (g.kind === 'pan' && !g.moved && g.hit) {
      const part = board.parts.find((q) => q.id === g.hit!.id)
      if (part && e.button === 1) props().pickItem?.(part)
      else if (part && e.shiftKey) props().inspect?.(part, 'body', -1, true)
    } else if (g.kind === 'place' || (['move', 'wire', 'cable'].includes(g.kind) && g.moved)) {
      const result = previewAt(at(e))
      if (p?.locked && !g.clone) notice(t('Unlock this part to move it', '请先解锁元件再移动'))
      else if (result) {
        const next = drop(board, result.group ?? [result.part])
        if (!result.valid) notice(message(result.reason!))
        else {
          change(next)
          if (props().carry) props().placed?.()
          if (g.clone) props().selectMany?.((result.group ?? [result.part]).map((q) => q.id))
          else if (!p || g.kind === 'wire') select(null)
          else if (!props().selection?.includes(p.id)) select(p.id)
        }
      }
    } else if (p) {
      if (!board.parts.some((q) => q.id === p.id)) {
        cancel()
        return
      }
      if (!p.loose && toggled(p.model) && g.hit?.channel)
        control(p, g.moved ? Number(g.control! > 0.5) : Number((p.control ?? 0) <= 0.5))
      if (g.kind === 'press') control(p, 0)
      if (!g.moved) {
        if (g.kind === 'press' || (toggled(p.model) && g.hit?.channel)) select(null)
        else
          props().inspect?.(
            p,
            (g.pin ?? -1) >= 0 ? 'terminal' : g.hit?.channel ? 'object' : 'body',
            g.pin ?? -1,
            false,
          )
      }
    } else if (!g.moved) {
      select(null)
    }
    gesture = undefined
    layer = undefined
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
      if (!gesture) {
        hover = undefined
        dirty = true
      }
    },
    options,
  )
  canvas.addEventListener(
    'dblclick',
    (e) => {
      if (props().tool || e.button !== 0 || props().flying) return
      const hit = r.pick(project(new Vector2(e.clientX, e.clientY)))
      if (hit) {
        const p = props().board.parts.find((q) => q.id === hit.id)
        if (p?.group && p.group !== props().inside) props().enter?.(p)
        else if (p?.lead && hit.channel?.startsWith('bend:') && !p.locked) {
          const lead = { ...p.lead, bends: undefined }
          props().change(drop(props().board, [{ ...p, lead }]))
        }
        return
      }
      const center = plane(0)
      if (center) {
        target.copy(center)
        camera.clearViewOffset()
        camera.updateProjectionMatrix()
        position()
      }
    },
    options,
  )
  let wheel = 0,
    lastWheel = 0
  canvas.addEventListener('contextmenu', (e) => e.preventDefault(), options)
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      if (e.shiftKey && (props().tool || gesture?.kind === 'move')) {
        layer = clamp((layer ?? preview?.part.y ?? 0) - 5 * Math.sign(e.deltaY), 0, 500)
        dirty = true
      } else if ((props().tool || gesture?.kind === 'move') && !e.ctrlKey && !e.metaKey && !props().flying) {
        const now = performance.now()
        if (now - lastWheel > 170 || wheel * e.deltaY < 0) wheel = 0
        lastWheel = now
        wheel += e.deltaY * (e.deltaMode ? 32 : 1)
        if (Math.abs(wheel) >= 36) {
          if (gesture?.kind === 'move') {
            gesture.turn = ((gesture.turn ?? gesture.part!.turn) + Math.sign(wheel) + 4) % 4
            dirty = true
          } else props().spin?.((props().turn + Math.sign(wheel) + 4) % 4)
          wheel = 0
        }
      } else if (!props().flying) zoom(Math.exp(clamp(e.deltaY * (e.deltaMode ? 0.04 : 0.0015), -1, 1)))
    },
    { ...options, passive: false },
  )
  window.addEventListener(
    'keydown',
    (e) => {
      if (e.isComposing || e.keyCode === 229) return
      if (e.key === 'Escape') cancel()
      if (
        props().blocked ||
        props().board.mode !== '3d' ||
        e.ctrlKey ||
        e.metaKey ||
        (e.target instanceof Element && e.target.closest('input,select,textarea,[contenteditable]'))
      )
        return
      if (e.code === 'Space') {
        if (e.target instanceof Element && e.target.closest('button,summary,[role=button]')) return
        e.preventDefault()
      }
      keys.add(e.code)
      dirty = true
    },
    options,
  )
  window.addEventListener(
    'keyup',
    (e) => {
      keys.delete(e.code)
      dirty = true
    },
    options,
  )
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
  let optical: Board | undefined,
    previousScene: Board | undefined,
    previewKey = ''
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
      if (reset) zoomTarget = undefined
      if (zoomTarget !== undefined) {
        const factor =
          typeof matchMedia === 'undefined' || matchMedia('(prefers-reduced-motion: reduce)').matches
            ? 1
            : 1 - Math.exp(-dt * 25)
        distance += (zoomTarget - distance) * factor
        if (Math.abs(zoomTarget - distance) < 0.05) {
          distance = zoomTarget
          zoomTarget = undefined
        }
        position()
      }
      if (s.blocked || document.activeElement?.matches('input,textarea,select,[contenteditable]'))
        keys.clear()
      const space = keys.has('Space')
      // Shift alone is reserved for panning and layer changes outside flight.
      const vertical = shiftHeld() ? (space || s.flying ? -1 : 0) : Number(space)
      if (!s.flying && !s.blocked) {
        const x = Number(keys.has('KeyD')) - Number(keys.has('KeyA')),
          z = Number(keys.has('KeyS')) - Number(keys.has('KeyW'))
        if (vertical) {
          target.y += vertical * dt * distance * Math.tan((camera.fov * Math.PI) / 360) * 1.16
          position()
        }
        if (x || z) pan(-x * height * dt * 0.58, -z * height * dt * 0.58)
      }
      if (s.flying) {
        if (!prev?.flying) camera.clearViewOffset()
        const dir = (a: string, b: string) => Number(keys.has(a)) - Number(keys.has(b))
        target.add(
          new Vector3(dir('KeyD', 'KeyA'), vertical, dir('KeyS', 'KeyW'))
            .applyAxisAngle(up, yaw)
            .multiplyScalar(60 * dt),
        )
        position()
        hover = new Vector2(width / 2, height / 2)
      }
      if (prev?.shadows !== s.shadows) r.setOptions({ shadows: s.shadows })
      if (!hover || (s.blocked && !externalItem)) preview = undefined
      else if (
        dirty ||
        prev?.board !== s.board ||
        prev?.tool !== s.tool ||
        prev?.turn !== s.turn ||
        prev?.source !== s.source ||
        prev?.carry !== s.carry ||
        prev?.blocked !== s.blocked ||
        prev?.terminal !== s.terminal
      )
        preview = previewAt(hover)
      if (
        !scene ||
        reset ||
        prev?.isolated !== s.isolated ||
        prev?.board !== s.board ||
        (dynamic && prev?.runtime !== s.runtime)
      ) {
        const runtime = s.runtime ?? reconcile(s.board)
        scene = { ...s.board, runtime }
        if (s.isolated) {
          const ids = new Set(s.isolated)
          for (const q of scene.parts)
            if (ids.has(q.id)) for (const e of q.lead?.ends ?? []) if (e.target) ids.add(e.target)
          scene.parts = scene.parts.filter((q) => ids.has(q.id))
        }
        dynamic =
          !!runtime.cords ||
          Object.keys(runtime.bodies).length > 0 ||
          Object.keys(runtime.rotors).length > 0 ||
          s.board.parts.some((p) => isExpansion(p.model) || p.model === 'reed' || p.tripCurrent !== undefined)
      }
      const pending = preview?.valid ? (preview.group ?? [preview.part]) : []
      if (pending.some((p) => isOptic(p.model) || /^(panel_|tube_|collimator)/.test(p.model))) {
        const key = pending.map((p) => [p.model, p.x, p.y, p.z, p.turn, p.control].join('/')).join('|')
        if (
          key !== previewKey ||
          scene !== previousScene ||
          prev?.carry !== s.carry ||
          prev?.source !== s.source
        ) {
          optical = drop(scene, pending)
          previousScene = scene
          previewKey = key
        }
      } else {
        optical = undefined
        previewKey = ''
      }
      hintsAt(
        s,
        dirty ||
          prev?.selected !== s.selected ||
          prev?.board !== s.board ||
          prev?.tool !== s.tool ||
          prev?.turn !== s.turn ||
          prev?.blocked !== s.blocked ||
          prev?.terminal !== s.terminal,
      )
      r.draw(
        scene,
        s.previewReadings ?? s.readings,
        preview?.part ?? null,
        preview?.valid ?? false,
        s.selected,
        dt,
        s.running,
        {
          optical,
          group: preview?.group,
          selection: net.length ? [...new Set([...(s.selection ?? []), ...net])] : s.selection,
          hover: highlight ?? undefined,
        },
      )
    }

    dirty = false
    prev = s
    frame = requestAnimationFrame(tick)
  }
  frame = requestAnimationFrame(tick)
  return {
    view,
    external,
    externalDrop,
    cycleStack,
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
      hints.remove()
      box.remove()
      events.abort()
      cancelAnimationFrame(frame)
      r.dispose()
    },
  }
}

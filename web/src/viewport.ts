import {
  endPoint,
  rotateEnd,
  connector,
  fitsStuds,
  audioHost,
  flexible,
  leadOf,
  local,
  lengths,
  validLeads,
} from './cables'
import { bayYaw, groundY, supportHeight } from './scenery'
import { HandCrank } from './handCrank'
import { CameraMotion } from './cameraMotion'
import { blockedEdit } from './clearance'
import { initialPlate, defaultPanel } from './panels'
import { panelAlongRay, reshape } from './panelPlacement'
import { uid } from './worlds'
import { heldPlacement, placeAlongRay, clipAlongRay, attachmentFrame } from './placementRay'
import { carrier } from './bodyLoads'
import { aimGrab, beginGrab } from './grab'
import {
  coverOn,
  sealedCell,
  mountIndex,
  mountAnchor,
  availableSocket,
  fibrePort,
  fibreChoice,
  mountChoice,
  guided,
  needsMount,
  settleMounts,
  type Guidance,
} from './mounts'
import { deckLoads } from './motionMount'
import { carryParts } from './construction'
import { contactKeys, jointNode, topPinKey } from './contactPlane'
import { studAtRay } from './studRay'
import { connectTerminal, disconnectTerminal, terminalSeats } from './terminalEdit'
import { faceMatrix } from './panelPose'
import { bottomSocket, firstPivot, PivotDrag, previewScene } from './pivotDrag'
import type { RotationSettings } from './rotationSettings'
import { isPivotBody, heading, wrapYaw } from './studTypes'
import { network } from './net'
import { contacts, devices } from './board'
import { drop, groupPlacement, placement, wireRun, type Carry, type Placement } from './construction'
import { potentials, powerInfo, terminalAt, terminalInfo } from './probes'
import { t } from './i18n'
import { message } from './messages'
import { cellPose, poseOf, reconcile } from './worldModel'
import { Box3, MathUtils, Matrix3, Plane, Raycaster, Vector2, Vector3 } from 'three'
import type { Renderer } from './render'
import { isExpansion, anchorPoints, momentary, toggled, visualBounds } from './board'
import { isOptic, opticYaw } from './opticalParts'
import type { Board, EditorProps, Part, StudJoint } from './types'
import { loadGraphics, type CameraPosition, type Graphics } from './viewSettings'

import { framePlayer, playerPose, type Perspective, type PlayerPose } from './player'
export type View = 'horizon' | 'focus' | 'fit' | 'top'
export interface SceneProps extends EditorProps {
  perspective?: Perspective
  skin?: number
  presence?: (p: PlayerPose) => void
  players?: Record<string, PlayerPose>
  hideHints?: boolean
  editTerminals?: boolean
  tick?: number
  speed?: number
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
  crank?: (id: string, rate: number) => void
  dragging?: (active: boolean) => void
  rotateKey?: string
  zoomKey?: string
  zoomPreview?: boolean
  rotation?: RotationSettings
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
  wire?: { origin: Part; pins: number[] }
  pivot?: PivotDrag
  sweep?: { at: Vector2; resume?: Vector2 }
  yaw?: number
  pointer: number
  start: Vector2
  prev: Vector2
  moved: boolean
  add?: boolean
  replace?: boolean
  clone?: boolean
  drag?: Part[]
  turn?: number
  rotated?: boolean
  mountOffset?: Vector3
  hand?: ReturnType<typeof beginGrab>
  sent?: number
  fibreStart?: string
  rewiring?: string
  originalTarget?: string
  kind:
    | 'stud'
    | 'grab'
    | 'fibre'
    | 'box'
    | 'toggle'
    | 'cable'
    | 'wire'
    | 'cell'
    | 'press'
    | 'crank'
    | 'slide'
    | 'spin'
    | 'tilt'
    | 'move'
    | 'look'
    | 'pan'
    | 'place'
  part?: Part
  anchor?: Vector3
  faceAnchor?: Vector3
  last?: number
  control?: number
}

export function viewport(canvas: HTMLCanvasElement, r: Renderer, props: () => SceneProps) {
  const camera = r.camera
  const eye = new Vector3()
  const perspective = () => props().perspective ?? 'first'
  const travel = new CameraMotion()
  const crank = new HandCrank((id, rate) => props().crank?.(id, rate))
  const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)')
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
  let zoomCode: string | undefined
  const altHeld = () => keys.has('AltLeft') || keys.has('AltRight')
  const shiftHeld = () => keys.has('ShiftLeft') || keys.has('ShiftRight')
  let gesture: Gesture | undefined, hover: Vector2 | undefined
  let guidance: Guidance | undefined,
    fibreFirst: string | undefined,
    rollOffset = 0
  let preview: Placement | undefined
  let release: Part[] | undefined
  let prev: SceneProps | undefined,
    frame = 0,
    last = performance.now(),
    dirty = true
  let toolYaw: number | undefined
  let externalTurn = 0,
    depthIndex = 0
  let externalItem: { grab?: Vector3; x: number; y: number; model: string; parts?: Part[] } | undefined
  let externalParts: Part[] | undefined
  let plateId = uid()
  let stack = 0,
    layer: number | undefined
  const box = document.createElement('div')
  box.className = 'select-box'
  box.hidden = true
  canvas.parentElement!.append(box)
  function external(item?: typeof externalItem) {
    if (!item || !externalItem) {
      depthIndex = 0
      rollOffset = 0
      layer = undefined
      toolYaw = undefined
      externalTurn = item?.parts?.[0].turn ?? 0
    }
    if (item?.parts !== externalItem?.parts)
      externalParts = item?.parts ? carryParts(item.parts, false).parts : undefined
    externalItem = item
    hover = item ? new Vector2(item.x, item.y) : undefined
    dirty = true
  }
  function externalDrop() {
    if (!externalItem || !hover) return false
    const result = previewAt(hover)
    if (externalItem.model === 'fiber') {
      if (!connectFibre()) return false
      if (fibreFirst) props().setTool('fiber')
      return true
    }
    if (!result?.valid) {
      if (!result && guidance) props().notice(guidance.label)
      if (result?.reason) props().notice(message(result.reason))
      return false
    }
    if (result.part.id === plateId) plateId = uid()
    release = result.group ?? [result.part]
    props().change(drop(props().board, release))
    return true
  }
  function cycleStack() {
    if (!hover) return
    if (
      externalItem ||
      props().tool ||
      gesture?.kind === 'move' ||
      gesture?.kind === 'cable' ||
      gesture?.kind === 'fibre' ||
      gesture?.kind === 'grab'
    ) {
      depthIndex++
      layer = undefined
      dirty = true
      return
    }
    if (gesture) return
    const hit = r.pick(project(hover), undefined, ++stack)
    if (hit) props().select(hit.id)
    dirty = true
  }
  const hints = document.createElement('div')
  hints.className = 'board-hints'
  canvas.parentElement!.append(hints)
  const disconnect = document.createElement('button')
  disconnect.className = 'disconnect-terminal'
  disconnect.hidden = true
  canvas.parentElement!.append(disconnect)
  let socket: { part: Part; pin: number; start?: Vector2 } | undefined
  let destination: StudJoint | undefined
  function selectedPart(s: SceneProps) {
    if (
      s.board.mode !== '3d' ||
      !s.selected ||
      s.editTerminals === false ||
      s.blocked ||
      s.hideHints ||
      s.tool ||
      s.flying ||
      externalItem ||
      (s.selection?.length ?? 0) > 1
    )
      return
    const part = mountIndex(s.board).byId.get(s.selected)
    if (
      !part ||
      part.panel ||
      part.mount ||
      needsMount(part.model) ||
      part.ejected ||
      part.lead ||
      flexible(part) ||
      (part.loose && !!part.boardId)
    )
      return
    if (contacts(part, false).length) return part
  }
  // Enumerate the actual bottom sockets in their own order. A six-post
  // wire has two sockets, numbered 0 and 1, even on a moving panel.
  function socketPoints(live: Board, part: Part) {
    const pins = contacts({ ...part, x: 0, y: 0, z: 0, yaw: undefined, turn: 0 }, false)
    const pose = poseOf(live, part)
    return Array.from({ length: pins.length / 2 }, (_, i) => {
      const v = new Vector3(pins[2 * i], 5, pins[2 * i + 1]).applyMatrix4(pose)
      return projectPoint(v.x, v.y, v.z)
    })
  }
  function nearestSocket(points: ReturnType<typeof socketPoints>, pos: Vector2) {
    let best = 11,
      pin = -1
    points.forEach((pt, i) => {
      if (!pt) return
      const d = Math.hypot(pt[0] - pos.x, pt[1] - pos.y)
      if (d < best) {
        pin = i
        best = d
      }
    })
    return pin
  }
  function clearSocket() {
    socket = destination = undefined
    disconnect.hidden = true
    canvas.parentElement?.classList?.remove('choosing-stud')
    dirty = true
  }
  function currentSocket(s: SceneProps) {
    if (!socket) return
    const p = selectedPart(s),
      old = socket.part
    if (
      !p ||
      p.locked ||
      p.id !== old.id ||
      p.model !== old.model ||
      p.x !== old.x ||
      p.y !== old.y ||
      p.z !== old.z ||
      p.turn !== old.turn ||
      p.yaw !== old.yaw ||
      p.loose !== old.loose ||
      p.free !== old.free ||
      p.boardId !== old.boardId ||
      p.under !== old.under ||
      JSON.stringify(p.studs) !== JSON.stringify(old.studs)
    ) {
      clearSocket()
      return
    }
    return { part: p, pin: socket.pin }
  }
  function applySocket(result?: Placement) {
    const s = props()
    // Tapping away also cancels on touch devices with no Escape key.
    if (!result) return clearSocket()
    if (!result.valid) {
      s.notice(message(result.reason ?? 'This space is occupied'))
      return
    }
    release = result.group ?? [result.part]
    clearSocket()
    s.change(drop(s.board, release))
  }
  disconnect.onclick = () => {
    const s = props(),
      source = currentSocket(s)
    if (source)
      applySocket(
        disconnectTerminal({ ...s.board, runtime: s.runtime ?? s.board.runtime }, source.part, source.pin),
      )
  }
  let highlight: ReturnType<Renderer['pick']>
  let nodes: ReturnType<typeof potentials> | undefined
  let net: string[] = []
  function hintsAt(s: SceneProps, refresh: boolean) {
    if (!refresh && prev?.readings === s.readings) return
    if (prev?.board !== s.board || prev?.readings !== s.readings) nodes = undefined
    if (refresh)
      highlight = hover && !s.tool && !gesture && !s.blocked ? r.pick(project(hover), undefined, stack) : null
    net = []
    function related(stud: StudJoint) {
      const key = jointNode(stud, s.board)
      for (const q of s.board.parts)
        if (!q.loose && !q.panel && contactKeys(s.board, q).includes(key)) net.push(q.id)
    }
    const live = { ...s.board, runtime: s.runtime ?? s.board.runtime }
    let used = 0
    function tag(text: string, x: number, y: number, kind = '') {
      let el = hints.children[used++] as HTMLElement
      if (!el) {
        el = document.createElement('output')
        hints.append(el)
      }
      el.className = kind
      el.textContent = text
      el.style.left =
        clamp(
          x,
          kind.startsWith('post') || kind.includes('mount-site') ? 0 : 85,
          width - (kind.startsWith('post') || kind.includes('mount-site') ? 0 : 85),
        ) + 'px'
      el.style.top = clamp(y, 0, height - 16) + 'px'
    }
    disconnect.hidden = true
    const selected = selectedPart(s)
    if (selected && (!gesture || gesture.kind === 'stud') && (!preview || socket)) {
      const seats = terminalSeats(live, selected)
      const points = socketPoints(live, selected)
      const nearest = hover ? nearestSocket(points, hover) : -1
      points.forEach((pt, pin) => {
        if (!pt) return
        const seat = seats.find((j) => j.pin === pin)
        const active = socket?.pin === pin
        if (preview && !active) return
        tag('', ...pt, 'post socket' + (seat ? '' : ' open') + (active ? ' chosen' : ''))
        if (active) {
          const side = pt[1] > height / 2 ? -1 : 1
          if (seat) {
            // Keep the action outside the neighboring studs, including at
            // high zoom. A click on a nearby post should always retarget.
            const center = new Vector3(seat.x, seat.y, seat.z)
            const panel = seat.boardId && mountIndex(live).byId.get(seat.boardId)
            if (panel) center.applyMatrix4(faceMatrix(live, panel, seat.under))
            const depth = -center.applyMatrix4(camera.matrixWorldInverse).z
            const pitch = (6 * height * camera.projectionMatrix.elements[5]) / Math.max(depth - 12, 1)
            const offset = clamp(pitch + 22, 38, height / 3)
            disconnect.textContent = t('Disconnect', '断开连接')
            disconnect.style.left = clamp(pt[0], 55, width - 55) + 'px'
            disconnect.style.top = clamp(pt[1] + side * offset, 20, height - 20) + 'px'
            disconnect.hidden = false
          }
          if (!preview)
            tag(
              t('Choose a stud · Esc to cancel', '选择接点 · Esc 取消'),
              pt[0],
              clamp(pt[1] - side * 34, 16, height - 16),
            )
        } else if (!socket && nearest === pin) {
          if (seat) related(seat)
          tag(
            selected.locked
              ? t('Unlock to edit', '解锁后可编辑')
              : seat
                ? t('Change connection', '更改连接')
                : t('Connect', '连接'),
            pt[0],
            pt[1] - 32,
          )
        }
      })
    }
    if (guidance && hover) {
      const screen = (v: Vector3) => projectPoint(v.x, v.y, v.z)
      for (const m of guidance.markers) {
        const style = ' mount-site' + (m.busy ? ' busy' : m.active ? ' active' : '')
        const path = m.corners ? [...m.corners, m.corners[0]] : m.end ? [m.at, m.end] : []
        for (let i = 1; i < path.length; i++) {
          const a = screen(path[i - 1]),
            b = screen(path[i])
          if (!a || !b) continue
          tag('', a[0], a[1], 'guide' + style)
          const line = hints.children[used - 1] as HTMLElement
          line.style.setProperty('--angle', Math.atan2(b[1] - a[1], b[0] - a[0]) + 'rad')
          line.style.setProperty('--length', Math.hypot(b[1] - a[1], b[0] - a[0]) + 'px')
        }
        const xy = screen(m.active && m.cursor ? m.cursor : m.at)
        if (xy && (m.active || !path.length)) tag('', ...xy, style)
      }
      if (guidance.label) tag(guidance.label, hover.x, hover.y - 38, guidance.valid ? '' : 'mount-info')
    } else if (preview && hover && gesture?.kind === 'cable') {
      if (!preview.valid) tag(message(preview.reason!), hover.x, hover.y - 38)
      else if (preview.level !== undefined) {
        const end = leadOf(preview.part).ends[Number(gesture.hit!.channel!.split(':')[1])]
        tag(
          t('Layer ', '层 ') +
            (1 + Math.round(preview.level / 5)) +
            ' · ' +
            ((preview.part.turn + (end.turn ?? 0)) % 4) * 90 +
            '°',
          hover.x,
          hover.y - 38,
        )
      }
    } else if (preview && hover) {
      // Socket markers and the guide use the proposed poses, even while
      // the previous hinge and a movable base still have live physics.
      const moving = preview.group ?? [preview.part]
      const layout = previewScene(preview.group ? drop(live, moving) : live, moving)
      const anchor = firstPivot(preview.part, gesture?.pivot?.stud?.pin ?? s.terminal)
      const gx = anchor.x,
        gz = anchor.z,
        gy = anchor.y + 1
      const frame = attachmentFrame(layout, preview.part)
      function guidePoint(x: number, z: number) {
        const v = new Vector3(x, gy, z)
        if (frame) v.applyMatrix4(frame)
        return projectPoint(v.x, v.y, v.z)
      }
      if (!preview.part.panel && !socket)
        for (const [dx, dz] of [
          [24, 0],
          [0, 24],
        ]) {
          const a = guidePoint(gx - dx, gz - dz),
            b = guidePoint(gx + dx, gz + dz)
          if (!a || !b) continue
          tag('', a[0], a[1], 'guide')
          const line = hints.children[used - 1] as HTMLElement
          line.style.setProperty('--angle', Math.atan2(b[1] - a[1], b[0] - a[0]) + 'rad')
          line.style.setProperty('--length', Math.hypot(b[1] - a[1], b[0] - a[0]) + 'px')
        }
      for (const part of moving) {
        if (part.panel || part.mount) continue
        if (flexible(part)) {
          for (const [i, end] of leadOf(part).ends.entries()) {
            if (!end.stud && !end.target) continue
            const pt = endPoint(part, i, layout.parts, layout)
            const frame = attachmentFrame(layout, part)
            if (frame) pt.applyMatrix4(frame)
            const xy = projectPoint(pt.x, pt.y, pt.z)
            if (xy && preview.valid) tag('', ...xy, 'post')
          }
          continue
        }
        const pins = contacts({ ...part, x: 0, y: 0, z: 0, turn: 0, yaw: undefined }, false)
        const pose = poseOf(layout, part)
        for (let i = 0; i < pins.length; i += 2) {
          const at = new Vector3(pins[i], 5, pins[i + 1]).applyMatrix4(pose)
          const pt = projectPoint(at.x, at.y, at.z)
          if (!pt) continue
          tag('', ...pt, 'post')
          const primary = part.id === preview.part.id && i / 2 === (socket?.pin ?? anchor.pin)
          const open = part.studs && !part.studs.some((joint) => joint.pin === i / 2)
          const state = !preview.valid
            ? ' blocked'
            : preview.adjusted && (primary || !socket)
              ? ' adjusted'
              : primary
                ? ' chosen'
                : ''
          const marker = hints.children[used - 1] as HTMLElement
          marker.className = 'post' + state + (open ? ' open' : '')
        }
      }
      if (preview.conflict) net.push(preview.conflict)
      if (destination && socket) {
        related(destination)
        const v = new Vector3(destination.x, destination.y, destination.z)
        const panel = destination.boardId && mountIndex(live).byId.get(destination.boardId)
        if (panel) v.applyMatrix4(faceMatrix(live, panel, destination.under))
        const pt = projectPoint(v.x, v.y, v.z)
        if (pt)
          tag(
            '',
            ...pt,
            'post socket open' + (!preview.valid ? ' blocked' : preview.adjusted ? ' adjusted' : ' seated'),
          )
      }
      tag(
        preview.valid
          ? (preview.adjusted ? t('Adjust · ', '调整 · ') : '') +
              t('Layer ', '层 ') +
              (1 + Math.round((preview.level ?? preview.part.y) / 5)) +
              ' · ' +
              MathUtils.euclideanModulo(Math.round(MathUtils.radToDeg(heading(preview.part)) * 10), 3600) /
                10 +
              '°'
          : message(preview.reason ?? 'This space is occupied'),
        hover.x,
        hover.y - 38,
        !preview.valid ? 'blocked' : preview.adjusted ? 'adjusted' : '',
      )
    } else if (!socket && highlight && hover) {
      const p = s.board.parts.find((p) => p.id === highlight!.id)
      if (p) {
        const pin = terminalAt(p, highlight.point, live),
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
              : highlight.channel === 'crank' && s.crank && !p.loose
                ? t('Hold to crank or tap to set the pace', '按住手摇，或连续点按控制转速')
                : powerInfo(p, s.readings)
        if (text && p.id !== s.selected) tag(text, hover.x, hover.y - 38)
      }
    }
    if (altHeld() && !gesture?.pivot) {
      const host = s.board.parts.find((p) => p.id === highlight?.id)
      if (host && highlight) {
        const pin = terminalAt(host, highlight.point, live)
        if (pin >= 0) {
          const plan = devices({ ...s.board, runtime: s.runtime }, false, false)
          net = network(plan, true)(host.id, pin, topPinKey(host, pin, s.board)).split(' ')
        }
      }
      for (const p of s.board.parts) {
        const label = powerInfo(p, s.readings)
        if (!label) continue
        const at = new Vector3(0, visualBounds(p)[4] + 1 - p.y, 0).applyMatrix4(poseOf(live, p))
        const pt = projectPoint(at.x, at.y, at.z)
        if (pt) tag(label, pt[0], pt[1], 'probe')
      }
    }
    while (hints.childElementCount > used) hints.lastElementChild!.remove()
  }
  function position(mode = perspective()) {
    const offset = new Vector3().setFromSphericalCoords(distance, Math.PI / 2 - elevation, yaw)
    eye.copy(target).add(offset)
    framePlayer(camera, eye, yaw, elevation, mode)
    dirty = true
  }
  // Camera fitting follows bodies after they leave the board. The ejected
  // cell and its empty holder share an id but have independent poses.
  function includeParts(box: Box3, parts: Part[], focus = false) {
    const s = props()
    const live = { ...s.board, runtime: s.runtime ?? s.board.runtime }
    const local = new Box3()
    for (const p of parts) {
      const cell = cellPose(live, p)
      if (cell) {
        const b = visualBounds({ ...p, model: 'battery_cell', x: 0, y: 0, z: 0, turn: 0 })
        box.union(local.set(local.min.fromArray(b), local.max.fromArray(b, 3)).applyMatrix4(cell))
        if (focus) continue
      }
      if (p.loose || p.boardId || p.mount || isPivotBody(p) || live.runtime?.rotors[p.id]) {
        const b = visualBounds({ ...p, x: 0, y: 0, z: 0, turn: 0, yaw: undefined })
        box.union(local.set(local.min.fromArray(b), local.max.fromArray(b, 3)).applyMatrix4(poseOf(live, p)))
      } else {
        const b = visualBounds(p)
        box.expandByPoint(local.min.fromArray(b))
        box.expandByPoint(local.max.fromArray(b, 3))
      }
    }
  }
  function fit(top = false, horizon = false) {
    travel.reset()
    const { board } = props()
    width = canvas.clientWidth
    height = canvas.clientHeight
    const aspect = width / Math.max(1, height)
    yaw = top ? 0 : aspect < 0.85 && board.cols > board.rows ? -1.47 : -0.27
    elevation = top ? Math.PI / 2 - 0.0001 : aspect < 0.85 ? 1.08 : 0.89
    if (horizon) {
      yaw = bayYaw
      elevation = (8.6 * Math.PI) / 180
    }
    camera.clearViewOffset()
    camera.zoom = 1
    camera.fov = 50
    camera.near = 0.25
    camera.far = 300000
    camera.aspect = aspect
    camera.updateProjectionMatrix()
    // The first socket stays at the origin. A valid part can extend past a
    // half-pitch edge, especially on a single row or column.
    const bounds = new Box3(new Vector3(-6, -2, -6), new Vector3(board.cols * 12 - 6, 1, board.rows * 12 - 6))
    const point = new Vector3()
    if (board.noBase && board.parts.length) bounds.makeEmpty()
    includeParts(bounds, board.parts)
    bounds.getCenter(target)
    target.y = Math.max(2, target.y)
    distance = 1
    position('first')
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
    if (horizon) distance *= 1.18
    position('first')
    // Perspective makes the front edge larger. Center the projected footprint.
    for (const corner of corners) corner.project(camera)
    const { x: centerX, y: centerY } = bounds.setFromPoints(corners).getCenter(point)
    // Keep the full sky above low builds while leaving the hotbar clear.
    const offsetY = horizon ? clamp(0, bounds.max.y - h / k, bounds.min.y + h / k) : centerY
    camera.setViewOffset(width, height, (width * centerX) / 2, (-height * offsetY) / 2, width, height)
    framePlayer(camera, eye, yaw, elevation, perspective())
  }
  // Keep fit and bookmarks at 1×. Scaling the off-axis offset as well
  // as the focal length keeps the centre pixel on the same world ray.
  function magnify(zoom: number) {
    if (camera.zoom === zoom) return
    const view = camera.view
    if (view?.enabled) {
      view.offsetX *= zoom / camera.zoom
      view.offsetY *= zoom / camera.zoom
    }
    camera.zoom = zoom
    camera.updateProjectionMatrix()
    dirty = true
  }
  function view(v: View) {
    if (v === 'focus') {
      travel.reset()
      const { board, selected, selection } = props()
      const parts = board.parts.filter((q) => q.id === selected || selection?.includes(q.id))
      if (!parts.length) return fit()
      const box = new Box3()
      includeParts(box, parts, true)
      box.getCenter(target)
      distance = Math.max(40, (box.getSize(new Vector3()).length() * 1.65) / Math.min(1, camera.aspect))
      camera.clearViewOffset()
      camera.updateProjectionMatrix()
      position()
    } else fit(v === 'top', v === 'horizon')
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
      offset: v?.enabled
        ? [v.offsetX / v.fullWidth / camera.zoom, v.offsetY / v.fullHeight / camera.zoom]
        : [0, 0],
    }
  }
  function restore(saved: CameraPosition) {
    if (!width || !height || props().board.mode !== '3d') return
    travel.reset()
    magnify(1)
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
  const ndcAt = (pos: Vector2) => new Vector2((pos.x / width) * 2 - 1, 1 - (pos.y / height) * 2)
  function project(pos: Vector2) {
    const ndc = ndcAt(pos)
    ray.setFromCamera(ndc, camera)
    return ndc
  }
  function plane(y: number) {
    return ray.ray.intersectPlane(new Plane(up, -y), new Vector3())
  }
  function connectFibre(replacing?: string) {
    const s = props()
    if (replacing && mountIndex(s.board).byId.get(replacing)?.fibre?.target !== gesture?.originalTarget) {
      s.notice(t('Connection changed · choose again', '连接已更改 · 请重新选择'))
      return false
    }
    if (!guidance?.valid || !guidance.socket) {
      if (guidance) s.notice(guidance.label)
      return false
    }
    const source = guidance.candidate
    if (!source) fibreFirst = guidance.socket.id
    else {
      const old = replacing ? mountIndex(s.board).byId.get(replacing) : undefined
      s.change(drop(s.board, old && old.id !== source.id ? [{ ...old, fibre: undefined }, source] : [source]))
      fibreFirst = undefined
    }
    dirty = true
    return true
  }
  function previewAt(pos: Vector2): Placement | undefined {
    guidance = undefined
    const s = props(),
      board = s.board,
      tool = externalItem?.model ?? s.tool,
      turn = externalItem ? externalTurn : s.turn,
      terminal = externalItem ? 0 : s.terminal
    const g = gesture
    const live = { ...board, runtime: s.runtime ?? board.runtime }
    destination = undefined
    const sourceSocket = currentSocket(s)
    if (sourceSocket) {
      if (socket?.start && socket.start.distanceTo(pos) < 3) return
      if (socket) socket.start = undefined
      project(pos)
      const { part, pin } = sourceSocket
      destination = studAtRay(live, ray.ray, part, pin)
      return destination && connectTerminal(live, part, pin, destination)
    }
    const rotating = g && (g.moved || g.rotated) ? g.pivot : undefined
    // Keep the original anchor stable as the pointer sweeps around it.
    if (rotating) pos = g!.sweep?.at ?? g!.start
    const rotation = {
      yaw: rotating?.yaw ?? g?.yaw ?? (g?.kind === 'move' ? undefined : toolYaw),
      pivotStud: rotating?.stud,
      pointer: rotating?.pointer,
      suppress: altHeld() || s.rotation?.snap === false,
    }
    function facePoint(p: Part, y: number) {
      const frame = attachmentFrame(live, p)
      if (!frame) return plane(y)
      return ray.ray.clone().applyMatrix4(frame.invert()).intersectPlane(new Plane(up, -y), new Vector3())
    }
    function accessory(parts: Part[], angle: number): Placement | undefined {
      const p = parts[0]
      const roll = rollOffset + (p.mount?.twist ?? (p.turn * Math.PI) / 2) + ((angle - p.turn) * Math.PI) / 2
      const aim = ray.ray.clone()
      if (g?.mountOffset && g.part?.model === p.model) aim.origin.sub(g.mountOffset)
      guidance = mountChoice(live, { ...p, turn: angle }, aim, depthIndex, roll)
      let part = guidance.candidate
      if (!part) {
        // Deck loads also have ordinary bottom sockets. Away from the
        // rotating deck, fall through to the normal board stud solver.
        if (deckLoads.has(p.model)) {
          guidance = undefined
          return
        }
        if (g?.kind === 'grab') {
          guidance.label = ''
          return
        }
        if (needsMount(p.model)) {
          const point = plane(layer ?? 0) ?? ray.ray.at(distance, new Vector3())
          const floating = { ...p, x: point.x, y: point.y, z: point.z, mount: undefined, turn: angle }
          return { part: floating, valid: false, reason: guidance.label }
        }
        const hit = layer === undefined ? r.pickRay(ray, p.id, depthIndex) : null
        const slab = plane(0)
        const onBoard = slab && supportHeight(board, slab.x, slab.z) === 0
        const at = hit?.point ?? (layer !== undefined ? plane(layer) : onBoard ? slab : plane(groundY))
        guidance.label = t('Release to drop · drag to pick up', '松开放下 · 拖动拾起')
        if (
          !at ||
          at.distanceTo(camera.position) >= camera.far ||
          Math.max(Math.abs(at.x), Math.abs(at.z)) > 1e6
        )
          return
        part = {
          ...p,
          x: at.x,
          z: at.z,
          y: Math.max(groundY, at.y) + (p.model === 'battery_cell' ? 3.25 : 1),
          turn: angle,
          material: p.material ?? (p.model === 'hooks' ? 'steel' : undefined),
          loose: true,
          free: true,
          mount: undefined,
          driver: undefined,
          joint: undefined,
        }
        guidance.valid = true
      }
      if (parts.length === 1) return { part, valid: guidance.valid, reason: guidance.label }
      const moved = settleMounts(drop(live, [part, ...parts.slice(1)]))
      if (guidance.valid && blockedEdit(moved, board)) {
        guidance.valid = false
        guidance.label = t('This space is occupied', '此位置已被占用')
      }
      const updated = mountIndex(moved)
      const group = parts.map((q) => updated.byId.get(q.id)!).filter(Boolean)
      return { part, group, valid: guidance.valid && group.length === parts.length, reason: guidance.label }
    }
    function deckPlacement(parts: Part[], angle: number) {
      if (
        !deckLoads.has(parts[0].model) ||
        layer !== undefined ||
        rotation.suppress ||
        !parts.every((q, i) => !i || q.mount) ||
        !board.parts.some((q) => q.model === 'motion_14')
      )
        return
      return accessory(parts, angle)
    }
    const offDeck = (parts: Part[]) =>
      parts[0].mount?.port.startsWith('deck') ? [{ ...parts[0], mount: undefined }, ...parts.slice(1)] : parts
    if ((g?.kind === 'fibre' && g.moved) || (tool === 'fiber' && (!g || g.kind === 'place'))) {
      project(pos)
      guidance = fibreChoice(live, ray.ray, g?.fibreStart ?? fibreFirst, depthIndex, g?.rewiring)
      return
    }
    if (g?.kind === 'grab' && g.moved && g.part && rotating?.stud) {
      const p = mountIndex(board).byId.get(g.part.id)
      if (
        !p ||
        p.locked ||
        (p.studs !== g.part.studs && JSON.stringify(p.studs) !== JSON.stringify(g.part.studs))
      )
        return
      project(pos)
      const candidate = placeAlongRay(live, [{ ...p, grab: undefined }], ray.ray, p.turn, {
        pin: rotating.stud.pin,
        ...rotation,
      })
      // Show the actual release pose even for a single joint or blocked sweep.
      return candidate
    }
    if (
      g?.kind === 'grab' &&
      g.moved &&
      (g.part?.loose || g.part?.studs?.length === 0) &&
      !g.part.panel &&
      !guided(g.part.model) &&
      !rotation.suppress
    ) {
      const item = mountIndex(live).byId.get(g.part.id)
      if (item?.loose || item?.studs?.length === 0) return heldPlacement(live, item)
    }
    if (g?.kind === 'grab' && g.moved && g.part?.loose && guided(g.part.model)) {
      project(pos)
      return accessory([g.part], g.hand!.grab.turn)
    }
    if (g?.moved && g.part && g.kind === 'wire') {
      project(pos)
      const at = facePoint(g.part, g.part.y + 5)
      const pins = contacts(g.part, true),
        i = g.pin! * 2
      return at ? wireRun(live, pins[i], pins[i + 1], at.x, at.z, g.part) : undefined
    }
    if (g?.kind === 'cable' && (g.moved || g.rotated) && g.part) {
      const p = g.part
      if (p.locked || !board.parts.includes(p)) return
      const [kind, key] = g.hit!.channel!.split(':'),
        i = Number(key)
      const ndc = project(pos)
      const oriented = g.rotated ? rotateEnd(p, i, g.turn!) : p
      if (kind === 'end' && !g.moved) {
        const valid = validLeads(live, [oriented]) < 0
        return { part: oriented, valid, reason: valid ? undefined : t('Beyond cable length', '超过线长') }
      }
      const frame = attachmentFrame(live, p)
      const anchor = g.faceAnchor ?? g.anchor!
      // Cast from the connector pivot, preserving where the clip was grabbed.
      if (kind === 'end') {
        const offset = anchor
          .clone()
          .sub(endPoint(p, i, board.parts, live))
          .applyAxisAngle(up, ((g.turn ?? 0) * Math.PI) / 2)
        if (frame) offset.applyMatrix3(new Matrix3().setFromMatrix4(frame))
        ray.ray.origin.sub(offset)
        if (connector(p, i)) return clipAlongRay(live, oriented, i, ray.ray, depthIndex, layer)
      }
      const hit = kind === 'end' ? r.pickRay(ray, p.id, depthIndex) : r.pick(ndc, p.id)
      const host = hit && board.parts.find((q) => q.id === hit.id)
      const lead = structuredClone(leadOf(oriented)),
        plug = p.model === 'audio' && i === 0
      const pin = host && hit ? terminalAt(host, hit.point, live) : -1
      const point = hit?.point.clone() ?? facePoint(p, kind === 'end' ? 2 : Math.max(0.55, anchor.y))
      if (hit && frame) point?.applyMatrix4(frame.invert())
      if (!point) return
      if (hit) point.y += kind === 'end' ? 1.5 : 0.55
      const at = local(p, point)
      if (kind === 'end') {
        const connect =
          host &&
          !host.loose &&
          !(p.model === 'audio' && i === 1) &&
          (plug ? audioHost(host) && pin < 0 : pin >= 0)
        if (connect) lead.ends[i] = { at, target: host.id, pin: plug ? -1 : pin }
        else lead.ends[i] = { at }
        const angle = leadOf(oriented).ends[i].turn
        if (angle !== undefined) lead.ends[i].turn = angle
      } else {
        lead.bends ??= Array(lengths(p).length).fill(null)
        lead.bends![i] = at
      }
      const part = { ...p, lead }
      if (!fitsStuds(live, part))
        return { part, valid: false, reason: 'Align all terminals with board posts' }
      const valid = validLeads(live, [part]) < 0
      return { part, valid, reason: valid ? undefined : t('Beyond cable length', '超过线长') }
    }
    if (g?.kind === 'move' && (g.moved || g.rotated) && g.part && (g.clone || !g.part.locked)) {
      const latest = board.parts.find((p) => p.id === g.part!.id)
      if (
        !latest ||
        (latest.locked && !g.clone) ||
        latest.turn !== g.part.turn ||
        latest.yaw !== g.part.yaw ||
        latest.x !== g.part.x ||
        latest.y !== g.part.y ||
        latest.z !== g.part.z
      )
        return
      project(pos)
      const p = g.part,
        group = g.drag ?? [p]
      if (!g.clone && sealedCell(board, p) && !group.some((q) => q.id === p.mount!.host)) {
        guidance = { label: t('Remove the battery cover first', '请先取下电池盖'), valid: false, markers: [] }
        return
      }
      if (!g.clone && group.some((q) => q.locked || !board.parts.includes(q))) return
      if (group[0].panel)
        return panelAlongRay(
          live,
          group,
          ray.ray,
          g.turn ?? p.turn,
          g.anchor,
          layer,
          rotation.yaw,
          rotation.suppress,
        )
      if (guided(group[0].model) && group.every((q, i) => !i || q.mount))
        return accessory(group, g.turn ?? p.turn)
      if (group.some((q) => q.loose)) return
      const frame = g.faceAnchor && attachmentFrame(live, p)
      const deck = deckPlacement(group, g.turn ?? p.turn)
      if (deck) return deck
      return placeAlongRay(live, offDeck(group), ray.ray, g.turn ?? p.turn, {
        grab: frame ? g.faceAnchor!.clone().applyMatrix4(frame) : g.anchor,
        grabSource: p,
        layer: layer ?? (!g.moved && depthIndex === 0 ? Math.min(...group.map((q) => q.y)) : undefined),
        cycle: depthIndex,
        ...rotation,
      })
    }
    if (!tool || (g && g.kind !== 'place')) return
    project(pos)
    const replacing = !rotating && layer === undefined && (g?.replace || altHeld())
    const hit = replacing || g?.wire ? r.pick(ndcAt(pos)) : null
    const support = hit && board.parts.find((p) => p.id === hit.id)
    const wire = g?.wire
    const sameFace =
      wire && support && support.boardId === wire.origin.boardId && support.under === wire.origin.under
    const at =
      wire && facePoint(wire.origin, layer ?? (sameFace && support.model !== 'baseboard' ? support.y + 5 : 0))
    const carry = externalItem
        ? externalParts
          ? { parts: externalParts, move: false }
          : undefined
        : s.carry,
      source = externalItem ? undefined : s.source
    if (tool === 'baseboard') {
      const parts = carry?.parts ?? [
        reshape(
          { ...source, model: tool, id: plateId, x: 0, y: 0, z: 0, turn: 0 },
          source?.panel ?? defaultPanel,
        ),
      ]
      const root = parts[0]
      const grab = externalItem?.grab?.clone().add(new Vector3(root.x, root.y, root.z))
      return panelAlongRay(live, parts, ray.ray, turn, grab, layer, rotation.yaw, rotation.suppress)
    }
    if (carry) {
      if (carry.move && carry.parts.some((p) => !board.parts.includes(p))) return
      const root = carry.parts[0]
      if (guided(root.model) && carry.parts.every((q, i) => !i || q.mount))
        return accessory(carry.parts, turn)
      const grab = externalItem?.grab?.clone().add(new Vector3(root.x, root.y, root.z))
      const deck = deckPlacement(carry.parts, turn)
      if (deck) return deck
      return placeAlongRay(live, offDeck(carry.parts), ray.ray, turn, {
        grab,
        pin: terminal,
        layer,
        cycle: depthIndex,
        ...rotation,
      })
    }
    if (guided(tool))
      return accessory([placement({ ...board, parts: [] }, tool, 0, 0, 0, 0, source).part], turn)
    if (at && wire && g?.moved && !g.replace) {
      const run = wireRun(live, wire.pins[0], wire.pins[1], at.x, at.z, wire.origin)
      if (run) return run
    }
    if (
      replacing &&
      support &&
      !support.locked &&
      !support.loose &&
      !support.mount &&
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
      const candidate = {
        ...replacement,
        x: support.x,
        z: support.z,
        yaw: support.yaw,
        studs: support.studs,
        id: support.id,
        y: support.y,
        group: support.group,
        boardId: support.boardId,
        under: support.under,
      }
      const matches = (top: boolean) =>
        JSON.stringify(contacts(candidate, top)) === JSON.stringify(contacts(support, top))
      if (matches(false) && matches(true) && contacts(candidate, false).length) {
        const result = groupPlacement(live, [candidate])
        return result
      }
      return { part: candidate, valid: false, reason: t('Different terminals', '接线柱不匹配') }
    }
    const base = placement({ ...board, parts: [] }, tool, 0, 0, 0, 0, source).part
    const grab = externalItem?.grab?.clone().add(new Vector3(base.x, base.y, base.z))
    return (
      deckPlacement([base], turn) ??
      placeAlongRay(live, [base], ray.ray, turn, {
        freshCable: flexible(base),
        ...rotation,
        grab,
        pin: terminal,
        layer,
        cycle: depthIndex,
      })
    )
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
    const s = props()
    const frame = attachmentFrame({ ...s.board, runtime: s.runtime ?? s.board.runtime }, p)
    const anchor = g.faceAnchor ?? g.anchor!
    if (frame) ray.ray.applyMatrix4(frame.invert())
    if (g.kind === 'spin') {
      const at = plane(anchor.y)
      if (!at) return
      return Math.atan2(p.z - at.z, at.x - p.x)
    }
    if (g.kind === 'tilt') {
      // Intersect the actual plane swept out by the grabbed point on the housing.
      const angle = heading(p)
      const normal = new Vector3(1, 0, 0).applyAxisAngle(up, angle)
      if (Math.abs(ray.ray.direction.dot(normal)) < 0.001) return
      const sweep = new Plane().setFromNormalAndCoplanarPoint(normal, anchor)
      const at = ray.ray.intersectPlane(sweep, new Vector3())
      if (!at) return
      const h = p.model === 'laser' ? 11.5 : p.model === 'electromagnet' ? 12.5 : 15.5
      at.sub(new Vector3(p.x, p.y + h, p.z)).applyAxisAngle(up, -angle)
      return Math.atan2(at.y, at.z)
    }
    // Closest point on the slider axis through the exact surface grab.
    const axis = new Vector3(1, 0, 0).applyAxisAngle(up, heading(p))
    const { origin, direction } = ray.ray
    const delta = origin.clone().sub(anchor)
    const dot = axis.dot(direction)
    if (Math.abs(dot) < 0.9999) return (delta.dot(axis) - dot * delta.dot(direction)) / (1 - dot * dot)
  }
  function holdBody(g: Gesture, pos: Vector2, pixels = 0, step = 0) {
    if (!g.hand || !g.part) return
    project(pos)
    g.hand = aimGrab(g.hand, ray.ray, pixels, step)
    const s = props(),
      now = performance.now()
    if (g.sent !== undefined && !step && !pixels && now - g.sent < 65) return
    const p = mountIndex(s.board).byId.get(g.part.id)
    if (!p || p.locked) return
    s.change(drop(s.board, [{ ...p, grab: g.hand.grab }]), 'grab')
    g.sent = now
  }
  function releaseBody(g: Gesture, mount?: Part) {
    const s = props(),
      p = mountIndex(s.board).byId.get(g.part!.id)
    if (!p || g.sent === undefined) return
    if (mount?.mount && !p.locked) {
      release = [mount]
      s.change(drop(s.board, release))
    } else s.change(drop(s.board, [{ ...p, grab: undefined }]), 'grab')
  }
  function cancel() {
    clearSocket()
    crank.cancel()
    if (gesture?.kind === 'grab') releaseBody(gesture)
    guidance = undefined
    rollOffset = 0
    fibreFirst = undefined
    box.hidden = true
    canvas.parentElement?.classList?.remove('moving-item')
    layer = undefined
    depthIndex = 0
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
    if (currentSocket(s) && socket) {
      if (e.button === 0 && !g.add && !e.altKey && !keys.has('KeyM')) {
        g.kind = 'stud'
        gesture = g
        hover = start
        socket.start = undefined
        dirty = true
        return
      }
      clearSocket()
    }
    const now = performance.now()
    const again = crank.repeat(now, start.x, start.y)
    const previous = again ? s.board.parts.find((part) => part.id === again) : undefined
    // A subsequent tap may land on the board as the handle rotates.
    // Never steal a click from another component or a modifier gesture.
    const handle =
      hit?.channel === 'crank'
        ? p
        : !hit || hit.id === '$base' || hit.id === again || hit.id === previous?.boardId
          ? previous
          : undefined
    if (
      e.button === 0 &&
      !s.blocked &&
      !g.add &&
      !e.altKey &&
      !s.tool &&
      !keys.has('KeyM') &&
      s.crank &&
      handle?.model === 'generator' &&
      !handle.loose
    ) {
      g.kind = 'crank'
      g.part = handle
      crank.press(handle.id, now, start.x, start.y)
    } else if (e.button === 0 && g.add) {
      g.kind = p ? 'toggle' : 'box'
      g.part = p
    } else if (e.button === 1 || (e.altKey && !p && !s.tool)) g.kind = 'pan'
    else if (e.button === 0) {
      if (s.tool) {
        g.kind = 'place'
        g.replace = e.altKey
        const wire = /^wire_[1-7]$/.test(s.tool) && !s.carry
        const shown = preview && prev?.tool === s.tool && hover && hover.distanceTo(start) < 3
        const shadow = shown || wire || e.pointerType === 'touch' ? previewAt(start)?.part : undefined
        if (
          shadow &&
          !keys.has('KeyM') &&
          !flexible(shadow) &&
          !guided(s.tool) &&
          !shadow.mount &&
          !s.flying &&
          (shadow.panel ||
            ((!s.carry || s.carry.parts.every((q, i) => !i || q.mount)) && contacts(shadow, false).length))
        ) {
          // Pressing the mouse midway through a scroll keeps the hand angle,
          // even when the displayed part has snapped to a nearby post.
          g.pivot = new PivotDrag(
            shadow,
            shadow.panel ? undefined : firstPivot(shadow, s.terminal),
            s.turn,
            undefined,
            toolYaw === undefined ? heading(shadow) : (s.turn * Math.PI) / 2 + toolYaw,
          )
        } else if (shadow && wire) {
          g.wire = {
            origin: shadow,
            pins: anchorPoints(shadow).slice(2 * s.terminal, 2 * s.terminal + 2),
          }
        }
      } else if (p && hit) {
        g.part = p
        g.anchor =
          hit.local && !p.loose && !p.ejected
            ? hit.local.clone().applyMatrix4(poseOf({ ...s.board, runtime: s.runtime ?? s.board.runtime }, p))
            : hit.point
        const pivot = mountAnchor({ ...s.board, runtime: s.runtime }, p)
        if (pivot) g.mountOffset = g.anchor.clone().sub(pivot)
        g.kind = p.loose || hit.channel === 'ejected' ? 'look' : 'move'
        const live = { ...s.board, runtime: s.runtime ?? s.board.runtime }
        const frame = attachmentFrame(live, p)
        if (keys.has('KeyM') && ((p.panel && p.loose) || isPivotBody(p))) {
          // In edit mode the solver expects the grip in the saved layout.
          // A simulated panel or hinge can be far from that pose.
          const current = poseOf(live, p)
          const localGrip = hit.local?.clone() ?? hit.point.clone().applyMatrix4(current.clone().invert())
          const design = poseOf(previewScene(live, [p]), { ...p, loose: false })
          g.anchor = localGrip.applyMatrix4(design)
          if (frame) current.premultiply(frame.clone().invert())
          g.yaw = wrapYaw(Math.atan2(-current.elements[2], current.elements[0]) - (p.turn * Math.PI) / 2)
        }
        if (frame) g.faceAnchor = g.anchor.clone().applyMatrix4(frame.clone().invert())
        g.pin = terminalAt(p, g.anchor, live)
        g.clone = e.altKey
        const members = s.dragMembers?.(p) ?? [p]
        let root = p
        while (root.mount && members.some((q) => q.id === root.mount!.host))
          root = members.find((q) => q.id === root.mount!.host)!
        const ordered = [root, ...members.filter((q) => q !== root)]
        g.drag = g.clone ? carryParts(ordered, false, s.board.parts).parts : ordered
        if (g.clone && !p.loose) g.kind = 'move'
        if (
          !keys.has('KeyM') &&
          !e.altKey &&
          !p.loose &&
          (!p.group || p.group === s.inside) &&
          members.every((q) => q === p || q.mount)
        ) {
          if (flexible(p) && hit.channel) g.kind = 'cable'
          else if (g.pin >= 0 && !p.model.startsWith('wire_')) g.kind = 'wire'
          else if (
            hit.channel === 'ejected' ||
            (p.model === 'battery' && !p.caseCells && hit.channel === 'raised')
          )
            g.kind = 'cell'
        }
        if (!e.altKey && !p.locked) {
          const pull =
            g.kind === 'move' &&
            (!hit.channel || hit.channel === 'raised') &&
            !keys.has('KeyM') &&
            !flexible(p) &&
            !p.ejected &&
            !p.panel &&
            !carrier(live, p).locked &&
            (carrier(live, p) !== p || (!p.mount && contacts(p, false).length > 0))
          const hinge = isPivotBody(p) && pull
          if (p.panel && p.loose && keys.has('KeyM')) {
            // Explicit edit instead of applying a force to the board.
            g.kind = 'move'
          } else if (p.loose || hit.channel === 'ejected' || pull) {
            g.kind = 'grab'
            g.hand = beginGrab(live, p, hit.point, ray.ray, hit.local)
            if (hinge && p.studs!.length === 1) {
              const pose = poseOf(live, p)
              if (frame) pose.premultiply(frame.invert())
              const current = Math.atan2(-pose.elements[2], pose.elements[0])
              g.pivot = new PivotDrag(p, p.studs![0], p.turn, g.faceAnchor ?? g.anchor, current)
            }
          } else if (!keys.has('KeyM') && members.length === 1) {
            const socket = fibrePort(s.board, p)
            const source = socket && mountIndex(s.board).linked.get(socket.id)
            if (socket && source && !source.locked && source.fibre) {
              g.kind = 'fibre'
              g.rewiring = source.id
              g.originalTarget = source.fibre.target
              g.fibreStart = source.id === socket.id ? source.fibre.target : source.id
            }
          }
        }
        if (
          g.kind !== 'grab' &&
          g.kind !== 'fibre' &&
          !keys.has('KeyM') &&
          !e.altKey &&
          !p.loose &&
          hit.channel
        ) {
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
    const scale = (2 * distance * Math.tan((camera.fov * Math.PI) / 360)) / (height * camera.zoom)
    target.add(new Vector3(-dx, dy, 0).applyQuaternion(camera.quaternion).multiplyScalar(scale))
    position()
  }
  function look(dx: number, dy: number) {
    // Rotate the view in place, including across either pole. Keep the
    // orbit-style bookmark format by deriving its target from this eye.
    yaw -= dx * 0.005
    elevation += dy * 0.005
    target.copy(eye).sub(new Vector3().setFromSphericalCoords(distance, Math.PI / 2 - elevation, yaw))
    framePlayer(camera, eye, yaw, elevation, perspective())
    dirty = true
  }
  function rotatableEnd(g: Gesture) {
    return (
      g.kind === 'cable' &&
      g.hit?.channel?.startsWith('end:') &&
      !(g.part?.model === 'audio' && g.hit.channel === 'end:1')
    )
  }
  function scrollAngle(pixels: number) {
    const g = gesture
    if (
      !hover ||
      g?.kind === 'cable' ||
      g?.wire ||
      (g && g.kind !== 'place' && g.kind !== 'move' && !g.pivot)
    )
      return false
    const roots = g?.drag ?? (externalItem ? externalParts : props().carry?.parts)
    const shown = g?.pivot?.part ?? roots?.[0] ?? preview?.part ?? previewAt(hover)?.part
    if (
      !shown ||
      (!shown.panel &&
        (roots?.some((p, i) => i > 0 && !p.mount) ||
          guided(shown.model) ||
          flexible(shown) ||
          !contacts(shown, false).length))
    )
      return false
    // Accumulate the free hand angle, never feed a snapped angle back.
    // 100 CSS pixels turn the hand 18 degrees at the normal speed.
    const delta = MathUtils.degToRad(pixels * 0.18 * (props().rotation?.speed ?? 1))
    if (g?.pivot) {
      g.pivot.turnBy(delta)
      if (g.kind === 'grab') g.moved = true
      g.rotated = true
    } else if (g?.kind === 'move') {
      g.yaw = wrapYaw((g.yaw ?? g.part?.yaw ?? 0) + delta)
      g.rotated = true
    } else toolYaw = wrapYaw((toolYaw ?? roots?.[0]?.yaw ?? props().source?.yaw ?? 0) + delta)
    dirty = true
    return true
  }
  // Tap the rotation key for a quarter turn. While holding it during
  // a move, subsequent pointer motion can refine that turn continuously.
  function startSweep(g: Gesture) {
    if (!g.part || !g.anchor || !g.drag || (!g.part.panel && g.drag.some((q, i) => i && !q.mount))) return
    const shadow = previewAt(g.prev)?.part
    if (
      !shadow ||
      flexible(shadow) ||
      guided(shadow.model) ||
      (!shadow.panel && !contacts(shadow, false).length)
    )
      return
    const { board, runtime } = props()
    const frame = attachmentFrame({ ...board, runtime: runtime ?? board.runtime }, shadow)
    project(g.prev)
    if (frame) ray.ray.applyMatrix4(frame.invert())
    const grip = plane(shadow.y + (g.faceAnchor ?? g.anchor).y - g.part.y)
    if (!grip) return
    g.pivot = new PivotDrag(
      shadow,
      shadow.panel ? undefined : firstPivot(shadow),
      g.turn ?? g.part.turn,
      grip,
    )
    g.sweep = { at: g.prev }
  }
  function rotateDrag(step = 1, sweep = false) {
    const g = gesture
    const wrap = (n: number) => (n + step + 4) % 4
    if (g?.pivot) {
      g.rotated = true
      g.pivot.turnBy((step * Math.PI) / 2)
      if (sweep && g.sweep) g.sweep.resume = undefined
      if (g.kind === 'grab') {
        g.moved = true
        holdBody(g, hover ?? g.prev, 0, step)
      }
    } else if (g?.kind === 'grab') {
      g.moved = true
      holdBody(g, hover ?? g.prev, 0, step)
    } else if (externalItem) externalTurn = wrap(externalTurn)
    else if (g?.kind === 'move' && g.part) {
      g.turn = wrap(g.turn ?? g.part.turn)
      g.rotated = true
      if (sweep) startSweep(g)
    } else if (g && rotatableEnd(g)) {
      g.turn = wrap(g.turn ?? 0)
      g.rotated = true
    } else return false
    dirty = true
    return true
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
      pan((c.x + d.x - a.x - b.x) / 2, (c.y + d.y - a.y - b.y) / 2)
      return
    }
    if (pointers.has(e.pointerId)) pointers.set(e.pointerId, pos)
    const g = gesture
    if (props().flying) {
      look(e.movementX, e.movementY)
      return
    }
    if (!g || g.pointer !== e.pointerId) return
    if (!g.moved && pos.distanceTo(g.start) < 3) return
    // Drag an existing shadow to aim the next socket. Empty-space drags
    // still steer the camera. M retains the straight-wire run gesture.
    if (g.kind === 'place' && !g.wire && !g.pivot) g.kind = 'look'
    if (g.sweep?.resume && g.pivot) {
      if (g.sweep.resume.distanceTo(pos) < 3) return
      g.yaw = g.pivot.yaw
      g.pivot = undefined
      g.sweep = undefined
    }
    if (g.pivot) {
      const { board, runtime } = props()
      project(pos)
      g.pivot.update(ray.ray, attachmentFrame({ ...board, runtime: runtime ?? board.runtime }, g.pivot.part))
    }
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
    if (['move', 'cable', 'wire', 'cell', 'grab', 'fibre'].includes(g.kind))
      canvas.parentElement?.classList?.add('moving-item')
    if (g.kind === 'grab') holdBody(g, pos)
    else if (g.kind === 'look') look(x, y)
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
    const selected = selectedPart(props())
    let marker = -1
    if (
      selected &&
      !g.moved &&
      !g.rotated &&
      !g.clone &&
      !g.add &&
      e.button === 0 &&
      !e.altKey &&
      !keys.has('KeyM') &&
      ['move', 'grab', 'wire', 'look'].includes(g.kind)
    ) {
      if (p === selected && g.pin !== undefined && g.pin >= 0) marker = bottomSocket(p, g.pin)
      else if (!g.hit?.channel && (!p || p === selected || p.panel))
        marker = nearestSocket(
          socketPoints({ ...board, runtime: props().runtime ?? board.runtime }, selected),
          g.start,
        )
    }
    if (g.kind === 'stud') {
      if (currentSocket(props())) applySocket(previewAt(at(e)))
    } else if (selected && marker >= 0) {
      if (selected.locked) notice(t('Unlock to edit', '解锁后可编辑'))
      else {
        socket = { part: selected, pin: marker, start: at(e) }
        canvas.parentElement?.classList?.add('choosing-stud')
      }
    } else if (g.kind === 'crank') {
      crank.release(performance.now())
      if (!g.moved) select(null)
    } else if (g.kind === 'grab' && g.moved) {
      const result = previewAt(at(e))
      if (
        (g.pivot || ((p?.loose || p?.studs?.length === 0) && !result?.part.mount && !guided(p.model))) &&
        result?.valid &&
        !board.parts.find((q) => q.id === p!.id)?.locked
      ) {
        release = result.group ?? [result.part]
        change(drop(board, release))
      } else releaseBody(g, result?.valid ? result.part : undefined)
    } else if ((g.kind === 'fibre' && g.moved) || (g.kind === 'place' && props().tool === 'fiber')) {
      previewAt(at(e))
      connectFibre(g.rewiring)
    } else if (slot && p && g.moved && ['move', 'wire', 'cell', 'cable'].includes(g.kind)) {
      props().saveSlot?.(slot, props().dragMembers?.(p) ?? [p])
    } else if (g.kind === 'toggle' && p) {
      props().inspect?.(p, 'body', -1, true)
    } else if (g.kind === 'box') {
      const ids = g.moved ? r.touching(ndcAt(g.start), ndcAt(at(e))) : []
      props().selectMany?.(ids, g.add)
    } else if (g.clone && p && !g.moved && !g.rotated) {
      props().pickItem?.(p)
    } else if (g.kind === 'cell' && p && g.moved && !p.locked) {
      if (coverOn(board, p.id)) notice(t('Remove the battery cover first', '请先取下电池盖'))
      else change(drop(board, [{ ...p, ejected: !p.ejected }]))
    } else if (g.kind === 'pan' && !g.moved && g.hit) {
      const part = board.parts.find((q) => q.id === g.hit!.id)
      if (part && e.button === 1) props().pickItem?.(part)
    } else if (g.kind === 'place' || (['move', 'wire', 'cable'].includes(g.kind) && (g.moved || g.rotated))) {
      const result = previewAt(at(e))
      if (p?.locked && !g.clone) notice(t('Unlock this part to move it', '请先解锁元件再移动'))
      else if (!result && guidance) notice(guidance.label)
      else if (result) {
        if (!result.valid) notice(message(result.reason!))
        else {
          if (result.part.id === plateId) plateId = uid()
          release = result.group ?? [result.part]
          change(drop(board, release))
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
            g.kind === 'cable' && g.hit?.channel?.startsWith('end:')
              ? Number(g.hit.channel.slice(4))
              : (g.pin ?? -1),
            false,
          )
      }
    } else if (!g.moved) {
      if (g.hit?.id === '$base' && !board.noBase) props().inspect?.(initialPlate(board), 'body', -1, false)
      else select(null)
    }
    if (g.kind !== 'place') rollOffset = 0
    gesture = undefined
    layer = undefined
    depthIndex = 0
    dirty = true
    if (e.pointerType === 'touch') hover = undefined
  }
  const events = new AbortController()
  const options = { signal: events.signal }
  canvas.addEventListener('pointerdown', down, options)
  canvas.addEventListener('pointermove', move, options)
  canvas.addEventListener('pointerup', upEvent, options)
  canvas.addEventListener(
    'lostpointercapture',
    (e) => {
      if (gesture?.kind !== 'crank' || gesture.pointer !== e.pointerId) return
      pointers.delete(e.pointerId)
      cancel()
    },
    options,
  )
  const stopHand = () => {
    if (gesture?.kind === 'crank') {
      pointers.delete(gesture.pointer)
      cancel()
    } else crank.cancel()
  }
  window.addEventListener('pagehide', stopHand, options)
  document.addEventListener?.(
    'visibilitychange',
    () => {
      if (document.hidden) stopHand()
    },
    options,
  )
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
      if (crank.repeat(performance.now(), e.clientX, e.clientY)) return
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
      const rotating =
        externalItem ||
        props().tool ||
        gesture?.pivot ||
        gesture?.kind === 'move' ||
        gesture?.kind === 'cable'
      const rolling = guidance?.roll
      if (gesture?.kind === 'grab' && !gesture.pivot && !rolling) {
        gesture.moved = true
        holdBody(gesture, hover ?? gesture.prev, e.deltaY * (e.deltaMode ? 32 : 1))
        dirty = true
      } else if ((rotating || gesture?.kind === 'grab') && rolling && !e.ctrlKey && !e.metaKey) {
        rollOffset += e.deltaY * (e.deltaMode ? 32 : 1) * 0.009
        if (gesture?.kind === 'move') gesture.rotated = true
        dirty = true
      } else if (e.altKey && rotating) {
        layer = clamp((layer ?? preview?.level ?? preview?.part.y ?? 0) - 5 * Math.sign(e.deltaY), 0, 500)
        dirty = true
      } else if (rotating && !e.ctrlKey && !e.metaKey && !props().flying) {
        const pixels = e.deltaY * (e.deltaMode === 2 ? height : e.deltaMode ? 32 : 1)
        if (!pixels) return
        if (scrollAngle(pixels)) {
          wheel = 0
          return
        }
        // Only rigid multi-selection and discrete fittings turn in steps.
        const now = performance.now()
        if (now - lastWheel > 170 || wheel * e.deltaY < 0) wheel = 0
        lastWheel = now
        wheel += pixels
        if (Math.abs(wheel) >= 36) {
          if (!rotateDrag(Math.sign(wheel)) && props().tool)
            props().spin?.((props().turn + Math.sign(wheel) + 4) % 4)
          wheel = 0
        }
      }
    },
    { ...options, passive: false },
  )
  window.addEventListener(
    'keydown',
    (e) => {
      if (e.isComposing || e.keyCode === 229) return
      if (e.key === 'Escape') {
        if (socket) {
          e.preventDefault()
          e.stopImmediatePropagation()
        }
        cancel()
      }
      if (!e.ctrlKey && !e.metaKey && (gesture || externalItem)) {
        if (
          (e.altKey
            ? e.code === 'Key' + (props().rotateKey ?? 'r').toUpperCase()
            : e.key?.toLowerCase() === (props().rotateKey ?? 'r')) &&
          (e.repeat || rotateDrag(1, true))
        ) {
          e.preventDefault()
          e.stopImmediatePropagation()
          return
        }
        if (e.key === 'Tab') {
          cycleStack()
          e.preventDefault()
          e.stopImmediatePropagation()
          return
        }
      }
      if (
        props().blocked ||
        props().board.mode !== '3d' ||
        e.ctrlKey ||
        e.metaKey ||
        (e.altKey && e.code !== 'AltLeft' && e.code !== 'AltRight') ||
        (e.target instanceof Element && e.target.closest('input,select,textarea,[contenteditable]'))
      )
        return
      if (e.code === 'Space') {
        if (e.target instanceof Element && e.target.closest('button,summary,[role=button]')) return
        e.preventDefault()
      }
      // Match the painted letter across keyboard layouts. Track the physical
      // key for release even if modifiers or the input language change.
      if (e.key?.toLowerCase() === (props().zoomKey ?? 'z')) {
        if (!e.repeat) zoomCode = e.code
        e.preventDefault()
        return
      }
      keys.add(e.code)
      dirty = true
    },
    { ...options, capture: true },
  )
  window.addEventListener(
    'keyup',
    (e) => {
      if (gesture?.sweep && e.code === 'Key' + (props().rotateKey ?? 'r').toUpperCase())
        gesture.sweep.resume = gesture.prev
      if (e.code === zoomCode) zoomCode = undefined
      keys.delete(e.code)
      dirty = true
    },
    options,
  )
  window.addEventListener(
    'blur',
    () => {
      keys.clear()
      zoomCode = undefined
      travel.reset()
      pointers.clear()
      cancel()
    },
    options,
  )
  let dragging = false
  let scene: Board | undefined
  let dynamic = false
  let optical: Board | undefined,
    previousScene: Board | undefined,
    previewKey = ''
  function tick(now: number) {
    const s = props()
    currentSocket(s)
    if (s.blocked || s.board.mode !== '3d') stopHand()
    else crank.sample(now)
    const active = !!(
      externalItem ||
      (gesture &&
        (gesture.moved || gesture.rotated) &&
        (gesture.kind === 'move' || gesture.kind === 'grab' || rotatableEnd(gesture)))
    )
    if (active !== dragging) {
      dragging = active
      s.dragging?.(active)
    }
    const dt = clamp((now - last) / 1000, 0, 0.1)
    last = now
    if (s.board.mode === '3d' && canvas.clientWidth && canvas.clientHeight) {
      if (!externalItem && !gesture && (prev?.tool !== s.tool || prev?.carry !== s.carry)) {
        if (s.tool !== 'fiber') fibreFirst = undefined
        toolYaw = undefined
        rollOffset = 0
        layer = undefined
        depthIndex = 0
      }
      if (prev?.rotation?.snap !== s.rotation?.snap) dirty = true
      const reset =
        prev?.resetView !== s.resetView || scene?.cols !== s.board.cols || scene?.rows !== s.board.rows
      if (reset) {
        cancel()
        pointers.clear()
      }
      if (reset || width !== canvas.clientWidth || height !== canvas.clientHeight) fit()
      if (prev?.perspective !== s.perspective) {
        framePlayer(camera, eye, yaw, elevation, perspective())
        dirty = true
      }
      if (s.blocked || document.activeElement?.matches('input,textarea,select,[contenteditable]')) {
        keys.clear()
        zoomCode = undefined
        travel.reset()
      }
      magnify(s.zoomPreview || zoomCode !== undefined ? 2 : 1)
      if (prev?.flying !== s.flying) travel.reset()
      const space = keys.has('Space')
      const vertical = Number(space) - Number(shiftHeld())
      const x = Number(keys.has('KeyD')) - Number(keys.has('KeyA')),
        z = Number(keys.has('KeyS')) - Number(keys.has('KeyW'))
      if (s.flying) {
        if (!prev?.flying) camera.clearViewOffset()
        hover = new Vector2(width / 2, height / 2)
      }
      const step = travel.advance(x, z, dt, !!reduced && reduced.matches)
      step.y = vertical * dt
      if (step.lengthSq()) {
        const speed = s.flying ? 96 : distance * Math.tan((camera.fov * Math.PI) / 360) * 1.8
        target.addScaledVector(step.applyAxisAngle(up, yaw), speed)
        position()
      }
      const pose = playerPose(eye, yaw, elevation, s.skin ?? 0, s.flying || step.lengthSq() > 0 || eye.y > 28)
      s.presence?.(pose)
      const players: Record<string, PlayerPose> = {}
      for (const [id, player] of Object.entries(s.players ?? {})) {
        if (
          (camera.position.x - player.x) ** 2 +
            (camera.position.y - player.y) ** 2 +
            (camera.position.z - player.z) ** 2 >
          100
        )
          players[id] = player
      }
      if (prev?.shadows !== s.shadows) r.setOptions({ shadows: s.shadows })
      if (fibreFirst && !availableSocket(s.board, fibreFirst)) fibreFirst = undefined
      if (gesture?.kind === 'grab' && gesture.moved && hover && dirty) holdBody(gesture, hover)
      if (
        dynamic &&
        prev?.runtime !== s.runtime &&
        (guidance ||
          ((hover || s.selected) &&
            s.board.parts.some((p) => {
              if (!(p.loose && (p.panel || s.selected === p.id)) && !isPivotBody(p)) return false
              const a = prev?.runtime?.bodies[p.id],
                b = s.runtime?.bodies[p.id]
              return (
                a !== b &&
                (!a ||
                  !b ||
                  a.position.some((v, i) => v !== b.position[i]) ||
                  a.rotation.some((v, i) => v !== b.rotation[i]))
              )
            })))
      )
        dirty = true
      if (!hover || (s.blocked && !externalItem)) {
        preview = undefined
        guidance = undefined
      } else if (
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
        const keepSelection =
          s.isolated && prev?.isolated === s.isolated && prev?.board === s.board ? scene?.parts : undefined
        scene = { ...s.board, runtime }
        if (keepSelection) scene.parts = keepSelection
        else if (s.isolated) {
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
        const key = pending
          .map((p) =>
            [p.model, p.boardId, p.under, p.x, p.y, p.z, p.turn, p.yaw, p.panelOffset, p.control].join('/'),
          )
          .join('|')
        if (
          key !== previewKey ||
          scene !== previousScene ||
          prev?.carry !== s.carry ||
          prev?.source !== s.source
        ) {
          optical = previewScene(drop(scene, pending), pending)
          previousScene = scene
          previewKey = key
        }
      } else {
        optical = undefined
        previewKey = ''
      }
      hints.hidden = !!s.hideHints
      hintsAt(
        s,
        dirty ||
          prev?.selected !== s.selected ||
          prev?.editTerminals !== s.editTerminals ||
          prev?.selection?.length !== s.selection?.length ||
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
          self: perspective() !== 'first' ? pose : undefined,
          players,
          direct:
            gesture?.moved && (gesture.kind === 'slide' || gesture.kind === 'spin')
              ? gesture.part?.id
              : undefined,
          tick: s.tick,
          speed: s.speed,
          release,
          lighting: s.isolated ? undefined : s.lighting,
          editing: !s.isolated && !!s.previewReadings,
          group: preview?.group,
          pivot: preview?.pivot,
          selection: net.length ? [...new Set([...(s.selection ?? []), ...net])] : s.selection,
          hover: highlight ?? undefined,
        },
      )
    }

    release = undefined
    dirty = false
    prev = s
    frame = requestAnimationFrame(tick)
  }
  frame = requestAnimationFrame(tick)
  return {
    view,
    rotateDrag,
    grab: (model: string, vertical: boolean, x: number, y: number, assembly?: Part[]) =>
      r.grab(model, vertical, new Vector2(x * 2 - 1, 1 - y * 2), assembly),
    external,
    externalDrop,
    joiningFibre: () => !!fibreFirst,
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
      cancel()
      disconnect.remove()
      hints.remove()
      box.remove()
      events.abort()
      cancelAnimationFrame(frame)
      r.dispose()
    },
  }
}

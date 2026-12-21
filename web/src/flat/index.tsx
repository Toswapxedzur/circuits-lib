import { t } from '../i18n'
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { PointerEvent } from 'react'
import type { Board, EditorProps, Part } from '../types'
import {
  addParts,
  center,
  closestPoint,
  distance,
  grid,
  isBody,
  isNode,
  isWire,
  moveFlat,
  newId,
  partAt,
  route,
  same,
  segmentDistance,
  snap,
  terminals,
  wire,
  wireCurrents,
  wireEnd,
} from './circuit'
import type { Point } from './circuit'
import { contact } from './physics'
import { blue, SymbolView } from './symbol'

export { flatDemo, rotateFlat } from './circuit'

interface Camera {
  x: number
  z: number
  zoom: number
}
interface Gesture {
  kind: 'pan' | 'place' | 'draw' | 'move' | 'press'
  pointer: number
  at: Point
  start: Point
  anchor: Point
  camera: Camera
  part?: Part
  end?: number
  group?: string
}
type Event = PointerEvent<SVGSVGElement>
const zoomLimit = (n: number) => Math.min(32, Math.max(0.15, n))
const midpoint = (a: Point, b: Point): Point => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]

function fit(board: Board, w: number, h: number): Camera {
  if (!board.parts.length) return { x: 0, z: 0, zoom: 8 }
  let left = Infinity,
    right = -Infinity,
    top = Infinity,
    bottom = -Infinity
  for (const p of board.parts)
    for (const [x, z] of terminals(p)) {
      left = Math.min(left, x)
      right = Math.max(right, x)
      top = Math.min(top, z)
      bottom = Math.max(bottom, z)
    }
  const zoom = zoomLimit(
    Math.min(
      10,
      Math.max(220, w - (w < 600 ? 30 : 120)) / (right - left + 30),
      Math.max(160, h - 176) / (bottom - top + 20),
    ),
  )
  const labelSpace = w < 600 && board.parts.some((p) => isBody(p) && p.x >= right - 2) ? 7 : 0
  return { x: (left + right) / 2 + labelSpace, z: (top + bottom) / 2 + 8 / zoom, zoom }
}

function placement(model: string, turn: number, index: number, at: Point) {
  const pins = terminals(partAt('', model, [0, 0], turn))
  const [x, z] = pins[index % pins.length] ?? pins[0]
  return partAt('', model, [at[0] - x, at[1] - z], turn)
}

// Snap close to a terminal even when zoomed out. A wire-only vertex can
// be moved independently, while dragging a part's pin starts a connection.
function pick(board: Board, at: Point, radius: number) {
  let closest = radius
  let target = snap(at)
  let pin: Part | undefined, end: number | undefined, body: Part | undefined
  for (const p of board.parts) {
    const points = terminals(p)
    points.forEach((pt, index) => {
      const d = distance(at, pt)
      if (d > closest || (d === closest && pin && (isNode(pin) || (isBody(pin) && isWire(p))))) return
      closest = d
      target = pt
      pin = p
      end = index
    })
    if (isWire(p)) {
      if (!body && segmentDistance(at, points[0], points[1]) < radius) body = p
    } else if (isBody(p)) {
      const wide = p.model === 'ic' || p.model.startsWith('transistor_')
      if (
        distance(at, center(p)) < (wide ? 6 : 4.5) ||
        points.some((point) => segmentDistance(at, center(p), point) < radius)
      )
        body = p
    }
  }
  if (!pin && body && isWire(body)) {
    const [a, b] = terminals(body)
    target = closestPoint(target, a, b)
  }
  return { part: pin ?? body, target, end }
}

const css = `
.flat-editor {
  display:block; width:100%; height:100%; background:var(--flat-sheet); touch-action:none;
  user-select:none; -webkit-user-select:none; -webkit-touch-callout:none; overflow:hidden;
  --flat-sheet:#182334; --flat-ink:#becfe6; --flat-text:#ebf1fb; --flat-muted:#b0bfd4;
  --flat-paper:#22334d; --flat-dot:#405573; --flat-active:#70afff;
}
.flat-editor .flat-flow { animation:flat-current linear infinite; }
@keyframes flat-current { to { stroke-dashoffset:-3; } }
@media (prefers-reduced-motion: reduce) { .flat-editor .flat-flow { animation:none; } }
`

export default function FlatEditor(props: EditorProps) {
  const {
    board,
    selected,
    select,
    change,
    tool,
    turn,
    terminal,
    readings,
    running,
    notice,
    resetView,
    setTool,
  } = props
  const svg = useRef<SVGSVGElement>(null)
  const pattern = useId()
  const [[w, h], resize] = useState<Point>([960, 640])
  const [camera, setCamera] = useState<Camera>()
  const view = camera ?? fit(board, w, h)
  const { zoom } = view
  const [hover, setHover] = useState<Point>()
  const [straight, setStraight] = useState(false)
  const [anchor, setAnchor] = useState<Point>()
  const [preview, setPreview] = useState<Board>()
  const pointers = useRef(new Map<number, Point>())
  const drag = useRef<Gesture | undefined>(undefined)
  const wireTool = tool === 'wire_2'
  const local = (ev: { clientX: number; clientY: number }): Point => {
    const box = svg.current!.getBoundingClientRect()
    return [ev.clientX - box.left - w / 2, ev.clientY - box.top - h / 2]
  }
  const world = ([x, z]: Point): Point => [view.x + x / zoom, view.z + z / zoom]
  const aim = (point: Point) => pick(board, point, Math.min(3.5, Math.max(1.2, 12 / zoom)))
  function magnify(from: Point, to: Point, ratio: number) {
    const [x, z] = world(from)
    const k = zoomLimit(zoom * ratio)
    setCamera({ x: x - to[0] / k, z: z - to[1] / k, zoom: k })
  }
  function control(part: Part, value: number, group?: string) {
    change(
      { ...board, parts: board.parts.map((p) => (p.id === part.id ? { ...p, control: value } : p)) },
      group,
    )
  }
  function cancel() {
    const g = drag.current
    if (g?.kind === 'press') control(g.part!, 0, g.group)
    drag.current = undefined
    setPreview(undefined)
    setAnchor(undefined)
    setHover(undefined)
  }

  useLayoutEffect(() => {
    const element = svg.current!
    const watch = new ResizeObserver(([entry]) => resize([entry.contentRect.width, entry.contentRect.height]))
    watch.observe(element)
    return () => watch.disconnect()
  }, [])
  useLayoutEffect(() => {
    setCamera(undefined)
    cancel()
  }, [resetView])
  useEffect(() => {
    setAnchor(undefined)
    setHover(undefined)
  }, [tool])
  useEffect(() => {
    const element = svg.current!
    function wheel(e: WheelEvent) {
      e.preventDefault()
      if (!drag.current) magnify(local(e), local(e), Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.0016)))
    }
    const escape = (e: KeyboardEvent) => {
      if (e.isComposing || e.keyCode === 229) return
      if (e.key === 'Escape' && !document.querySelector('.dismiss')) {
        cancel()
        setTool('')
      }
    }
    element.addEventListener('wheel', wheel, { passive: false })
    window.addEventListener('keydown', escape)
    const blur = () => {
      pointers.current.clear()
      cancel()
    }
    window.addEventListener('blur', blur)
    return () => {
      element.removeEventListener('wheel', wheel)
      window.removeEventListener('keydown', escape)
      window.removeEventListener('blur', blur)
    }
  })

  function down(ev: Event) {
    if (ev.button === 2) {
      cancel()
      setTool('')
      return
    }
    ev.preventDefault()
    ev.currentTarget.setPointerCapture(ev.pointerId)
    const start = local(ev)
    pointers.current.set(ev.pointerId, start)
    if (pointers.current.size > 1) {
      cancel()
      return
    }
    const at = world(start)
    const { part, target, end } = aim(at)
    const g: Gesture = {
      kind: 'pan',
      pointer: ev.pointerId,
      at,
      start,
      anchor: target,
      camera: view,
      part,
      end,
    }
    if (ev.button === 0) {
      if (wireTool) {
        g.kind = 'draw'
        g.anchor = anchor ?? target
        setAnchor(g.anchor)
      } else if (tool) g.kind = 'place'
      else if (part) {
        if (end !== undefined && isBody(part)) g.kind = 'draw'
        else if (part.model === 'press' && distance(at, center(part)) < 4.5 && !ev.altKey) {
          g.kind = 'press'
          g.group = 'momentary'
          control(part, 1, g.group)
        } else g.kind = 'move'
      }
    }
    setCamera(view)
    setHover(at)
    setStraight(ev.shiftKey)
    drag.current = g
  }

  function moved(g: Gesture, at: Point, detach: boolean) {
    const dx = grid(at[0] - g.at[0]),
      dz = grid(at[1] - g.at[1])
    const part = g.part!
    const end = isWire(part) && !detach ? wireEnd(part, g.at) : g.end
    return moveFlat(board, part, [dx, dz], detach, end, g.at)
  }

  function move(ev: Event) {
    const pos = local(ev)
    const active = pointers.current
    if (active.size >= 2 && active.has(ev.pointerId)) {
      const [a, b] = active.values()
      active.set(ev.pointerId, pos)
      const [c, d] = active.values()
      magnify(midpoint(a, b), midpoint(c, d), distance(c, d) / Math.max(distance(a, b), 1))
      return
    }
    if (active.has(ev.pointerId)) active.set(ev.pointerId, pos)
    const at = world(pos)
    const g = drag.current
    if (g && g.pointer !== ev.pointerId) return
    setHover(at)
    setStraight(ev.shiftKey)
    if (!g || distance(pos, g.start) < 4) return
    if (g.kind === 'pan') {
      setCamera({
        ...g.camera,
        x: g.camera.x - (pos[0] - g.start[0]) / zoom,
        z: g.camera.z - (pos[1] - g.start[1]) / zoom,
      })
    } else if (g.kind === 'move') setPreview(moved(g, at, ev.altKey))
    else if (g.kind === 'draw') setAnchor(g.anchor)
  }

  function up(ev: Event) {
    pointers.current.delete(ev.pointerId)
    const g = drag.current
    if (!g || g.pointer !== ev.pointerId) return
    drag.current = undefined
    setPreview(undefined)
    if (ev.pointerType === 'touch') setHover(undefined)
    const pos = local(ev)
    const at = world(pos)
    const { target } = aim(at)
    const clicked = distance(pos, g.start) < 4
    const p = g.part
    if (g.kind === 'pan') {
      if (clicked) select(null)
    } else if (g.kind === 'place') {
      const part = { ...placement(tool, turn, terminal, target), id: newId() }
      const next = addParts(board, [part])
      if (next === board) notice(t('This spot is occupied', '此处已被占用'))
      else {
        change(next)
        select(part.id)
      }
    } else if (g.kind === 'draw') {
      if (!wireTool && clicked) {
        setAnchor(undefined)
        select(p!.id)
        return
      }
      if (same(g.anchor, target)) {
        setAnchor(wireTool ? g.anchor : undefined)
        return
      }
      const points = route(board, g.anchor, target, ev.shiftKey)
      const lines = points.slice(1).map((b, i) => wire(newId(), points[i], b))
      const next = addParts(board, lines)
      if (next !== board) {
        change(next)
        select(null)
      }
      setAnchor(undefined)
    } else if (g.kind === 'press') {
      control(p!, 0, g.group)
      select(p!.id)
    } else if (p) {
      if (clicked) {
        if (p.model === 'switch') control(p, (p.control ?? 0) > 0.5 ? 0 : 1)
        select(p.id)
      } else {
        const next = moved(g, at, ev.altKey)
        if (next !== board) {
          change(next)
          select(next.parts.some((q) => q.id === p.id) ? p.id : null)
        } else if (p.locked) notice(t('Unlock this part to move it', '请先解锁元件再移动'))
        else if (distance(at, g.at) > 1.5)
          notice(
            t(
              'A fixed connection blocks this move. Alt-drag to detach.',
              '固定连接阻止了移动。按住 Alt 拖动即可断开连接。',
            ),
          )
      }
    }
  }

  const drawing = preview ?? board
  const flow = useMemo(() => wireCurrents(drawing, readings), [drawing, readings])
  const nodes = useMemo(() => {
    const result = new Map<string, { point: Point; parts: Part[] }>()
    for (const p of drawing.parts)
      for (const point of terminals(p)) {
        if (!result.has(contact(point))) result.set(contact(point), { point, parts: [] })
        result.get(contact(point))!.parts.push(p)
      }
    return [...result.values()]
  }, [drawing])
  const hit = hover && aim(hover)
  const ghost = hit && tool && !wireTool ? placement(tool, turn, terminal, hit.target) : null
  const path = anchor && hit && !ghost ? route(board, anchor, hit.target, straight) : null
  const pitch = 2 * zoom * Math.max(1, 2 ** Math.ceil(Math.log2(9 / (2 * zoom))))
  const dx = w / 2 - view.x * zoom,
    dz = h / 2 - view.z * zoom
  const cursor =
    tool || anchor
      ? 'crosshair'
      : hit?.part
        ? ['switch', 'press'].includes(hit.part.model)
          ? 'pointer'
          : hit.end !== undefined && isBody(hit.part)
            ? 'crosshair'
            : 'move'
        : drag.current
          ? 'grabbing'
          : 'grab'
  return (
    <svg
      ref={svg}
      className="flat-editor"
      role="application"
      aria-label={t('2D circuit editor', '原理图编辑器')}
      style={{ cursor }}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onContextMenu={(e) => e.preventDefault()}
      onPointerLeave={() => {
        if (!drag.current) setHover(undefined)
      }}
      onPointerCancel={(e) => {
        pointers.current.delete(e.pointerId)
        cancel()
      }}
    >
      <style>{css}</style>
      <defs>
        <pattern
          id={pattern}
          width={pitch}
          height={pitch}
          x={(dx % pitch) - pitch / 2}
          y={(dz % pitch) - pitch / 2}
          patternUnits="userSpaceOnUse"
        >
          <circle cx={pitch / 2} cy={pitch / 2} r=".95" fill="var(--flat-dot)" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${pattern})`} />
      <g
        transform={`translate(${dx} ${dz}) scale(${zoom})`}
        pointerEvents="none"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      >
        {[...drawing.parts.filter(isWire), ...drawing.parts.filter(isBody)].map((p) => (
          <SymbolView
            key={p.id}
            p={p}
            highlighted={p.id === selected || (!tool && hit?.part?.id === p.id)}
            reading={readings[p.id]}
            current={flow.get(p.id)}
            running={running}
            zoom={zoom}
          />
        ))}
        {nodes.map(({ point, parts }) => {
          const active = (hit && same(point, hit.target)) || parts.some((p) => p.id === selected)
          const joint = parts.some(isNode) || parts.length >= 3
          const open = parts.length === 1 && !joint
          if (!active && !open && !joint && !wireTool) return null
          const r = Math.max(0.57, 3.5 / zoom)
          const color = active || wireTool ? blue : 'var(--flat-ink)'
          return (
            <circle
              key={contact(point)}
              cx={point[0]}
              cy={point[1]}
              r={active ? r * 1.35 : r}
              fill={open ? 'var(--flat-paper)' : color}
              stroke={color}
              strokeWidth={Math.max(0.3, 1.5 / zoom)}
            />
          )
        })}
        {ghost && (
          <g opacity=".72">
            <SymbolView p={ghost} highlighted running={false} zoom={zoom} />
            {terminals(ghost).map(([x, z]) => (
              <circle key={x + ',' + z} cx={x} cy={z} r=".68" fill={blue} />
            ))}
          </g>
        )}
        {path && (
          <polyline points={path.join(' ')} stroke={blue} strokeWidth=".42" strokeDasharray="1.3 .75" />
        )}
        {anchor && <circle cx={anchor[0]} cy={anchor[1]} r=".88" fill={blue} />}
        {hit && (anchor || tool) && (
          <circle
            cx={hit.target[0]}
            cy={hit.target[1]}
            r={Math.max(1.25, 9 / zoom)}
            stroke={blue}
            strokeWidth=".27"
          />
        )}
      </g>
    </svg>
  )
}

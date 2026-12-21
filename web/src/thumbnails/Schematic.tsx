import { useMemo } from 'react'
import type { Board, Readings } from '../types'
import { isBody, isNode, isWire, terminals, wireCurrents } from '../flat/circuit'
import { contact } from '../flat/physics'
import { SymbolView } from '../flat/symbol'

export function layout(board: Board) {
  let left = Infinity,
    right = -Infinity,
    top = Infinity,
    bottom = -Infinity
  const nodes = new Map<string, { x: number; z: number; count: number; joint: boolean }>()
  function include(x: number, z: number, pad: number) {
    left = Math.min(left, x - pad)
    right = Math.max(right, x + pad)
    top = Math.min(top, z - pad)
    bottom = Math.max(bottom, z + pad)
  }
  for (const p of board.parts) {
    if (isBody(p)) include(p.x, p.z, 10)
    for (const point of terminals(p)) {
      const [x, z] = point
      include(x, z, 4)
      const key = contact(point)
      const node = nodes.get(key) ?? { x, z, count: 0, joint: false }
      node.count++
      node.joint ||= isNode(p) || node.count >= 3
      nodes.set(key, node)
    }
  }
  if (!board.parts.length) include(0, 0, 20)
  return {
    viewBox: [left, top, right - left, bottom - top].join(' '),
    parts: [...board.parts.filter(isWire), ...board.parts.filter(isBody)],
    pins: [...nodes].filter(([, n]) => n.joint || n.count === 1),
  }
}

export function Schematic({ board, readings, live }: { board: Board; readings: Readings; live: boolean }) {
  const { viewBox, parts, pins } = useMemo(() => layout(board), [board])
  const flow = useMemo(() => wireCurrents(board, readings), [board, readings])
  return (
    <svg
      aria-hidden="true"
      className="schematic-preview"
      style={{ position: 'absolute', inset: '5%', width: '90%', height: '90%', pointerEvents: 'none' }}
      viewBox={viewBox}
      strokeLinecap="round"
      strokeLinejoin="round"
      fill="none"
    >
      <style>{`
        .schematic-preview { --flat-sheet:#1c202a; --flat-ink:#becfe6; --flat-paper:#22334d }
        .schematic-preview .flat-flow { animation:preview-current linear infinite }
        @keyframes preview-current { to { stroke-dashoffset:-3 } }
      `}</style>
      {parts.map((p) => (
        <SymbolView
          key={p.id}
          p={p}
          reading={readings[p.id]}
          current={flow.get(p.id)}
          running={live}
          zoom={2.5}
        />
      ))}
      {pins.map(([key, { x, z, joint }]) => (
        <circle
          key={key}
          cx={x}
          cy={z}
          r="1"
          fill={joint ? 'var(--flat-ink)' : 'var(--flat-paper)'}
          stroke="var(--flat-ink)"
          strokeWidth=".5"
        />
      ))}
    </svg>
  )
}

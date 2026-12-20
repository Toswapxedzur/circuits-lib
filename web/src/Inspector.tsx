import { Lock, LockOpen, RotateCw, Trash2 } from 'lucide-react'
import { catalog, devices } from './board'
import { Button, label, Panel, replace } from './ui'
import type { EditorProps, Part } from './types'
import { validate } from './worlds'

const fields: Record<string, string[]> = {
  RESISTOR: ['Resistance (Ω)'],
  CAPACITOR: ['Capacitance (F)', 'Series resistance (Ω)'],
  BATTERY: ['Voltage (V)', 'Internal resistance (Ω)'],
  DIODE: ['Forward (Ω)', 'Reverse (Ω)'],
  SOLAR: ['Irradiance (0–1)'],
}
export function Inspector({
  part: p,
  left,
  editor,
  rotate,
  remove,
}: {
  left: boolean
  part: Part
  editor: EditorProps
  rotate: () => void
  remove: () => void
}) {
  const { board, select, change, readings, notice } = editor
  const reading = readings[p.id]
  const spec = catalog.find((c) => c.model === p.model)
  const params = spec?.params.map((v, i) => p.params?.[i] ?? v) ?? []
  const slider = p.model.startsWith('varres_')
  const panel = board.mode === '3d' && spec?.kind === 'SOLAR'
  function update(properties: Partial<Part>, group?: string) {
    const next = replace(board, { ...p, ...properties })
    try {
      validate(next)
      change(next, group)
      return true
    } catch {
      notice('Check the value and its range')
      return false
    }
  }
  return (
    <Panel
      title={label(p.model)}
      side={left ? 'left inspector' : 'right inspector'}
      close={() => select(null)}
    >
      {reading && spec?.kind !== 'CONDUCTOR' && (
        <div className="meters">
          <strong>{reading.voltage.toFixed(3)} V</strong>
          <strong>{(reading.current * 1000).toFixed(2)} mA</strong>
          {reading.charge != null && <span>{(reading.charge * 1000).toFixed(4)} mC</span>}
        </div>
      )}
      {slider ? (
        <label>
          Resistance · {Math.round(10 + 990 * (p.control ?? 0))} Ω
          <input
            type="range"
            min={0}
            max={1}
            step=".001"
            value={p.control ?? 0}
            onChange={(e) => update({ control: +e.target.value }, 'control-' + p.id)}
          />
        </label>
      ) : panel ? (
        <p>Sunlight · {Math.round(devices(board).find((d) => d.id === p.id)!.params[0] * 100)}%</p>
      ) : (
        params.map((v, i) => (
          <label key={i}>
            {fields[spec!.kind][i]}
            <input
              key={v}
              type="number"
              step="any"
              defaultValue={v}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur()
              }}
              onBlur={(e) => {
                const n = e.target.valueAsNumber
                if (n !== v) {
                  params[i] = n
                  if (!update({ params: [...params] })) e.target.value = String(v)
                }
              }}
            />
          </label>
        ))
      )}
      {p.model === 'battery' && board.mode === '3d' && (
        <button className="primary" onClick={() => update({ ejected: !p.ejected })}>
          {p.ejected ? 'Reinsert cell' : 'Eject cell'}
        </button>
      )}
      {board.mode === '2d' && (
        <label>
          Motion
          <select
            value={p.locked ? 'locked' : p.oriented ? 'oriented' : p.pivot ? 'pivot' : 'free'}
            onChange={(e) => {
              const mode = e.target.value
              update({
                locked: mode === 'locked',
                oriented: mode === 'oriented',
                pivot:
                  mode === 'pivot'
                    ? p.model === 'wire_2'
                      ? [p.x, p.z]
                      : [p.pins![0], p.pins![1]]
                    : undefined,
              })
            }}
          >
            <option value="free">Free</option>
            {p.model !== 'junction' && (
              <>
                <option value="oriented">Fixed angle</option>
                <option value="pivot">Pivot</option>
              </>
            )}
            <option value="locked">Locked</option>
          </select>
        </label>
      )}
      {p.model === 'switch' && (
        <button
          aria-pressed={(p.control ?? 0) > 0.5}
          onClick={() => update({ control: Number((p.control ?? 0) <= 0.5) })}
        >
          {(p.control ?? 0) > 0.5 ? 'Closed · on' : 'Open · off'}
        </button>
      )}
      {p.model === 'press' && <p>Hold the button on the board to close the circuit.</p>}
      {spec?.kind === 'NONE' && <p>This part has no electrical model.</p>}
      {p.model === 'transistor_pnp' && <p>Uses the desktop NPN approximation.</p>}
      {p.model === 'wire_2' && board.mode === '2d' && (
        <button aria-pressed={!!p.rigid} onClick={() => update({ rigid: !p.rigid })}>
          {p.rigid ? 'Rigid wire' : 'Flexible wire'}
        </button>
      )}
      <div className="row">
        <Button label="Rotate (R)" disabled={p.locked || p.model === 'junction'} onClick={rotate}>
          <RotateCw />
        </Button>
        {board.mode === '3d' && (
          <Button
            label={p.locked ? 'Unlock' : 'Lock'}
            aria-pressed={!!p.locked}
            onClick={() => update({ locked: !p.locked })}
          >
            {p.locked ? <Lock /> : <LockOpen />}
          </Button>
        )}
        <Button label="Delete" className="danger" disabled={p.locked} onClick={remove}>
          <Trash2 />
        </Button>
      </div>
    </Panel>
  )
}

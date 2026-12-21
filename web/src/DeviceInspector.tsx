import { useEffect, useState } from 'react'
import { terminals } from './board'
import { controlValue, rangeDistance, trimCapacitance, tripLimit, waveFrequency } from './expansion'
import { measure } from './flat/symbol'
import { angleOf, latched, signalColor } from './partState'
import { seconds } from './lab/recorder'
import { Numeric } from './PhysicsInputs'
import { standSpec } from './stands'
import type { Board, Part } from './types'

const toggles: Record<string, [string, string]> = {
  tilt: ['Stem to pin 1', 'Stem to pin 2'],
  selector: ['A1 ↔ A2', 'B1 ↔ B2'],
  motion: ['Simulate motion', 'Motion simulated'],
  wet: ['Simulate water', 'Water simulated'],
  fork: ['Block beam', 'Beam blocked'],
}
export function toggleLabel(model: string, on: boolean) {
  return toggles[model]?.[+on] ?? (on ? 'Closed · on' : 'Open · off')
}

export function deviceAdjustment(p: Part) {
  const value = controlValue(p)
  switch (p.model) {
    case 'wave':
      return { text: `Square wave · ${+waveFrequency(p).toFixed(2)} Hz`, value }
    case 'trim':
      return { text: `Capacitance · ${+trimCapacitance(p).toFixed(1)} µF`, value }
    case 'range':
      return { text: `Target distance · ${+rangeDistance(p).toFixed(2)} posts`, value }
  }
}

const hints: Record<string, string> = {
  relay: 'The coil moves COM from NC to NO.',
  transformer: 'Drive P with AC. Measure the output across S.',
  bridge: 'Connect the source to AC1 and AC2. Take DC from + and −.',
  fork: 'When powered, a blocked beam connects IN to OUT.',
  motion: 'When powered, motion connects + to OUT.',
  range: 'OUT scales IN from zero to full voltage over 10 posts.',
  counter: 'Counts rising edges at 1.5 V on IN.',
  scope: 'Measure A and B across separate pairs of probes.',
  compass: 'The needle follows the field. Both pins are isolated.',
  servo_b: 'SIG controls the angle from ground to supply voltage.',
  servo_f: 'SIG controls the angle from ground to supply voltage.',
}

// Sort each axis separately so a missing centre pin stays blank and the
// labels follow the board orientation through all four quarter turns.
export function PinMap({ p, labels }: { p: Part; labels: readonly string[] }) {
  if (p.loose || labels[0] === '1') return null
  const coords = terminals(p)
  const axis = (n: number) => [...new Set(coords.filter((_, i) => i % 2 === n))].sort((a, b) => a - b)
  const cols = axis(0),
    rows = axis(1)
  const stand = standSpec(p.model)
  const hint = stand
    ? ['Aim by voltage when powered.', stand.pan && 'H pans.', stand.tilt && 'V tilts.']
        .filter(Boolean)
        .join(' ')
    : hints[p.model]
  return (
    <details className="physics-group">
      <summary>Pin layout · top view</summary>
      <div className="device-pins" style={{ gridTemplateColumns: `repeat(${cols.length}, 1fr)` }}>
        {labels.map((name, i) => {
          const x = coords[i * 2],
            z = coords[i * 2 + 1]
          const post = `${x / 12}, ${z / 12}`
          return (
            <span key={i} style={{ gridColumn: cols.indexOf(x) + 1, gridRow: rows.indexOf(z) + 1 }}>
              {name}
              <small>{post}</small>
            </span>
          )
        })}
      </div>
      {hint && <p>{hint}</p>}
    </details>
  )
}

type Props = {
  p: Part
  scene: Board
  update: (properties: Partial<Part>) => boolean
  notice: (message: string) => void
  tick?: number
}

type Sample = { a: number; b: number; tick: number }
// Keep the last four seconds while selected. Repeated frames while paused
// replace their sample, and a rewind starts a fresh sweep.
function Scope({ tick, a, b }: Sample) {
  const [samples, setSamples] = useState<Sample[]>([])
  useEffect(() => {
    setSamples((prev) => [
      ...(tick < (prev.at(-1)?.tick ?? 0) ? [] : prev.filter((s) => s.tick < tick && tick - s.tick <= 80)),
      { tick, a, b },
    ])
  }, [a, b, tick])
  const peak = Math.max(1, ...samples.map((s) => Math.max(Math.abs(s.a), Math.abs(s.b))))
  const y = (v: number) => 42 - (36 * v) / peak
  return (
    <>
      <div className="meters scope-values">
        <div>
          <small>Channel A</small>
          <strong>{measure(a, 'V')}</strong>
        </div>
        <div>
          <small>Channel B</small>
          <strong>{measure(b, 'V')}</strong>
        </div>
      </div>
      <svg viewBox="0 0 248 84" className="lab-scope" role="img" aria-label="Channel A and B voltage history">
        <path d="M4 42h240" stroke="#53617b" />
        {(['a', 'b'] as const).map((channel) => (
          <polyline
            key={channel}
            points={samples.map((s) => `${244 - 3 * (tick - s.tick)},${y(s[channel]).toFixed(2)}`).join(' ')}
            stroke={channel === 'a' ? '#7fe5ff' : '#ffc67d'}
            strokeWidth="2"
            strokeLinejoin="round"
            fill="none"
          />
        ))}
      </svg>
      <div className="lab-line">
        <small>{seconds(80)} s</small>
        <small>±{measure(peak, 'V')}</small>
      </div>
    </>
  )
}

export function DeviceControls({ p, scene, update, notice, tick }: Props) {
  const data = scene.runtime?.instruments?.[p.id]
  const reset = () => update({ reset: !p.reset })
  switch (p.model) {
    case 'fuse':
    case 'breaker': {
      const fuse = p.model === 'fuse'
      return (
        <>
          <label className="trip-current">
            Trip current (A)
            <Numeric
              label="Trip current (A)"
              name="tripCurrent"
              value={tripLimit(p)}
              notice={notice}
              change={(tripCurrent) => update({ tripCurrent })}
            />
          </label>
          {latched(p, data) && (
            <>
              <p role="status">{fuse ? 'Fuse blown' : 'Breaker tripped'} · clear the fault first</p>
              <button className="device-action" onClick={reset}>
                {fuse ? 'Replace fuse' : 'Reset breaker'}
              </button>
            </>
          )}
        </>
      )
    }
    case 'scope':
      return <Scope a={data?.a ?? 0} b={data?.b ?? 0} tick={tick ?? 0} />
    case 'counter': {
      const count = !!data?.reset === !!p.reset ? (data?.count ?? 0) : 0
      return (
        <div className="row">
          <strong>
            {count} {count === 1 ? 'pulse' : 'pulses'}
          </strong>
          <button className="device-action" disabled={!count} onClick={reset}>
            Reset count
          </button>
        </div>
      )
    }
    case 'signal':
      return (
        <div className="device-lamps" aria-label={`Signal · ${signalColor(scene, p) ?? 'off'}`}>
          {(['red', 'amber', 'green'] as const).map((lens) => (
            <div key={lens}>
              <small>{lens}</small>
              <strong>{Math.round(100 * (data?.[lens] ?? 0))}%</strong>
            </div>
          ))}
        </div>
      )
    case 'relay':
      return <p>COM ↔ {data?.pose ? 'NO' : 'NC'}</p>
    case 'solenoid':
      return <p>Plunger · {data?.pose ? 'retracted' : 'extended'}</p>
    case 'limit':
      return <p>Contact · {data?.pose || controlValue(p) > 0.5 ? 'closed' : 'open'}</p>
    case 'motion':
    case 'fork':
      return <p>Output · {data?.active ? 'closed' : 'open'}</p>
    case 'range':
      return <p>{data?.active ? `Detected · ${+(data.distance * 10).toFixed(2)} posts` : 'Unpowered'}</p>
    case 'wet':
      return (
        <p>Probe · {controlValue(p) > 0.5 || (scene.waterLevel ?? -Infinity) >= p.y + 5 ? 'wet' : 'dry'}</p>
      )
    case 'transformer':
      return <p>Induced · {measure(data?.secondary ?? 0, 'V')} · 1∶2</p>
    case 'gate':
    case 'servo_b':
    case 'servo_f':
    case 'compass':
      return (
        <p>
          {p.model === 'compass' ? 'Heading' : 'Angle'} · {Math.round(angleOf(scene, p)!)}°
        </p>
      )
    case 'wave':
      return <p>±5 V output</p>
    case 'coin':
      return <p>3 V · 12 Ω internal resistance</p>
    case 'jack':
      return <p>5 V · 0.1 Ω internal resistance</p>
    case 'inductor':
      return <p>5 H · 25 Ω winding</p>
    case 'crystal':
      return <p>Static model · 1 µF with 100 Ω series resistance</p>
  }
  return null
}

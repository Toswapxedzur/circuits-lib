import { useMemo } from 'react'
import { Lock, LockOpen, RotateCcw, RotateCw, Trash2 } from 'lucide-react'
import { measurable, catalog, invalidPlacementIndex, isHolder, momentary, toggled } from './board'
import { Button, label, Panel, replace } from './ui'
import type { EditorProps, Part } from './types'
import { validate } from './worlds'
import { measure } from './flat/symbol'
import { neighbors } from './modules'
import { focalLength, isOptic, opticYaw, splitRatio } from './opticalParts'
import { PhysicsInspector } from './PhysicsInspector'
import { DeviceControls, PinMap, deviceAdjustment, toggleLabel } from './DeviceInspector'
import { StandControls, FibreControls } from './OpticsInspector'
import { pinLabels } from './expansion'
import { Numeric } from './PhysicsInputs'
import { motorResistance } from './mechanics'
import './physicsInputs.css'
import './inspector.css'
import './deviceInspector.css'
import { paths, powered, beamWidth } from './lightPaths'

const fields: Record<string, string[]> = {
  RESISTOR: ['Resistance (Ω)'],
  CAPACITOR: ['Capacitance (F)', 'Series resistance (Ω)'],
  BATTERY: ['Voltage (V)', 'Internal resistance (Ω)'],
  DIODE: ['Forward (Ω)', 'Reverse (Ω)'],
  SOLAR: ['Irradiance (0–1)'],
}
// A manual stimulus represents the environment. Never request browser sensor
// permissions or suggest that these idealized devices sample the room.
function adjustment(p: Part, params: number[]): { text: string; value: number; max?: number } | undefined {
  const v = p.control ?? 0
  if (isOptic(p.model))
    return { text: `Yaw · ${Math.round(opticYaw(p))}°`, value: opticYaw(p) + 90, max: 180 }
  if (p.model.startsWith('varres_')) {
    const ohms = Math.round(10 + 990 * v)
    const text = p.model === 'varres_tee' ? `Wiper · ${ohms} Ω / ${1010 - ohms} Ω` : `Resistance · ${ohms} Ω`
    return { text, value: v }
  }
  switch (p.model) {
    case 'laser':
    case 'electromagnet':
    case 'spotlight': {
      const value = p.control ?? 25 / 65
      return { text: `Elevation · ${Math.round(value * 65 - 25)}°`, value }
    }
    case 'generator':
      return { text: `Crank · ${Math.round(v * 120)} rpm · ${(params[0] * v).toFixed(2)} V`, value: v }
    case 'mic':
      return { text: `Signal · ${(params[0] * v * 1000).toFixed(1)} mV`, value: v }
    case 'photo':
    case 'photodiode': {
      const value = p.control ?? 1
      return { text: `Background light · ${Math.round(value * 100)}%`, value }
    }
    case 'rgb':
      return { text: `Hue · ${Math.round(360 * v)}°`, value: v }
    case 'digit': {
      const value = Math.round((p.control ?? 8 / 9) * 9)
      return { text: `Display · ${value}`, value, max: 9 }
    }
    default:
      return deviceAdjustment(p)
  }
}

const description: Record<string, string> = {
  collimator: 'Place on a single snap to raise the beam. Aim the open end to collect or project light.',
  mirror: 'Drag the mirror to steer a beam.',
  splitter: 'The remaining light passes straight through.',
  lens: 'One post spacing equals 12 units.',
  varres_tee: 'The stem is the wiper. Readings are for the first leg.',
  voltmeter: 'Connect in parallel. The scale spans 0–6 V.',
  ammeter: 'Connect in series. The scale spans 0–100 mA.',
  piezo: 'Resistive load only. No audio playback.',
  mic: 'Set a simulated DC signal.',
  photo: 'Simulated light varies resistance from 100 kΩ to 100 Ω.',
  photodiode: 'Simulated light drives a photovoltaic model up to 1 mA.',
  ir: 'Click to simulate an IR signal across the two end contacts.',
  tilt: 'Click to switch which end connects to the stem.',
  digit: 'Manual display. The pins are inactive.',
}

export function Inspector({
  part: p,
  left,
  editor,
  rotate,
  rotateKey = 'r',
  remove,
  tick,
}: {
  left: boolean
  part: Part
  editor: EditorProps
  rotate: () => void
  rotateKey?: string
  remove: () => void
  tick?: number
}) {
  const { board, select, change, readings, notice, runtime } = editor
  const tripped = runtime?.tripped?.[p.id]
  const reading = p.loose || p.ejected || tripped ? undefined : readings[p.id]
  const spec = catalog.find((c) => c.model === p.model)
  const pins = pinLabels(p.model)
  const params = spec?.params.map((v, i) => p.params?.[i] ?? v) ?? []
  const panel = board.mode === '3d' && p.model === 'solar_panel'
  const slider = panel
    ? { text: `Sunlight · ${Math.round((p.control ?? 1) * 100)}%`, value: p.control ?? 1, max: 1 }
    : p.model === 'generator' && motorResistance(board, p) !== undefined
      ? {
          text: `Hand crank · ${Math.round((p.control ?? 0) * 120)} rpm target`,
          value: p.control ?? 0,
          max: 1,
        }
      : adjustment(p, params)
  const sensor = panel || p.model === 'photo' || p.model === 'photodiode'
  const scene = useMemo(() => (runtime ? { ...board, runtime } : board), [board, runtime])
  const links = useMemo(() => (p.loose ? [] : neighbors(board, p).filter((q) => !q.loose)), [board, p])
  const beam = p.model === 'laser' && powered(reading) ? paths(scene).beam(p) : undefined
  const on = (p.control ?? 0) > 0.5
  function update(properties: Partial<Part>, group?: string) {
    return edit({ ...p, ...properties }, group)
  }
  function edit(part: Part, group?: string) {
    const next = replace(board, part)
    try {
      if (part.loose && invalidPlacementIndex(next) >= 0) {
        notice('Remove the part above first')
        return false
      }
      validate(next)
      change(next, group)
      return true
    } catch {
      notice('Check the value and its range')
      return false
    }
  }
  const custom = p.params?.some((v, i) => v !== spec?.params[i])
  const name =
    custom && p.model.startsWith('resistor_')
      ? 'Resistor'
      : custom && spec?.kind === 'CAPACITOR'
        ? 'Capacitor'
        : custom && p.model === 'battery_3v'
          ? 'Battery'
          : label(p.model)
  return (
    <Panel title={name} side={left ? 'left inspector' : 'right inspector'} close={() => select(null)}>
      {tripped && <p role="status">Tripped · Reset time to restore</p>}
      {reading &&
        spec?.kind !== 'CONDUCTOR' &&
        !['scope', 'signal', 'knife', 'limit', 'rocker', 'selector', 'compass'].includes(p.model) && (
          <div className="meters">
            <div>
              <small>
                {p.model === 'transformer' ? 'Primary' : p.model === 'bridge' ? 'AC1 → +' : 'Voltage'}
              </small>
              <strong>{measure(reading.voltage, 'V')}</strong>
            </div>
            <div>
              <small>Current</small>
              <strong>{measure(reading.current, 'A')}</strong>
            </div>
            {spec?.kind !== 'TRANSISTOR' && p.model !== 'varres_tee' && (
              <div>
                <small>Power</small>
                <strong>{measure(reading.current * reading.voltage, 'W')}</strong>
              </div>
            )}
            {reading.charge != null && (
              <div>
                <small>Charge</small>
                <strong>{measure(reading.charge, 'C')}</strong>
              </div>
            )}
          </div>
        )}
      {board.mode === '3d' && (
        <>
          {pins && <DeviceControls scene={scene} p={p} update={update} notice={notice} tick={tick} />}
          <StandControls scene={scene} p={p} edit={edit} notice={notice} />
        </>
      )}
      {slider ? (
        <label>
          {slider.text}
          <input
            type="range"
            min={0}
            max={slider.max ?? 1}
            step={(slider.max ?? 1) > 1 ? 1 : 0.001}
            disabled={p.model === 'rgb' && !!p.tint}
            value={slider.value}
            onChange={(e) => update({ control: +e.target.value / (slider.max ?? 1) }, 'control-' + p.id)}
          />
        </label>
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
                  if (!update({ params: params.map((value, index) => (index === i ? n : value)) }))
                    e.target.value = String(v)
                }
              }}
            />
          </label>
        ))
      )}
      {custom && !slider && (
        <button className="meter-reset" onClick={() => update({ params: undefined })}>
          <RotateCcw /> Restore ratings
        </button>
      )}
      {p.model === 'lens' && (
        <label>
          Focal length · {focalLength(p)} units
          <input
            type="range"
            min={12}
            max={120}
            step={1}
            value={focalLength(p)}
            onChange={(e) => update({ focalLength: e.target.valueAsNumber }, 'focus-' + p.id)}
          />
        </label>
      )}
      {p.model === 'splitter' && (
        <label>
          Reflected light · {Math.round(splitRatio(p) * 100)}%
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={splitRatio(p)}
            onChange={(e) => update({ splitRatio: e.target.valueAsNumber }, 'split-' + p.id)}
          />
        </label>
      )}
      {p.model === 'spotlight' && (
        <label>
          Beam width · {beamWidth(p)}°
          <input
            type="range"
            min={16}
            max={64}
            step={1}
            value={beamWidth(p)}
            onChange={(e) => update({ beamWidth: e.target.valueAsNumber }, 'beam-width-' + p.id)}
          />
        </label>
      )}
      {sensor && board.mode === '3d' && !p.loose && !tripped && (
        <p>Received light · {Math.round(100 * (reading?.light ?? paths(scene).background(p)))}%</p>
      )}
      {beam && (
        <p>
          {beam.surface ? 'Beam hits ' + (beam.part ? label(beam.part.model) : 'the board') : 'Clear beam'}
        </p>
      )}
      {isHolder(p.model) && board.mode === '3d' && !p.loose && (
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
      {p.model === 'reed' && board.mode === '3d' ? (
        <>
          <p>Reed · {on || runtime?.reeds[p.id] ? 'Closed' : 'Open'}</p>
          <button aria-pressed={on} onClick={() => update({ control: Number(!on) })}>
            {on ? 'Use magnetic field' : 'Force closed'}
          </button>
        </>
      ) : (
        toggled(p.model) && (
          <button aria-pressed={on} onClick={() => update({ control: Number(!on) })}>
            {toggleLabel(p.model, on)}
          </button>
        )
      )}
      {momentary(p.model) && <p>Hold this part on the board to close the circuit.</p>}
      {description[p.model] ? (
        <p>{description[p.model]}</p>
      ) : (
        spec?.kind === 'NONE' && !pins && <p>This part has no electrical model.</p>
      )}
      {p.model === 'transistor_pnp' && <p>Uses the desktop NPN approximation.</p>}
      {p.model === 'wire_2' && board.mode === '2d' && (
        <button aria-pressed={!!p.rigid} onClick={() => update({ rigid: !p.rigid })}>
          {p.rigid ? 'Rigid wire' : 'Flexible wire'}
        </button>
      )}
      {board.mode === '3d' && spec && (
        <>
          <FibreControls scene={scene} p={p} edit={edit} notice={notice} />
          {pins && <PinMap p={p} labels={pins} />}
          {measurable.has(p.model) && !['fuse', 'breaker'].includes(p.model) && (
            <label className="trip-current">
              Trip current (A)
              <Numeric
                label="Trip current (A)"
                name="tripCurrent"
                value={p.tripCurrent}
                notice={notice}
                change={(tripCurrent) => update({ tripCurrent })}
                clear={() => update({ tripCurrent: undefined })}
              />
            </label>
          )}
          <PhysicsInspector p={p} editor={editor} update={update} />
        </>
      )}
      {!!links.length && (
        <details className="part-links">
          <summary>Touching parts · {links.length}</summary>
          {links.map((q) => (
            <button key={q.id} onClick={() => select(q.id)}>
              {label(q.model)}
              <small>
                {[q.x, q.z].map((v) => +(v / (board.mode === '3d' ? 12 : 1)).toFixed(1)).join(', ')}
              </small>
            </button>
          ))}
        </details>
      )}
      <div className="row part-actions">
        <Button
          label={`Rotate (${rotateKey.toUpperCase()})`}
          disabled={p.loose || p.locked || p.oriented || p.model === 'junction'}
          onClick={rotate}
        >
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

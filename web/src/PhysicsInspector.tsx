import { useMemo } from 'react'
import { RotateCcw } from 'lucide-react'
import { emission, brightness } from './lightPaths'
import { inertia } from './mechanics'
import { coilTurns } from './fields'
import { builtIn, frictionOf, massOf, restitutionOf } from './worldModel'
import { label } from './ui'
import { measure } from './flat/symbol'
import { Numeric, VectorInput } from './PhysicsInputs'
import { limits } from './dynamics'
import type { EditorProps, Part, PhysicalPart } from './types'

type Props = {
  p: Part
  editor: Pick<EditorProps, 'board' | 'runtime' | 'notice'>
  update: (patch: PhysicalPart, group?: string) => boolean
}

// Every descendant would close a loop if used as the next driver.
export function drivers(parts: Part[], id: string) {
  const children = new Map<string, string[]>()
  for (const p of parts) {
    if (!p.driver) continue
    const ids = children.get(p.driver) ?? []
    ids.push(p.id)
    children.set(p.driver, ids)
  }
  const blocked = new Set([id])
  for (const node of blocked) {
    for (const child of children.get(node) ?? []) blocked.add(child)
  }
  return parts.filter((p) => !blocked.has(p.id))
}

function Driver({ p, editor, update }: Props) {
  const { parts } = editor.board
  const options = useMemo(
    () =>
      drivers(parts, p.id).map((part) => (
        <option key={part.id} value={part.id}>
          {label(part.model)} · {part.x / 12}, {part.z / 12}
          {part.y ? ' ↑' + part.y / 5 : ''}
        </option>
      )),
    [parts, p.id],
  )
  return (
    <label className="physics-driver">
      {p.joint === 'spring' ? 'Anchor' : 'Driver'}
      <select
        title={p.driver ?? 'Choose a part'}
        value={p.driver ?? ''}
        onChange={(e) => update({ driver: e.target.value || undefined })}
      >
        <option value="">{p.joint === 'spring' ? 'Starting position' : 'Independent'}</option>
        {options}
      </select>
    </label>
  )
}

function Choice<T extends string>({
  title,
  values,
  value,
  change,
  empty,
}: {
  title: string
  values: readonly T[]
  value?: T
  change: (value?: T) => void
  empty?: string
}) {
  return (
    <label className="physics-choice">
      {title}
      <select value={value ?? ''} onChange={(e) => change(values.find((v) => v === e.target.value))}>
        {empty && <option value="">{empty}</option>}
        {values.map((v) => (
          <option key={v} value={v}>
            {v[0].toUpperCase() + v.slice(1)}
          </option>
        ))}
      </select>
    </label>
  )
}

const rotary = (p: Part) => !!p.joint && p.joint !== 'spring'

export function PhysicsInspector({ p, editor, update }: Props) {
  const { board, notice, runtime } = editor
  const builtin = builtIn(p)
  const fixedDrive = ['winch', 'servo_b', 'servo_f'].includes(p.model)
  const linked = rotary(p) || board.parts.some((q) => q.driver === p.id && rotary(q))
  const rotating = linked || fixedDrive || (builtin && p.motor)
  const rotor = runtime?.rotors[p.id]
  const body = runtime?.bodies[p.id]
  const spring = p.joint === 'spring'
  const material = p.material ?? (p.model === 'battery_cell' ? 'steel' : 'plastic')
  function number(
    name: Exclude<keyof PhysicalPart & keyof typeof limits, 'impulse'>,
    title: string,
    fallback: number,
  ) {
    return (
      <label>
        {title}
        <Numeric
          name={name}
          label={title}
          value={p[name] ?? +fallback.toPrecision(5)}
          notice={notice}
          change={(n) => update({ [name]: n })}
        />
      </label>
    )
  }

  return (
    <>
      {emission(p) && (
        <>
          <Choice
            title="Light tint"
            empty="Original"
            values={['red', 'green', 'blue', 'white'] as const}
            value={p.tint}
            change={(tint) => update({ tint })}
          />
          <label>
            Brightness · {Math.round(brightness(p) * 100)}%
            <input
              type="range"
              min={limits.brightness[0]}
              max={limits.brightness[1]}
              step={0.01}
              value={brightness(p)}
              onChange={(e) => update({ brightness: e.target.valueAsNumber }, 'brightness-' + p.id)}
            />
          </label>
        </>
      )}
      {['photo', 'photodiode', 'solar_panel'].includes(p.model) && (
        <Choice
          title="Color filter"
          empty="None"
          values={['red', 'green', 'blue'] as const}
          value={p.filter}
          change={(filter) => update({ filter })}
        />
      )}
      {p.model === 'lens' && number('refractiveIndex', 'Refractive index', 1.5)}
      {builtin && !fixedDrive && (
        <label
          className="motor-enable"
          title={linked ? 'The mechanical link enables motor physics' : undefined}
        >
          {linked ? 'Motor physics · linked' : 'Motor physics'}
          <input
            type="checkbox"
            checked={!!rotating}
            disabled={linked}
            onChange={(e) => update({ motor: e.target.checked || undefined })}
          />
        </label>
      )}
      {rotating && rotor && (
        <div className="meters">
          <div>
            <small>Speed</small>
            <strong>{+((rotor.speed * 30) / Math.PI).toFixed(1)} rpm</strong>
          </div>
          <div>
            <small>Torque</small>
            <strong>{measure(rotor.torque, 'N·m')}</strong>
          </div>
        </div>
      )}
      {p.loose && (
        <>
          <button className="primary" onClick={() => update({ loose: undefined })}>
            Return to board
          </button>
          <p>Disconnected{body ? ' · ' + Math.hypot(...body.velocity).toFixed(1) + ' units/s' : ''}</p>
        </>
      )}
      <details className="physics-group">
        <summary>Mechanical link{p.joint && ' · ' + p.joint}</summary>
        <Choice
          title="Joint"
          empty="None"
          values={['shaft', 'gear', 'hinge', 'spring'] as const}
          value={p.joint}
          change={(joint) =>
            update({
              joint,
              driver: joint ? p.driver : undefined,
              stiffness: undefined,
              ratio: joint && joint !== 'spring' ? p.ratio : undefined,
            })
          }
        />
        {p.joint && <Driver p={p} editor={editor} update={update} />}
        {rotary(p) &&
          p.driver &&
          number('ratio', p.joint === 'gear' ? 'Speed × (reversed)' : 'Speed ratio', 1)}
        {spring && number('stiffness', 'Spring stiffness', 12)}
        {spring && !p.loose && <p>Release one end to stretch the spring.</p>}
        {p.joint === 'hinge' && number('stiffness', 'Return (N·m/rad)', 0.01)}
        {rotating && (
          <>
            {!builtin && (
              <Choice
                title="Axis"
                values={['x', 'y', 'z'] as const}
                value={p.axis ?? 'y'}
                change={(axis) => update({ axis })}
              />
            )}
            {number('load', 'Load (N·m)', 0)}
            {number('inertia', 'Inertia (kg·m²)', inertia(p))}
            {rotor && <p>Angle · {+(((rotor.angle * 180) / Math.PI) % 360).toFixed(1)}°</p>}
          </>
        )}
      </details>
      <details className="physics-group">
        <summary>Body · {material}</summary>
        <Choice
          title="Material"
          values={['plastic', 'wood', 'rubber', 'steel', 'glass'] as const}
          value={material}
          change={(material) => update({ material })}
        />
        {material === 'glass' && p.model !== 'lens' && number('refractiveIndex', 'Refractive index', 1.5)}
        {number('mass', 'Mass', massOf(p))}
        {number('friction', 'Friction', frictionOf(p))}
        {number('restitution', 'Restitution', restitutionOf(p))}
        {[p.mass, p.friction, p.restitution].some((v) => v !== undefined) && (
          <button
            className="meter-reset"
            onClick={() => update({ mass: undefined, friction: undefined, restitution: undefined })}
          >
            <RotateCcw /> Material defaults
          </button>
        )}
        {!p.loose && (
          <>
            <VectorInput
              label="Launch velocity"
              name="impulse"
              value={p.impulse}
              notice={notice}
              change={(impulse) => update({ impulse })}
            />
            <p>
              {p.ejected
                ? 'Reinsert the cell first.'
                : p.locked
                  ? 'Unlock to release.'
                  : 'Release disconnects the part and reserves its spot.'}
            </p>
            <button
              className="primary"
              disabled={p.ejected || p.locked}
              onClick={() => update({ loose: true })}
            >
              Release part
            </button>
          </>
        )}
      </details>
      <details className="physics-group">
        <summary>Magnetism &amp; flow</summary>
        {number('magnetic', 'Magnet (±X)', p.model === 'magnet' ? 1 : 0)}
        {number('coil', 'Coil turns', coilTurns(p))}
        {number('area', 'Area ×', 1)}
        {number('lift', 'Lift coefficient', 0)}
      </details>
    </>
  )
}

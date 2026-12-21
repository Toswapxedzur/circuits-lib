import { useState } from 'react'
import { Camera, RotateCcw, Trash2 } from 'lucide-react'
import type { Session } from './sim/session'
import type { viewport } from './viewport'
import { Button, Panel } from './ui'
import {
  camerasKey,
  defaults,
  graphicsKey,
  loadBookmarks,
  sunAngles,
  sunDirection,
  type Bookmark,
  type Graphics,
} from './viewSettings'
import './environment.css'

type Controls = ReturnType<typeof viewport>
type Notice = (message: string) => void

function Slider({
  label,
  min = 0,
  max,
  step = 1,
  unit,
  value,
  change,
}: {
  label: string
  min?: number
  max: number
  step?: number
  value: number
  unit: string
  change: (value: number) => void
}) {
  return (
    <label className="env-range">
      {label}
      <output>
        {value}
        {unit}
      </output>
      <input
        aria-label={label}
        aria-valuetext={value + unit}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => change(e.target.valueAsNumber)}
      />
    </label>
  )
}

function Conditions({ session }: { session: Session }) {
  const { board, connection } = session.get()
  const { azimuth, altitude } = sunAngles(board.sun)
  const snap = board.mode === '3d'
  const change = (patch: Partial<typeof board>, key: string) =>
    session.change({ ...session.get().board, ...patch }, 'environment-' + key)
  return (
    <fieldset disabled={connection !== 'connected'}>
      {snap && (
        <>
          <Slider
            label="Ambient light"
            max={100}
            value={Math.round((board.ambient ?? 1) * 100)}
            unit="%"
            change={(v) => change({ ambient: v / 100 }, 'ambient')}
          />
          <Slider
            label="Sun azimuth"
            max={359}
            value={Math.round(azimuth) % 360}
            unit="°"
            change={(v) => change({ sun: sunDirection(v, altitude) }, 'azimuth')}
          />
          <Slider
            label="Sun elevation"
            min={1}
            max={90}
            value={Math.max(1, Math.round(altitude))}
            unit="°"
            change={(v) => change({ sun: sunDirection(azimuth, v) }, 'altitude')}
          />
          <Slider
            label="Gravity"
            max={4}
            step={0.05}
            value={board.gravity ?? 1}
            unit="×"
            change={(gravity) => change({ gravity }, 'gravity')}
          />
        </>
      )}
      <Slider
        label="Temperature"
        min={-40}
        max={125}
        value={board.temperature ?? 27}
        unit=" °C"
        change={(temperature) => change({ temperature }, 'temperature')}
      />
      <button
        onClick={() =>
          session.change(
            snap
              ? { ...board, ambient: undefined, gravity: undefined, temperature: undefined, sun: undefined }
              : { ...board, temperature: undefined },
          )
        }
      >
        <RotateCcw />
        Reset conditions
      </button>
    </fieldset>
  )
}

function Display({ controls, notice }: { controls: Controls; notice: Notice }) {
  const [options, setOptions] = useState(controls.graphics)
  function update(patch: Partial<Graphics>) {
    const next = { ...options, ...patch }
    controls.setGraphics(next)
    setOptions(next)
    try {
      localStorage.setItem(graphicsKey, JSON.stringify(next))
    } catch {
      notice('Browser storage unavailable. Graphics will reset on reload.')
    }
  }
  return (
    <>
      <h3>Render quality</h3>
      <div className="row">
        {(['Fast', 'Balanced', 'Fine'] as const).map((quality) => (
          <button
            key={quality}
            aria-pressed={quality === options.quality}
            onClick={() => update({ quality })}
          >
            {quality}
          </button>
        ))}
      </div>
      <h3>Shaders</h3>
      {(
        [
          ['contact', 'Contact shading'],
          ['reflections', 'Reflections'],
          ['volumes', 'Spotlight volumes'],
        ] as const
      ).map(([key, label]) => (
        <label className="env-option" key={key}>
          {label}
          <input
            type="checkbox"
            checked={options[key]}
            onChange={(e) => update({ [key]: e.target.checked })}
          />
        </label>
      ))}
      <h3>Workbench colors</h3>
      <div className="row">
        {(
          [
            ['background', 'Backdrop'],
            ['plate', 'Plate tint'],
          ] as const
        ).map(([key, label]) => (
          <label key={key} className="env-option">
            {label}
            <input type="color" value={options[key]} onChange={(e) => update({ [key]: e.target.value })} />
          </label>
        ))}
      </div>
      <button onClick={() => update(defaults)}>
        <RotateCcw />
        Reset graphics
      </button>
    </>
  )
}

function Cameras({
  controls,
  worldId,
  notice,
  close,
}: {
  controls: Controls
  worldId: string
  notice: Notice
  close: () => void
}) {
  const [views, setViews] = useState(() => loadBookmarks(worldId))
  const [title, setTitle] = useState('')
  function save(next: Bookmark[]) {
    try {
      localStorage.setItem(camerasKey(worldId), JSON.stringify(next))
      setViews(next)
      return true
    } catch {
      notice('Browser storage unavailable. Camera positions could not be saved.')
      return false
    }
  }
  return (
    <>
      <p>Saved in this browser for this world.</p>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault()
          const position = controls.capture()
          if (!position) return notice('Wait for the 3D board to load')
          const name = title.trim()
          if (!name) return
          if (views.some((v) => v.name === name)) return notice('Choose a different camera name')
          if (save([...views, { name, ...position }])) setTitle('')
        }}
      >
        <input
          aria-label="Camera name"
          placeholder="Camera name"
          value={title}
          maxLength={48}
          onChange={(e) => setTitle(e.target.value)}
        />
        <button className="primary" disabled={!title.trim()}>
          Save view
        </button>
      </form>
      {views.map((view, i) => (
        <div key={view.name} className="row env-view">
          <button
            className="entry"
            title={view.name}
            onClick={() => {
              controls.restore(view)
              close()
            }}
          >
            <Camera />
            <span>{view.name}</span>
          </button>
          <Button label={'Delete camera ' + view.name} onClick={() => save(views.filter((_, j) => j !== i))}>
            <Trash2 />
          </Button>
        </div>
      ))}
    </>
  )
}

export function Environment({
  session,
  controls,
  close,
  notice,
}: {
  session: Session
  controls: Controls | undefined
  close: () => void
  notice: Notice
}) {
  const { board, id } = session.get()
  const [tab, setTab] = useState('World')
  const three = board.mode === '3d' && controls
  return (
    <Panel title="Environment" side="view" close={close}>
      <div className="environment">
        {three && (
          <div className="row">
            {['World', 'Graphics', 'Cameras'].map((name) => (
              <button key={name} aria-pressed={tab === name} onClick={() => setTab(name)}>
                {name}
              </button>
            ))}
          </div>
        )}
        {(!three || tab === 'World') && <Conditions session={session} />}
        {three && tab === 'Graphics' && <Display controls={three} notice={notice} />}
        {three && tab === 'Cameras' && (
          <Cameras key={id} worldId={id} controls={three} notice={notice} close={close} />
        )}
      </div>
    </Panel>
  )
}

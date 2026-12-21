import { useEffect, useState } from 'react'
import {
  ArrowLeftToLine,
  ArrowRightToLine,
  CircleDot,
  MousePointer2,
  Replace,
  Search,
  Trash2,
} from 'lucide-react'
import { families, physical, schematic } from './kit'
import { Button, Panel, label } from './ui'
import type { Renderer } from './render'

function Thumbnail({
  model,
  renderer,
  vertical = false,
}: {
  model: string
  renderer?: Renderer
  vertical?: boolean
}) {
  const [url, setUrl] = useState('')
  useEffect(() => {
    setUrl(renderer?.thumbnail(model, vertical) ?? '')
  }, [model, renderer, vertical])
  if (!model) return <MousePointer2 fill="currentColor" />
  if (model === 'junction') return <CircleDot />
  return url ? <img draggable="false" src={url} alt="" /> : <span>{label(model).slice(0, 2)}</span>
}
interface DeckProps {
  deck: string[]
  index: number
  choose: (i: number) => void
  renderer?: Renderer
}
export function Fan({ deck, index, choose, renderer }: DeckProps) {
  if (deck.length === 1) return null
  // Span along the short axis of the camera-facing model, measured in thumbnail widths.
  const span = (m: string) =>
    m === ''
      ? 0.46
      : [
            'solar_panel',
            'motor',
            'fan',
            'generator',
            'battery',
            'battery_3v',
            'speaker',
            'ic',
            'digit',
            'tree',
            'wire_1',
            'rotor',
            'magnet',
            'adapters',
            'jumper',
            'audio',
            'fiber',
            'hooks',
            'wire',
          ].includes(m)
        ? 0.88
        : [
              'tee_blue',
              'transistor_npn',
              'transistor_pnp',
              'wire_2',
              'battery_cell',
              'varres_tee',
              'tilt',
              'ir',
              'amp',
              'alarm',
              'space',
              'music',
              'recording',
              'radio',
              'holder',
              'cover',
            ].includes(m)
          ? 0.64
          : 0.42
  let width = 0
  const centers = deck.map((m) => {
    const at = width + span(m) / 2
    width += span(m)
    return at
  })
  return (
    <div className="fan" aria-label="Hand">
      {deck.map((m, i) => {
        const delta = centers[i] - centers[index]
        const angle = delta * 8.4
        return (
          <Button
            key={m}
            label={label(m)}
            className={'card' + (index === i ? ' held' : '')}
            aria-pressed={index === i}
            onClick={() => choose(i)}
            style={{
              width: span(m) + 'em',
              transform: 'translateX(-50%) rotate(' + angle + 'deg)',
              zIndex: 30 - Math.abs(i - index),
            }}
          >
            <Thumbnail model={m} renderer={renderer} vertical />
          </Button>
        )
      })}
    </div>
  )
}
interface DrawerProps extends DeckProps {
  close: () => void
  flat: boolean
  update: (deck: string[], i: number) => void
}
export function Drawer({ deck, index, renderer, close, flat, update }: DrawerProps) {
  const [query, search] = useState('')
  const [family, filter] = useState('')
  const group = families[family as keyof typeof families]
  const available = flat ? ['junction', ...schematic] : group ? group.split(' ') : physical
  const normalize = (s: string) =>
    s
      .toLowerCase()
      .replace(/[µμ]/g, 'u')
      .replace(/[ _#·]/g, '')
  const parts = available.filter((m) => normalize(label(m) + ' ' + m).includes(normalize(query)))
  const [focus, point] = useState(0)
  const id = parts[focus]
  function take(dir: number, model = id) {
    if (!model) return
    const next = deck.slice()
    if (next.includes(model)) {
      update(next, next.indexOf(model))
      close()
      return
    }
    const i = Math.max(1, index + Number(dir > 0))
    next.splice(i, dir || !index ? 0 : 1, model)
    update(next, i)
    close()
  }
  function remove() {
    if (index > 0)
      update(
        deck.filter((_, i) => i !== index),
        index - 1,
      )
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.target instanceof HTMLSelectElement) return
      if (e.target instanceof HTMLInputElement && e.key !== 'Escape' && e.key !== 'Enter') return
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        const n = (focus + (e.key === 'ArrowRight' ? 1 : -1) + parts.length) % (parts.length || 1)
        point(n)
        document.getElementById('item-' + n)?.scrollIntoView({ block: 'nearest' })
      } else if (e.key === 'Enter' && (!(e.target instanceof HTMLButtonElement) || e.target.closest('.tray')))
        take(0)
      else if (e.key === '[' || e.key === ']') take(e.key === '[' ? -1 : 1)
      else if (e.key === 'Delete' || e.key === 'Backspace') remove()
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  return (
    <Panel title={`Parts · ${parts.length}`} side="drawer" close={close}>
      <div className="row finder">
        <label className="search">
          <Search />
          <input
            type="search"
            placeholder="Find a part"
            aria-label="Find a part"
            value={query}
            onChange={(e) => {
              search(e.target.value)
              point(0)
            }}
          />
        </label>
        {!flat && (
          <select
            aria-label="Part category"
            value={family}
            onChange={(e) => {
              filter(e.target.value)
              search('')
              point(0)
            }}
          >
            <option value="">All parts</option>
            {Object.keys(families).map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        )}
      </div>
      <div className="tray" key={family + query}>
        {parts.map((m, i) => (
          <button
            key={m}
            id={'item-' + i}
            aria-pressed={i === focus}
            onFocus={() => point(i)}
            onClick={() => point(i)}
            onDoubleClick={() => take(1, m)}
          >
            <Thumbnail renderer={renderer} model={m} />
            <span>{label(m)}</span>
          </button>
        ))}
        {!parts.length && <p>No matches</p>}
      </div>
      <div className="row insert">
        <Button label="Add left ([)" disabled={!id} onClick={() => take(-1)}>
          <ArrowLeftToLine />
          Left
        </Button>
        <Button label="Replace (Enter)" disabled={!id} onClick={() => take(0)}>
          <Replace />
          Replace
        </Button>
        <Button className="primary" label="Add right (])" disabled={!id} onClick={() => take(1)}>
          Right
          <ArrowRightToLine />
        </Button>
        <Button label="Remove held part (Delete)" disabled={!index} onClick={remove}>
          <Trash2 />
        </Button>
      </div>
    </Panel>
  )
}

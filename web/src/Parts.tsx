import { useEffect, useMemo, useState } from 'react'
import {
  ArrowLeftToLine,
  ArrowRightToLine,
  CircleDot,
  Check,
  Plus,
  ListPlus,
  MousePointer2,
  Replace,
  Search,
  Trash2,
} from 'lucide-react'
import { families, physical, schematic } from './kit'
import {
  collectionModels,
  connected,
  insertModule,
  moduleParts,
  removeItem,
  shelf,
  storeItem,
  type SavedItem,
} from './modules'
import { uid } from './worlds'
import { partAt } from './flat/circuit'
import { SymbolView } from './flat/symbol'
import type { SceneProps } from './viewport'
import type { Part } from './types'
import './parts.css'
import { Button, Panel, label } from './ui'
import type { Renderer } from './render'

function Thumbnail({
  model,
  renderer,
  vertical = false,
  flat = false,
}: {
  model: string
  renderer?: Renderer
  vertical?: boolean
  flat?: boolean
}) {
  const [url, setUrl] = useState('')
  useEffect(() => {
    if (!flat && model && model !== 'junction') setUrl(renderer?.thumbnail(model, vertical) ?? '')
  }, [model, renderer, vertical, flat])
  if (!model) return <MousePointer2 fill="currentColor" />
  if (model === 'junction') return <CircleDot />
  if (flat)
    return (
      <svg
        className="part-symbol"
        viewBox="-11 -11 22 22"
        fill="none"
        strokeLinecap="round"
        aria-hidden="true"
      >
        <SymbolView p={partAt('preview', model, [0, 0])} highlighted={false} running={false} zoom={2.5} />
      </svg>
    )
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
            'mirror',
            'splitter',
            'lens',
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
        // Large collections can exceed one full turn. Keep the visible
        // arc continuous without wrapping remote cards over the held part.
        if (Math.abs(angle) > 90) return null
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
  editor: SceneProps
  notice: (message: string) => void
  fit?: () => void
  close: () => void
  flat: boolean
  update: (deck: string[], i: number) => void
}
function matches(model: string, query: string) {
  const normalize = (s: string) =>
    s
      .toLowerCase()
      .replace(/[µμ]/g, 'u')
      .replace(/[ _#·]/g, '')
  return normalize(label(model) + ' ' + model).includes(normalize(query))
}
type Tab = 'Catalog' | 'Collections' | 'Modules'
export function Drawer(props: DrawerProps) {
  const { deck, index, renderer, close, flat, update } = props
  const [tab, open] = useState<Tab>('Catalog')
  const [query, search] = useState('')
  const [family, filter] = useState('')
  const group = families[family as keyof typeof families]
  const available = group
    ? collectionModels(flat ? '2d' : '3d', group.split(' '))
    : flat
      ? ['junction', ...schematic]
      : physical
  const parts = available.filter((m) => matches(m, query))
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
      if (tab !== 'Catalog' || e.ctrlKey || e.metaKey || e.altKey || e.target instanceof HTMLSelectElement)
        return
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
    <Panel
      title={tab === 'Catalog' ? `Parts · ${parts.length}` : flat ? 'Schematic parts' : 'Snap parts'}
      side="drawer part-library"
      close={close}
    >
      <nav className="part-tabs" aria-label="Parts library">
        {(['Catalog', 'Collections', 'Modules'] as const).map((name) => (
          <button key={name} aria-pressed={tab === name} onClick={() => open(name)}>
            {name}
          </button>
        ))}
      </nav>
      {tab !== 'Catalog' ? (
        <ShelfView key={tab} {...props} modules={tab === 'Modules'} />
      ) : (
        <>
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
              {Object.entries(families)
                .filter(([, list]) => !flat || list.split(' ').some((m) => schematic.includes(m)))
                .map(([name]) => (
                  <option key={name}>{name}</option>
                ))}
            </select>
          </div>
          <div className="tray" key={family + query}>
            {parts.map((m, i) => (
              <button
                key={m}
                id={'item-' + i}
                aria-label={label(m)}
                aria-pressed={i === focus}
                onFocus={() => point(i)}
                onClick={() => point(i)}
                onDoubleClick={() => take(1, m)}
              >
                <Thumbnail renderer={renderer} model={m} flat={flat} />
                {deck.includes(m) && <Check className="in-hand" aria-label="In hand" />}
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
        </>
      )}
    </Panel>
  )
}

function location(p: Part, flat: boolean) {
  const unit = flat ? 1 : 12
  const coords = [p.x, p.z].map((v) => +(v / unit).toFixed(1)).join(', ')
  return flat || !p.y ? coords : coords + ' · ↑' + p.y
}

function ShelfView({
  modules,
  editor,
  close,
  deck,
  flat,
  update,
  renderer,
  notice,
  fit,
}: DrawerProps & { modules: boolean }) {
  const { board, selected } = editor
  const [items, setItems] = useState<SavedItem[]>([])
  const [creating, create] = useState(false)
  const [name, rename] = useState('')
  const [confirm, deleting] = useState('')
  const [ids, pick] = useState(new Set<string>())
  const [query, search] = useState('')
  const [page, setPage] = useState(0)
  const shown = useMemo(() => {
    if (!creating) return []
    const choices = modules
      ? board.parts.map((p) => ({ id: p.id, model: p.model, pos: location(p, flat) }))
      : (flat ? ['junction', ...schematic] : physical).map((model) => ({ id: model, model, pos: '' }))
    return choices.filter(({ model }) => matches(model, query))
  }, [board.parts, modules, creating, flat, query])
  const kind = modules ? 'module' : 'collection'
  function refresh() {
    try {
      setItems(shelf(board.mode).filter((item) => item.kind === kind))
    } catch {
      notice('Browser storage unavailable')
    }
  }
  useEffect(() => {
    refresh()
    window.addEventListener('storage', refresh)
    return () => window.removeEventListener('storage', refresh)
  }, [board.mode, modules])
  function start() {
    setPage(0)
    rename('')
    search('')
    deleting('')
    pick(new Set(modules ? (selected ? [selected] : []) : deck.slice(1)))
    create(true)
  }
  function save() {
    const title = name.trim()
    if (!title || !ids.size) return
    if (items.some((item) => item.name.toLowerCase() === title.toLowerCase())) {
      notice('This name is taken. Choose a different one.')
      return
    }
    const common = { id: uid(), mode: board.mode, name: title }
    try {
      const item: SavedItem = modules
        ? { ...common, kind: 'module', parts: moduleParts(board, ids) }
        : { ...common, kind: 'collection', models: [...ids] }
      storeItem(item)
      refresh()
      create(false)
    } catch (e) {
      notice(e instanceof DOMException ? 'Could not save in this browser' : (e as Error).message)
    }
  }
  function loadItem(item: SavedItem, append = false) {
    if (item.kind === 'collection') {
      const hand = [...new Set([...(append ? deck : ['']), ...item.models])]
      update(hand, hand.indexOf(item.models[0]))
    } else {
      try {
        const next = insertModule(board, item)
        editor.change(next)
        editor.setTool('')
        editor.select(next.parts[board.parts.length].id)
        fit?.()
      } catch (e) {
        notice((e as Error).message)
        return
      }
    }
    close()
  }
  if (creating) {
    const size = 100
    const pages = Math.ceil(shown.length / size)
    const current = Math.max(0, Math.min(page, pages - 1))
    return (
      <>
        <input
          aria-label="Name"
          placeholder={modules ? 'Module name' : 'Collection name'}
          maxLength={64}
          value={name}
          onChange={(e) => rename(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') save()
          }}
        />
        <div className="part-tools">
          <input
            type="search"
            aria-label="Filter parts"
            placeholder="Filter parts"
            value={query}
            onChange={(e) => {
              setPage(0)
              search(e.target.value)
            }}
          />
          {modules && (
            <button disabled={!ids.size} onClick={() => pick(connected(board, ids))}>
              Connected
            </button>
          )}
          <button
            disabled={!shown.length}
            onClick={() => pick(new Set([...ids, ...shown.map((entry) => entry.id)]))}
          >
            All
          </button>
          <button disabled={!ids.size} onClick={() => pick(new Set())}>
            Clear
          </button>
        </div>
        {pages > 1 && (
          <div className="row">
            <button disabled={!current} onClick={() => setPage(current - 1)}>
              Previous
            </button>
            <small>
              {current + 1} / {pages}
            </small>
            <button disabled={current + 1 >= pages} onClick={() => setPage(current + 1)}>
              Next
            </button>
          </div>
        )}
        <div className="part-list" key={current}>
          {shown.slice(current * size, (current + 1) * size).map(({ id, model, pos }) => (
            <button
              key={id}
              className="entry"
              aria-pressed={ids.has(id)}
              onClick={() => {
                const next = new Set(ids)
                if (next.has(id)) next.delete(id)
                else next.add(id)
                pick(next)
              }}
            >
              <Thumbnail renderer={renderer} model={model} flat={flat} />
              <span>{label(model)}</span>
              <small>{pos}</small>
              {ids.has(id) && <Check />}
            </button>
          ))}
          {!shown.length && <p>No matches</p>}
        </div>
        <div className="row">
          <button onClick={() => create(false)}>Cancel</button>
          <button className="primary" disabled={!name.trim() || !ids.size} onClick={save}>
            Save · {ids.size}
          </button>
        </div>
      </>
    )
  }
  return (
    <>
      <div className="part-list">
        {items.map((item) => {
          const parts = item.kind === 'collection' ? item.models : item.parts
          const preview =
            parts
              .slice(0, 8)
              .map((part) => label(typeof part === 'string' ? part : part.model))
              .join(', ') + (parts.length > 8 ? '…' : '')
          return (
            <div key={item.id} className="part-saved">
              <div className="part-info">
                <strong>{item.name}</strong>
                <small title={preview}>
                  {parts.length} {parts.length === 1 ? 'part' : 'parts'} · {preview}
                </small>
              </div>
              {confirm === item.id ? (
                <>
                  <button onClick={() => deleting('')}>Cancel</button>
                  <button
                    className="danger"
                    onClick={() => {
                      try {
                        removeItem(item.id)
                        deleting('')
                        refresh()
                      } catch {
                        notice('Browser storage unavailable')
                      }
                    }}
                  >
                    Delete
                  </button>
                </>
              ) : (
                <>
                  <button onClick={() => loadItem(item)}>{modules ? 'Insert' : 'Use hand'}</button>
                  {!modules && (
                    <Button label="Add collection to hand" onClick={() => loadItem(item, true)}>
                      <ListPlus />
                    </Button>
                  )}
                  <Button label={'Remove ' + item.name} onClick={() => deleting(item.id)}>
                    <Trash2 />
                  </Button>
                </>
              )}
            </div>
          )
        })}
        {!items.length && (
          <p>
            {modules
              ? board.parts.length
                ? 'Save parts together to reuse their layout and settings.'
                : 'Place parts on the board to save a module.'
              : 'Build a hand of parts to reuse on other ' + (flat ? 'schematics.' : 'snap boards.')}
          </p>
        )}
      </div>
      <button className="primary new-item" disabled={modules && !board.parts.length} onClick={start}>
        <Plus /> New {kind}
      </button>
    </>
  )
}

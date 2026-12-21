import { useEffect, useMemo, useRef, useState } from 'react'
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
import { families, fibreEnds, physical, schematic } from './kit'
import { standSpec } from './stands'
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
import { Button, Panel } from './ui'
import { language, t } from './i18n'
import { drawerName, matchesPart } from './partNames'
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
  const image = useRef<HTMLImageElement>(null)
  useEffect(() => {
    if (!renderer || !image.current || flat) return
    if (vertical) {
      setUrl(renderer.thumbnail(model, true))
      return
    }
    // Each uncached card needs a WebGL readback. Only render visible rows.
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      observer.disconnect()
      setUrl(renderer.thumbnail(model))
    })
    observer.observe(image.current)
    return () => observer.disconnect()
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
  return <img ref={image} draggable="false" src={url || undefined} alt="" />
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
      : standSpec(m) ||
          [
            'collimator',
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
              'relay',
              'transformer',
              'signal',
              'selector',
              'bridge',
              'fork',
              'motion',
              'range',
              'servo_b',
              'servo_f',
              'scope',
              'counter',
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
    <div className="fan" aria-label={t('Hand', '元件栏')}>
      {deck.map((m, i) => {
        const delta = centers[i] - centers[index]
        const angle = delta * 8.4
        // Large collections can exceed one full turn. Keep the visible
        // arc continuous without wrapping remote cards over the held part.
        if (Math.abs(angle) > 90) return null
        return (
          <Button
            key={m}
            label={drawerLabel(m)}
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
const snapGroups = { ...families, 'Clear fibre': fibreEnds.join(' ') }
// Keep the schematic motor in Power. All other motion parts are 3D-only.
const flatGroups = { ...families, Power: families.Power + ' motor', Motion: '' }
const categories: Record<keyof typeof snapGroups, string> = {
  Power: '电源',
  Light: '光源',
  Optics: '光学',
  Panels: '玻璃板',
  Motion: '运动',
  Instruments: '仪器',
  Controls: '控制',
  Sensors: '传感器',
  Wires: '导线',
  Electronics: '电子元件',
  Sound: '声音',
  Accessories: '配件',
  'Clear fibre': '透明光纤',
}
const tabs = { Catalog: '目录', Collections: '集合', Modules: '模块' }
type Tab = keyof typeof tabs
function drawerLabel(model: string) {
  return drawerName(model, language())
}
export function Drawer(props: DrawerProps) {
  const { deck, index, renderer, close, flat, update } = props
  const [tab, open] = useState<Tab>('Catalog')
  const [query, search] = useState('')
  const [family, filter] = useState('')
  const groups = flat ? flatGroups : snapGroups
  const group = groups[family as keyof typeof groups]
  const available = group
    ? collectionModels(flat ? '2d' : '3d', group.split(' '))
    : flat
      ? ['junction', ...schematic]
      : physical
  const parts = available.filter((m) => matchesPart(m, query, flat))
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
      if (e.isComposing || e.keyCode === 229) return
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
      title={
        tab === 'Catalog'
          ? t(`Parts · ${parts.length}`, `元件 · ${parts.length}`)
          : flat
            ? t('Schematic parts', '原理图元件')
            : t('Snap parts', '拼装元件')
      }
      side="drawer part-library"
      close={close}
    >
      <nav className="part-tabs" aria-label={t('Parts library', '元件库')}>
        {(['Catalog', 'Collections', 'Modules'] as const).map((name) => (
          <button key={name} aria-pressed={tab === name} onClick={() => open(name)}>
            {t(name, tabs[name])}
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
                placeholder={t('Find a part', '搜索元件')}
                aria-label={t('Find a part', '搜索元件')}
                value={query}
                onChange={(e) => {
                  search(e.target.value)
                  point(0)
                }}
              />
            </label>
            <select
              aria-label={t('Part category', '元件类别')}
              value={family}
              onChange={(e) => {
                filter(e.target.value)
                search('')
                point(0)
              }}
            >
              <option value="">{t('All parts', '全部元件')}</option>
              {Object.entries(groups)
                .filter(([, list]) => !flat || list.split(' ').some((m) => schematic.includes(m)))
                .map(([name]) => (
                  <option key={name} value={name}>
                    {t(name, categories[name as keyof typeof categories])}
                  </option>
                ))}
            </select>
          </div>
          <div className="tray" key={family + query}>
            {parts.map((m, i) => (
              <button
                key={m}
                id={'item-' + i}
                aria-label={drawerLabel(m)}
                aria-pressed={i === focus}
                onFocus={() => point(i)}
                onClick={() => point(i)}
                onDoubleClick={() => take(1, m)}
              >
                <Thumbnail renderer={renderer} model={m} flat={flat} />
                {deck.includes(m) && <Check className="in-hand" aria-label={t('In hand', '已加入元件栏')} />}
                <span>{drawerLabel(m)}</span>
              </button>
            ))}
            {!parts.length && <p>{t('No matches', '未找到匹配的元件')}</p>}
          </div>
          {!flat && (family || query) && parts.some((m) => fibreEnds.includes(m)) && (
            <small className="fibre-help">
              {language() === 'zh-CN' ? (
                <>
                  先放置光源和接收器，然后在光源属性中选择“<strong>光纤接至</strong>”。
                </>
              ) : (
                <>
                  To fit clear fibre, place a light and a receiver. Choose <strong>Fibre to</strong> in the
                  light’s inspector.
                </>
              )}
            </small>
          )}
          <div className="row insert">
            <Button label={t('Add left ([)', '添加到左侧 ([)')} disabled={!id} onClick={() => take(-1)}>
              <ArrowLeftToLine />
              {t('Left', '左侧')}
            </Button>
            <Button
              className="replace-part"
              label={t('Replace (Enter)', '替换 (Enter)')}
              disabled={!id}
              onClick={() => take(0)}
            >
              <Replace />
              {t('Replace', '替换')}
            </Button>
            <Button
              className="primary"
              label={t('Add right (])', '添加到右侧 (])')}
              disabled={!id}
              onClick={() => take(1)}
            >
              {t('Right', '右侧')}
              <ArrowRightToLine />
            </Button>
            <Button
              label={t('Remove held part (Delete)', '移除当前元件 (Delete)')}
              disabled={!index}
              onClick={remove}
            >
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
    return choices.filter(({ model }) => matchesPart(model, query, flat))
  }, [board.parts, modules, creating, flat, query])
  const kind = modules ? 'module' : 'collection'
  function refresh() {
    try {
      setItems(shelf(board.mode).filter((item) => item.kind === kind))
    } catch {
      notice(t('Browser storage unavailable', '无法使用浏览器存储空间'))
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
      notice(t('This name is taken. Choose a different one.', '名称已被使用，请换一个名称。'))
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
      notice(
        e instanceof DOMException
          ? t('Could not save in this browser', '无法在此浏览器中保存')
          : (e as Error).message,
      )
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
          aria-label={t('Name', '名称')}
          placeholder={modules ? t('Module name', '模块名称') : t('Collection name', '集合名称')}
          maxLength={64}
          value={name}
          onChange={(e) => rename(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing && e.keyCode !== 229) save()
          }}
        />
        <div className="part-tools">
          <input
            type="search"
            aria-label={t('Filter parts', '筛选元件')}
            placeholder={t('Filter parts', '筛选元件')}
            value={query}
            onChange={(e) => {
              setPage(0)
              search(e.target.value)
            }}
          />
          {modules && (
            <button disabled={!ids.size} onClick={() => pick(connected(board, ids))}>
              {t('Connected', '选中相连元件')}
            </button>
          )}
          <button
            disabled={!shown.length}
            onClick={() => pick(new Set([...ids, ...shown.map((entry) => entry.id)]))}
          >
            {t('All', '全选')}
          </button>
          <button disabled={!ids.size} onClick={() => pick(new Set())}>
            {t('Clear', '清空')}
          </button>
        </div>
        {pages > 1 && (
          <div className="row">
            <button disabled={!current} onClick={() => setPage(current - 1)}>
              {t('Previous', '上一页')}
            </button>
            <small>
              {current + 1} / {pages}
            </small>
            <button disabled={current + 1 >= pages} onClick={() => setPage(current + 1)}>
              {t('Next', '下一页')}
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
              <span>{drawerLabel(model)}</span>
              <small>{pos}</small>
              {ids.has(id) && <Check />}
            </button>
          ))}
          {!shown.length && <p>{t('No matches', '未找到匹配的元件')}</p>}
        </div>
        <div className="row">
          <button onClick={() => create(false)}>{t('Cancel', '取消')}</button>
          <button className="primary" disabled={!name.trim() || !ids.size} onClick={save}>
            {t('Save', '保存')} · {ids.size}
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
              .map((part) => drawerLabel(typeof part === 'string' ? part : part.model))
              .join(t(', ', '、')) + (parts.length > 8 ? '…' : '')
          return (
            <div key={item.id} className="part-saved">
              <div className="part-info">
                <strong>{item.name}</strong>
                <small title={preview}>
                  {t(`${parts.length} ${parts.length === 1 ? 'part' : 'parts'}`, `${parts.length} 个元件`)} ·{' '}
                  {preview}
                </small>
              </div>
              {confirm === item.id ? (
                <>
                  <button onClick={() => deleting('')}>{t('Cancel', '取消')}</button>
                  <button
                    className="danger"
                    onClick={() => {
                      try {
                        removeItem(item.id)
                        deleting('')
                        refresh()
                      } catch {
                        notice(t('Browser storage unavailable', '无法使用浏览器存储空间'))
                      }
                    }}
                  >
                    {t('Delete', '删除')}
                  </button>
                </>
              ) : (
                <>
                  <button onClick={() => loadItem(item)}>
                    {modules ? t('Insert', '插入') : t('Use hand', '换成此集合')}
                  </button>
                  {!modules && (
                    <Button
                      label={t('Add collection to hand', '将集合加入元件栏')}
                      onClick={() => loadItem(item, true)}
                    >
                      <ListPlus />
                    </Button>
                  )}
                  <Button label={t('Remove ', '移除 ') + item.name} onClick={() => deleting(item.id)}>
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
                ? t(
                    'Save parts together to reuse their layout and settings.',
                    '将元件保存为模块，方便下次复用布局和设置。',
                  )
                : t('Place parts on the board to save a module.', '先在板上放置元件，再保存为模块。')
              : flat
                ? t(
                    'Build a hand of parts to reuse on other schematics.',
                    '保存常用元件，方便在其他原理图中复用。',
                  )
                : t(
                    'Build a hand of parts to reuse on other snap boards.',
                    '保存常用元件，方便在其他拼装板上复用。',
                  )}
          </p>
        )}
      </div>
      <button className="primary new-item" disabled={modules && !board.parts.length} onClick={start}>
        <Plus /> {modules ? t('New module', '新建模块') : t('New collection', '新建集合')}
      </button>
    </>
  )
}

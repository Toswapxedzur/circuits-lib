import { SlidersHorizontal } from 'lucide-react'
import { hasPlacementStats } from './placementStats'
import { Choice, Field } from './Controls'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Star, CircleDot, Check, Plus, ListPlus, MousePointer2, Search, Trash2 } from 'lucide-react'
import { families, fibreEnds, physical, physicsKit, schematic } from './kit'
import { motionHint } from './motionCatalog'
import { loadList, saveList, slotFor, slots, starter } from './inventory'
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
import { partName, drawerName, matchesPart, searchParts } from './partNames'
import type { Renderer } from './render'

function Thumbnail({
  model,
  renderer,
  assembly,
  vertical = false,
  flat = false,
}: {
  model: string
  renderer?: Renderer
  assembly?: Part[]
  vertical?: boolean
  flat?: boolean
}) {
  const [url, setUrl] = useState('')
  const image = useRef<HTMLImageElement>(null)
  useEffect(() => {
    if (!renderer || !image.current || flat) return
    if (vertical) {
      setUrl(renderer.thumbnail(model, true, assembly))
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
  }, [model, renderer, vertical, flat, assembly])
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
export function Hotbar({
  deck,
  index,
  choose,
  renderer,
  update,
  stored = {},
  menu,
  open,
  flat,
}: {
  stored?: Record<number, Part[]>
  flat: boolean
  update: (deck: string[], index: number) => void
  menu?: () => void
  open: () => void
} & DeckProps) {
  const legacyDrag = useRef(0)
  const timer = useRef(0),
    held = useRef(false)
  const cancel = () => window.clearTimeout(timer.current)
  useEffect(() => cancel, [])
  return (
    <nav className={'hotbar surface' + (flat ? ' legacy-slots' : '')} aria-label={t('Hotbar', '快捷栏')}>
      {(flat ? deck.slice(1) : [...deck.slice(1, 10), '']).map((m, j) => {
        const n = flat ? j + 1 : (j + 1) % 10
        const title = !n ? t('Cursor', '光标') : m ? drawerLabel(m, flat) : t('Empty slot', '空槽位')
        return (
          <Button
            key={n}
            draggable={flat && !!m}
            onDragStart={(e) => {
              if (flat) {
                legacyDrag.current = n
                e.dataTransfer.setData('text/plain', m)
              }
            }}
            onDragEnd={() => (legacyDrag.current = 0)}
            onDragOver={(e) => {
              if (flat && legacyDrag.current) e.preventDefault()
            }}
            onDrop={(e) => {
              const from = legacyDrag.current
              if (!flat || !from) return
              e.preventDefault()
              const next = deck.slice()
              next[from] = m
              next[n] = deck[from]
              update(next, index === n ? from : index === from ? n : index)
            }}
            onPointerDown={(e) => {
              held.current = false
              if (!n && e.button === 0 && menu) {
                cancel()
                timer.current = window.setTimeout(() => {
                  held.current = true
                  menu()
                }, 500)
              }
            }}
            onPointerLeave={cancel}
            onPointerCancel={cancel}
            onPointerUp={cancel}
            data-slot={n}
            data-model={m}
            aria-pressed={index === n}
            label={n + ' · ' + title + (!n && menu ? t(' · Hold for menu', ' · 长按打开菜单') : '')}
            onClick={(e) => {
              if (held.current) {
                held.current = false
                return
              }
              e.currentTarget.blur()
              choose(index === n ? 0 : n)
              if (n && !m) open()
            }}
          >
            {!n ? (
              <MousePointer2 fill="currentColor" />
            ) : m ? (
              <Thumbnail key={m} model={m} flat={flat} renderer={renderer} vertical assembly={stored?.[n]} />
            ) : null}
            <kbd>{n}</kbd>
            {!flat && stored?.[n]?.length > 1 && <small>×{stored![n].length}</small>}
          </Button>
        )
      })}
      <span className="trash-slot" title={t('Remove from hotbar', '从快捷栏移除')}>
        <Trash2 />
      </span>
    </nav>
  )
}
interface DrawerProps extends DeckProps {
  configure: (model: string) => void
  stored?: Record<number, Part[]>
  editor: SceneProps
  notice: (message: string) => void
  fit?: () => void
  close: () => void
  flat: boolean
  update: (deck: string[], i: number) => void
}
const snapGroups = {
  'Physics kit': physicsKit.join(' '),
  ...families,
  'Clear fibre': ['fiber', 'adapters', ...fibreEnds].join(' '),
}
// Keep the schematic motor in Power. All other motion parts are 3D-only.
const flatGroups = { ...families, Power: families.Power + ' motor', Motion: '' }
const categories: Record<keyof typeof snapGroups, string> = {
  'Physics kit': '物理套件',
  Structure: '结构件',
  Transmission: '传动',
  Vehicles: '车辆',
  Railway: '铁路',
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
function drawerLabel(model: string, flat = false) {
  if (flat) return partName(model, language())
  return drawerName(model, language())
}
export function Drawer(props: DrawerProps) {
  const { deck, index, renderer, close, flat, update } = props
  const [favorites, favorite] = useState(() => loadList('favorites'))
  const [recent] = useState(() => loadList('recent'))
  const [hovered, hover] = useState('')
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
  const parts = searchParts(
    (family === 'recent' ? recent : family === 'favorites' ? favorites : available).filter(
      (m) => flat || m !== 'battery_3v',
    ),
    query,
    flat,
  )
  const [focus, point] = useState(0)
  const id = parts[focus]
  const hint = !flat && id ? motionHint(id, language()) : undefined
  function take(slot = 0, model = id) {
    if (!model) return
    const next = deck.slice()
    const bare = next.findIndex((m, j) => m === model && !props.stored?.[j])
    const i = flat
      ? next.includes(model)
        ? next.indexOf(model)
        : next.length
      : slot ||
        (index > 0 && !deck[index] ? index : 0) ||
        (bare > 0 ? bare : next.indexOf('', 1) > 0 ? next.indexOf('', 1) : 10)
    next[i] = model
    update(next, i)
    close()
  }
  function toggleFavorite(m: string) {
    const list = favorites.includes(m) ? favorites.filter((q) => q !== m) : [m, ...favorites]
    favorite(list)
    if (!saveList('favorites', list)) props.notice(t('Browser storage unavailable', '无法使用浏览器存储空间'))
    if (family === 'favorites') point(0)
  }
  function remove() {
    if (!index) return
    const next = deck.slice()
    if (flat) next.splice(index, 1)
    else next[index] = ''
    update(next, 0)
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.isComposing || e.keyCode === 229) return
      if (tab !== 'Catalog' || e.ctrlKey || e.metaKey || e.altKey || e.target instanceof HTMLSelectElement)
        return
      if (!flat && slotFor(e.key) && hovered && parts.includes(hovered)) {
        e.preventDefault()
        take(slotFor(e.key), hovered)
        return
      }
      if (e.target instanceof HTMLInputElement && !['ArrowDown', 'ArrowUp', 'Enter'].includes(e.key)) return
      if (['ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowUp'].includes(e.key)) {
        const grid = document.querySelector('.part-library .tray')
        const cols = grid ? getComputedStyle(grid).gridTemplateColumns.split(' ').length : 1
        const step =
          e.key === 'ArrowDown' ? cols : e.key === 'ArrowUp' ? -cols : e.key === 'ArrowRight' ? 1 : -1
        const n = (((focus + step) % (parts.length || 1)) + parts.length) % (parts.length || 1)
        point(n)
        document.getElementById('item-' + n)?.scrollIntoView({ block: 'nearest' })
      } else if (
        e.key === 'Enter' &&
        (!(e.target instanceof HTMLButtonElement) || e.target.closest('.tray button[id]'))
      )
        take(0)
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
                autoFocus
                type="search"
                placeholder={t('Find a part', '搜索元件')}
                aria-label={t('Find a part', '搜索元件')}
                value={query}
                onChange={(e) => {
                  search(e.target.value)
                  hover('')
                  point(0)
                }}
              />
            </label>
            <Choice
              aria-label={t('Part category', '元件类别')}
              value={family}
              onChange={(e) => {
                filter(e.target.value)
                search('')
                point(0)
              }}
            >
              <option value="">{t('All parts', '全部元件')}</option>
              {!flat && (
                <>
                  <option value="favorites">{t('Favorites', '收藏')}</option>
                  <option value="recent">{t('Recent', '最近使用')}</option>
                </>
              )}
              {Object.entries(groups)
                .filter(([, list]) => !flat || list.split(' ').some((m) => schematic.includes(m)))
                .map(([name]) => (
                  <option key={name} value={name}>
                    {t(name, categories[name as keyof typeof categories])}
                  </option>
                ))}
            </Choice>
          </div>
          <div className="tray" key={family + query}>
            {parts.map((m, i) => (
              <div className="part-tile" key={m}>
                <button
                  data-model={m}
                  id={'item-' + i}
                  aria-label={drawerLabel(m, flat)}
                  aria-description={flat ? undefined : motionHint(m, language())}
                  aria-pressed={i === focus}
                  onFocus={() => point(i)}
                  onPointerMove={() => {
                    hover(m)
                    point(i)
                  }}
                  onPointerLeave={() => hover('')}
                  onClick={() => take(0, m)}
                >
                  <Thumbnail renderer={renderer} model={m} flat={flat} />
                  {deck.includes(m) && (
                    <Check className="in-hand" aria-label={t('In hand', '已加入元件栏')} />
                  )}
                  <span>{drawerLabel(m, flat)}</span>
                </button>
                {!flat && (
                  <Button
                    className="favorite-item"
                    label={t('Favorite ', '收藏 ') + drawerLabel(m, flat)}
                    aria-pressed={favorites.includes(m)}
                    onClick={() => toggleFavorite(m)}
                  >
                    <Star fill={favorites.includes(m) ? 'currentColor' : 'none'} />
                  </Button>
                )}
                {!flat && (m === 'baseboard' || hasPlacementStats(m)) && (
                  <Button
                    className="favorite-item edit-placement"
                    label={t('Configure ', '设置 ') + drawerLabel(m, flat)}
                    onClick={() => props.configure(m)}
                  >
                    <SlidersHorizontal />
                  </Button>
                )}
              </div>
            ))}
            {!parts.length && <p>{t('No matches', '未找到匹配的元件')}</p>}
          </div>
          {!flat &&
            !hint &&
            (family || query) &&
            parts.some((m) => m === 'fiber' || m === 'adapters' || fibreEnds.includes(m)) && (
              <small className="fibre-help">
                {t(
                  'Fit adapters to a light and a receiver. Select optical fibre and click both sockets.',
                  '在光源和接收器上安装转接头。选择光纤，依次点击两个接口。',
                )}
              </small>
            )}
          <div className="row insert">
            {!flat && (
              <small>{hint ?? t('Drag to the board or a slot · 1–9', '拖至底板或快捷栏 · 1–9')}</small>
            )}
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
      : (flat ? ['junction', ...schematic] : physical.filter((m) => m !== 'battery_3v')).map((model) => ({
          id: model,
          model,
          pos: '',
        }))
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
    pick(
      new Set(
        modules
          ? editor.selection?.length
            ? editor.selection
            : selected
              ? [selected]
              : []
          : deck.slice(1, flat ? undefined : 10).filter(Boolean),
      ),
    )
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
        : {
            ...common,
            kind: 'collection',
            models: [...ids],
            layout:
              !flat && [...ids].every((m) => deck.includes(m)) && deck.every((m) => !m || ids.has(m))
                ? deck
                : undefined,
          }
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
      if (!append && !flat && item.layout) {
        update(slots(item.layout), Math.max(0, slots(item.layout).indexOf(item.models[0])))
        close()
        return
      }
      const hand = [
        ...new Set([
          ...(append ? deck.slice(0, flat ? undefined : 10).filter((m, i) => !i || !!m) : ['']),
          ...item.models,
        ]),
      ]
      if (!flat && hand.length > 10)
        notice(t('The first nine items fit in the hotbar', '快捷栏仅显示前九个元件'))
      const first = hand.indexOf(item.models[0])
      update(flat ? hand : slots(hand), flat || first <= 9 ? first : 0)
    } else {
      try {
        if (!flat) {
          editor.place?.(item.parts)
          close()
          return
        }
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
              <span>{drawerLabel(model, flat)}</span>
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
      {!modules && !flat && (
        <button
          onClick={() => {
            update(starter, 0)
            close()
          }}
        >
          {t('Restore default slots', '恢复默认快捷栏')}
        </button>
      )}
      <div className="part-list">
        {items.map((item) => {
          const parts = item.kind === 'collection' ? item.models : item.parts
          const preview =
            parts
              .slice(0, 8)
              .map((part) => drawerLabel(typeof part === 'string' ? part : part.model, flat))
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

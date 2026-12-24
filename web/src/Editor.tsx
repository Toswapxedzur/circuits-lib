import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'

import { Trash2, Copy, Aperture, Box, Focus, Layers, ZoomIn, Sun, MousePointer2, X } from 'lucide-react'
import { invalidPlacementIndex, rotateSnap, terminals } from './board'

import { displaySun } from './viewSettings'
import { createRenderer, type Renderer } from './render'
import { viewport, type SceneProps, type View } from './viewport'
import { Button, label, Panel } from './ui'
import { Library } from './Library'
import { Simulation } from './Simulation'
import { localizedCopyLabel, t } from './i18n'
import { message as localizeMessage } from './messages'
import { Inspector } from './Inspector'
import { Hotbar, Drawer } from './Parts'
import { loadList, saveList, slotFor, slots, remember } from './inventory'
import { sealedCell, descendants, turnMount, settleMounts } from './mounts'
import { carryParts, drop, transform, type Carry } from './construction'
import { anchorPoints } from './board'
import { Context, type Target } from './Context'
import type { Part } from './types'
import FlatEditor, { rotateFlat } from './flat'

import type { DocumentSession } from './Workspace'
import { History } from './BranchPanel'
import { Environment } from './Environment'
import { Instruments } from './Instruments'
import { PublicationBar } from './Community'
import { readRotation, saveRotation, rotationSpeeds } from './rotationSettings'
import { Shortcuts, readKeys } from './Shortcuts'
import './editor.css'

import { uid, validate } from './worlds'
import { configured } from './inventory'
import { PlacementFields, hasPlacementStats } from './PlacementFields'
import { PlateFields } from './PlateFields'
import { defaultPanel } from './panels'
import { materialize, reshape } from './panelPlacement'
import { isColorLed } from './ledColors'
import { flexible, rotateEnd, relink } from './cables'
import { startDrag, templates, saveTemplates, type Templates } from './slotDrag'
let clipboard: Part[] = []
import { CameraOptions, CharacterMenu, GameMenu, type Menu } from './GameMenu'
import { nextPerspective, readSkin, skinKey, type Perspective } from './player'
export function Editor({
  doc,
  user,
  home,
  remix,
}: {
  doc: DocumentSession
  user: string | null
  home: () => void
  remix: () => void
}) {
  const { session, publication: item } = doc
  const mayEdit =
    !item || item.kind === 'assignment' || item.kind === 'challenge' || (item.permission === 'edit' && !!user)
  const [present, presenting] = useState(false)
  const [perspective, setPerspective] = useState<Perspective>('first')
  const [skin, setSkin] = useState(readSkin)
  const [hidden, inventory] = useState(false)
  const fromGame = useRef(false)
  const twoFingerTap = useRef(0)
  const lockRequested = useRef(false)
  const [keys, bind] = useState(readKeys)
  const [previewZoom, setPreviewZoom] = useState(false)
  const [rotation, setRotation] = useState(readRotation)
  function adjustRotation(next: typeof rotation) {
    setRotation(next)
    try {
      saveRotation(next)
    } catch {
      notice(t('Browser storage unavailable', '浏览器存储不可用'))
    }
  }
  const storage = doc.copy.record.owner
    ? doc.copy.record.dirty
      ? t('Waiting to sync', '等待同步')
      : t('Cloud', '云端')
    : t('On this device', '本机')
  const project = doc.project
  const s = useSyncExternalStore(session.subscribe, session.get)
  const b = s.board,
    flat = b.mode === '2d'
  const [shadows, shade] = useState(true)
  const [resetView, fit] = useState(0)
  const [menu, show] = useState<Menu | undefined>(doc.history ? 'history' : undefined)
  const [inspectLeft, left] = useState(false)
  const [selected, setId] = useState<string | null>(null)
  const [multi, setMulti] = useState<string[]>([])
  const [target, setTarget] = useState<Target>({ kind: 'body', pin: -1 })
  const [draft, setDraft] = useState<{ part: Part; slot: number; placed?: boolean }>()
  const [source, copy] = useState<Part>()
  const [carry, carrying] = useState<Carry>()
  const [free, temporary] = useState(false)
  const [inside, enter] = useState<string>()
  const [stored, store] = useState(templates)
  const [isolated, isolate] = useState<string[]>()
  const stopDrag = useRef<(() => void) | undefined>(undefined)
  function members(ids: string[]) {
    const chosen = new Set(ids)
    const groups = new Set(
      b.parts.filter((q) => chosen.has(q.id) && q.group && q.group !== inside).map((q) => q.group),
    )
    return b.parts.filter((q) => chosen.has(q.id) || groups.has(q.group))
  }
  function selectMany(ids: string[], add = false) {
    const next = members(ids).map((q) => q.id)
    const list = add ? [...new Set([...selection, ...next])] : next
    setId(list.at(-1) ?? null)
    setMulti(list)
    setTarget({ kind: 'body', pin: -1 })
  }
  function select(id: string | null) {
    if (id && !flat && tool) choose(0)
    setId(id)
    setMulti(id ? members([id]).map((q) => q.id) : [])
    setTarget({ kind: 'body', pin: -1 })
  }
  const [deck, hand] = useState([''])
  const [index, hold] = useState(0)
  const [turn, rotateTool] = useState(0)
  const [terminal, pin] = useState(0)
  const [flying, fly] = useState(false)
  const [message, say] = useState('')
  const [renderer, setRenderer] = useState<Renderer>()
  const [failure, fail] = useState(false)
  const canvas = useRef<HTMLCanvasElement>(null)
  const controls = useRef<ReturnType<typeof viewport> | undefined>(undefined)
  const timeout = useRef(0)
  const tool =
    free || present || !mayEdit ? '' : (carry?.parts[0].model ?? source?.model ?? deck[index] ?? '')
  const activeIds = new Set(multi.length ? multi : selected ? [selected] : [])
  const group = b.parts.filter((q) => activeIds.has(q.id))
  const selection = group.map((q) => q.id)
  const p = group.find((q) => q.id === selected) ?? group.at(-1)

  function notice(m: string) {
    say(m)
    clearTimeout(timeout.current)
    timeout.current = window.setTimeout(() => say(''), 3800)
  }
  function choose(i: number, record = true, presets = stored, items = deck) {
    copy(undefined)
    carrying(undefined)
    temporary(false)
    if (i && !flat && record) remember(items[i])
    if (i && !flat && presets[i]?.[0]?.model === items[i]) {
      const parts = presets[i]
      if (parts.length === 1 && (parts[0].panel || hasPlacementStats(items[i]))) copy(parts[0])
      else carrying(carryParts(parts, false))
      rotateTool(presets[i][0].turn)
    } else rotateTool(0)
    hold(i)
    select(null)
    pin(0)
  }
  function update(items: string[], i: number, presets?: Templates) {
    const next = flat ? items : slots(items)
    if (!flat && i > 9) {
      choose(0)
      copy(presets?.[i]?.[0] ?? { id: '', model: items[i], x: 0, y: 0, z: 0, turn: 0 })
      remember(items[i])
      return
    }
    hand(next)
    if (!flat && !saveList('slots', next)) notice(t('Browser storage unavailable', '无法使用浏览器存储空间'))
    const saved =
      presets ?? Object.fromEntries(Object.entries(stored).filter(([k]) => next[+k] === deck[+k] && +k !== i))
    if (!flat) {
      store(saved)
      if (!saveTemplates(saved)) notice(t('Browser storage unavailable', '浏览器存储不可用'))
    }
    choose(i, false, saved, next)
    if (i && !flat) remember(next[i])
  }
  const canConfigure = !!tool && !carry && (tool === 'baseboard' || hasPlacementStats(tool))
  function configure(model: string, slot = 0, from?: Part) {
    const seed = configured({ model, id: uid(), x: 0, y: 0, z: 0, turn: from?.turn ?? 0 }, from)
    setDraft({ part: model === 'baseboard' ? reshape(seed, seed.panel ?? defaultPanel) : seed, slot })
    show('stats')
  }
  function editPlaced(part: Part) {
    if (!mayEdit || present) return
    select(part.id === '$base' ? null : part.id)
    setDraft({ part, slot: 0, placed: true })
    show('stats')
  }
  function applyStats(deleting = false) {
    if (!draft || !mayEdit || present) return
    const { part, slot, placed } = draft
    if (placed) {
      const legacy = part.id === '$base'
      if (legacy && b.noBase) return close()
      const id = legacy ? uid() : part.id
      const board = legacy ? materialize(b, id) : b
      const prior = board.parts.find((q) => q.id === id)
      if (!prior) return close()
      if (prior.locked) return notice(t('Unlock the part first', '请先解锁元件'))
      if (deleting && board.parts.some((q) => q.boardId === id || q.studs?.some(a=>a.boardId===id)))
        return notice(t('Remove attached parts first', '请先移除底板上的元件'))
      const next = deleting
        ? { ...board, parts: board.parts.filter((q) => q.id !== id) }
        : drop(board, [{ ...part, id }])
      try {
        validate(next)
        if (invalidPlacementIndex(next, 'restore') >= 0) throw Error()
      } catch {
        return notice(
          t('Check occupied studs, overlaps and board limits', '请检查已占用的接点、重叠部分和底板尺寸限制'),
        )
      }
      session.change(next)
      select(deleting ? null : id)
    } else {
      const bare = deck.findIndex((m, j) => j > 0 && m === part.model && !stored[j])
      const i = slot || (index > 0 && !deck[index] ? index : 0) || (bare > 0 ? bare : 0)
      const target = i || (deck.indexOf('', 1) > 0 ? deck.indexOf('', 1) : 10)
      const items = deck.slice()
      items[target] = part.model
      update(items, target, { ...stored, [target]: [part] })
    }
    close()
  }
  function slotDrop(from: number, to: number, model: string, parts?: Part[]) {
    if (from === to) return
    const next = deck.slice(),
      saved = { ...stored }
    if (from) {
      next[from] = to ? deck[to] : ''
      if (saved[to]) saved[from] = saved[to]
      else delete saved[from]
    }
    if (to) {
      next[to] = model
      if (parts) saved[to] = carryParts(parts, false, b.parts).parts
      else if (stored[from]) saved[to] = stored[from]
      else delete saved[to]
    }
    update(next, from ? (index === from ? to : to && index === to ? from : index) : 0, saved)
  }
  function place(parts: Part[]) {
    if (!parts.length || !mayEdit || present) return
    choose(0)
    carrying(carryParts(parts, false))
    rotateTool(parts[0].turn)
  }
  function bundle(split = false) {
    if (!group.length || !mayEdit || present) return
    if (!split && group.length < 2) return
    const id = split ? undefined : uid()
    session.change({ ...b, parts: b.parts.map((q) => (selection.includes(q.id) ? { ...q, group: id } : q)) })
    enter(undefined)
  }
  function lockParts() {
    const locked = !group.some((q) => q.locked)
    session.change({ ...b, parts: b.parts.map((q) => (selection.includes(q.id) ? { ...q, locked } : q)) })
  }
  function pickItem(q: Part) {
    if (!mayEdit || present) return
    choose(0)
    const assembly = descendants(b, members([q.id]))
    if (q.group || q.lead || assembly.length > 1) return place(carryParts(assembly, false, b.parts).parts)
    copy(q)
    rotateTool(q.turn)
    remember(q.model)
  }
  function close() {
    fromGame.current = false
    show(undefined)
  }
  function openGame() {
    stopDrag.current?.()
    fromGame.current = false
    show('game')
  }
  function subMenu(next: Menu) {
    fromGame.current = true
    show(next)
  }
  function back() {
    if (fromGame.current && menu !== 'game') openGame()
    else close()
  }
  useEffect(() => {
    if (menu && document.pointerLockElement === canvas.current && canvas.current) document.exitPointerLock?.()
  }, [menu])

  function toggle(panel: Menu) {
    if (menu === panel) back()
    else show(panel)
  }
  function view(type: View) {
    if (flat) fit((v) => v + 1)
    else {
      setPerspective('first')
      controls.current?.view(type)
    }
  }
  function rotate() {
    if (tool) {
      rotateTool((v) => (v + 1) % 4)
      return
    }
    if (!p) return
    if (p.panel && group.length === 1) {
      const parts = descendants(b, [p])
      if (parts.some((q) => q.locked)) return notice(t('Unlock the selection first', '请先解锁选中项'))
      const next = drop(b, transform(parts, p.x, p.z, (p.turn + 1) % 4))
      if (invalidPlacementIndex(next) >= 0) return notice(t('Rotation blocked', '旋转受阻'))
      session.change(next)
      return
    }
    if (group.length > 1) {
      if (group.some((q) => q.locked || q.loose))
        return notice(t('Unlock and mount all selected parts', '请先解锁并装回选中的元件'))
      const [x, z] = anchorPoints(p)
      const next = drop(b, transform([p, ...group.filter((q) => q !== p)], x, z, (p.turn + 1) % 4))
      if (invalidPlacementIndex(settleMounts(next)) >= 0) return notice(t('Rotation blocked', '旋转受阻'))
      session.change(next)
      return
    }
    if (p.mount && !p.locked) {
      const turned = turnMount(p)
      if (turned) session.change(drop(b, [turned]))
      else notice(t('Fixed orientation', '方向固定'))
      return
    }
    if (p.loose)
      return notice(t('Return the part to its mount before rotating it', '请先将元件装回原位再旋转'))
    if (p.locked) return notice(t('Unlock the part to rotate it', '请先解锁元件再旋转'))
    if (
      !flat &&
      target.kind === 'object' &&
      target.pin >= 0 &&
      flexible(p) &&
      !(p.model === 'audio' && target.pin === 1)
    ) {
      const next = drop(b, [rotateEnd(p, target.pin)])
      if (invalidPlacementIndex(next) < 0) session.change(next)
      else notice(t('Beyond cable length', '超过线长'))
      return
    }
    const next = flat ? rotateFlat(b, p.id) : rotateSnap(b, p)
    if (next === b) return notice(t('Rotation blocked', '旋转受阻'))
    session.change(next)
  }
  function remove() {
    if (!p) return
    if (b.parts.some((q) => (q.boardId && selection.includes(q.boardId) || q.studs?.some(a=>a.boardId && selection.includes(a.boardId))) && !selection.includes(q.id)))
      return notice(t('Remove attached parts first', '请先移除底板上的元件'))
    if (
      group.some(
        (q) =>
          sealedCell(b, q) &&
          !selection.includes(q.mount!.host) &&
          !group.some((c) => c.mount?.host === q.mount!.host && c.model === 'cover'),
      )
    )
      return notice(t('Remove the battery cover first', '请先取下电池盖'))
    if (descendants(b, group).some((q) => q.locked))
      return notice(t('Unlock the part and its attachments first', '请先解锁元件再删除'))
    const remaining = new Map(b.parts.filter((q) => !selection.includes(q.id)).map((q) => [q.id, q.id]))
    const next = {
      ...b,
      parts: b.parts
        .filter((q) => !selection.includes(q.id))
        .map((q) => (q.lead ? { ...q, lead: relink(q, b.parts, remaining) } : q))
        .map((q) => (q.fibre && selection.includes(q.fibre.target) ? { ...q, fibre: undefined } : q))
        .map((q) => (q.driver && selection.includes(q.driver) ? { ...q, driver: undefined } : q)),
    }
    session.change(next)
    select(null)
  }
  const pinCount = tool ? terminals({ model: tool, id: '', x: 0, y: 0, z: 0, turn: 0 }).length / 2 : 0
  function cycle(dir: number) {
    if (pinCount < 2) return
    pin((i) => (i + pinCount + dir) % pinCount)
  }
  const editor: SceneProps = {
    crank: item?.permission === 'view' && !mayEdit ? undefined : session.crank,
    board: b,
    runtime: s.runtime,
    change:
      mayEdit && !present
        ? session.change
        : (next, group) => {
            if (item?.permission === 'view') return
            // Interaction and presentation can operate controls but cannot change the layout.
            if (next.parts.length !== b.parts.length) return
            if (
              next.parts.every((q, i) => {
                const prev = b.parts[i]
                return prev === q || JSON.stringify({ ...prev, control: q.control }) === JSON.stringify(q)
              })
            )
              session.change(next, group)
          },
    selected: menu === 'stats' && draft?.placed ? draft.part.id : selected,
    selection: menu === 'stats' && draft?.placed ? [draft.part.id] : selection,
    inside,
    isolated,
    place,
    enter: (q) => {
      enter(q.group)
      setId(q.id)
      setMulti([q.id])
      setTarget({ kind: 'body', pin: -1 })
    },
    selectMany,
    dragMembers: (q) => descendants(b, selection.includes(q.id) ? group : members([q.id])),
    saveSlot: (n, parts) => slotDrop(0, n, parts[0].model, parts),
    placed: () => {
      if (carry && index && !carry.move) carrying(carryParts(carry.parts, false))
      else if (carry) choose(0)
    },

    inspect: (q, kind, pin, add) => {
      if (!add && q.panel) return editPlaced(q)
      if (add) {
        const toggled = members([q.id]).map((q) => q.id)
        const ids = selection.includes(q.id)
          ? selection.filter((id) => !toggled.includes(id))
          : [...selection, ...toggled]
        setMulti(ids)
        setId(ids.at(-1) ?? null)
        setTarget({ kind: 'body', pin: -1 })
      } else {
        select(q.id)
        setTarget({ kind, pin })
      }
    },
    rotateKey: keys.rotate,
    zoomKey: keys.zoom,
    zoomPreview: menu === 'view' && previewZoom,
    rotation,
    perspective,
    skin,
    hideHints: present || hidden,
    editTerminals: mayEdit && !present && !hidden && !free,
    players:
      s.mode === 'shared'
        ? Object.fromEntries(s.collaborators.flatMap((q) => (q.player ? [[q.id, q.player]] : [])))
        : undefined,
    presence: s.mode === 'shared' ? session.player : undefined,
    spin: (v) => {
      rotateTool(v)
    },
    carry: free ? undefined : carry,
    source: free ? undefined : source,
    pickItem,
    blocked: !!menu,
    tick: s.tick,
    speed: s.speed,
    previewReadings: s.frame.preview,
    lighting: s.frame.lighting,
    select,
    tool,
    setTool: (id) => {
      choose(0)
      if (id) {
        copy({ id: '', model: id, x: 0, y: 0, z: 0, turn: 0 })
        remember(id)
      }
    },
    readings: s.frame.readings,
    running: s.running,
    turn,
    terminal,
    notice,
    resetView,
    shadows,
    flying,
  }
  const current = useRef(editor)
  useLayoutEffect(() => {
    current.current = editor
  })
  useEffect(() => {
    doc.start()
    const lock = () => {
      const captured = document.pointerLockElement === canvas.current
      if (!captured && lockRequested.current && !current.current.blocked) openGame()
      lockRequested.current = captured
      fly(captured)
    }
    document.addEventListener('pointerlockchange', lock)

    window.addEventListener('pagehide', session.persist)
    document.addEventListener('visibilitychange', session.persist)
    let disposed = false
    createRenderer(canvas.current!)
      .then((r) => {
        if (disposed) {
          r.dispose()
          return
        }
        controls.current = viewport(canvas.current!, r, () => current.current)
        setRenderer(r)
      })
      .catch(() => fail(true))
    return () => {
      disposed = true
      stopDrag.current?.()
      controls.current?.dispose()
      document.removeEventListener('pointerlockchange', lock)

      window.removeEventListener('pagehide', session.persist)
      document.removeEventListener('visibilitychange', session.persist)
      session.stop()
    }
  }, [])
  useLayoutEffect(() => {
    choose(0)
    enter(undefined)
    isolate(undefined)
    store(templates())
    hand(flat ? [''] : loadList('slots'))
    fit((v) => v + 1)
  }, [s.id, b.mode, project.active])
  useEffect(() => {
    if (selected && !p) select(null)
    else if (p && p.id !== selected) setId(p.id)
  }, [selected, p])
  useEffect(() => {
    document.title = b.title + ' · CircuitsLib'
  }, [b.title])
  useEffect(() => {
    const release = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === keys.cursor || e.code === 'Key' + keys.cursor.toUpperCase())
        temporary(false)
    }
    const blur = () => {
      temporary(false)
      setPreviewZoom(false)
    }
    window.addEventListener('keyup', release)
    window.addEventListener('blur', blur)
    return () => {
      window.removeEventListener('keyup', release)
      window.removeEventListener('blur', blur)
    }
  }, [keys.cursor])
  useEffect(() => {
    if (menu !== 'view') setPreviewZoom(false)
  }, [menu])
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.isComposing || e.keyCode === 229) return
      if (document.querySelector('dialog[open]')) return
      if (e.key === 'Escape') {
        if (e.defaultPrevented || e.repeat) return
        e.preventDefault()
        if (present) {
          presenting(false)
          return
        }
        if (menu) back()
        else openGame()
        return
      }
      if (!e.altKey && !e.ctrlKey && !e.metaKey && ['F1', 'F2', 'F4', 'F5'].includes(e.key)) {
        e.preventDefault()
        if (e.repeat) return
        if (e.key === 'F1') {
          if (menu) close()
          inventory((v) => !v)
        } else if (e.key === 'F2' && s.connection === 'connected') {
          session.run()
          if (!menu) notice(s.running ? t('Time paused', '时间已暂停') : t('Time resumed', '时间继续'))
        } else if (!flat && e.key === 'F5') {
          setPerspective(nextPerspective)
        } else if (!flat && e.key === 'F4' && !present) {
          if (menu === 'character') back()
          else if (menu === 'game') subMenu('character')
          else toggle('character')
        }
        return
      }
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return
      if (present || e.target instanceof HTMLTextAreaElement || menu === 'shortcuts') return
      const k = e.key.toLowerCase()
      if (e.ctrlKey || e.metaKey) {
        if (!flat && mayEdit && !menu && ['a', 'c', 'x', 'v', 'g', 'u', 'l'].includes(k)) {
          e.preventDefault()
          if (e.repeat) return
          if (k === 'a') {
            choose(0)
            selectMany(isolated ?? b.parts.map((q) => q.id))
          }
          if (k === 'v') place(clipboard)
          if ((k === 'c' || k === 'x') && group.length) {
            clipboard = carryParts(descendants(b, group), false, b.parts).parts
            if (k === 'x') remove()
            else notice(t('Copied · click after pasting to place', '已复制 · 粘贴后单击放置'))
          }
          if (k === 'g' || k === 'u') bundle(k === 'u')
          if (k === 'l' && p) lockParts()
          return
        }
        if (!flat && k === 'd' && p && mayEdit && !menu) {
          e.preventDefault()
          place(carryParts(descendants(b, group), false, b.parts).parts)
          return
        }
        if ((k === 'z' || k === 'y') && mayEdit && !menu) {
          e.preventDefault()
          session.undo(k === 'y')
        }
        return
      }
      if (k === keys.parts && mayEdit) {
        e.preventDefault()
        if (e.target instanceof HTMLButtonElement) e.target.blur()
        inventory(false)
        toggle('parts')
        return
      }
      if (menu) return
      if (!flat && mayEdit && k === ',' && canConfigure) configure(tool, index, source)
      else if (!flat && mayEdit && k === 'l' && p) lockParts()
      else if (!flat && e.code === 'KeyI' && e.altKey && (p || isolated))
        isolate(isolated ? undefined : selection)
      else if (!flat && k === 'tab') controls.current?.cycleStack()
      else if (!flat && mayEdit && index && !p && (k === 'delete' || k === 'backspace'))
        slotDrop(index, 0, '')
      else if (!flat && mayEdit && /^\d$/.test(k)) {
        if (!e.repeat) choose(index === slotFor(k) ? 0 : slotFor(k))
      } else if (!flat && k === 't') view('top')
      else if (!flat && k === keys.cursor && !flying && (tool || free)) {
        if (!e.repeat) temporary(true)
      } else if (k === keys.history && !item) toggle('history')
      else if (k === keys.lab) toggle('instruments')
      else if (k === keys.present) {
        choose(0)
        presenting(true)
      } else if (k === keys.rotate && mayEdit) rotate()
      else if (k === keys.fit) view('focus')
      else if (k === '[' || k === ']') cycle(k === '[' ? -1 : 1)
      else if (mayEdit && (k === 'delete' || k === 'backspace')) remove()
      else if (k === 'arrowleft' || k === 'arrowright')
        choose((index + deck.length + (k === 'arrowright' ? 1 : -1)) % deck.length)
      else if (
        k === (flat ? ' ' : 'enter') &&
        !(e.target instanceof Element && e.target.closest('button,summary,[role=button]'))
      ) {
        if (!e.repeat) session.run()
      } else if (k === '?') toggle('help')
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  const projectPoint = (x: number, y: number, z: number): [number, number] | null => {
    if (!flat) return controls.current?.projectPoint(x, y, z) ?? null
    const matrix = document.querySelector<SVGGElement>('.flat-editor > g[transform]')?.getScreenCTM()
    if (!matrix) return null
    const p = new DOMPoint(x, z).matrixTransform(matrix)
    return [p.x, p.y]
  }

  const error =
    (s.error && localizeMessage(s.error)) ||
    (!flat && failure && t('3D needs WebGL 2 and the board assets.', '3D 模式需要 WebGL 2 和拼装板资源。')) ||
    (s.storageError &&
      t(
        'Browser storage full or unavailable. Export to keep this world.',
        '浏览器存储已满或不可用。请导出设计以保留更改。',
      ))
  return (
    <main
      data-theme="dark"
      onTouchStartCapture={(e) => {
        // Wait for a tap to finish so two-finger pans keep working.
        twoFingerTap.current =
          !menu && e.touches.length === 2 && e.target instanceof Element && !e.target.closest('.editorUi')
            ? performance.now()
            : 0
      }}
      onTouchMoveCapture={() => {
        twoFingerTap.current = 0
      }}
      onTouchCancelCapture={() => {
        twoFingerTap.current = 0
      }}
      onTouchEndCapture={() => {
        if (!twoFingerTap.current || performance.now() - twoFingerTap.current > 350) return
        twoFingerTap.current = 0
        presenting(false)
        openGame()
      }}
      onPointerDownCapture={(e) => {
        if (
          !flat &&
          mayEdit &&
          controls.current &&
          e.target instanceof Element &&
          e.target.closest('[data-model]')
        ) {
          stopDrag.current?.()
          stopDrag.current = startDrag(
            e.nativeEvent,
            controls.current,
            (n) => stored[n],
            slotDrop,
            () => {
              close()
              if (!controls.current?.joiningFibre()) choose(0)
            },
          )
        }
        if (e.target === canvas.current || (e.target instanceof Element && e.target.closest('.flat-editor')))
          left(e.clientX > innerWidth * 0.65)
      }}
      className={[
        menu ? 'world-menu' : '',
        menu === 'parts' ? 'catalog' : '',
        flying ? 'fly' : '',
        present ? 'presenting' : '',
        item ? 'published' : '',
      ].join(' ')}
      onPointerMove={(e) =>
        session.presence({ x: e.clientX / innerWidth, y: e.clientY / innerHeight }, selected)
      }
      onPointerLeave={() => session.presence(null, selected)}
      onPointerUp={(e) =>
        session.presence({ x: e.clientX / innerWidth, y: e.clientY / innerHeight }, selected)
      }
    >
      <canvas
        ref={canvas}
        hidden={flat}
        className={tool ? 'placing' : ''}
        aria-label={t('3D snap board', '3D 拼装板')}
      />
      {flat && <FlatEditor key={s.id} {...editor} />}
      {flat &&
        s.collaborators.map((other) => {
          const part = b.parts.find((p) => p.id === other.selected)
          const point = part && projectPoint(part.x, part.y, part.z)
          return (
            <div key={other.id} className="collaborator" style={{ color: other.color }}>
              {point && <i style={{ left: point[0], top: point[1] }} />}
              {other.cursor && (
                <span style={{ left: other.cursor.x * innerWidth, top: other.cursor.y * innerHeight }}>
                  <MousePointer2 fill="currentColor" />
                  <b style={{ backgroundColor: other.color }}>{other.name}</b>
                </span>
              )}
            </div>
          )
        })}
      <div
        hidden={present}
        className="editorUi"
        style={menu === 'view' && previewZoom ? { opacity: 0 } : undefined}
      >
        {menu && <div className="dismiss" onClick={close} />}
        {/* Lesson progress and audio stay active while playing. */}
        <GameMenu
          visible={menu === 'game'}
          session={session}
          name={b.title + localizedCopyLabel(project.copyLabel)}
          branch={project.active}
          skin={skin}
          keys={keys}
          open={subMenu}
          close={close}
          home={home}
          editable={mayEdit}
          configure={
            canConfigure
              ? () => {
                  fromGame.current = true
                  configure(tool, index, source)
                }
              : undefined
          }
          exitGroup={
            inside || isolated
              ? () => {
                  enter(undefined)
                  isolate(undefined)
                  select(null)
                  close()
                }
              : undefined
          }
          publication={
            item ? (
              <PublicationBar
                item={item}
                session={session}
                user={user}
                notice={notice}
                remix={remix}
                home={home}
              />
            ) : undefined
          }
        />
        {menu === 'character' && (
          <CharacterMenu
            skin={skin}
            select={(i) => {
              setSkin(i)
              try {
                localStorage.setItem(skinKey, String(i))
              } catch {
                notice(t('Browser storage unavailable', '浏览器存储不可用'))
              }
            }}
            close={back}
          />
        )}
        {mayEdit && (!flat || deck.length > 1) && (!hidden || menu === 'parts') && (
          <Hotbar
            menu={openGame}
            stored={stored}
            flat={flat}
            deck={deck}
            index={free ? 0 : index || (tool ? -1 : 0)}
            renderer={renderer}
            choose={choose}
            update={update}
            open={() => show('parts')}
          />
        )}
        {menu === 'history' && !item && <History project={project} apply={doc.apply} close={back} />}
        {menu === 'environment' && !item && (
          <Environment session={session} controls={controls.current} close={back} notice={notice} />
        )}
        {menu === 'shortcuts' && <Shortcuts keys={keys} bind={bind} close={back} />}
        <Instruments
          key={s.id + '/' + project.active}
          session={session}
          open={menu === 'instruments'}
          selected={selected}
          projectPoint={projectPoint}
          notice={notice}
          readOnly={!!item}
          close={back}
        />
        {menu === 'worlds' && !item && (
          <Library
            session={session}
            project={project}
            close={back}
            home={home}
            history={() => show('history')}
            shortcuts={() => show('shortcuts')}
            present={() => {
              choose(0)
              close()
              presenting(true)
            }}
            storage={storage}
          />
        )}
        {menu === 'simulation' && <Simulation session={session} close={back} invite="" notice={notice} />}
        {menu === 'parts' && (
          <Drawer
            configure={(model) => configure(model)}
            stored={stored}
            editor={editor}
            notice={notice}
            fit={() => view('fit')}
            deck={deck}
            index={index}
            renderer={renderer}
            flat={flat}
            choose={choose}
            close={close}
            update={update}
          />
        )}
        {menu === 'stats' && draft && (
          <Panel
            title={
              label(draft.part.model) +
              ' · ' +
              (draft.placed ? t('Properties', '属性') : t('Placement', '放置设置'))
            }
            side="right placement-options"
            close={back}
          >
            {draft.part.panel ? (
              <PlateFields
                part={draft.part}
                change={(part) => setDraft({ ...draft, part })}
                notice={notice}
              />
            ) : (
              <PlacementFields part={draft.part} change={(part) => setDraft({ ...draft, part })} />
            )}
            <div className="stat-actions">
              {draft.placed ? (
                <>
                  <Button label={t('Delete', '删除')} onClick={() => applyStats(true)}>
                    <Trash2 />
                  </Button>
                  <Button
                    label={t('Copy settings', '复制设置')}
                    onClick={() => configure(draft.part.model, 0, draft.part)}
                  >
                    <Copy />
                  </Button>
                </>
              ) : (
                <button onClick={() => configure(draft.part.model, draft.slot)}>{t('Reset', '重置')}</button>
              )}
              <button className="primary" onClick={() => applyStats()}>
                {draft.placed ? t('Apply', '应用') : t('Equip', '拿取')}
              </button>
            </div>
          </Panel>
        )}
        {menu === 'view' && (
          <Panel title={t('Camera', '视角')} side="view" close={back}>
            <CameraOptions
              mode={perspective}
              select={(p) => {
                setPerspective(p)
                close()
              }}
            />
            <button
              className="entry"
              style={{ touchAction: 'none' }}
              onPointerDown={(event) => {
                if (event.button !== 0 || !event.isPrimary) return
                event.currentTarget.setPointerCapture(event.pointerId)
                setPreviewZoom(true)
              }}
              onLostPointerCapture={() => setPreviewZoom(false)}
              onKeyDown={(event) => {
                if (event.key === ' ' || event.key === 'Enter') {
                  event.preventDefault()
                  setPreviewZoom(true)
                }
              }}
              onKeyUp={() => setPreviewZoom(false)}
              onBlur={() => setPreviewZoom(false)}
            >
              <ZoomIn />
              {t('Hold to zoom 2×', '按住放大 2 倍')}
              <kbd>{keys.zoom.toUpperCase()}</kbd>
            </button>
            <button
              className="entry"
              onClick={() => {
                view('top')
                close()
              }}
            >
              <Layers />
              {t('Top view', '俯视图')}
            </button>
            <button
              className="entry"
              onClick={() => {
                view('fit')
                close()
              }}
            >
              <Box />
              {t('Perspective', '透视图')}
            </button>
            <button className="entry" onClick={() => shade(!shadows)} aria-pressed={shadows}>
              <Aperture />
              {shadows ? t('Shadows on', '阴影已开启') : t('Shadows off', '阴影已关闭')}
            </button>
            {!item && (
              <button
                className="entry"
                onClick={() => {
                  const [x, y, z] = displaySun(b.sun, controls.current?.graphics.scenery)
                  session.change({ ...b, sun: [z, y, -x] })
                }}
              >
                <Sun />
                {t('Rotate sunlight', '旋转光照方向')}
              </button>
            )}
            {canvas.current?.requestPointerLock && (
              <button
                className="entry"
                onClick={async () => {
                  close()
                  try {
                    await canvas.current!.requestPointerLock()
                  } catch {
                    notice(t('Mouse capture unavailable', '无法锁定鼠标指针'))
                  }
                }}
              >
                <Focus />
                {t('Fly with WASD', '用 WASD 飞行')}
              </button>
            )}
          </Panel>
        )}
        {menu === 'help' && (
          <Panel title={t('Controls', '操作说明')} side="right" close={back}>
            {!flat && mayEdit && (
              <>
                <div className="shortcut">
                  {t('Rotation speed', '旋转速度')}
                  <div className="row" role="group" aria-label={t('Rotation speed', '旋转速度')}>
                    {rotationSpeeds.map((speed) => (
                      <button
                        key={speed}
                        aria-pressed={rotation.speed === speed}
                        onClick={() => adjustRotation({ ...rotation, speed })}
                      >
                        {speed}×
                      </button>
                    ))}
                  </div>
                </div>
                <div className="shortcut">
                  {t('Automatic snap', '自动吸附')}
                  <button
                    type="button"
                    role="switch"
                    className="tiny-toggle"
                    aria-label={t('Automatic snap', '自动吸附')}
                    aria-checked={rotation.snap}
                    onClick={() => adjustRotation({ ...rotation, snap: !rotation.snap })}
                  />
                </div>
              </>
            )}
            <p>
              {flat
                ? t(
                    'Drag a terminal to wire it. Select a part to set its motion or a wire to set rigidity. Click to start and finish wires. Shift draws a diagonal. Alt-drag to detach.',
                    '拖动引脚即可接线，也可依次点击导线的起点和终点。按住 Shift 画斜线，按住 Alt 拖动可断开连接。选中元件可设置运动方式，选中导线可设置刚性。',
                  )
                : t(
                    'Left-drag empty space to look around, or Alt-drag there to pan. Move with WASD, rise with Space and descend with Shift. Double-click empty space to center.',
                    '在空白处按住左键拖动原地转向，Alt 拖动平移。WASD 移动，空格上升，Shift 下降。双击空白处居中。',
                  )}
            </p>
            {!flat && (
              <p>
                {t(
                  'Drag a part to pull the assembly. A hard pull can release a stud. Hold M to reposition or Option to copy. ⌘/Ctrl-drag to box-select. Double-click a group to edit it. Drag from a terminal to draw wire.',
                  '拖动元件可牵动整个组件，用力拉动可使接线柱脱开。按住 M 拖动可重新放置，按住 Option 拖动可复制。⌘/Ctrl 拖动框选，双击组合进入编辑，从接线柱拖出导线。',
                )}
              </p>
            )}
            {!flat && (
              <p>
                {t(
                  'Drag or scroll to rotate around the blue stud. With automatic snap on, nearby terminals align with studs. Hold Alt during a drag to skip alignment. Select a part, then click a terminal and a stud to connect them. Green means connected, hollow means open, amber shows an adjustment and red means blocked. Esc cancels.',
                  '拖动或滚动滚轮可绕蓝色接点旋转。开启自动吸附后，接线端会吸附到附近的接点。拖动时按住 Alt 可暂时关闭吸附。选中元件后，依次点击接线端和接点即可连接。绿色表示已连接，空心表示未连接，橙色表示需调整，红色表示有阻挡。按 Esc 取消。',
                )}
              </p>
            )}
            {!flat && (
              <p>
                {t(
                  'Pick a fitting to highlight compatible mounts. Drag hooks along a rod and scroll to roll. Drag a loose object to hold it and scroll to change depth.',
                  '选择配件可高亮兼容安装点。沿杆拖动金属钩，用滚轮绕杆旋转。拖动自由物体可抓取，用滚轮调整远近。',
                )}
              </p>
            )}
            {!flat && (
              <p>
                {t(
                  'Drag a laser or spotlight head to aim it. Select a spotlight to adjust its width.',
                  '拖动激光器或聚光灯的灯头来瞄准。选中聚光灯可调整光束宽度。',
                )}
              </p>
            )}
            {[
              [t('Parts', '元件'), keys.parts.toUpperCase()],
              ...(flat
                ? []
                : [
                    [t('Toggle inventory', '显示或隐藏快捷栏'), 'F1'],
                    [t('Character', '角色'), 'F4'],
                    [t('Change perspective', '切换视角'), 'F5'],
                    [t('Placement settings', '放置设置'), ','],
                    [t('Equip or put away', '拿取或放回'), '1–9, 0'],
                    [t('Temporary cursor', '临时光标'), t('Hold ', '按住 ') + keys.cursor.toUpperCase()],
                    [t('Top view', '俯视'), 'T'],
                    [t('Pick item', '吸取元件'), t('Option + click', 'Option + 单击')],
                    [t('Multi-select', '多选'), t('⌘/Ctrl + click', '⌘/Ctrl + 单击')],
                    [t('Group / ungroup', '组合 / 取消组合'), '⌘G / ⌘U'],
                    [t('Copy / cut / place', '复制 / 剪切 / 放置'), '⌘C / X / V'],
                    [
                      t('Replace while holding a part', '手持元件时替换'),
                      t('Option + click', 'Option + 单击'),
                    ],
                    [t('Cycle stack or placement depth', '切换叠层或放置深度'), 'Tab'],
                    [t('Raise / lower layer', '升降层级'), t('Alt + scroll', 'Alt + 滚轮')],
                    [
                      t('Rotate during drag, including cable ends', '拖动时旋转元件或线端'),
                      keys.rotate.toUpperCase() + t(' / scroll', ' / 滚轮'),
                    ],
                    [t('Turn freely while moving', '移动时自由旋转'), t('Hold ', '按住 ') + keys.rotate.toUpperCase()],
                    [t('Reposition a part, loose board or cable', '重新放置元件、活动底板或线缆'), t('M + drag', 'M + 拖动')],
                    [t('Draw a straight wire while equipped', '手持导线时铺设直线'), t('M + drag', 'M + 拖动')],
                    [t('Lock / isolate', '锁定 / 隔离'), 'L / Alt I'],
                    [t('Show readings', '显示读数'), 'Alt'],
                    [t('Duplicate', '复制'), '⌘/Ctrl + D'],
                  ]),
              [t('Rotate', '旋转'), keys.rotate.toUpperCase()],
              [t('Change pin', '切换引脚'), '[ ]'],
              ...(!flat ? [[t('Hold to zoom 2×', '按住放大 2 倍'), keys.zoom.toUpperCase()]] : []),
              [t('Focus or fit', '聚焦或适应窗口'), keys.fit.toUpperCase()],
              [t('Instruments', '仪器'), keys.lab.toUpperCase()],
              [t('History', '历史记录'), keys.history.toUpperCase()],
              [t('Present', '演示'), keys.present.toUpperCase()],
              [t('Run / pause', '运行 / 暂停'), flat ? 'Space / F2' : 'Enter / F2'],
              [t('Game menu', '游戏菜单'), t('Esc / two fingers', 'Esc / 双指轻触')],
            ].map(([action, key]) => (
              <div className="shortcut" key={action}>
                {action}
                <kbd>{key}</kbd>
              </div>
            ))}
            <p>
              {t(
                'Search by name, pinyin or initials. Enter equips the first result. Hover and press 1–9 to assign a slot. Drag to swap slots. Save presets in Collections and camera views in Environment.',
                '按名称、拼音或首字母搜索，回车拿取。悬停并按 1–9 分配槽位，拖动可交换位置。在集合中保存预设，在环境中保存视角。',
              )}
            </p>
          </Panel>
        )}
        {mayEdit && !menu && p && !tool && !flying && !flat && (
          <Context
            key={p.id}
            part={p}
            target={target}
            group={group}
            editor={editor}
            project={projectPoint}
            rotate={rotate}
            remove={remove}
            bundle={bundle}
            tick={s.tick}
            rotateKey={keys.rotate}
            adjust={() =>
              p.panel || isColorLed(p.model) ? editPlaced(p) : setTarget({ kind: 'object', pin: -1 })
            }
          />
        )}
        {flat && mayEdit && !menu && p && !tool && !flying && (
          <Inspector
            tick={s.tick}
            rotateKey={keys.rotate}
            key={p.id}
            left={inspectLeft}
            part={p}
            editor={editor}
            rotate={rotate}
            remove={remove}
          />
        )}
      </div>
      {(message || error || (!renderer && !flat)) && (
        <div className="toast surface" role="status">
          {(message && localizeMessage(message)) || error || t('Loading parts…', '正在加载元件…')}
          {s.connection === 'lost' && (
            <>
              <button onClick={session.retryConnection}>{t('Retry', '重试')}</button>
              <button onClick={() => session.switchMode('local')}>{t('Work locally', '切换到本地')}</button>
            </>
          )}
          {s.error && (
            <Button label={t('Dismiss', '关闭')} onClick={session.dismiss}>
              <X />
            </Button>
          )}
        </div>
      )}
    </main>
  )
}

import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'

import {
  Aperture,
  Box,
  ChevronDown,
  CircleHelp,
  Crosshair,
  Focus,
  Grid2X2,
  Layers,
  Maximize,
  Minus,
  MousePointer2,
  Pause,
  Play,
  Plus,
  Redo2,
  RotateCcw,
  RotateCw,
  SkipForward,
  Sun,
  Undo2,
  X,
} from 'lucide-react'
import { invalidPlacementIndex, rotateSnap, terminals } from './board'

import { createRenderer, type Renderer } from './render'
import { viewport, type SceneProps, type View } from './viewport'
import { Button, label, Panel } from './ui'
import { Library } from './Library'
import { Simulation, modes } from './Simulation'
import { localizedCopyLabel, t } from './i18n'
import { message as localizeMessage } from './messages'
import { Inspector } from './Inspector'
import { Fan, Drawer } from './Parts'
import FlatEditor, { rotateFlat } from './flat'
import { GitBranch, Activity, Earth } from 'lucide-react'
import type { DocumentSession } from './Workspace'
import { History } from './BranchPanel'
import { Environment } from './Environment'
import { Instruments } from './Instruments'
import { BellSound } from './BellSound'
import { PublicationBar } from './Community'
import { Shortcuts, readKeys } from './Shortcuts'
import './editor.css'

type Menu =
  | 'worlds'
  | 'simulation'
  | 'help'
  | 'view'
  | 'parts'
  | 'history'
  | 'environment'
  | 'instruments'
  | 'shortcuts'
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
  const [keys, bind] = useState(readKeys)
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
  const [selected, select] = useState<string | null>(null)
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
  const tool = deck[index] ?? ''
  const p = b.parts.find((part) => part.id === selected)
  const ModeIcon = modes[s.mode].icon
  function notice(m: string) {
    say(m)
    clearTimeout(timeout.current)
    timeout.current = window.setTimeout(() => say(''), 3800)
  }
  function choose(i: number) {
    hold(i)
    select(null)
    rotateTool(0)
    pin(0)
  }
  function close() {
    show(undefined)
  }
  function toggle(panel: Menu) {
    if (menu === panel) close()
    else show(panel)
  }
  function view(type: View) {
    if (flat) fit((v) => v + 1)
    else controls.current?.view(type)
  }
  function rotate() {
    if (tool) {
      rotateTool((v) => (v + 1) % 4)
      return
    }
    if (!p) return
    if (p.loose)
      return notice(t('Return the part to its mount before rotating it', '请先将元件装回原位再旋转'))
    if (p.locked) return notice(t('Unlock the part to rotate it', '请先解锁元件再旋转'))
    const next = flat ? rotateFlat(b, p.id) : rotateSnap(b, p)
    if (next === b)
      return notice(t('Rotation blocked by a connection or support', '元件受连接或支撑限制，无法旋转'))
    session.change(next)
  }
  function remove() {
    if (!p) return
    if (p.locked) return notice(t('Unlock the part to delete it', '请先解锁元件再删除'))
    const next = {
      ...b,
      parts: b.parts
        .filter((q) => q.id !== p.id)
        .map((q) => (q.fibre?.target === p.id ? { ...q, fibre: undefined } : q))
        .map((q) => (q.driver === p.id ? { ...q, driver: undefined } : q)),
    }
    if (!flat && invalidPlacementIndex(next) >= 0)
      return notice(t('Remove the part above first', '请先移除上方的元件'))
    session.change(next)
    select(null)
  }
  const pinCount = tool ? terminals({ model: tool, id: '', x: 0, y: 0, z: 0, turn: 0 }).length / 2 : 0
  function cycle(dir: number) {
    if (pinCount < 2) return
    pin((i) => (i + pinCount + dir) % pinCount)
  }
  const editor: SceneProps = {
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
    selected,
    select,
    tool,
    setTool: (id) => choose(Math.max(0, deck.indexOf(id))),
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
    const lock = () => fly(document.pointerLockElement === canvas.current)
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
      controls.current?.dispose()
      document.removeEventListener('pointerlockchange', lock)

      window.removeEventListener('pagehide', session.persist)
      document.removeEventListener('visibilitychange', session.persist)
      session.stop()
    }
  }, [])
  useLayoutEffect(() => {
    choose(0)
    hand([''])
    fit((v) => v + 1)
  }, [s.id, b.mode, project.active])
  useEffect(() => {
    if (!p && selected) select(null)
  }, [selected, p])
  useEffect(() => {
    document.title = b.title + ' · CircuitsLib'
  }, [b.title])
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.isComposing || e.keyCode === 229) return
      if (document.querySelector('dialog[open]')) return
      if (e.key === 'Escape') {
        if (present) {
          presenting(false)
          return
        }
        if (menu) close()
        else {
          choose(0)
          select(null)
        }
        return
      }
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return
      if (present || e.target instanceof HTMLTextAreaElement || menu === 'shortcuts') return
      const k = e.key.toLowerCase()
      if (e.ctrlKey || e.metaKey) {
        if (k === 'z' && mayEdit && !menu) {
          e.preventDefault()
          session.undo(e.shiftKey)
        }
        return
      }
      if (k === keys.parts && mayEdit) {
        if (e.target instanceof HTMLButtonElement) e.target.blur()
        if (flying) document.exitPointerLock()
        toggle('parts')
        return
      }
      if (menu) return
      if (k === keys.history && !item) toggle('history')
      else if (k === keys.lab) toggle('instruments')
      else if (k === keys.present) {
        choose(0)
        presenting(true)
      } else if (k === keys.rotate && mayEdit) rotate()
      else if (k === keys.fit) view('fit')
      else if (k === '[' || k === ']') cycle(k === '[' ? -1 : 1)
      else if (mayEdit && (k === 'delete' || k === 'backspace')) remove()
      else if (k === 'arrowleft' || k === 'arrowright')
        choose((index + deck.length + (k === 'arrowright' ? 1 : -1)) % deck.length)
      else if (k === ' ' && !flying && !(e.target instanceof Element && e.target.closest('button,summary')))
        session.run()
      else if (k === '?') toggle('help')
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
  const offline = s.connection !== 'connected'
  const error =
    (s.error && localizeMessage(s.error)) ||
    (!flat &&
      failure &&
      t(
        '3D needs WebGL 2 and the board assets. You can still open a schematic from Home.',
        '3D 模式需要 WebGL 2 和拼装板资源。你仍可在主页打开原理图。',
      )) ||
    (s.storageError &&
      t(
        'Browser storage full or unavailable. Export to keep this world.',
        '浏览器存储已满或不可用。请导出设计以保留更改。',
      ))
  return (
    <main
      data-theme="dark"
      onPointerDownCapture={(e) => {
        if (e.target === canvas.current || (e.target instanceof Element && e.target.closest('.flat-editor')))
          left(e.clientX > innerWidth * 0.65)
      }}
      className={[flying ? 'fly' : '', present ? 'presenting' : '', item ? 'published' : ''].join(' ')}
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
      {flying && <Crosshair className="aim" />}
      {s.collaborators.map((other) => {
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
      {present && (
        <Button
          label={t('Exit presentation', '退出演示')}
          className="float top end surface"
          onClick={() => presenting(false)}
        >
          <X />
        </Button>
      )}
      <div hidden={present} className="editorUi">
        {menu && <div className="dismiss" onClick={close} />}
        {item && (
          <PublicationBar
            item={item}
            session={session}
            user={user}
            notice={notice}
            remix={remix}
            home={home}
          />
        )}
        <div className="float top start">
          <div className="surface bar identity">
            <Button label={t('Home', '主页')} onClick={home}>
              <img src="/circuit.svg" alt="CircuitsLib" />
            </Button>
            {!item && (
              <>
                <Button
                  label={t('Design menu', '设计菜单')}
                  className="designMenu"
                  aria-expanded={menu === 'worlds'}
                  onClick={() => toggle('worlds')}
                >
                  <strong>
                    {b.title}
                    {localizedCopyLabel(project.copyLabel)}
                  </strong>
                  <ChevronDown />
                </Button>
                <Button
                  label={t('Branches & history', '分支与历史')}
                  className="branchButton"
                  aria-expanded={menu === 'history'}
                  onClick={() => toggle('history')}
                >
                  <GitBranch />
                  <span className="branchName">{project.active}</span>
                </Button>
              </>
            )}
            {mayEdit && (
              <>
                <Button label={t('Undo (⌘Z)', '撤销 (⌘Z)')} disabled={!s.undo} onClick={() => session.undo()}>
                  <Undo2 />
                </Button>
                <Button
                  label={t('Redo (⇧⌘Z)', '重做 (⇧⌘Z)')}
                  disabled={!s.redo}
                  onClick={() => session.undo(true)}
                >
                  <Redo2 />
                </Button>
              </>
            )}
          </div>
        </div>
        <div className="float top middle surface bar transport">
          <Button
            className={s.running ? 'playing' : 'primary'}
            disabled={offline}
            label={s.running ? t('Pause', '暂停') : t('Run', '运行')}
            onClick={session.run}
          >
            {s.running ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}
          </Button>
          <Button
            label={t('Step 50 ms', '单步运行 50 ms')}
            disabled={s.running || offline}
            onClick={session.step}
          >
            <SkipForward />
          </Button>
          <Button
            label={t('Reset time, charge and motion', '重置时间、电荷和运动状态')}
            disabled={offline}
            onClick={session.reset}
          >
            <RotateCcw />
          </Button>
          <output title={t('Simulated time', '仿真时间')}>
            {offline
              ? s.connection === 'loading'
                ? t('Connecting', '连接中')
                : t('Offline', '已离线')
              : s.running && !s.tick
                ? t('Starting…', '启动中…')
                : (s.tick * 0.05).toFixed(2) + ' s'}
          </output>
        </div>
        <div className="float top end">
          <Button
            label={t(t('Instruments', '仪器'), '仪器')}
            className="surface"
            aria-expanded={menu === 'instruments'}
            onClick={() => toggle('instruments')}
          >
            <Activity />
          </Button>
          {!item && (
            <Button
              label={t('Simulation', '仿真')}
              className="surface mode"
              aria-expanded={menu === 'simulation'}
              onClick={() => toggle('simulation')}
            >
              <ModeIcon />
              <span>
                {modes[s.mode].title}
                {s.mode === 'shared' ? ' · ' + s.peers : ''}
              </span>
              <ChevronDown />
            </Button>
          )}
          <Button className="surface help" label={t('Help', '帮助')} onClick={() => toggle('help')}>
            <CircleHelp />
          </Button>
        </div>
        {mayEdit && (
          <div className="float bottom start">
            <Button
              className="surface parts"
              label={`${t('Parts', '元件')} (${keys.parts.toUpperCase()})`}
              aria-expanded={menu === 'parts'}
              onClick={() => toggle('parts')}
            >
              <Grid2X2 />
              {t('Parts', '元件')}
              <kbd>{keys.parts.toUpperCase()}</kbd>
            </Button>
            {!!tool && (
              <div className="surface bar placing-tools">
                <Button label={t('Cursor (Esc)', '光标 (Esc)')} onClick={() => choose(0)}>
                  <MousePointer2 />
                </Button>
                <Button label={`${t('Rotate', '旋转')} (${keys.rotate.toUpperCase()})`} onClick={rotate}>
                  <RotateCw />
                </Button>
                {pinCount > 1 && (
                  <Button label={t('Change terminal (])', '切换引脚 (])')} onClick={() => cycle(1)}>
                    {t('Pin', '引脚')} {terminal + 1}
                  </Button>
                )}
              </div>
            )}
          </div>
        )}
        {!menu && mayEdit && !item && <Fan deck={deck} index={index} renderer={renderer} choose={choose} />}
        <div className={'float bottom end surface bar views' + (flat ? ' flat' : '')}>
          {!item && (
            <Button
              label={t('Environment', '环境')}
              aria-expanded={menu === 'environment'}
              onClick={() => toggle('environment')}
            >
              <Earth />
            </Button>
          )}
          {!flat && (
            <>
              <Button label={t('Zoom out', '缩小')} onClick={() => view('farther')}>
                <Minus />
              </Button>
              <Button label={t('Zoom in', '放大')} onClick={() => view('closer')}>
                <Plus />
              </Button>
            </>
          )}
          <Button label={`${t('Fit', '适应窗口')} (${keys.fit.toUpperCase()})`} onClick={() => view('fit')}>
            <Maximize />
          </Button>
          {!flat && (
            <Button
              label={t('View settings', '视图设置')}
              aria-expanded={menu === 'view'}
              onClick={() => toggle('view')}
            >
              <Box />
            </Button>
          )}
          <BellSound key={s.id} board={b} runtime={s.runtime} />
        </div>
        {menu === 'history' && !item && <History project={project} apply={doc.apply} close={close} />}
        {menu === 'environment' && !item && (
          <Environment session={session} controls={controls.current} close={close} notice={notice} />
        )}
        {menu === 'shortcuts' && <Shortcuts keys={keys} bind={bind} close={close} />}
        <Instruments
          key={s.id + '/' + project.active}
          session={session}
          open={menu === 'instruments'}
          selected={selected}
          projectPoint={projectPoint}
          notice={notice}
          readOnly={!!item}
          close={close}
        />
        {menu === 'worlds' && !item && (
          <Library
            session={session}
            project={project}
            close={close}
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
        {menu === 'simulation' && <Simulation session={session} close={close} invite="" notice={notice} />}
        {menu === 'parts' && (
          <Drawer
            editor={editor}
            notice={notice}
            fit={() => view('fit')}
            deck={deck}
            index={index}
            renderer={renderer}
            flat={flat}
            choose={choose}
            close={close}
            update={(items, i) => {
              hand(items)
              choose(i)
            }}
          />
        )}
        {menu === 'view' && (
          <Panel title={t('View', '视图')} side="view" close={close}>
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
                  const [x, y, z] = b.sun ?? [0.5, 0.7071, 0.5]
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
          <Panel title={t('Controls', '操作说明')} side="right" close={close}>
            <p>
              {flat
                ? t(
                    'Drag a terminal to wire it. Select a part to set its motion or a wire to set rigidity. Click to start and finish wires. Shift draws a diagonal. Alt-drag to detach.',
                    '拖动引脚即可接线，也可依次点击导线的起点和终点。按住 Shift 画斜线，按住 Alt 拖动可断开连接。选中元件可设置运动方式，选中导线可设置刚性。',
                  )
                : t(
                    'Drag empty space to orbit. Shift-drag to pan. Scroll or pinch to zoom. Fly with WASD and use Space or Shift to change height.',
                    '拖动空白处旋转视角，按住 Shift 拖动可平移。滚动滚轮或双指捏合可缩放。在飞行模式下，用 WASD 移动，按空格或 Shift 调整高度。',
                  )}
            </p>
            <p>
              {t(
                'Click a part to inspect it. Drag to move. Switches toggle on click. Hold a button to power it.',
                '点击元件查看属性，拖动即可移动。点击开关可切换通断，按住按钮可接通电路。',
              )}
            </p>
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
              [t('Browse hand', '浏览元件栏'), '← →'],
              [t('Rotate', '旋转'), keys.rotate.toUpperCase()],
              [t('Change pin', '切换引脚'), '[ ]'],
              [t('Fit board', '适应窗口'), keys.fit.toUpperCase()],
              [t('Instruments', '仪器'), keys.lab.toUpperCase()],
              [t('History', '历史记录'), keys.history.toUpperCase()],
              [t('Present', '演示'), keys.present.toUpperCase()],
              [t('Run or pause', '运行或暂停'), 'Space'],
              [t('Cursor', '光标'), 'Esc'],
            ].map(([action, key]) => (
              <div className="shortcut" key={action}>
                {action}
                <kbd>{key}</kbd>
              </div>
            ))}
            <p>
              {t(
                'Select a part, then choose Left, Right or Replace. Use the arrows to browse, brackets to add on either side, Enter to replace and Delete to remove the held part.',
                '选中元件后，选择“左侧”“右侧”或“替换”。用方向键浏览元件栏，按 [ 或 ] 在左侧或右侧添加元件。按 Enter 替换当前元件，按 Delete 从元件栏移除。',
              )}
            </p>
          </Panel>
        )}
        {mayEdit && !menu && p && !tool && !flying && (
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
        {!menu && tool && (
          <div className="toolName">
            {label(tool)} · {turn * 90}°
          </div>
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

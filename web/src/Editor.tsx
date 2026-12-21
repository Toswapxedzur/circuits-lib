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
      ? 'Waiting to sync'
      : 'Cloud'
    : 'On this device'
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
  const [failure, fail] = useState('')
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
    if (p.loose) return notice('Return the part to its mount before rotating it')
    if (p.locked) return notice('Unlock the part to rotate it')
    const next = flat ? rotateFlat(b, p.id) : rotateSnap(b, p)
    if (next === b) return notice('Rotation blocked by a connection or support')
    session.change(next)
  }
  function remove() {
    if (!p) return
    if (p.locked) return notice('Unlock the part to delete it')
    const next = {
      ...b,
      parts: b.parts
        .filter((q) => q.id !== p.id)
        .map((q) => (q.fibre?.target === p.id ? { ...q, fibre: undefined } : q))
        .map((q) => (q.driver === p.id ? { ...q, driver: undefined } : q)),
    }
    if (!flat && invalidPlacementIndex(next) >= 0) return notice('Remove the part above first')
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
      .catch(() => fail('3D needs WebGL 2 and the board assets. You can still open a schematic from Home.'))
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
    s.error ||
    (!flat && failure) ||
    (s.storageError && 'Browser storage full or unavailable. Export to keep this world.')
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
      <canvas ref={canvas} hidden={flat} className={tool ? 'placing' : ''} aria-label="3D snap board" />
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
        <Button label="Exit presentation" className="float top end surface" onClick={() => presenting(false)}>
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
            <Button label="Home" onClick={home}>
              <img src="/circuit.svg" alt="CircuitsLib" />
            </Button>
            {!item && (
              <>
                <Button
                  label="Design menu"
                  className="designMenu"
                  aria-expanded={menu === 'worlds'}
                  onClick={() => toggle('worlds')}
                >
                  <strong>
                    {b.title}
                    {project.copyLabel}
                  </strong>
                  <ChevronDown />
                </Button>
                <Button
                  label="Branches & history"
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
                <Button label="Undo (⌘Z)" disabled={!s.undo} onClick={() => session.undo()}>
                  <Undo2 />
                </Button>
                <Button label="Redo (⇧⌘Z)" disabled={!s.redo} onClick={() => session.undo(true)}>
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
            label={s.running ? 'Pause' : 'Run'}
            onClick={session.run}
          >
            {s.running ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}
          </Button>
          <Button label="Step 50 ms" disabled={s.running || offline} onClick={session.step}>
            <SkipForward />
          </Button>
          <Button label="Reset time, charge and motion" disabled={offline} onClick={session.reset}>
            <RotateCcw />
          </Button>
          <output title="Simulated time">
            {offline
              ? s.connection === 'loading'
                ? 'Connecting'
                : 'Offline'
              : s.running && !s.tick
                ? 'Starting…'
                : (s.tick * 0.05).toFixed(2) + ' s'}
          </output>
        </div>
        <div className="float top end">
          <Button
            label="Instruments"
            className="surface"
            aria-expanded={menu === 'instruments'}
            onClick={() => toggle('instruments')}
          >
            <Activity />
          </Button>
          {!item && (
            <Button
              label="Simulation"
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
          <Button className="surface help" label="Help" onClick={() => toggle('help')}>
            <CircleHelp />
          </Button>
        </div>
        {mayEdit && (
          <div className="float bottom start">
            <Button
              className="surface parts"
              label={`Parts (${keys.parts.toUpperCase()})`}
              aria-expanded={menu === 'parts'}
              onClick={() => toggle('parts')}
            >
              <Grid2X2 />
              Parts<kbd>{keys.parts.toUpperCase()}</kbd>
            </Button>
            {!!tool && (
              <div className="surface bar placing-tools">
                <Button label="Cursor (Esc)" onClick={() => choose(0)}>
                  <MousePointer2 />
                </Button>
                <Button label={`Rotate (${keys.rotate.toUpperCase()})`} onClick={rotate}>
                  <RotateCw />
                </Button>
                {pinCount > 1 && (
                  <Button label="Change terminal (])" onClick={() => cycle(1)}>
                    Pin {terminal + 1}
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
              label="Environment"
              aria-expanded={menu === 'environment'}
              onClick={() => toggle('environment')}
            >
              <Earth />
            </Button>
          )}
          {!flat && (
            <>
              <Button label="Zoom out" onClick={() => view('farther')}>
                <Minus />
              </Button>
              <Button label="Zoom in" onClick={() => view('closer')}>
                <Plus />
              </Button>
            </>
          )}
          <Button label={`Fit (${keys.fit.toUpperCase()})`} onClick={() => view('fit')}>
            <Maximize />
          </Button>
          {!flat && (
            <Button label="View settings" aria-expanded={menu === 'view'} onClick={() => toggle('view')}>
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
          <Panel title="View" side="view" close={close}>
            <button
              className="entry"
              onClick={() => {
                view('top')
                close()
              }}
            >
              <Layers />
              Top view
            </button>
            <button
              className="entry"
              onClick={() => {
                view('fit')
                close()
              }}
            >
              <Box />
              Perspective
            </button>
            <button className="entry" onClick={() => shade(!shadows)} aria-pressed={shadows}>
              <Aperture />
              Shadows {shadows ? 'on' : 'off'}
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
                Rotate sunlight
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
                    notice('Mouse capture unavailable')
                  }
                }}
              >
                <Focus />
                Fly with WASD
              </button>
            )}
          </Panel>
        )}
        {menu === 'help' && (
          <Panel title="Controls" side="right" close={close}>
            <p>
              {flat
                ? 'Drag a terminal to wire it. Select a part to set its motion or a wire to set rigidity. Click to start and finish wires. Shift draws a diagonal. Alt-drag to detach.'
                : 'Drag empty space to orbit. Shift-drag to pan. Scroll or pinch to zoom. Fly with WASD and use Space or Shift to change height.'}
            </p>
            <p>
              Click a part to inspect it. Drag to move. Switches toggle on click. Hold a button to power it.
            </p>
            {!flat && (
              <p>Drag a laser or spotlight head to aim it. Select a spotlight to adjust its width.</p>
            )}
            {[
              ['Parts', keys.parts.toUpperCase()],
              ['Browse hand', '← →'],
              ['Rotate', keys.rotate.toUpperCase()],
              ['Change pin', '[ ]'],
              ['Fit board', keys.fit.toUpperCase()],
              ['Instruments', keys.lab.toUpperCase()],
              ['History', keys.history.toUpperCase()],
              ['Present', keys.present.toUpperCase()],
              ['Run or pause', 'Space'],
              ['Cursor', 'Esc'],
            ].map(([action, key]) => (
              <div className="shortcut" key={action}>
                {action}
                <kbd>{key}</kbd>
              </div>
            ))}
            <p>
              Select a part, then choose Left, Right or Replace. Use the arrows to browse, brackets to add on
              either side, Enter to replace and Delete to remove the held part.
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
          {message || error || 'Loading parts…'}
          {s.connection === 'lost' && (
            <>
              <button onClick={session.retryConnection}>Retry</button>
              <button onClick={() => session.switchMode('local')}>Work locally</button>
            </>
          )}
          {s.error && (
            <Button label="Dismiss" onClick={session.dismiss}>
              <X />
            </Button>
          )}
        </div>
      )}
    </main>
  )
}

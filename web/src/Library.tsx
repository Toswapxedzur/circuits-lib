import { useState, useMemo } from 'react'
import { Box, FileDown, FileUp, Plus, Trash2, Workflow, Copy, Check } from 'lucide-react'
import { Button, Panel } from './ui'
import { collection } from './kit'
import { showcase } from './showcase'
import { opticsLab } from './opticsLab'
import { demo } from './board'
import { flatDemo } from './flat'
import { list, load, forget, world, imported, exported, validate } from './worlds'
import { exportDesktop, importDesktop } from './geometry/desktop'
import type { Session } from './sim/session'
import type { Board } from './types'

function download(title: string, content: string) {
  const link = document.createElement('a')
  link.download = title.replace(/[^\w .-]/g, '_') + '.json'
  link.href = URL.createObjectURL(new Blob([content], { type: 'application/json' }))
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 10000)
}
const showcaseTitle = showcase().title
export function Library({
  session,
  close,
  notice,
}: {
  session: Session
  close: () => void
  notice: (s: string) => void
}) {
  const s = session.get(),
    b = s.board
  const [title, setTitle] = useState(b.title)
  const [mode, setMode] = useState<Board['mode']>()
  const [refresh, reload] = useState(0)
  const [remove, setRemove] = useState('')
  const saved = useMemo(() => {
    try {
      return list().filter((w) => w.id !== s.id)
    } catch {
      return []
    }
  }, [s.id, refresh])
  const open = (board: Board) => {
    validate(board)
    session.open(world(board))
    close()
  }
  const attempt = (fn: () => void) => {
    try {
      fn()
    } catch (e) {
      notice(e instanceof Error ? e.message : 'Could not open world')
    }
  }
  if (mode)
    return (
      <Panel title="New world" close={close}>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            const f = new FormData(e.currentTarget)
            attempt(() =>
              open({
                title: String(f.get('title')).trim(),
                cols: Number(f.get('cols') ?? 16),
                rows: Number(f.get('rows') ?? 12),
                mode,
                parts: [],
              }),
            )
          }}
        >
          <input
            name="title"
            aria-label="New world name"
            maxLength={256}
            defaultValue="Untitled"
            required
            autoFocus
            onFocus={(e) => e.target.select()}
          />
          <div className="row">
            {(['3d', '2d'] as const).map((id) => (
              <button type="button" key={id} aria-pressed={mode === id} onClick={() => setMode(id)}>
                {id === '3d' ? (
                  <>
                    <Box />
                    Snap board
                  </>
                ) : (
                  <>
                    <Workflow />
                    Schematic
                  </>
                )}
              </button>
            ))}
          </div>
          {mode === '3d' && (
            <div className="row">
              {['cols', 'rows'].map((id, i) => (
                <label key={id}>
                  {i ? 'Rows' : 'Columns'}
                  <input type="number" name={id} min="1" max="4096" required defaultValue={i ? 8 : 12} />
                </label>
              ))}
            </div>
          )}
          <button className="primary">Create world</button>
        </form>
      </Panel>
    )
  return (
    <Panel title="Worlds" close={close}>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault()
          if (title.trim()) {
            session.change({ ...b, title: title.trim() })
            close()
          }
        }}
      >
        <input
          aria-label="World name"
          value={title}
          required
          maxLength={256}
          onChange={(e) => setTitle(e.target.value)}
        />
        <Button label="Rename world" disabled={!title.trim() || title.trim() === b.title} type="submit">
          <Check />
        </Button>
      </form>
      <div className="row">
        <button className="primary" onClick={() => setMode('3d')}>
          <Plus />
          New world
        </button>
        <button
          onClick={() => {
            session.open({
              ...world({ ...b, title: (b.title + ' copy').slice(0, 256) }),
              charges: s.charges,
              lights: s.lights,
              tick: s.tick,
              running: s.running,
            })
            close()
          }}
        >
          <Copy />
          Duplicate
        </button>
      </div>
      {saved.length > 0 && (
        <>
          <h3>On this device</h3>
          <div className="saved">
            {saved.map((w) => (
              <div key={w.id} className="row">
                <button
                  className="entry"
                  onClick={() =>
                    attempt(() => {
                      session.open(load(w.id))
                      close()
                    })
                  }
                >
                  {w.board.mode === '3d' ? <Box /> : <Workflow />}
                  <span>{w.board.title}</span>
                  <small>{w.mode}</small>
                </button>
                <Button
                  label={'Remove ' + w.board.title + ' from device'}
                  className="danger"
                  onClick={() => {
                    if (remove !== w.id) {
                      setRemove(w.id)
                      return
                    }
                    attempt(() => {
                      forget(w.id)
                      reload(refresh + 1)
                      setRemove('')
                    })
                  }}
                >
                  {remove === w.id ? 'Remove?' : <Trash2 />}
                </Button>
              </div>
            ))}
          </div>
        </>
      )}
      <h3>Examples</h3>
      <button className="entry" onClick={() => open(opticsLab())}>
        <Box />
        Optics lab
      </button>
      <button className="entry" onClick={() => open(showcase())}>
        <Box />
        {showcaseTitle}
      </button>
      <button className="entry" onClick={() => open(collection())}>
        <Box />
        Complete kit
      </button>
      <button className="entry" onClick={() => open(demo())}>
        <Box />
        Light &amp; motion
      </button>
      <button className="entry" onClick={() => open(flatDemo())}>
        <Workflow />
        Parallel lights
      </button>
      <h3>Files</h3>
      <div className="row">
        <label className="button">
          <FileUp />
          Import
          <input
            type="file"
            accept=".json,application/json"
            onChange={async (e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (!file) return
              try {
                if (file.size > 16 * 1024 * 1024) throw Error('File exceeds 16 MB')
                const raw = JSON.parse(await file.text())
                if (Array.isArray(raw)) open(importDesktop(raw))
                else {
                  session.open(imported(raw))
                  close()
                }
              } catch (error) {
                notice(error instanceof Error ? error.message : 'Could not read this file')
              }
            }}
          />
        </label>
        <button onClick={() => download(b.title, exported(s))}>
          <FileDown />
          Export
        </button>
      </div>
      {b.mode === '3d' && (
        <button
          className="entry"
          onClick={() => attempt(() => download(b.title + '.phys', exportDesktop(b)))}
        >
          <FileDown />
          Desktop layout only
        </button>
      )}
      <p>Worlds autosave in this browser. Desktop files keep part positions and reset control values.</p>
    </Panel>
  )
}

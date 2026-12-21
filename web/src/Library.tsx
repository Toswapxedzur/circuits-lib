import { useState } from 'react'
import { FileDown, GitBranch, Check, Home, Presentation, Keyboard } from 'lucide-react'
import { Button, Panel } from './ui'
import { exported, imported, type World } from './worlds'
import { exportDesktop, importDesktop } from './geometry/desktop'
import type { Session } from './sim/session'
import { createProject, sanitizeProject, validateProject, type Project } from './history'
import { fork } from './projects'
import { world } from './worlds'

function download(title: string, content: string) {
  const link = document.createElement('a')
  link.download = title.replace(/[^\w .-]/g, '_') + '.json'
  link.href = URL.createObjectURL(new Blob([content], { type: 'application/json' }))
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 10000)
}
export function backup(p: Project) {
  download(
    p.branches.find((b) => b.name === p.active)!.world.board.title + '.branches',
    JSON.stringify({ format: 'circuitslib-project-1', project: sanitizeProject(p) }),
  )
}
export async function readDesign(file: File) {
  if (file.size > 32 * 1024 * 1024) throw Error('File exceeds 32 MB')
  const raw = JSON.parse(await file.text())
  if (raw?.format === 'circuitslib-project-1') {
    validateProject(raw.project)
    return fork(raw.project, '')
  }
  const w: World = Array.isArray(raw) ? world(importDesktop(raw)) : imported(raw)
  return createProject(w)
}

export function Library({
  session,
  project,
  close,
  home,
  history,
  present,
  shortcuts,
  storage,
}: {
  session: Session
  project: Project
  close: () => void
  home: () => void
  history: () => void
  present: () => void
  shortcuts: () => void
  storage: string
}) {
  const b = session.get().board
  const [title, setTitle] = useState(b.title)
  return (
    <Panel title="Design" close={close}>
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
          aria-label="Design name"
          value={title}
          maxLength={256}
          onChange={(e) => setTitle(e.target.value)}
        />
        <Button label="Rename design" type="submit" disabled={!title.trim() || title.trim() === b.title}>
          <Check />
        </Button>
      </form>
      <p>
        {storage} · {project.branches.length} {project.branches.length === 1 ? 'branch' : 'branches'}
      </p>
      <button className="entry" onClick={history}>
        <GitBranch />
        Branches & history
      </button>
      <button className="entry" onClick={present}>
        <Presentation />
        Present
      </button>
      <button className="entry" onClick={shortcuts}>
        <Keyboard />
        Keyboard shortcuts
      </button>
      <h3>Export</h3>
      <button className="entry" onClick={() => backup(project)}>
        <FileDown />
        All branches & history
      </button>
      <button className="entry" onClick={() => download(b.title, exported(session.snapshot()))}>
        <FileDown />
        Current design
      </button>
      {b.mode === '3d' && (
        <button className="entry" onClick={() => download(b.title + '.phys', exportDesktop(b))}>
          <FileDown />
          Desktop layout only
        </button>
      )}
      <button className="entry" onClick={home}>
        <Home />
        Back to Home
      </button>
    </Panel>
  )
}

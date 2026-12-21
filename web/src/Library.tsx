import { BoardFields, boardValues, finishName } from './BoardFields'
import { invalidPlacementIndex } from './board'
import { validSize } from './baseboard'
import { message } from './messages'
import { LanguageSetting } from './LanguageSetting'
import { t } from './i18n'
import { useState } from 'react'
import { Grid3X3, FileDown, GitBranch, Check, Home, Presentation, Keyboard } from 'lucide-react'
import { Button, Panel } from './ui'
import { exported, imported, type World } from './worlds'
import { exportDesktop, importDesktop } from './geometry/desktop'
import type { Session } from './sim/session'
import { createProject, sanitizeProject, validateProject, type Project } from './history'
import { fork } from './projects'
import { world } from './worlds'

function download(title: string, content: string) {
  const link = document.createElement('a')
  link.download = title.replace(/[^\p{L}\p{N}_ .-]/gu, '_') + '.json'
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
  if (file.size > 32 * 1024 * 1024) throw Error(t('File exceeds 32 MB', '文件大小超过 32 MB'))
  const content = await file.text()
  let raw
  try {
    raw = JSON.parse(content)
  } catch {
    throw Error(t('The design file contains invalid JSON.', '设计文件的 JSON 格式无效。'))
  }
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
  const [exportError, setExportError] = useState('')
  const [title, setTitle] = useState(b.title)
  const [editing, edit] = useState(false)
  const [blocked, block] = useState(false)
  if (editing && b.mode === '3d')
    return (
      <Panel title={t('Baseboard', '底板')} close={close}>
        <form
          className="board-edit"
          onChange={() => block(false)}
          onSubmit={(e) => {
            e.preventDefault()
            const current = session.get().board
            const values = boardValues(new FormData(e.currentTarget))
            if (!validSize(values.cols, values.rows)) return
            const next = { ...current, ...values }
            if ((next.cols < current.cols || next.rows < current.rows) && invalidPlacementIndex(next) >= 0) {
              block(true)
              return
            }
            if (
              values.cols !== current.cols ||
              values.rows !== current.rows ||
              values.finish !== (current.finish ?? 'clear')
            )
              session.change(next)
            close()
          }}
        >
          <BoardFields board={b} onResize={() => block(false)} />
          {blocked && (
            <p role="alert">
              {t(
                'Some parts would be outside the board. Move them first or choose a larger size.',
                '部分元件会超出底板。请先移动元件或选择更大的尺寸。',
              )}
            </p>
          )}
          <div className="row">
            <button
              type="button"
              onClick={() => {
                block(false)
                edit(false)
              }}
            >
              {t('Cancel', '取消')}
            </button>
            <button className="primary" disabled={session.get().connection !== 'connected'}>
              {t('Apply', '应用')}
            </button>
          </div>
        </form>
      </Panel>
    )
  return (
    <Panel title={t('Design', '设计')} close={close}>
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
          aria-label={t('Design name', '设计名称')}
          value={title}
          maxLength={256}
          onChange={(e) => setTitle(e.target.value)}
        />
        <Button
          label={t('Rename design', '重命名设计')}
          type="submit"
          disabled={!title.trim() || title.trim() === b.title}
        >
          <Check />
        </Button>
      </form>
      <p>
        {storage} · {project.branches.length}{' '}
        {t(project.branches.length === 1 ? 'branch' : 'branches', '个分支')}
      </p>
      {b.mode === '3d' && (
        <button className="entry" onClick={() => edit(true)}>
          <Grid3X3 />
          {t('Baseboard', '底板')}
          <span className="board-summary">
            {b.cols} × {b.rows} · {finishName(b.finish ?? 'clear')}
          </span>
        </button>
      )}
      <button className="entry" onClick={history}>
        <GitBranch />
        {t('Branches & history', '分支与历史')}
      </button>
      <button className="entry" onClick={present}>
        <Presentation />
        {t('Present', '演示')}
      </button>
      <button className="entry" onClick={shortcuts}>
        <Keyboard />
        {t('Keyboard shortcuts', '键盘快捷键')}
      </button>
      <LanguageSetting />
      <h3>{t('Export', '导出')}</h3>
      <button className="entry" onClick={() => backup(project)}>
        <FileDown />
        {t('All branches & history', '所有分支与历史记录')}
      </button>
      <button className="entry" onClick={() => download(b.title, exported(session.snapshot()))}>
        <FileDown />
        {t('Current design', '当前设计')}
      </button>
      {b.mode === '3d' && (
        <button
          className="entry"
          onClick={() => {
            try {
              download(b.title + '.phys', exportDesktop(b))
              setExportError('')
            } catch (error) {
              setExportError(String(error))
            }
          }}
        >
          <FileDown />
          {t('Desktop layout only', '仅导出桌面版布局')}
        </button>
      )}
      {exportError && <p role="alert">{message(exportError)}</p>}
      <button className="entry" onClick={home}>
        <Home />
        {t('Back to Home', '返回首页')}
      </button>
    </Panel>
  )
}

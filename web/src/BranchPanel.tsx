import { useMemo, useState } from 'react'
import { GitBranch, GitMerge, Plus, Trash2 } from 'lucide-react'
import { Button, Panel, label } from './ui'
import {
  branch,
  commit,
  compare,
  createBranch,
  deleteBranch,
  dirty,
  merge,
  previewMerge,
  renameBranch,
  restore,
  revision,
  switchBranch,
  working,
  type Change,
  type Choices,
  type Commit,
  type Project,
  type Value,
} from './history'
import './history.css'

function describe(value: Value) {
  if (value === undefined) return 'Default'
  if (Array.isArray(value)) return value.join(', ')
  if (typeof value !== 'object') return String(value)
  const { model, id, x, y, z, ...properties } = value
  const info = Object.entries(properties)
    .filter(([, v]) => v !== undefined)
    .map(([key, v]) => key + ' ' + v)
  return [label(model), '(' + [x, y, z].join(', ') + ')', ...info].join(' · ')
}

function title(change: Change) {
  const { key, before, after } = change
  if (key === 'layout') return 'Incompatible layouts'
  if (!key.startsWith('part/')) return key[0].toUpperCase() + key.slice(1)
  const verb = before === undefined ? 'Added' : after === undefined ? 'Removed' : 'Edited'
  return verb + ' part ' + key.slice(5, 13)
}

function Diff({ changes, caption }: { changes: Change[]; caption: string }) {
  const [open, setOpen] = useState(false)
  if (!changes.length) return <p>No design changes</p>
  return (
    <details className="history-diff" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>
        {caption} · {changes.length}
      </summary>
      {open &&
        changes.map((change) => {
          const { key, before, after } = change
          return (
            <div key={key}>
              <strong>{title(change)}</strong>
              {(!key.startsWith('part/') || before !== undefined) && <small>− {describe(before)}</small>}
              {(!key.startsWith('part/') || after !== undefined) && <small>+ {describe(after)}</small>}
            </div>
          )
        })}
    </details>
  )
}

function TextAction({
  prompt,
  initial = '',
  action,
  run,
}: {
  prompt: string
  initial?: string
  action: string
  run: (text: string) => void
}) {
  const [text, set] = useState(initial)
  return (
    <form
      className="row"
      onSubmit={(e) => {
        e.preventDefault()
        run(text)
      }}
    >
      <input
        aria-label={prompt}
        placeholder={prompt}
        value={text}
        onChange={(e) => set(e.target.value)}
        maxLength={64}
        required
        autoFocus
      />
      <button className="primary" disabled={!text.trim() || text.trim() === initial}>
        {action}
      </button>
    </form>
  )
}

type Run = (action: () => Project) => void

function MergeBranch({ p, name, run }: { p: Project; name: string; run: Run }) {
  const [choices, set] = useState<Choices>({})
  const target = branch(p),
    source = branch(p, name)
  const { conflicts, blocked, board } = useMemo(
    () => previewMerge(p, name, choices),
    [choices, name, p.commits, target.world.board, target.head, source.world.board, source.head],
  )
  const differences = useMemo(() => compare(target.world.board, board), [target.world.board, board])
  if (blocked) return <p>{blocked}</p>
  const ready = conflicts.every(({ key }) => choices[key])
  return (
    <>
      {conflicts.map((change) => {
        const { key, before, after } = change
        return (
          <div key={key} className="history-choice">
            <h3>{title(change)}</h3>
            {key === 'layout' && <p>The combined circuit is invalid. Choose one entire board.</p>}
            {(['ours', 'theirs'] as const).map((side) => {
              const value = side === 'ours' ? before : after
              return (
                <button
                  key={side}
                  aria-pressed={choices[key] === side}
                  onClick={() => set({ ...choices, layout: undefined, [key]: side })}
                >
                  <strong>{side === 'ours' ? p.active : name}</strong>
                  <small>
                    {key === 'layout'
                      ? value + ' parts'
                      : key.startsWith('part/') && value === undefined
                        ? 'Deleted'
                        : describe(value)}
                  </small>
                </button>
              )
            })}
          </div>
        )
      })}
      {ready && <Diff caption="Merge changes" changes={differences} />}
      <button className="primary" disabled={!ready} onClick={() => run(() => merge(p, name, choices))}>
        <GitMerge /> Merge into current branch
      </button>
    </>
  )
}

// Walk newest to oldest. Keep pending parents in separate columns until their
// commits are reached, so a merge visibly splits into both histories.
function graph(commits: Commit[]) {
  const lanes: (string | null)[] = []
  return [...commits].reverse().map((c) => {
    const incoming = lanes.slice()
    let index = incoming.indexOf(c.id)
    if (index < 0) index = incoming.indexOf(null)
    if (index < 0) index = incoming.length
    const lines: { a: number; b: number; incoming: boolean; node: boolean }[] = []
    incoming.forEach((id, i) => {
      if (!id) return
      if (id === c.id) lanes[i] = null
      lines.push({ a: i, b: id === c.id ? index : i, incoming: true, node: id === c.id })
    })
    c.parents.forEach((id, i) => {
      let slot = i === 0 ? index : lanes.indexOf(null)
      if (slot < 0) slot = lanes.length
      lanes[slot] = id
      lines.push({ a: index, b: slot, incoming: false, node: true })
    })
    return { c, index, lines }
  })
}
function CommitGraph({ row }: { row: ReturnType<typeof graph>[number] }) {
  const colors = ['#8ebaff', '#8ce1c8', '#d4a3ff', '#ffc58e']
  const x = (slot: number) => 8 + slot * 12
  const width = x(Math.max(row.index, ...row.lines.flatMap((l) => [l.a, l.b]))) + 8
  return (
    <span className="commitGraph" aria-hidden="true" style={{ width }}>
      <svg viewBox={'0 0 ' + width + ' 100'} preserveAspectRatio="none">
        {row.lines.map(({ a, b, incoming, node }, i) => {
          const y1 = incoming ? 0 : 50,
            y2 = incoming && node ? 50 : 100,
            mid = (y1 + y2) / 2
          return (
            <path
              key={i}
              d={`M${x(a)},${y1} C${x(a)},${mid} ${x(b)},${mid} ${x(b)},${y2}`}
              stroke={colors[Math.max(a, b) % 4]}
              vectorEffect="non-scaling-stroke"
              strokeWidth="2"
              fill="none"
            />
          )
        })}
      </svg>
      <i style={{ left: x(row.index), background: colors[row.index % 4] }} />
    </span>
  )
}
function Commits({ p, run }: { p: Project; run: Run }) {
  const [message, setMessage] = useState('')
  const [selected, select] = useState<Commit>()
  const [confirm, setConfirm] = useState(false)
  const [creating, setCreating] = useState(false)
  const rows = useMemo(() => graph(p.commits), [p.commits])
  const b = branch(p)
  const head = revision(p, b.head)
  const changes = useMemo(() => compare(head.board, b.world.board), [head.board, b.world.board])
  return (
    <>
      <Diff caption="Uncommitted changes" changes={changes} />
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault()
          run(() => commit(p, message))
        }}
      >
        <input
          aria-label="Commit message"
          placeholder="Commit message"
          maxLength={256}
          required
          value={message}
          onChange={(e) => setMessage(e.target.value)}
        />
        <button className="primary" disabled={!changes.length || !message.trim()}>
          Commit
        </button>
      </form>
      <h3>All commits</h3>
      {rows.map((row) => {
        const { c } = row
        const expanded = c.id === selected?.id
        const names = p.branches.filter((b) => b.head === c.id).map((b) => b.name)

        return (
          <div key={c.id}>
            <button
              className="entry"
              aria-expanded={expanded}
              onClick={() => {
                select(expanded ? undefined : c)
                setCreating(false)
                setConfirm(false)
              }}
            >
              <CommitGraph row={row} />
              <div>
                {c.message}
                <small>
                  {c.id.slice(0, 8)} · {new Date(c.time).toLocaleString()}
                </small>
                {!!names.length && <small>{names.join(' · ')}</small>}
              </div>
            </button>
            {expanded && (
              <div
                className="history-detail"
                style={{
                  position: 'relative',
                  paddingLeft: 37 + Math.min(5, Math.max(0, ...row.lines.map((l) => l.b))) * 12,
                }}
              >
                {row.lines
                  .filter((l) => !l.incoming || !l.node)
                  .map((l) => (
                    <i
                      key={l.b}
                      aria-hidden="true"
                      style={{
                        position: 'absolute',
                        left: 16 + 12 * l.b,
                        top: 0,
                        bottom: 0,
                        width: 2,
                        background: ['#8ebaff', '#8ce1c8', '#d4a3ff', '#ffc58e'][l.b % 4],
                      }}
                    />
                  ))}
                {!!c.parents.length && (
                  <small>From {c.parents.map((id) => id.slice(0, 8)).join(' + ')}</small>
                )}
                <Diff caption="Changes since this commit" changes={compare(c.board, b.world.board)} />
                <div className="row">
                  <button
                    onClick={() => {
                      setCreating(!creating)
                      setConfirm(false)
                    }}
                  >
                    Branch here
                  </button>
                  <button
                    onClick={() => {
                      setConfirm(!confirm)
                      setCreating(false)
                    }}
                    disabled={c.id === b.head && !changes.length}
                  >
                    Restore
                  </button>
                </div>
                {creating && (
                  <TextAction
                    action="Create"
                    prompt="Branch name"
                    run={(name) => run(() => createBranch(p, name, c.id))}
                  />
                )}
                {confirm && (
                  <>
                    <p>
                      Restore as a new commit and reset the simulation?
                      {!!changes.length && ' Your edits will be committed first.'}
                    </p>
                    <button className="primary" onClick={() => run(() => restore(p, c.id))}>
                      Restore as commit
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        )
      })}
    </>
  )
}

type Props = { project: Project; apply: (p: Project) => void; close: () => void }
export function History({ project: p, apply, close }: Props) {
  const [page, setPage] = useState('Commits')
  const [error, setError] = useState('')
  const [creating, setCreating] = useState(false)
  const [remove, setRemove] = useState('')
  const others = p.branches.filter((b) => b.name !== p.active)
  const [source, setSource] = useState('')
  const incoming = others.find((b) => b.name === source) ?? others[0]
  const current = working(p).board
  const differences = useMemo(
    () => (page === 'Merge' && incoming ? compare(current, incoming.world.board) : []),
    [page, current, incoming?.world.board],
  )
  function reset() {
    setCreating(false)
    setRemove('')
    setError('')
  }
  const run: Run = (fn) => {
    try {
      apply(fn())
      reset()
      setPage('Commits')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not update history.')
    }
  }
  return (
    <Panel title="History" close={close}>
      <div className="history">
        <div className="row history-switch">
          <GitBranch />
          <select
            aria-label="Current branch"
            value={p.active}
            onChange={(e) => run(() => switchBranch(p, e.target.value))}
          >
            {p.branches.map((b) => (
              <option key={b.name} value={b.name}>
                {b.name}
              </option>
            ))}
          </select>
          <Button label="New branch" aria-expanded={creating} onClick={() => setCreating(!creating)}>
            <Plus />
          </Button>
        </div>
        {creating && (
          <>
            <h3>Branch from current work</h3>
            <TextAction
              action="Create"
              prompt="Branch name"
              run={(name) => run(() => createBranch(p, name))}
            />
          </>
        )}
        <div className="row history-nav">
          {['Commits', 'Branches', 'Merge'].map((tab) => (
            <button
              key={tab}
              aria-pressed={page === tab}
              onClick={() => {
                reset()
                setPage(tab)
              }}
            >
              {tab}
            </button>
          ))}
        </div>
        {error && <p role="alert">{error}</p>}
        {page === 'Commits' && <Commits key={branch(p).head + p.active} p={p} run={run} />}
        {page === 'Branches' && (
          <>
            <h3>Rename current branch</h3>
            <TextAction
              prompt="New branch name"
              initial={p.active}
              action="Rename"
              run={(name) => run(() => renameBranch(p, p.active, name))}
            />
            {!others.length && <p>Use + for a new branch, or select any commit to start there.</p>}
            {!!others.length && <h3>Switch branch</h3>}
            {others.map((b) => (
              <div key={b.name} className="row">
                <button className="entry" onClick={() => run(() => switchBranch(p, b.name))}>
                  <GitBranch />
                  <div>
                    {b.name}
                    <small>{dirty(p, b) ? 'Uncommitted changes' : b.head.slice(0, 8)}</small>
                  </div>
                </button>
                <Button
                  label={'Delete branch ' + b.name}
                  onClick={() => (remove === b.name ? run(() => deleteBranch(p, b.name)) : setRemove(b.name))}
                >
                  {remove === b.name ? 'Delete?' : <Trash2 />}
                </Button>
              </div>
            ))}
          </>
        )}
        {page === 'Merge' &&
          (incoming ? (
            <>
              <label>
                Incoming branch
                <select
                  value={incoming.name}
                  onChange={(e) => {
                    setSource(e.target.value)
                    setError('')
                  }}
                >
                  {others.map((b) => (
                    <option key={b.name} value={b.name}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </label>
              <Diff caption="Branch differences" changes={differences} />
              <MergeBranch
                key={branch(p).head + incoming.head + incoming.name}
                p={p}
                name={incoming.name}
                run={run}
              />
            </>
          ) : (
            <p>Create a second branch to compare and merge circuits.</p>
          ))}
      </div>
    </Panel>
  )
}

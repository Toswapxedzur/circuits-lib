import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Files,
  GitFork,
  Globe,
  Link2,
  Plus,
  RefreshCw,
  Search,
  Send,
  Trash2,
  X,
} from 'lucide-react'
import { api } from './api'
import { catalog, released } from './board'
import { Button, label } from './ui'
import { Thumbnail } from './Thumbnail'
import { world, validate, exported } from './worlds'
import type { Session } from './sim/session'
import type { Board, Part } from './types'
import { kinds, checkGoal, stepsOf, encodeSteps, type Step, type Publication } from './activities'
import './community.css'

export type { Publication }
type Notice = (message: string) => void
type Account = { user: string | null; notice: Notice }
const permissions = { view: 'View only', interact: 'Interact', edit: 'Edit' }
const kindList = Object.keys(kinds) as Publication['kind'][]
const url = (token: string) => location.origin + '/#share=' + encodeURIComponent(token)
const message = (e: unknown) => (e instanceof Error ? e.message : 'Could not reach the server')

function Dialog({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      className="pub-dialog surface"
      onKeyDown={(e) => e.stopPropagation()}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
    >
      <header>
        <h2>{title}</h2>
        <Button label="Close" onClick={close}>
          <X />
        </Button>
      </header>
      {children}
    </dialog>
  )
}

function CopyLink({ token, expanded = false }: { token: string; expanded?: boolean }) {
  const [copied, setCopied] = useState(false)
  const [manual, setManual] = useState(false)
  useEffect(() => {
    if (!copied) return
    const timeout = window.setTimeout(() => setCopied(false), 2000)
    return () => clearTimeout(timeout)
  }, [copied])
  const link = url(token)
  const input = (
    <input
      readOnly
      autoFocus={manual}
      aria-label="Share link"
      value={link}
      onFocus={(e) => e.target.select()}
      onClick={(e) => e.currentTarget.select()}
    />
  )
  return (
    <>
      {expanded && input}
      <Button
        label={copied ? 'Link copied' : 'Copy link'}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(link)
            setCopied(true)
          } catch {
            setManual(true)
          }
        }}
      >
        {copied ? <Check /> : <Link2 />}
        {expanded && (copied ? 'Copied' : 'Copy link')}
      </Button>
      {manual &&
        (expanded ? (
          <small>Select the link and copy it manually.</small>
        ) : (
          <Dialog title="Copy link" close={() => setManual(false)}>
            {input}
          </Dialog>
        ))}
    </>
  )
}

function Preview({ board }: { board: Board }) {
  const [live, hover] = useState(false)
  const item = useMemo(() => {
    try {
      validate(board)
      return world(board)
    } catch {
      return null
    }
  }, [board])
  return (
    <span className="pub-preview" onPointerEnter={() => hover(true)} onPointerLeave={() => hover(false)}>
      {item ? <Thumbnail world={item} live={live} /> : 'Preview unavailable'}
    </span>
  )
}

function Source({ token }: { token?: string }) {
  return token ? (
    <a className="pub-source" target="_blank" rel="noopener noreferrer" href={url(token)}>
      <GitFork size={14} />
      Original design
    </a>
  ) : null
}

type CommunityProps = Account & { open: (p: Publication) => void; login: () => void }
export function Community(props: CommunityProps) {
  // Drop private results immediately when the account changes.
  return <Gallery key={props.user ?? ''} {...props} />
}
function Gallery({ user, open, login, notice }: CommunityProps) {
  const [mine, setMine] = useState(false)
  const [author, setAuthor] = useState('')
  const [query, search] = useState('')
  const [kind, filter] = useState('')
  const [refresh, reload] = useState(0)
  const [items, setItems] = useState<Publication[]>()
  const [error, fail] = useState('')
  const [remove, confirmRemove] = useState<Publication>()
  const [review, reviewWork] = useState<Publication>()
  const [busy, pending] = useState(false)
  const [limit, show] = useState(24)
  useEffect(() => {
    let active = true
    fail('')
    setItems(undefined)
    api<{ items: Publication[] }>(mine ? 'mine' : 'gallery', mine ? { user } : author ? { author } : {})
      .then((r) => {
        if (active) setItems(r.items)
      })
      .catch((e) => {
        if (active) fail(message(e))
      })
    return () => {
      active = false
    }
  }, [mine, author, refresh, user])
  const needle = query.trim().toLowerCase()
  const matches = items?.filter(
    (p) =>
      (!kind || p.kind === kind) &&
      (!needle ||
        [p.board.title, '@' + p.author, ...stepsOf(p).map((s) => s.text)].some((value) =>
          value.toLowerCase().includes(needle),
        )),
  )
  function go(own: boolean, name = '') {
    setMine(own)
    setAuthor(name)
    search('')
    filter('')
    show(24)
  }
  function openItem(item: Publication) {
    try {
      open(item)
    } catch (e) {
      notice(message(e))
    }
  }
  async function unpublish(item: Publication) {
    pending(true)
    try {
      await api('unpublish', { user, token: item.token })
      setItems((previous) => previous?.filter((p) => p.token !== item.token))
      notice('Unpublished')
    } catch (e) {
      notice(message(e))
    } finally {
      pending(false)
      confirmRemove(undefined)
    }
  }
  return (
    <section className="community" aria-label="Community">
      <div className="pub-tools">
        {author ? (
          <>
            <Button label="Back to gallery" onClick={() => go(false)}>
              <ArrowLeft />
            </Button>
            <h2>@{author}</h2>
            <small>
              {items && items.length + ' public ' + (items.length === 1 ? 'project' : 'projects')}
            </small>
          </>
        ) : (
          <>
            <button aria-pressed={!mine} onClick={() => go(false)}>
              <Globe />
              Gallery
            </button>
            <button aria-pressed={mine} onClick={() => (user ? go(true) : login())}>
              My publications
            </button>
          </>
        )}
        <Button label="Refresh publications" onClick={() => reload((n) => n + 1)}>
          <RefreshCw />
        </Button>
        <label className="search">
          <Search />
          <input
            aria-label="Search publications"
            type="search"
            placeholder="Search designs or people"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <select aria-label="Filter publications" value={kind} onChange={(e) => filter(e.target.value)}>
          <option value="">All types</option>
          {kindList.map((k) => (
            <option value={k} key={k}>
              {kinds[k]}s
            </option>
          ))}
        </select>
      </div>
      {error ? (
        <p role="alert">
          {error} <button onClick={() => reload((n) => n + 1)}>Retry</button>
        </p>
      ) : !matches ? (
        <p role="status">Loading publications…</p>
      ) : !matches.length ? (
        <p role="status">
          {needle || kind
            ? 'No matching publications.'
            : mine
              ? 'Publish a cloud project to share it here.'
              : 'No public projects yet.'}
        </p>
      ) : (
        <div className="pub-gallery">
          {matches.slice(0, limit).map((item) => (
            <article key={item.token}>
              <button className="pub-open" onClick={() => openItem(item)}>
                <Preview board={item.board} />
                <strong>{item.board.title}</strong>
                <small>
                  {kinds[item.kind]} · {permissions[item.permission]}
                  {mine && (item.visibility === 'public' ? ' · Public' : ' · Unlisted')}
                </small>
              </button>
              <div className="pub-actions">
                {!author && (
                  <button className="pub-author" onClick={() => go(false, item.author)}>
                    @{item.author}
                  </button>
                )}
                <Source token={item.source} />
                <CopyLink token={item.token} />
                {item.author === user && (
                  <>
                    {item.kind === 'assignment' && (
                      <Button label="Review submissions" onClick={() => reviewWork(item)}>
                        <Files />
                      </Button>
                    )}
                    <Button label="Unpublish" onClick={() => confirmRemove(item)}>
                      <Trash2 />
                    </Button>
                  </>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
      {matches && matches.length > limit && <button onClick={() => show((n) => n + 24)}>Load more</button>}
      {remove && (
        <Dialog title="Unpublish?" close={() => !busy && confirmRemove(undefined)}>
          <p>
            Links to “{remove.board.title}” will stop working.
            {remove.kind === 'assignment' &&
              ' Unpublishing also deletes all submissions. Download any you want to keep first.'}
          </p>
          <div className="pub-actions">
            <button disabled={busy} onClick={() => confirmRemove(undefined)}>
              Cancel
            </button>
            <button className="danger" disabled={busy} onClick={() => unpublish(remove)}>
              Unpublish
            </button>
          </div>
        </Dialog>
      )}
      {review && user && (
        <Submissions item={review} user={user} close={() => reviewWork(undefined)} notice={notice} />
      )}
    </section>
  )
}

function partName(p: Part) {
  return (
    label(p.model) +
    ' · ' +
    [p.x, p.z].map((n) => Number(n.toFixed(2))).join(', ') +
    (p.y ? ' · y ' + p.y : '')
  )
}

function StepFields({
  steps,
  setSteps,
  board,
}: {
  steps: Step[]
  setSteps: (s: Step[]) => void
  board: Board
}) {
  const parts = useMemo(() => {
    const measurable = new Set(
      catalog.filter((c) => c.kind !== 'NONE' && c.kind !== 'CONDUCTOR').map((c) => c.model),
    )
    return board.parts.filter((p) => measurable.has(p.model))
  }, [board])
  return (
    <>
      {steps.map(({ text, goal }, i) => {
        const change = (patch: Partial<Step>) =>
          setSteps(steps.map((s, n) => (i === n ? { ...s, ...patch } : s)))
        return (
          <div key={i} className="pub-step">
            <div className="pub-actions">
              <label htmlFor={'pub-step-' + i}>Step {i + 1}</label>
              {steps.length > 1 && (
                <Button
                  label={'Remove step ' + (i + 1)}
                  onClick={() => setSteps(steps.filter((_, n) => i !== n))}
                >
                  <Trash2 />
                </Button>
              )}
            </div>
            <textarea
              id={'pub-step-' + i}
              required
              maxLength={2000}
              value={text}
              rows={2}
              placeholder="What should the learner do?"
              onChange={(e) => change({ text: e.target.value })}
            />
            {parts.length > 0 && (
              <select
                aria-label={'Check step ' + (i + 1)}
                value={goal?.id ?? ''}
                onChange={(e) =>
                  change({
                    goal: e.target.value
                      ? { unit: 'mA', test: '≥', value: 1, ...goal, id: e.target.value }
                      : undefined,
                  })
                }
              >
                <option value="">Self-check</option>
                {parts.map((p) => (
                  <option key={p.id} value={p.id}>
                    Measure {partName(p)}
                  </option>
                ))}
              </select>
            )}
            {goal && (
              <div className="pub-goal">
                <select
                  aria-label="Magnitude comparison"
                  value={goal.test}
                  onChange={(e) => change({ goal: { ...goal, test: e.target.value === '≥' ? '≥' : '≤' } })}
                >
                  <option value="≥">At least</option>
                  <option value="≤">At most</option>
                </select>
                <input
                  aria-label="Target magnitude"
                  type="number"
                  required
                  min="0"
                  step="any"
                  value={Number.isFinite(goal.value) ? goal.value : ''}
                  onChange={(e) => change({ goal: { ...goal, value: e.target.valueAsNumber } })}
                />
                <select
                  aria-label="Measurement unit"
                  value={goal.unit}
                  onChange={(e) => change({ goal: { ...goal, unit: e.target.value === 'V' ? 'V' : 'mA' } })}
                >
                  <option>mA</option>
                  <option>V</option>
                </select>
              </div>
            )}
          </div>
        )
      })}
      <button type="button" onClick={() => setSteps([...steps, { text: '' }])}>
        <Plus />
        Add step
      </button>
    </>
  )
}

export function Publish({
  user,
  id,
  board,
  source,
  close,
}: {
  user: string
  id: string
  board: Board
  source?: string
  close: () => void
  notice: Notice
}) {
  const [kind, setKind] = useState<Publication['kind']>('design')
  const [visibility, setVisibility] = useState<Publication['visibility']>('unlisted')
  const [permission, setPermission] = useState<Publication['permission']>('view')
  const [text, describe] = useState('')
  const [steps, setSteps] = useState<Step[]>([{ text: '' }])
  const [token, published] = useState('')
  const [error, fail] = useState('')
  const [busy, pending] = useState(false)
  const design = kind === 'design'
  const description = design ? text : encodeSteps(steps)
  const incomplete =
    !design && steps.some((s) => !s.text.trim() || (s.goal && !board.parts.some((p) => p.id === s.goal?.id)))
  async function publish() {
    pending(true)
    fail('')
    try {
      const result = await api<{ token: string }>('publish', {
        user,
        id,
        board: released(board),
        source,
        description,
        visibility,
        permission: design ? permission : 'interact',
        kind,
      })
      published(result.token)
    } catch (e) {
      fail(message(e))
    } finally {
      pending(false)
    }
  }
  return (
    <Dialog title={token ? 'Published' : 'Publish project'} close={() => !busy && close()}>
      <strong>{board.title}</strong>
      {token ? (
        <>
          <p>
            {visibility === 'public'
              ? 'Visible in the public gallery.'
              : 'Anyone with this link can open the project.'}
          </p>
          <div className="pub-actions">
            <CopyLink token={token} expanded />
          </div>
          <button className="primary" onClick={close}>
            Done
          </button>
        </>
      ) : (
        <form
          inert={busy}
          onSubmit={(e) => {
            e.preventDefault()
            if (!busy && !incomplete && description.length <= 2000) void publish()
          }}
        >
          <div className="pub-fields">
            <label>
              Publish as
              <select value={kind} onChange={(e) => setKind(e.target.value as Publication['kind'])}>
                {kindList.map((k) => (
                  <option value={k} key={k}>
                    {kinds[k]}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Visibility
              <select
                value={visibility}
                onChange={(e) => setVisibility(e.target.value as Publication['visibility'])}
              >
                <option value="unlisted">Anyone with link</option>
                <option value="public">Public gallery</option>
              </select>
            </label>
          </div>
          {design ? (
            <>
              <label>
                Access
                <select
                  value={permission}
                  onChange={(e) => setPermission(e.target.value as Publication['permission'])}
                >
                  <option value="view">View only</option>
                  <option value="interact">Interact with controls</option>
                  <option value="edit">Signed-in viewers can update this copy</option>
                </select>
              </label>
              <label>
                Description
                <textarea value={text} rows={3} maxLength={2000} onChange={(e) => describe(e.target.value)} />
              </label>
            </>
          ) : (
            <>
              <small>
                {kind === 'lesson'
                  ? 'Guide learners through the circuit controls.'
                  : kind === 'assignment'
                    ? 'Students edit a private copy and submit it to you.'
                    : 'Each learner can build and test a private solution.'}
              </small>
              <StepFields board={board} steps={steps} setSteps={setSteps} />
            </>
          )}
          <small>
            {visibility === 'public' ? 'Everyone' : 'Anyone with the link'} can open and remix this snapshot.
            Your cloud project stays separate.
          </small>
          <Source token={source} />
          {description.length > 1800 && (
            <small role="status">{description.length} / 2000 characters including checks</small>
          )}
          {error && <p role="alert">{error}</p>}
          <button className="primary" disabled={busy || incomplete || description.length > 2000}>
            {busy ? 'Publishing…' : visibility === 'public' ? 'Publish to gallery' : 'Create link'}
          </button>
        </form>
      )}
    </Dialog>
  )
}

type Submission = { author: string; board: Board }
function download(work: Submission) {
  const link = document.createElement('a')
  link.download = work.author.replace(/[^\w-]/g, '_') + '-submission.json'
  link.href = URL.createObjectURL(new Blob([exported(world(work.board))], { type: 'application/json' }))
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(link.href), 10000)
}

function Submissions({
  user,
  item,
  session,
  close,
  notice,
}: {
  user: string
  item: Publication
  session?: Session
  close: () => void
  notice: Notice
}) {
  const [items, setItems] = useState<Submission[]>()
  const [error, fail] = useState('')
  const [busy, pending] = useState(false)
  const [refresh, reload] = useState(0)
  const token = item.token
  const teacher = item.author === user
  useEffect(() => {
    let active = true
    fail('')
    api<{ items: Submission[] }>('submissions', { user, token })
      .then((r) => {
        if (active) setItems(r.items)
      })
      .catch((e) => {
        if (active) fail(message(e))
      })
    return () => {
      active = false
    }
  }, [user, token, refresh])
  async function submit(board: Board) {
    pending(true)
    try {
      await api('submit', { user, token, board: released(board) })
      close()
      notice('Submitted to @' + item.author)
    } catch (e) {
      fail(message(e))
    } finally {
      pending(false)
    }
  }
  return (
    <Dialog title={teacher ? 'Submissions' : 'Submit assignment'} close={() => !busy && close()}>
      <strong>{item.board.title}</strong>
      {items?.map((work) => (
        <div key={work.author} className="pub-work">
          <Preview board={work.board} />
          <span>{teacher ? '@' + work.author : 'Previous submission'}</span>
          <Button label={'Download submission by ' + work.author} onClick={() => download(work)}>
            <Download />
          </Button>
        </div>
      ))}
      {error ? (
        <p role="alert">
          {error} <button onClick={() => reload((n) => n + 1)}>Retry</button>
        </p>
      ) : !items ? (
        <p>Loading submissions…</p>
      ) : (
        teacher && !items.length && <p>No submissions yet.</p>
      )}
      {!teacher && session && items && (
        <>
          <p>
            Send your current circuit to @{item.author} as @{user}.
            {items.length > 0 && ' This replaces your previous submission.'}
          </p>
          <button className="primary" disabled={busy} onClick={() => submit(session.get().board)}>
            <Send />
            {items.length ? 'Replace submission' : 'Submit'}
          </button>
        </>
      )}
    </Dialog>
  )
}

type BarProps = Account & {
  item: Publication
  session: Session
  remix: () => void
  home: () => void
  login?: () => void
}
export function PublicationBar(props: BarProps) {
  return <PublicationControls key={props.item.token} {...props} />
}

function PublicationControls({ item, user, session, remix, login, notice }: BarProps) {
  const { board, frame } = useSyncExternalStore(session.subscribe, session.get, session.get)
  const { token, kind, permission, author } = item
  const [details, expand] = useState(kind !== 'design' || (permission === 'edit' && !user))
  const [work, review] = useState(false)
  const [version, acknowledge] = useState(item.version)
  const [busy, pending] = useState(false)
  const [index, setIndex] = useState(0)
  const [reached, mark] = useState(false)
  function move(next: number) {
    setIndex(next)
    mark(false)
  }
  function submissions() {
    if (user) review(true)
    else if (login) login()
    else notice('Sign in from Home, then reopen the assignment to submit.')
  }
  const [original, credit] = useState<Publication>()
  const steps = useMemo(() => stepsOf(item), [item])
  const step = steps[index]
  const goal = step?.goal
  const target = goal && board.parts.find((p) => p.id === goal.id)
  const reading = goal && target && checkGoal(goal, frame.readings)
  // A push-button or transient can satisfy a target too briefly to click Next.
  useEffect(() => {
    if (reading?.met) mark(true)
  }, [reading?.met, index])
  const access = kind === 'assignment' || kind === 'challenge' ? 'Private attempt' : permissions[permission]
  useEffect(() => {
    if (!item.source) return
    let active = true
    api<Publication>('get', { token: item.source })
      .then((p) => {
        if (active) credit(p)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [item.source])
  async function update() {
    pending(true)
    try {
      const result = await api<{ version: number }>('update', {
        user,
        token,
        version,
        board: released(board),
      })
      acknowledge(result.version)
      notice('Updated the shared design')
    } catch (e) {
      notice(message(e))
    } finally {
      pending(false)
    }
  }
  return (
    <>
      <div className="float top middle bar surface pub-bar">
        <button aria-expanded={details} onClick={() => expand(!details)}>
          {kind === 'design' ? permissions[permission] : kinds[kind]}
          <ChevronDown />
        </button>
        <button onClick={remix}>
          <GitFork />
          Remix
        </button>
        {kind === 'design' &&
          permission === 'edit' &&
          (user ? (
            <button className="primary" disabled={busy} onClick={update}>
              Update
            </button>
          ) : (
            login && <button onClick={login}>Sign in</button>
          ))}
        {kind === 'assignment' && (
          <Button
            label={user === author ? 'Submissions' : 'Submit assignment'}
            className="primary"
            onClick={submissions}
          >
            {user === author ? <Files /> : <Send />}
          </Button>
        )}
        <CopyLink token={token} />
      </div>
      {details && (
        <section aria-label={kinds[kind] + ' details'} className="pub-details surface">
          <header>
            <strong>{item.board.title}</strong>
            <Button label="Hide details" onClick={() => expand(false)}>
              <X />
            </Button>
          </header>
          <small>
            @{author} · {access}
          </small>
          {original ? (
            <a className="pub-source" href={url(original.token)} target="_blank" rel="noopener noreferrer">
              <GitFork size={14} />
              Remixed from {original.board.title} by @{original.author}
            </a>
          ) : (
            <Source token={item.source} />
          )}
          {permission === 'edit' && !user && !login && (
            <p>Sign in from Home and reopen this link to update the shared design.</p>
          )}
          {kind === 'assignment' && !user && !login && (
            <p>Copy the link, sign in from Home, then reopen it before you start. Guest work is temporary.</p>
          )}
          {step && (
            <>
              {step.text && <p>{step.text}</p>}
              {goal && (
                <div className="pub-readout">
                  <span>{target ? partName(target) : 'Restore the measured part'}</span>
                  <strong>
                    Target {goal.test} {goal.value} {goal.unit}
                  </strong>
                  <small>
                    {reading ? Number(reading.value.toPrecision(4)) + ' ' + goal.unit : 'No reading'}
                  </small>
                  {reached && <Check size={18} aria-label="Target reached" />}
                </div>
              )}
            </>
          )}
          {kind !== 'design' && (
            <div className="pub-actions">
              {step ? (
                <>
                  <Button label="Previous step" disabled={index === 0} onClick={() => move(index - 1)}>
                    <ChevronLeft />
                  </Button>
                  <small>
                    Step {index + 1} of {steps.length}
                  </small>
                  <button className="primary" disabled={!!goal && !reached} onClick={() => move(index + 1)}>
                    {index + 1 === steps.length ? 'Finish' : 'Next'}
                    <ChevronRight />
                  </button>
                </>
              ) : (
                <>
                  <Check size={18} />
                  Steps complete
                  <button onClick={() => move(0)}>Review</button>
                </>
              )}
            </div>
          )}
          {kind === 'assignment' && (
            <button onClick={submissions}>
              {user === author ? 'Review submissions' : user ? 'Submit assignment' : 'Sign in to submit'}
            </button>
          )}
        </section>
      )}
      {user && work && kind === 'assignment' && (
        <Submissions
          key={user}
          user={user}
          item={item}
          session={session}
          notice={notice}
          close={() => review(false)}
        />
      )}
    </>
  )
}

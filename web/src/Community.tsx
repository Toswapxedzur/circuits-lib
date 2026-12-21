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
import { t } from './i18n'
import { message } from './messages'
import { api } from './api'
import { measurable, released } from './board'
import { Button, label } from './ui'
import { Thumbnail } from './Thumbnail'
import { world, validate, exported } from './worlds'
import type { Session } from './sim/session'
import type { Board, Part } from './types'
import { kinds, kindLabel, checkGoal, stepsOf, encodeSteps, type Step, type Publication } from './activities'
import './community.css'

export type { Publication }
type Notice = (message: string) => void
type Account = { user: string | null; notice: Notice }
function permissionLabel(permission: Publication['permission']) {
  switch (permission) {
    case 'view':
      return t('View only', '仅查看')
    case 'interact':
      return t('Interact', '可交互')
    case 'edit':
      return t('Edit', '可编辑')
  }
}
const kindList = Object.keys(kinds) as Publication['kind'][]
const url = (token: string) => location.origin + '/#share=' + encodeURIComponent(token)
// Keep errors in their original form so a language change also updates open dialogs.
const failure = (e: unknown) => (e instanceof Error ? e.message : 'Could not reach the server')
const errorText = (text: string) =>
  text === 'Could not reach the server' ? t(text, '无法连接服务器') : message(text)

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
        <Button label={t('Close', '关闭')} onClick={close}>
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
      aria-label={t('Share link', '分享链接')}
      value={link}
      onFocus={(e) => e.target.select()}
      onClick={(e) => e.currentTarget.select()}
    />
  )
  return (
    <>
      {expanded && input}
      <Button
        label={copied ? t('Link copied', '链接已复制') : t('Copy link', '复制链接')}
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
        {expanded && (copied ? t('Copied', '已复制') : t('Copy link', '复制链接'))}
      </Button>
      {manual &&
        (expanded ? (
          <small>{t('Select the link and copy it manually.', '请选中链接并手动复制。')}</small>
        ) : (
          <Dialog title={t('Copy link', '复制链接')} close={() => setManual(false)}>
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
      {item ? <Thumbnail world={item} live={live} /> : t('Preview unavailable', '无法预览')}
    </span>
  )
}

function Source({ token }: { token?: string }) {
  return token ? (
    <a className="pub-source" target="_blank" rel="noopener noreferrer" href={url(token)}>
      <GitFork size={14} />
      {t('Original design', '原始设计')}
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
        if (active) fail(failure(e))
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
      notice(errorText(failure(e)))
    }
  }
  async function unpublish(item: Publication) {
    pending(true)
    try {
      await api('unpublish', { user, token: item.token })
      setItems((previous) => previous?.filter((p) => p.token !== item.token))
      notice(t('Unpublished', '已取消发布'))
    } catch (e) {
      notice(errorText(failure(e)))
    } finally {
      pending(false)
      confirmRemove(undefined)
    }
  }
  return (
    <section className="community" aria-label={t('Community', '社区')}>
      <div className="pub-tools">
        {author ? (
          <>
            <Button label={t('Back to gallery', '返回作品广场')} onClick={() => go(false)}>
              <ArrowLeft />
            </Button>
            <h2>@{author}</h2>
            <small>
              {items &&
                t(
                  items.length + ' public ' + (items.length === 1 ? 'project' : 'projects'),
                  items.length + ' 个公开项目',
                )}
            </small>
          </>
        ) : (
          <>
            <button aria-pressed={!mine} onClick={() => go(false)}>
              <Globe />
              {t('Gallery', '作品广场')}
            </button>
            <button aria-pressed={mine} onClick={() => (user ? go(true) : login())}>
              {t('My publications', '我的发布')}
            </button>
          </>
        )}
        <Button label={t('Refresh publications', '刷新作品')} onClick={() => reload((n) => n + 1)}>
          <RefreshCw />
        </Button>
        <label className="search">
          <Search />
          <input
            aria-label={t('Search publications', '搜索作品')}
            type="search"
            placeholder={t('Search designs or people', '搜索设计或用户')}
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <select
          aria-label={t('Filter publications', '筛选作品')}
          value={kind}
          onChange={(e) => filter(e.target.value)}
        >
          <option value="">{t('All types', '全部类型')}</option>
          {kindList.map((k) => (
            <option value={k} key={k}>
              {kindLabel(k, true)}
            </option>
          ))}
        </select>
      </div>
      {error ? (
        <p role="alert">
          {errorText(error)} <button onClick={() => reload((n) => n + 1)}>{t('Retry', '重试')}</button>
        </p>
      ) : !matches ? (
        <p role="status">{t('Loading publications…', '正在加载作品…')}</p>
      ) : !matches.length ? (
        <p role="status">
          {needle || kind
            ? t('No matching publications.', '没有匹配的作品。')
            : mine
              ? t('Publish a cloud project to share it here.', '发布云端项目，即可在这里分享。')
              : t('No public projects yet.', '暂无公开项目。')}
        </p>
      ) : (
        <div className="pub-gallery">
          {matches.slice(0, limit).map((item) => (
            <article key={item.token}>
              <button className="pub-open" onClick={() => openItem(item)}>
                <Preview board={item.board} />
                <strong>{item.board.title}</strong>
                <small>
                  {kindLabel(item.kind)} · {permissionLabel(item.permission)}
                  {mine &&
                    (item.visibility === 'public'
                      ? t(' · Public', ' · 公开')
                      : t(' · Unlisted', ' · 仅限链接'))}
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
                      <Button
                        label={t('Review submissions', '查看已交作业')}
                        onClick={() => reviewWork(item)}
                      >
                        <Files />
                      </Button>
                    )}
                    <Button label={t('Unpublish', '取消发布')} onClick={() => confirmRemove(item)}>
                      <Trash2 />
                    </Button>
                  </>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
      {matches && matches.length > limit && (
        <button onClick={() => show((n) => n + 24)}>{t('Load more', '加载更多')}</button>
      )}
      {remove && (
        <Dialog title={t('Unpublish?', '要取消发布吗？')} close={() => !busy && confirmRemove(undefined)}>
          <p>
            {t(
              'Links to “' + remove.board.title + '” will stop working.',
              '“' + remove.board.title + '”的分享链接将失效。',
            )}
            {remove.kind === 'assignment' &&
              t(
                ' Unpublishing also deletes all submissions. Download any you want to keep first.',
                '取消发布也会删除所有已提交的作业。请先下载需要保留的作业。',
              )}
          </p>
          <div className="pub-actions">
            <button disabled={busy} onClick={() => confirmRemove(undefined)}>
              {t('Cancel', '取消')}
            </button>
            <button className="danger" disabled={busy} onClick={() => unpublish(remove)}>
              {t('Unpublish', '取消发布')}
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
              <label htmlFor={'pub-step-' + i}>{t('Step ' + (i + 1), '第 ' + (i + 1) + ' 步')}</label>
              {steps.length > 1 && (
                <Button
                  label={t('Remove step ' + (i + 1), '删除第 ' + (i + 1) + ' 步')}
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
              placeholder={t('What should the learner do?', '请写下这一步的操作要求')}
              onChange={(e) => change({ text: e.target.value })}
            />
            {parts.length > 0 && (
              <select
                aria-label={t('Check step ' + (i + 1), '检查第 ' + (i + 1) + ' 步')}
                value={goal?.id ?? ''}
                onChange={(e) =>
                  change({
                    goal: e.target.value
                      ? { unit: 'mA', test: '≥', value: 1, ...goal, id: e.target.value }
                      : undefined,
                  })
                }
              >
                <option value="">{t('Self-check', '自行检查')}</option>
                {parts.map((p) => (
                  <option key={p.id} value={p.id}>
                    {t('Measure', '测量')} {partName(p)}
                  </option>
                ))}
              </select>
            )}
            {goal && (
              <div className="pub-goal">
                <select
                  aria-label={t('Magnitude comparison', '绝对值比较')}
                  value={goal.test}
                  onChange={(e) => change({ goal: { ...goal, test: e.target.value === '≥' ? '≥' : '≤' } })}
                >
                  <option value="≥">{t('At least', '不小于')}</option>
                  <option value="≤">{t('At most', '不大于')}</option>
                </select>
                <input
                  aria-label={t('Target magnitude', '目标绝对值')}
                  type="number"
                  required
                  min="0"
                  step="any"
                  value={Number.isFinite(goal.value) ? goal.value : ''}
                  onChange={(e) => change({ goal: { ...goal, value: e.target.valueAsNumber } })}
                />
                <select
                  aria-label={t('Measurement unit', '测量单位')}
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
        {t('Add step', '添加步骤')}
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
      fail(failure(e))
    } finally {
      pending(false)
    }
  }
  return (
    <Dialog
      title={token ? t('Published', '已发布') : t('Publish project', '发布项目')}
      close={() => !busy && close()}
    >
      <strong>{board.title}</strong>
      {token ? (
        <>
          <p>
            {visibility === 'public'
              ? t('Visible in the public gallery.', '已在作品广场公开展示。')
              : t('Anyone with this link can open the project.', '持有链接的人都可以打开此项目。')}
          </p>
          <div className="pub-actions">
            <CopyLink token={token} expanded />
          </div>
          <button className="primary" onClick={close}>
            {t('Done', '完成')}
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
              {t('Publish as', '作品类型')}
              <select value={kind} onChange={(e) => setKind(e.target.value as Publication['kind'])}>
                {kindList.map((k) => (
                  <option value={k} key={k}>
                    {kindLabel(k)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {t('Visibility', '可见范围')}
              <select
                value={visibility}
                onChange={(e) => setVisibility(e.target.value as Publication['visibility'])}
              >
                <option value="unlisted">{t('Anyone with link', '持有链接的人')}</option>
                <option value="public">{t('Public gallery', '作品广场')}</option>
              </select>
            </label>
          </div>
          {design ? (
            <>
              <label>
                {t('Access', '访问权限')}
                <select
                  value={permission}
                  onChange={(e) => setPermission(e.target.value as Publication['permission'])}
                >
                  <option value="view">{t('View only', '仅查看')}</option>
                  <option value="interact">{t('Interact with controls', '可操作控件')}</option>
                  <option value="edit">
                    {t('Signed-in viewers can update this copy', '登录用户可更新此副本')}
                  </option>
                </select>
              </label>
              <label>
                {t('Description', '说明')}
                <textarea value={text} rows={3} maxLength={2000} onChange={(e) => describe(e.target.value)} />
              </label>
            </>
          ) : (
            <>
              <small>
                {kind === 'lesson'
                  ? t('Guide learners through the circuit controls.', '逐步引导学习者操作电路。')
                  : kind === 'assignment'
                    ? t(
                        'Students edit a private copy and submit it to you.',
                        '学生可以编辑自己的私有副本并提交给你。',
                      )
                    : t(
                        'Each learner can build and test a private solution.',
                        '每位学习者都可以独立搭建并测试自己的方案，其他人无法查看。',
                      )}
              </small>
              <StepFields board={board} steps={steps} setSteps={setSteps} />
            </>
          )}
          <small>
            {visibility === 'public' ? t('Everyone', '所有人') : t('Anyone with the link', '持有链接的人')}
            {t(
              ' can open and remix this snapshot. Your cloud project stays separate.',
              '都可以打开这份快照并在副本上改编。你的云端项目不受影响。',
            )}
          </small>
          <Source token={source} />
          {description.length > 1800 && (
            <small role="status">
              {description.length} / 2000 {t('characters including checks', '字符，含检查条件')}
            </small>
          )}
          {error && <p role="alert">{errorText(error)}</p>}
          <button className="primary" disabled={busy || incomplete || description.length > 2000}>
            {busy
              ? t('Publishing…', '正在发布…')
              : visibility === 'public'
                ? t('Publish to gallery', '发布到作品广场')
                : t('Create link', '创建链接')}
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
        if (active) fail(failure(e))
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
      notice(t('Submitted to @', '已提交给 @') + item.author)
    } catch (e) {
      fail(failure(e))
    } finally {
      pending(false)
    }
  }
  return (
    <Dialog
      title={teacher ? t('Submissions', '已交作业') : t('Submit assignment', '提交作业')}
      close={() => !busy && close()}
    >
      <strong>{item.board.title}</strong>
      {items?.map((work) => (
        <div key={work.author} className="pub-work">
          <Preview board={work.board} />
          <span>{teacher ? '@' + work.author : t('Previous submission', '上次提交的作业')}</span>
          <Button
            label={t('Download submission by ' + work.author, '下载 ' + work.author + ' 提交的作业')}
            onClick={() => download(work)}
          >
            <Download />
          </Button>
        </div>
      ))}
      {error ? (
        <p role="alert">
          {errorText(error)} <button onClick={() => reload((n) => n + 1)}>{t('Retry', '重试')}</button>
        </p>
      ) : !items ? (
        <p>{t('Loading submissions…', '正在加载已交作业…')}</p>
      ) : (
        teacher && !items.length && <p>{t('No submissions yet.', '还没有人提交作业。')}</p>
      )}
      {!teacher && session && items && (
        <>
          <p>
            {t(
              'Send your current circuit to @' + item.author + ' as @' + user + '.',
              '以 @' + user + ' 的身份将当前电路提交给 @' + item.author + '。',
            )}
            {items.length > 0 &&
              t(' This replaces your previous submission.', '本次提交将覆盖上次提交的作业。')}
          </p>
          <button className="primary" disabled={busy} onClick={() => submit(session.get().board)}>
            <Send />
            {items.length ? t('Replace submission', '覆盖上次提交') : t('Submit', '提交')}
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
    else
      notice(
        t(
          'Sign in from Home, then reopen the assignment to submit.',
          '请先在首页登录，再重新打开作业并提交。',
        ),
      )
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
  const access =
    kind === 'assignment' || kind === 'challenge'
      ? t('Private attempt', '个人作答')
      : permissionLabel(permission)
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
      notice(t('Updated the shared design', '已更新共享设计'))
    } catch (e) {
      notice(errorText(failure(e)))
    } finally {
      pending(false)
    }
  }
  return (
    <>
      <div className="float top middle bar surface pub-bar">
        <button aria-expanded={details} onClick={() => expand(!details)}>
          {kind === 'design' ? permissionLabel(permission) : kindLabel(kind)}
          <ChevronDown />
        </button>
        <button onClick={remix}>
          <GitFork />
          {t('Remix', '改编')}
        </button>
        {kind === 'design' &&
          permission === 'edit' &&
          (user ? (
            <button className="primary" disabled={busy} onClick={update}>
              {t('Update', '更新')}
            </button>
          ) : (
            login && <button onClick={login}>{t('Sign in', '登录')}</button>
          ))}
        {kind === 'assignment' && (
          <Button
            label={user === author ? t('Submissions', '已交作业') : t('Submit assignment', '提交作业')}
            className="primary"
            onClick={submissions}
          >
            {user === author ? <Files /> : <Send />}
          </Button>
        )}
        <CopyLink token={token} />
      </div>
      {details && (
        <section aria-label={kindLabel(kind) + t(' details', '详情')} className="pub-details surface">
          <header>
            <strong>{item.board.title}</strong>
            <Button label={t('Hide details', '收起详情')} onClick={() => expand(false)}>
              <X />
            </Button>
          </header>
          <small>
            @{author} · {access}
          </small>
          {original ? (
            <a className="pub-source" href={url(original.token)} target="_blank" rel="noopener noreferrer">
              <GitFork size={14} />
              {t(
                'Remixed from ' + original.board.title + ' by @' + original.author,
                '改编自 @' + original.author + ' 的“' + original.board.title + '”',
              )}
            </a>
          ) : (
            <Source token={item.source} />
          )}
          {permission === 'edit' && !user && !login && (
            <p>
              {t(
                'Sign in from Home and reopen this link to update the shared design.',
                '请在首页登录后重新打开此链接，即可更新共享设计。',
              )}
            </p>
          )}
          {kind === 'assignment' && !user && !login && (
            <p>
              {t(
                'Copy the link, sign in from Home, then reopen it before you start. Guest work is temporary.',
                '请复制链接，在首页登录后重新打开链接并开始作答。访客的作答仅临时保留。',
              )}
            </p>
          )}
          {step && (
            <>
              {step.text && <p>{step.text}</p>}
              {goal && (
                <div className="pub-readout">
                  <span>{target ? partName(target) : t('Restore the measured part', '请恢复被测元件')}</span>
                  <strong>
                    {t('Target', '目标')} {goal.test} {goal.value} {goal.unit}
                  </strong>
                  <small>
                    {reading
                      ? Number(reading.value.toPrecision(4)) + ' ' + goal.unit
                      : t('No reading', '暂无读数')}
                  </small>
                  {reached && <Check size={18} aria-label={t('Target reached', '已达标')} />}
                </div>
              )}
            </>
          )}
          {kind !== 'design' && (
            <div className="pub-actions">
              {step ? (
                <>
                  <Button
                    label={t('Previous step', '上一步')}
                    disabled={index === 0}
                    onClick={() => move(index - 1)}
                  >
                    <ChevronLeft />
                  </Button>
                  <small>
                    {t(
                      'Step ' + (index + 1) + ' of ' + steps.length,
                      '第 ' + (index + 1) + ' 步，共 ' + steps.length + ' 步',
                    )}
                  </small>
                  <button className="primary" disabled={!!goal && !reached} onClick={() => move(index + 1)}>
                    {index + 1 === steps.length ? t('Finish', '完成') : t('Next', '下一步')}
                    <ChevronRight />
                  </button>
                </>
              ) : (
                <>
                  <Check size={18} />
                  {t('Steps complete', '全部步骤已完成')}
                  <button onClick={() => move(0)}>{t('Review', '回顾')}</button>
                </>
              )}
            </div>
          )}
          {kind === 'assignment' && (
            <button onClick={submissions}>
              {user === author
                ? t('Review submissions', '查看已交作业')
                : user
                  ? t('Submit assignment', '提交作业')
                  : t('Sign in to submit', '登录后提交')}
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

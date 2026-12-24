import { BoardFields, boardValues } from './BoardFields'
import { message as localizeMessage } from './messages'
import { LanguageSetting } from './LanguageSetting'
import { t, language, localizedCopyLabel } from './i18n'
import { hasUpdate, subscribeUpdates } from './updates'
import { useEffect, useState, useRef, useSyncExternalStore, type ReactNode } from 'react'
import {
  Box,
  Check,
  Cloud,
  CloudOff,
  Copy,
  Download,
  Ellipsis,
  FileUp,
  Folder,
  FolderInput,
  GitBranch,
  Globe,
  HardDrive,
  LayoutGrid,
  List,
  LogIn,
  LogOut,
  Plus,
  RefreshCw,
  Search,
  Share2,
  Star,
  Trash2,
  Undo2,
  UserRound,
  X,
} from 'lucide-react'
import { Button } from './ui'
import { api } from './api'
import { createProject, working, type Project } from './history'
import { world, validate, imported } from './worlds'
import { keyOf, entry, fork, synchronized, type Entry, type ProjectStore } from './projects'
import { Thumbnail } from './Thumbnail'
import { Community, Publish, type Publication } from './Community'
import { backup, readDesign } from './Library'
import './home.css'
import './compact.css'
type Area = 'My designs' | 'Favorites' | 'On this device' | 'Cloud' | 'Trash' | 'Community'
const areas = {
  'My designs': LayoutGrid,
  Favorites: Star,
  'On this device': HardDrive,
  Cloud,
  Trash: Trash2,
  Community: Globe,
}
const title = (e: Entry) => working(e.project).board.title + localizedCopyLabel(e.project.copyLabel)
const areaNames: Record<Area, string> = {
  'My designs': '我的设计',
  Favorites: '收藏夹',
  'On this device': '本机',
  Cloud: '云端',
  Trash: '回收站',
  Community: '社区',
}
const areaName = (area: Area) => t(area, areaNames[area])
function relative(time: number) {
  const d = Math.max(0, Date.now() - time)
  if (d < 60000) return t('Just now', '刚刚')
  if (d < 3600000) return Math.floor(d / 60000) + t(' min ago', ' 分钟前')
  if (d < 86400000) return Math.floor(d / 3600000) + t(' hr ago', ' 小时前')
  return new Date(time).toLocaleDateString(language(), { month: 'short', day: 'numeric', year: 'numeric' })
}
export function Modal({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current!
    d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog
      className="libModal"
      aria-label={title}
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div>
        <header>
          <h2>{title}</h2>
          <Button label={t('Close', '关闭')} onClick={close}>
            <X />
          </Button>
        </header>
        {children}
      </div>
    </dialog>
  )
}
export function Home({
  store,
  user,
  setUser,
  open,
  publication,
  notice,
  online,
  reconnect,
  initialJoin,
}: {
  store: ProjectStore
  user: string | null
  setUser: (user: string | null) => void
  open: (item: Entry, history?: boolean, join?: string) => void
  publication: (item: Publication) => void
  notice: (text: string) => void
  online: boolean
  reconnect: () => Promise<void>
  initialJoin: string
}) {
  const update = useSyncExternalStore(subscribeUpdates, hasUpdate, () => false)
  const [items, list] = useState<Entry[]>()
  const [area, go] = useState<Area>('My designs')
  const [folder, filter] = useState('')
  const [q, search] = useState('')
  const [sort, order] = useState('Recent')
  const [compact, layout] = useState(() => localStorage.getItem('circuitslib:compact') === '1')
  const [live, hover] = useState('')
  const [template, setTemplate] = useState('')
  const [dialog, show] = useState<'new' | 'account' | 'menu' | 'folder' | 'delete' | 'share' | 'join' | ''>(
    initialJoin ? 'join' : '',
  )
  const [chosen, choose] = useState<Entry>()
  const [register, signup] = useState(false)
  const [busy, pending] = useState(false)
  const [error, fail] = useState('')
  const [syncing, sync] = useState(false)
  const joinCode = initialJoin
  const reload = async () => list(await store.list(user))
  const refresh = async () => {
    sync(true)
    try {
      await reconnect()
    } catch (e) {
      notice(localizeMessage(e instanceof Error ? e.message : String(e)))
    } finally {
      await reload()
      sync(false)
    }
  }
  useEffect(() => {
    let alive = true
    const update = () =>
      store
        .list(user)
        .then((r) => {
          if (alive) list(r)
        })
        .catch((e) => notice(localizeMessage(e instanceof Error ? e.message : String(e))))
    void update()
    window.addEventListener('focus', update)
    return () => {
      alive = false
      window.removeEventListener('focus', update)
    }
  }, [user, online, store])
  useEffect(() => {
    if (online && user) {
      let live = true
      sync(true)
      synchronized(() => store.sync(user))
        .then((n) => {
          if (n && live)
            notice(
              t(
                'Offline edits preserved. Check branches or recovered designs.',
                '离线修改已保留，请查看分支或恢复的设计。',
              ),
            )
        })
        .catch((e) => {
          if (live) notice(localizeMessage(e instanceof Error ? e.message : String(e)))
        })
        .finally(() => {
          if (live) {
            void reload()
            sync(false)
          }
        })
      return () => {
        live = false
      }
    }
  }, [user, online])
  function nav(a: Area, f = '') {
    go(a)
    filter(f)
    search('')
  }
  function close() {
    setTemplate('')
    show('')
    fail('')
  }
  function login() {
    signup(false)
    show('account')
  }
  function run(fn: () => Promise<void>) {
    if (busy) return
    pending(true)
    fail('')
    fn()
      .catch((e) => {
        const message = e instanceof Error ? e.message : String(e)
        if (dialog) fail(message)
        else notice(localizeMessage(message))
      })
      .finally(() => pending(false))
  }
  function account(action: string, body?: Record<string, unknown>) {
    run(async () => {
      const result = await api<{ user: string | null }>(action, body)
      await store.remember(result.user)
      list(undefined)
      setUser(result.user)
      close()
      if (!result.user) nav('My designs')
    })
  }
  async function create(p: Project, cloud = false) {
    const record = await store.insert(entry(p, cloud ? user : null))
    if (cloud && online)
      void synchronized(() => store.upload(record)).catch(() =>
        notice(t('Waiting to sync. Your changes are saved on this device.', '等待同步。修改已保存在本机。')),
      )
    close()
    open(record)
  }
  const edit = (e: Entry, changes: Partial<Project>) =>
    run(async () => {
      await synchronized(async () => {
        const updated = await store.write(e, { ...e.project, ...changes })
        if (updated.owner && online)
          await store
            .upload(updated)
            .catch((e) => notice(t('Saved offline. ', '已离线保存。') + localizeMessage(e.message)))
      })
      await reload()
      close()
    })
  const folders = [
    ...new Set(
      items
        ?.filter((i) => !i.project.trashed)
        .map((i) => i.project.folder)
        .filter(Boolean),
    ),
  ].sort((a, b) => a.localeCompare(b, language()))
  const visible = items
    ?.filter((e) => {
      const p = e.project
      return (
        !!p.trashed === (area === 'Trash') &&
        (!folder || p.folder === folder) &&
        (area !== 'Favorites' || p.favorite) &&
        (area !== 'Cloud' || !!e.owner) &&
        (area !== 'On this device' || !e.owner) &&
        [title(e), p.folder, ...p.branches.map((b) => b.name)].some((t) =>
          t.toLowerCase().includes(q.trim().toLowerCase()),
        )
      )
    })
    .sort((a, b) =>
      sort === 'Name'
        ? title(a).localeCompare(title(b), language())
        : sort === 'Branches'
          ? b.project.branches.length - a.project.branches.length
          : b.project.saved - a.project.saved,
    )
  const recent = items?.find((i) => !i.project.trashed)
  const community = area === 'Community'
  const selected = chosen?.project
  return (
    <main className="home" data-theme="dark">
      <aside>
        <div className="wordmark">
          <img src="/circuit.svg" alt="" />
          CircuitsLib
        </div>
        <nav>
          {update && (
            <button className="primary" disabled={busy || syncing} onClick={() => location.reload()}>
              <RefreshCw />
              {t('Reload to update', '刷新以更新')}
            </button>
          )}
          {(Object.keys(areas) as Area[]).map((a) => {
            const Icon = areas[a]
            return (
              <button
                key={a}
                aria-current={area === a && !folder ? 'page' : undefined}
                onClick={() => nav(a)}
              >
                <Icon />
                {areaName(a)}
              </button>
            )
          })}
          {!!folders.length && <h3>{t('Folders', '文件夹')}</h3>}
          {folders.map((f) => (
            <button
              key={f}
              aria-current={folder === f ? 'page' : undefined}
              onClick={() => nav('My designs', f)}
            >
              <Folder />
              <span>{f}</span>
            </button>
          ))}
        </nav>
        <LanguageSetting />
        <div className="account">
          {user ? (
            <>
              <UserRound />
              <strong>{user}</strong>
              <Button label={t('Sign out', '退出登录')} onClick={() => account('logout')}>
                <LogOut />
              </Button>
            </>
          ) : (
            <button onClick={login}>
              <LogIn />
              {t('Sign in', '登录')}
            </button>
          )}
        </div>
      </aside>
      <section className="shelf">
        <div className="shelfTop">
          <h1>{folder || areaName(area)}</h1>
          <div className="actions">
            <Button
              label={online ? t('Refresh library', '刷新设计库') : t('Reconnect', '重新连接')}
              disabled={syncing}
              onClick={() =>
                void refresh().then(() => {
                  if (user && online)
                    run(async () => {
                      await synchronized(() => store.sync(user))
                      await reload()
                    })
                })
              }
            >
              {online ? <RefreshCw className={syncing ? 'spinning' : ''} /> : <CloudOff />}
            </Button>
            <label className="button" title={t('Import design', '导入设计')}>
              <FileUp />
              <span>{t('Import', '导入')}</span>
              <input
                type="file"
                aria-label={t('Import design', '导入设计')}
                accept=".json,application/json"
                onChange={(e) => {
                  const f = e.target.files?.[0]
                  e.target.value = ''
                  if (f) run(async () => create({ ...(await readDesign(f)), folder }))
                }}
              />
            </label>
            <button className="primary" onClick={() => show('new')}>
              <Plus />
              {t('New design', '新建设计')}
            </button>
          </div>
        </div>
        {community ? (
          <Community user={user} open={publication} notice={notice} login={login} />
        ) : (
          <>
            <div className="shelfTools">
              <label className="search">
                <Search />
                <input
                  type="search"
                  aria-label={t('Search designs', '搜索设计')}
                  placeholder={t('Search designs or branches', '搜索设计或分支')}
                  value={q}
                  onChange={(e) => search(e.target.value)}
                />
              </label>
              <select
                aria-label={t('Sort designs', '设计排序')}
                value={sort}
                onChange={(e) => order(e.target.value)}
              >
                <option value="Recent">{t('Recent', '最近修改')}</option>
                <option value="Name">{t('Name', '名称')}</option>
                <option value="Branches">{t('Branches', '分支数')}</option>
              </select>
              <Button
                label={compact ? t('Grid view', '网格视图') : t('List view', '列表视图')}
                onClick={() => {
                  layout(!compact)
                  localStorage.setItem('circuitslib:compact', compact ? '0' : '1')
                }}
              >
                {compact ? <LayoutGrid /> : <List />}
              </Button>
            </div>
            {visible?.length ? (
              <div className={'designs' + (compact ? ' compact' : '')}>
                {visible.map((e) => {
                  const p = e.project,
                    w = working(p),
                    k = keyOf(e)
                  const Storage = e.owner ? (e.dirty ? CloudOff : Cloud) : HardDrive
                  const showMenu = () => {
                    choose(e)
                    show('menu')
                  }
                  return (
                    <article key={k} className="design">
                      <button
                        className="cover"
                        aria-label={t('Open ', '打开 ') + title(e)}
                        onPointerEnter={() => hover(k)}
                        onPointerLeave={() => hover('')}
                        onClick={() => (p.trashed ? showMenu() : open(e))}
                      >
                        <Thumbnail world={w} live={live === k && !dialog} />
                        <i
                          className="storage"
                          title={
                            !e.owner
                              ? areaName('On this device')
                              : e.dirty
                                ? t('Waiting to sync', '等待同步')
                                : areaName('Cloud')
                          }
                        >
                          <Storage />
                        </i>
                      </button>
                      <div className="caption">
                        <button className="openDesign" onClick={() => (p.trashed ? showMenu() : open(e))}>
                          <strong>{title(e)}</strong>
                          <small>
                            {!p.trashed && e === recent && area === 'My designs' && !folder
                              ? t('Continue · ', '继续 · ')
                              : ''}
                            {relative(p.saved)}
                          </small>
                        </button>
                        <div className="quick">
                          <Button
                            label={p.favorite ? t('Unfavorite', '取消收藏') : t('Favorite', '收藏')}
                            className="star"
                            onClick={() => edit(e, { favorite: !p.favorite })}
                          >
                            <Star fill={p.favorite ? '#f5bd53' : 'none'} />
                          </Button>
                          <Button
                            label={t('Options for ', '更多选项 · ') + title(e)}
                            className="more"
                            onClick={showMenu}
                          >
                            <Ellipsis />
                          </Button>
                        </div>
                      </div>
                      <button
                        className="branchLine"
                        title={
                          p.branches.length === 1
                            ? t('1 branch · History', '1 个分支 · 历史记录')
                            : p.branches.length + t(' branches · History', ' 个分支 · 历史记录')
                        }
                        onClick={() => (p.trashed ? showMenu() : open(e, true))}
                      >
                        <GitBranch />
                        <span>{p.active}</span>
                        <small>{p.branches.length}</small>
                      </button>
                      <small className="details">
                        <span>{p.folder}</span>
                        <span>
                          {w.board.parts.length} {t(w.board.parts.length === 1 ? 'part' : 'parts', '个元件')}
                        </span>
                      </small>
                    </article>
                  )
                })}
              </div>
            ) : (
              <div className="emptyShelf">
                {area === 'Cloud' && !user ? (
                  <>
                    <Cloud />
                    <h2>{t('Access your cloud designs', '登录后查看云端设计')}</h2>
                    <button className="primary" onClick={login}>
                      {t('Sign in', '登录')}
                    </button>
                  </>
                ) : !items ? (
                  <p>{t('Opening library…', '正在打开设计库…')}</p>
                ) : q ? (
                  <>
                    <Search />
                    <h2>{t('No matching designs', '没有匹配的设计')}</h2>
                    <button onClick={() => search('')}>{t('Clear search', '清空搜索')}</button>
                  </>
                ) : area === 'My designs' && !folder ? (
                  <>
                    <img src="/circuit.svg" alt="" />
                    <h2>{t('Start a design', '开始设计')}</h2>
                    <div className="row">
                      <button onClick={() => show('new')}>
                        <Box />
                        {t('Snap board', '拼装板')}
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <Folder />
                    <h2>
                      {area === 'Trash'
                        ? t('Trash is empty', '回收站为空')
                        : t('No designs here yet', '这里还没有设计')}
                    </h2>
                  </>
                )}
              </div>
            )}
          </>
        )}
      </section>
      {dialog === 'new' && (
        <Modal title={t('New design', '新建设计')} close={close}>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              const f = new FormData(e.currentTarget)
              run(async () => {
                const name = String(f.get('title')).trim()
                if (template === 'gears') {
                  const response = await fetch('/examples/motion.circuitslib.json')
                  if (!response.ok) throw Error(t('Could not load example', '无法加载示例'))
                  const example = imported(await response.json())
                  example.board.title = name
                  await create({ ...createProject(example), folder }, f.get('storage') === 'cloud')
                  return
                }
                const board = {
                  title: name,
                  mode: '3d' as const,
                  ...boardValues(f),
                  parts: [],
                }
                validate(board)
                await create({ ...createProject(world(board)), folder }, f.get('storage') === 'cloud')
              })
            }}
          >
            <input
              name="title"
              maxLength={256}
              required
              aria-label={t('Design name', '设计名称')}
              defaultValue={t('Untitled', '未命名')}
              autoFocus
              onFocus={(e) => e.target.select()}
            />
            <label>
              {t('Start with', '初始内容')}
              <select
                name="template"
                value={template}
                onChange={(e) => {
                  const input = e.currentTarget.form?.elements.namedItem('title') as HTMLInputElement
                  const label = (value: string) =>
                    value ? t('Switch and gears', '开关与齿轮') : t('Untitled', '未命名')
                  if (input.value === label(template)) input.value = label(e.target.value)
                  setTemplate(e.target.value)
                }}
              >
                <option value="">{t('Empty board', '空白底板')}</option>
                <option value="gears">{t('Switch and gears', '开关与齿轮')}</option>
              </select>
            </label>
            {template ? (
              <p>
                {t(
                  'Toggle the switch to drive two meshing gears with a geared motor.',
                  '拨动开关，让减速电机带动两个啮合齿轮。',
                )}
              </p>
            ) : (
              <BoardFields />
            )}
            <label>
              {t('Storage', '保存位置')}
              <select name="storage" defaultValue={user && area === 'Cloud' ? 'cloud' : 'local'}>
                <option value="local">{t('On this device', '本机')}</option>
                {user && <option value="cloud">{t('Cloud', '云端')}</option>}
              </select>
            </label>
            <button className="primary" disabled={busy}>
              {t('Create design', '创建设计')}
            </button>
          </form>
          {error && <p role="alert">{localizeMessage(error)}</p>}
        </Modal>
      )}
      {dialog === 'account' && (
        <Modal title={register ? t('Create account', '注册账号') : t('Sign in', '登录')} close={close}>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              account(register ? 'signup' : 'login', Object.fromEntries(new FormData(e.currentTarget)))
            }}
          >
            <label>
              {t('Username', '用户名')}
              <input
                autoFocus
                required
                name="username"
                pattern="[a-zA-Z0-9_\-]{3,32}"
                autoComplete="username"
                maxLength={32}
              />
            </label>
            <label>
              {t('Password', '密码')}
              <input
                type="password"
                name="password"
                minLength={8}
                maxLength={256}
                required
                autoComplete={register ? 'new-password' : 'current-password'}
              />
            </label>
            <button className="primary" disabled={busy}>
              {register ? t('Create account', '注册账号') : t('Sign in', '登录')}
            </button>
          </form>
          {error && <p role="alert">{localizeMessage(error)}</p>}
          <button
            className="alt"
            onClick={() => {
              signup(!register)
              fail('')
            }}
          >
            {register
              ? t('Already registered? Sign in', '已有账号？登录')
              : t('Create an account', '注册新账号')}
          </button>
        </Modal>
      )}
      {dialog === 'menu' && chosen && selected && (
        <Modal title={title(chosen)} close={close}>
          {selected.trashed ? (
            <>
              <button onClick={() => edit(chosen, { trashed: 0 })}>
                <Undo2 />
                {t('Restore', '还原')}
              </button>
              <button className="danger" onClick={() => show('delete')}>
                <Trash2 />
                {t('Delete permanently', '永久删除')}
              </button>
            </>
          ) : (
            <>
              <button onClick={() => open(chosen, true)}>
                <GitBranch />
                {t('Branches & history', '分支与历史')}
              </button>
              <button onClick={() => show('folder')}>
                <FolderInput />
                {t('Move to folder', '移至文件夹')}
              </button>
              <button
                onClick={() =>
                  run(async () => {
                    await store.insert(entry(fork(selected)))
                    await reload()
                    close()
                    nav('My designs')
                  })
                }
              >
                <Copy />
                {t('Duplicate on device', '在本机创建副本')}
              </button>
              <button onClick={() => backup(selected)}>
                <Download />
                {t('Export with history', '导出设计与历史记录')}
              </button>
              <button
                disabled={busy}
                onClick={() => {
                  if (!user) return login()
                  run(async () => {
                    await synchronized(() => store.move(chosen, chosen.owner ? null : user))
                    await reload()
                    close()
                    nav('My designs')
                  })
                }}
              >
                {chosen.owner ? (
                  <>
                    <HardDrive />
                    {t('Move to this device', '移至本机')}
                  </>
                ) : (
                  <>
                    <Cloud />
                    {t('Move to cloud', '移至云端')}
                  </>
                )}
              </button>
              {chosen.owner && (
                <button onClick={() => show('share')}>
                  <Share2 />
                  {t('Share or publish', '分享或发布')}
                </button>
              )}
              <button onClick={() => edit(chosen, { trashed: Date.now() })}>
                <Trash2 />
                {t('Move to trash', '移至回收站')}
              </button>
            </>
          )}
          {error && <p role="alert">{localizeMessage(error)}</p>}
        </Modal>
      )}
      {dialog === 'folder' && chosen && (
        <Modal title={t('Move to folder', '移至文件夹')} close={close}>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              edit(chosen, { folder: String(new FormData(e.currentTarget).get('folder')).trim() })
            }}
          >
            <input
              autoFocus
              list="folders"
              name="folder"
              maxLength={80}
              defaultValue={chosen.project.folder}
              aria-label={t('Folder name', '文件夹名称')}
              placeholder={t('Leave blank for My designs', '留空则移至“我的设计”')}
            />
            <datalist id="folders">
              {folders.map((f) => (
                <option key={f} value={f} />
              ))}
            </datalist>
            <button className="primary">
              <Check />
              {t('Move', '移动')}
            </button>
          </form>
          {error && <p role="alert">{localizeMessage(error)}</p>}
        </Modal>
      )}
      {dialog === 'delete' && chosen && (
        <Modal title={t('Delete permanently?', '确定永久删除？')} close={close}>
          <p>
            {t(
              `This deletes all branches and commits for ${title(chosen)}. Published snapshots are managed separately.`,
              `此操作将删除“${title(chosen)}”的全部分支和提交记录。已发布的快照需单独管理。`,
            )}
          </p>
          <button
            className="danger"
            disabled={busy}
            onClick={() =>
              run(async () => {
                await synchronized(() => store.remove(chosen))
                await reload()
                close()
              })
            }
          >
            {t('Delete permanently', '永久删除')}
          </button>
          {error && <p role="alert">{localizeMessage(error)}</p>}
        </Modal>
      )}
      {dialog === 'share' && chosen && user && (
        <Publish
          user={user}
          id={chosen.project.id}
          board={working(chosen.project).board}
          source={chosen.project.source}
          close={close}
          notice={notice}
        />
      )}
      {dialog === 'join' && (
        <Modal title={t('Join a live session', '加入协作房间')} close={close}>
          <p>
            {t(
              'Anyone in this room can edit and run the design.',
              '房间内的所有人都可以编辑设计和运行仿真。',
            )}
          </p>
          <button
            className="primary"
            onClick={() => {
              close()
              open(
                entry(
                  createProject(
                    world({ title: t('Live session', '实时协作'), mode: '3d', cols: 12, rows: 8, parts: [] }),
                  ),
                ),
                false,
                joinCode,
              )
            }}
          >
            {t('Join', '加入')}
          </button>
        </Modal>
      )}
    </main>
  )
}

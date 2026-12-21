import { useEffect, useState, useRef, type ReactNode } from 'react'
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
  Workflow,
  X,
} from 'lucide-react'
import { Button } from './ui'
import { api } from './api'
import { createProject, working, type Project } from './history'
import { world, validate } from './worlds'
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
const title = (e: Entry) => working(e.project).board.title + (e.project.copyLabel ?? '')
function relative(t: number) {
  const d = Math.max(0, Date.now() - t)
  if (d < 60000) return 'Just now'
  if (d < 3600000) return Math.floor(d / 60000) + ' min ago'
  if (d < 86400000) return Math.floor(d / 3600000) + ' hr ago'
  return new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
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
          <Button label="Close" onClick={close}>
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
  const [items, list] = useState<Entry[]>()
  const [area, go] = useState<Area>('My designs')
  const [folder, filter] = useState('')
  const [q, search] = useState('')
  const [sort, order] = useState('Recent')
  const [compact, layout] = useState(() => localStorage.getItem('circuitslib:compact') === '1')
  const [live, hover] = useState('')
  const [dialog, show] = useState<'new' | 'account' | 'menu' | 'folder' | 'delete' | 'share' | 'join' | ''>(
    initialJoin ? 'join' : '',
  )
  const [chosen, choose] = useState<Entry>()
  const [mode, setMode] = useState<'3d' | '2d'>('3d')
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
      notice(String(e))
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
        .catch((e) => notice(String(e)))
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
          if (n && live) notice('Offline edits kept in a separate copy.')
        })
        .catch((e) => {
          if (live) notice(String(e))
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
        else notice(message)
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
        notice('Waiting to sync. Your changes are saved on this device.'),
      )
    close()
    open(record)
  }
  const edit = (e: Entry, changes: Partial<Project>) =>
    run(async () => {
      await synchronized(async () => {
        const updated = await store.write(e, { ...e.project, ...changes })
        if (updated.owner && online)
          await store.upload(updated).catch((e) => notice('Saved offline. ' + e.message))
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
  ].sort()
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
        ? title(a).localeCompare(title(b))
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
          {(Object.keys(areas) as Area[]).map((a) => {
            const Icon = areas[a]
            return (
              <button
                key={a}
                aria-current={area === a && !folder ? 'page' : undefined}
                onClick={() => nav(a)}
              >
                <Icon />
                {a}
              </button>
            )
          })}
          {!!folders.length && <h3>Folders</h3>}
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
        <div className="account">
          {user ? (
            <>
              <UserRound />
              <strong>{user}</strong>
              <Button label="Sign out" onClick={() => account('logout')}>
                <LogOut />
              </Button>
            </>
          ) : (
            <button onClick={login}>
              <LogIn />
              Sign in
            </button>
          )}
        </div>
      </aside>
      <section className="shelf">
        <div className="shelfTop">
          <h1>{folder || area}</h1>
          <div className="actions">
            <Button
              label={online ? 'Refresh library' : 'Reconnect'}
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
            <label className="button" title="Import design">
              <FileUp />
              <span>Import</span>
              <input
                type="file"
                aria-label="Import design"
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
              New design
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
                  aria-label="Search designs"
                  placeholder="Search designs or branches"
                  value={q}
                  onChange={(e) => search(e.target.value)}
                />
              </label>
              <select aria-label="Sort designs" value={sort} onChange={(e) => order(e.target.value)}>
                {['Recent', 'Name', 'Branches'].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
              <Button
                label={compact ? 'Grid view' : 'List view'}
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
                        aria-label={'Open ' + title(e)}
                        onPointerEnter={() => hover(k)}
                        onPointerLeave={() => hover('')}
                        onClick={() => (p.trashed ? showMenu() : open(e))}
                      >
                        <Thumbnail world={w} live={live === k && !dialog} />
                        <i
                          className="storage"
                          title={!e.owner ? 'On this device' : e.dirty ? 'Waiting to sync' : 'Cloud'}
                        >
                          <Storage />
                        </i>
                      </button>
                      <div className="caption">
                        <button className="openDesign" onClick={() => (p.trashed ? showMenu() : open(e))}>
                          <strong>{title(e)}</strong>
                          <small>
                            {!p.trashed && e === recent && area === 'My designs' && !folder
                              ? 'Continue · '
                              : ''}
                            {relative(p.saved)}
                          </small>
                        </button>
                        <div className="quick">
                          <Button
                            label={p.favorite ? 'Unfavorite' : 'Favorite'}
                            className="star"
                            onClick={() => edit(e, { favorite: !p.favorite })}
                          >
                            <Star fill={p.favorite ? '#f5bd53' : 'none'} />
                          </Button>
                          <Button label={'Options for ' + title(e)} className="more" onClick={showMenu}>
                            <Ellipsis />
                          </Button>
                        </div>
                      </div>
                      <button
                        className="branchLine"
                        title={
                          p.branches.length === 1
                            ? '1 branch · History'
                            : p.branches.length + ' branches · History'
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
                          {w.board.parts.length} {w.board.parts.length === 1 ? 'part' : 'parts'}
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
                    <h2>Access your cloud designs</h2>
                    <button className="primary" onClick={login}>
                      Sign in
                    </button>
                  </>
                ) : !items ? (
                  <p>Opening library…</p>
                ) : q ? (
                  <>
                    <Search />
                    <h2>No matching designs</h2>
                    <button onClick={() => search('')}>Clear search</button>
                  </>
                ) : area === 'My designs' && !folder ? (
                  <>
                    <img src="/circuit.svg" alt="" />
                    <h2>Start a design</h2>
                    <div className="row">
                      {(['3d', '2d'] as const).map((m) => (
                        <button
                          key={m}
                          onClick={() => {
                            setMode(m)
                            show('new')
                          }}
                        >
                          {m === '3d' ? (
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
                  </>
                ) : (
                  <>
                    <Folder />
                    <h2>{area === 'Trash' ? 'Trash is empty' : 'No designs here yet'}</h2>
                  </>
                )}
              </div>
            )}
          </>
        )}
      </section>
      {dialog === 'new' && (
        <Modal title="New design" close={close}>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              const f = new FormData(e.currentTarget)
              run(async () => {
                const board = {
                  title: String(f.get('title')).trim(),
                  mode,
                  cols: Number(f.get('cols') ?? 16),
                  rows: Number(f.get('rows') ?? 12),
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
              aria-label="Design name"
              defaultValue="Untitled"
              autoFocus
              onFocus={(e) => e.target.select()}
            />
            <div className="row">
              {(['3d', '2d'] as const).map((m) => (
                <button key={m} type="button" aria-pressed={m === mode} onClick={() => setMode(m)}>
                  {m === '3d' ? (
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
                {['cols', 'rows'].map((k, i) => (
                  <label key={k}>
                    {i ? 'Rows' : 'Columns'}
                    <input type="number" name={k} required min={1} max={4096} defaultValue={i ? 8 : 12} />
                  </label>
                ))}
              </div>
            )}
            <label>
              Storage
              <select name="storage" defaultValue={user && area === 'Cloud' ? 'cloud' : 'local'}>
                <option value="local">On this device</option>
                {user && <option value="cloud">Cloud</option>}
              </select>
            </label>
            <button className="primary" disabled={busy}>
              Create design
            </button>
          </form>
          {error && <p role="alert">{error}</p>}
        </Modal>
      )}
      {dialog === 'account' && (
        <Modal title={register ? 'Create account' : 'Sign in'} close={close}>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              account(register ? 'signup' : 'login', Object.fromEntries(new FormData(e.currentTarget)))
            }}
          >
            <label>
              Username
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
              Password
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
              {register ? 'Create account' : 'Sign in'}
            </button>
          </form>
          {error && <p role="alert">{error}</p>}
          <button
            className="alt"
            onClick={() => {
              signup(!register)
              fail('')
            }}
          >
            {register ? 'Already registered? Sign in' : 'Create an account'}
          </button>
        </Modal>
      )}
      {dialog === 'menu' && chosen && selected && (
        <Modal title={title(chosen)} close={close}>
          {selected.trashed ? (
            <>
              <button onClick={() => edit(chosen, { trashed: 0 })}>
                <Undo2 />
                Restore
              </button>
              <button className="danger" onClick={() => show('delete')}>
                <Trash2 />
                Delete permanently
              </button>
            </>
          ) : (
            <>
              <button onClick={() => open(chosen, true)}>
                <GitBranch />
                Branches & history
              </button>
              <button onClick={() => show('folder')}>
                <FolderInput />
                Move to folder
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
                Duplicate on device
              </button>
              <button onClick={() => backup(selected)}>
                <Download />
                Export with history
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
                    Move to this device
                  </>
                ) : (
                  <>
                    <Cloud />
                    Move to cloud
                  </>
                )}
              </button>
              {chosen.owner && (
                <button onClick={() => show('share')}>
                  <Share2 />
                  Share or publish
                </button>
              )}
              <button onClick={() => edit(chosen, { trashed: Date.now() })}>
                <Trash2 />
                Move to trash
              </button>
            </>
          )}
          {error && <p role="alert">{error}</p>}
        </Modal>
      )}
      {dialog === 'folder' && chosen && (
        <Modal title="Move to folder" close={close}>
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
              aria-label="Folder name"
              placeholder="Leave blank for My designs"
            />
            <datalist id="folders">
              {folders.map((f) => (
                <option key={f} value={f} />
              ))}
            </datalist>
            <button className="primary">
              <Check />
              Move
            </button>
          </form>
          {error && <p role="alert">{error}</p>}
        </Modal>
      )}
      {dialog === 'delete' && chosen && (
        <Modal title="Delete permanently?" close={close}>
          <p>
            This deletes all branches and commits for {title(chosen)}. Published snapshots are managed
            separately.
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
            Delete permanently
          </button>
          {error && <p role="alert">{error}</p>}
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
        <Modal title="Join a live session" close={close}>
          <p>Anyone in this room can edit and run the design.</p>
          <button
            className="primary"
            onClick={() => {
              close()
              open(
                entry(
                  createProject(world({ title: 'Live session', mode: '3d', cols: 12, rows: 8, parts: [] })),
                ),
                false,
                joinCode,
              )
            }}
          >
            Join
          </button>
        </Modal>
      )}
    </main>
  )
}

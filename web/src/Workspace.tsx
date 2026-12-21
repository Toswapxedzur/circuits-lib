import { useState, useEffect, useRef } from 'react'
import { Session } from './sim/session'
import { api } from './api'
import { Home } from './Home'
import { type Publication } from './Community'
import { working, createProject, updateWorking, type Project } from './history'
import { createLibrary, entry, detached, WorkingCopy, type Entry, type ProjectStore } from './projects'
import { validate, world, uid } from './worlds'
import { Editor } from './Editor'

export class DocumentSession {
  session: Session
  copy: WorkingCopy
  readonly key = uid()
  private id: string
  constructor(
    readonly store: ProjectStore,
    record: Entry,
    readonly notice: (text: string) => void,
    changed: () => void,
    readonly publication?: Publication,
    readonly history = false,
    private join = '',
  ) {
    this.id = record.project.id
    this.copy = new WorkingCopy(store, record, notice, changed)
    this.session = new Session(working(record.project), {
      save: (w) => {
        if (publication) return
        if (this.id !== w.id) {
          this.id = w.id
          this.join = ''
          this.copy = WorkingCopy.joined(store, w, notice, changed)
          return
        }
        if (this.join) {
          if (w.mode === 'local' && this.session.get().error) {
            this.join = ''
            this.copy = WorkingCopy.joined(store, w, notice, changed)
          }
          return
        }
        const p = this.copy.project,
          old = working(p)
        const next = detached({ ...w, id: p.id, saved: old.saved })
        if (
          next.tick === old.tick &&
          next.running === old.running &&
          next.mode === old.mode &&
          old.board === next.board &&
          old.lights === next.lights &&
          old.charges === next.charges
        )
          return
        const edited = old.board !== w.board && JSON.stringify(old.board) !== JSON.stringify(w.board)
        next.saved = edited ? Date.now() : p.saved
        this.copy.write(
          updateWorking(old.board.title === next.board.title ? p : { ...p, copyLabel: undefined }, next),
        )
      },
      recover: (w) => {
        if (publication) return
        void store
          .insert(entry(createProject({ ...w, id: uid() }), this.copy.record.owner))
          .catch(() => notice('Could not save a recovery copy.'))
      },
    })
  }
  start() {
    this.session.start()
    if (this.join) this.session.switchMode('shared', this.join)
  }
  get project() {
    const p = this.copy.project
    if (this.publication || !this.session.canSwitch()) return p
    return updateWorking(p, detached({ ...this.session.snapshot(), id: p.id, saved: p.saved }))
  }
  apply = (p: Project) => {
    if (!this.session.canSwitch() || this.join) throw Error('Wait for pending changes to finish.')
    const current = this.session.snapshot(),
      next = working(p)
    const checkout = next.board !== current.board || p.active !== this.copy.project.active
    this.copy.write({ ...p, saved: Date.now() })
    if (checkout) this.session.restore({ ...next, id: this.id })
  }
}

export function Workspace() {
  const [store, ready] = useState<ProjectStore>()
  const [user, identify] = useState<string | null>(null)
  const [online, connect] = useState(false)
  const [current, set] = useState<DocumentSession>()
  const [failure, fail] = useState('')
  const [message, say] = useState('')
  const [, render] = useState(0)
  const [join, invite] = useState('')
  const timeout = useRef<number>(0)
  function notice(m: string) {
    say(m)
    clearTimeout(timeout.current)
    timeout.current = window.setTimeout(() => say(''), 5200)
  }
  async function transition(next: string | null) {
    if (user === next) return
    if (current?.copy.record.owner || current?.publication) {
      current.copy.suspendUploads()
      current.session.persist()
      await current.copy.flushed().catch(() => notice('A device save failed.'))
      document.title = 'CircuitsLib'
      set(undefined)
    }
    identify(next)
  }
  const refresh = async (d = store!) => {
    try {
      const result = await api<{ user: string | null }>('me')
      await d.remember(result.user)
      await transition(result.user)
      connect(true)
    } catch {
      await transition(await d.cachedUser())
      connect(false)
    }
  }
  function begin(d: ProjectStore, item: Entry, publication?: Publication, history = false, room = '') {
    set(new DocumentSession(d, item, notice, () => render((r) => r + 1), publication, history, room))
    invite('')
  }
  function show(d: ProjectStore, item: Publication) {
    validate(item.board)
    begin(d, entry(createProject(world(item.board))), item)
  }
  async function link(d: ProjectStore) {
    const hash = location.hash.slice(1)
    if (!hash) return
    history.replaceState(null, '', location.pathname + location.search)
    if (/^join=[a-f0-9]{32}$/.test(hash)) invite(hash.slice(5))
    else if (/^share=[a-f0-9]{48}$/.test(hash)) {
      try {
        show(d, await api<Publication>('get', { token: hash.slice(6) }))
      } catch (e) {
        notice(String(e))
      }
    }
  }
  useEffect(() => {
    createLibrary()
      .then(async (d) => {
        await refresh(d)
        ready(d)
        await link(d)
      })
      .catch((e) => fail('Cannot open browser storage. ' + String(e)))
  }, [])
  useEffect(() => {
    if (!store) return
    const online = () => {
      void refresh(store)
        .then(() => current?.copy.flushCloud())
        .catch((e) => notice(String(e)))
    }
    const offline = () => connect(false)
    const hash = () => {
      if (!current) void link(store)
      else notice('Return Home to open the link.')
    }
    const channel =
      typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('circuitslib-session') : null
    const updateIdentity = async () => transition(await store.cachedUser())
    if (channel) channel.onmessage = updateIdentity
    window.addEventListener('focus', updateIdentity)
    window.addEventListener('online', online)
    window.addEventListener('offline', offline)
    window.addEventListener('hashchange', hash)
    return () => {
      channel?.close()
      window.removeEventListener('focus', updateIdentity)
      window.removeEventListener('online', online)
      window.removeEventListener('offline', offline)
      window.removeEventListener('hashchange', hash)
    }
  }, [store, current, user])
  const leave = async () => {
    if (!current || !store) return
    if (!current.session.canSwitch() && current.session.get().connection === 'connected') {
      notice('Waiting for pending edits. Try again in a moment.')
      return
    }
    current.session.persist()
    try {
      await current.copy.flushed()
    } catch (e) {
      notice(String(e))
      return
    }
    document.title = 'CircuitsLib'
    set(undefined)
    if (location.hash) await link(store)
  }
  async function remix() {
    if (!current || !store) return
    const w = detached(current.session.snapshot())
    const p = createProject({ ...w, id: uid(), saved: Date.now() })
    if (current.publication?.visibility === 'public') p.source = current.publication.token
    try {
      begin(store, await store.insert(entry(p)))
      notice('Remix saved on this device.')
    } catch (e) {
      notice(String(e))
    }
  }
  if (!store)
    return (
      <main className="emptyShelf">
        <p>{failure || 'Opening CircuitsLib…'}</p>
      </main>
    )
  return (
    <>
      {current ? (
        <Editor
          key={current.key}
          doc={current}
          user={user}
          home={() => void leave()}
          remix={() => void remix()}
        />
      ) : (
        <Home
          key={(user ?? '') + '/' + join}
          store={store}
          user={user}
          setUser={(u) => {
            if (typeof BroadcastChannel !== 'undefined') {
              const channel = new BroadcastChannel('circuitslib-session')
              channel.postMessage('refresh')
              channel.close()
            }
            void transition(u)
            connect(true)
          }}
          online={online}
          reconnect={() => refresh()}
          notice={notice}
          initialJoin={join}
          open={(item, history, room) => begin(store, item, undefined, history, room)}
          publication={(p) => show(store, p)}
        />
      )}
      {message && (
        <div className="toast surface workspaceToast" role="status">
          {message}
        </div>
      )}
    </>
  )
}

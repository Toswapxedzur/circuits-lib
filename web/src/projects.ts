import { openDB, type DBSchema } from 'idb'
import { api, ApiError } from './api'
import {
  createProject,
  sanitizeProject,
  updateWorking,
  validateProject,
  working,
  type Project,
} from './history'
import { list, uid, type World } from './worlds'

// The local revision guards against a second tab. The server version guards
// against a different device. Acknowledging an upload never discards newer edits.
export type Entry = {
  project: Project
  owner: string | null
  revision: string
  version: number
  dirty: boolean
}
type Remote = { id: string; version: number; data: Project }
type LibraryDB = DBSchema & {
  projects: { key: string; value: Entry }
  settings: { key: string; value: string }
}
const db = (name: string) =>
  openDB<LibraryDB>(name, 1, {
    upgrade(d) {
      d.createObjectStore('projects')
      d.createObjectStore('settings')
    },
  })
export const keyOf = (e: Pick<Entry, 'project' | 'owner'>) => (e.owner ?? '') + '/' + e.project.id
export function entry(project: Project, owner: string | null = null): Entry {
  return { project, owner, revision: uid(), version: 0, dirty: !!owner }
}
function rekey(p: Project, id: string): Project {
  return { ...p, id, branches: p.branches.map((b) => ({ ...b, world: { ...b.world, id } })) }
}
export function fork(p: Project, suffix = ' copy'): Project {
  // Copy labels belong to the library. Mutating board titles would leave
  // every clean working tree with an uncommitted rename.
  return {
    ...rekey(structuredClone(sanitizeProject(p)), uid()),
    copyLabel: suffix || p.copyLabel,
    trashed: 0,
    saved: Date.now(),
  }
}
export function detached(w: World): World {
  const { room: _, ...rest } = w
  return { ...rest, mode: w.mode === 'shared' ? 'local' : w.mode }
}
export const createLibrary = async (name = 'circuitslib-library') => {
  const d = await db(name)
  const tx = d.transaction(['projects', 'settings'], 'readwrite')
  const settings = tx.objectStore('settings'),
    projects = tx.objectStore('projects')
  if (!(await settings.get('imported'))) {
    // Old files remain available to older app versions. Never infer ownership
    // from a simulation room or upload a legacy design during migration.
    for (const w of list()) {
      const e = entry(createProject(detached(w)))
      if (!(await projects.get(keyOf(e)))) await projects.put(e, keyOf(e))
    }
    await settings.put('1', 'imported')
  }
  await tx.done
  return new ProjectStore(d)
}
type DB = Awaited<ReturnType<typeof db>>
export class ProjectStore {
  constructor(private d: DB) {}
  async cachedUser() {
    return (await this.d.get('settings', 'account')) || null
  }
  async remember(user: string | null) {
    await this.d.put('settings', user || '', 'account')
  }
  async list(user: string | null) {
    return (await this.d.getAll('projects'))
      .filter((item) => !item.owner || item.owner === user)
      .sort((a, b) => b.project.saved - a.project.saved)
  }
  async get(key: string) {
    return this.d.get('projects', key)
  }
  async insert(e: Entry) {
    await this.d.add('projects', e, keyOf(e))
    return e
  }
  async write(prev: Entry, next: Project) {
    const tx = this.d.transaction('projects', 'readwrite')
    const k = keyOf(prev),
      current = await tx.store.get(k)
    if (current?.revision !== prev.revision) {
      await tx.done
      return this.insert(entry(fork(next, ' (tab copy)'), prev.owner))
    }
    const updated = { ...current, project: next, revision: uid(), dirty: !!current.owner }
    await tx.store.put(updated, k)
    await tx.done
    return updated
  }
  private async erase(e: Entry) {
    const tx = this.d.transaction('projects', 'readwrite')
    const current = await tx.store.get(keyOf(e))
    if (current?.revision !== e.revision) throw Error('Design changed. Refresh your library first.')
    await tx.store.delete(keyOf(e))
    await tx.done
  }
  private async latest(e: Entry) {
    const fresh = await this.get(keyOf(e))
    if (fresh?.revision !== e.revision) throw Error('Design changed. Refresh your library first.')
    return fresh
  }
  async remove(e: Entry) {
    e = await this.latest(e)
    if (e.owner && e.version) await api('remove', { user: e.owner, id: e.project.id, version: e.version })
    await this.erase(e)
  }
  async move(e: Entry, owner: string | null) {
    if (e.owner === owner) return e
    e = await this.latest(e)
    // A freshly created server document starts at version 1. Never reuse a
    // deleted server ID that may still be cached on another offline device.
    const next = entry(owner ? fork(e.project, '') : sanitizeProject(e.project), owner)
    // A move is copy-first. If either side fails, keep the original.
    if (await this.get(keyOf(next))) throw Error('A copy already exists at this destination.')
    if (owner) await this.upload(next, false)
    await this.insert(next)
    await this.remove(e)
    return next
  }
  async upload(e: Entry, ack = true) {
    if (!e.owner || !e.dirty) return
    const { version } = await api<{ version: number }>('save', {
      user: e.owner,
      id: e.project.id,
      version: e.version,
      data: sanitizeProject(e.project),
    })
    if (!ack) {
      e.version = version
      e.dirty = false
      return
    }
    const tx = this.d.transaction('projects', 'readwrite')
    const k = keyOf(e),
      latest = await tx.store.get(k)
    if (latest && latest.version === e.version)
      await tx.store.put({ ...latest, version, dirty: latest.revision !== e.revision }, k)
    await tx.done
  }
  async sync(owner: string) {
    const { items } = await api<{ items: Remote[] }>('list', { user: owner })
    const remote = new Map<string, Remote>()
    const invalid = new Set<string>()
    const errors: string[] = []
    for (const r of items) {
      const key = owner + '/' + r.id
      try {
        if (r.id !== r.data.id || !Number.isSafeInteger(r.version) || r.version < 1)
          throw Error('Invalid cloud record')
        validateProject(r.data)
        remote.set(key, r)
      } catch {
        invalid.add(key)
        errors.push('Invalid cloud design. Local copy preserved.')
      }
    }
    const tx = this.d.transaction('projects', 'readwrite')
    const locals = (await tx.store.getAll()).filter((e) => e.owner === owner)
    const send: Entry[] = []
    let conflicts = 0
    for (const e of locals) {
      const k = keyOf(e),
        r = remote.get(k)
      if (invalid.has(k)) continue
      if ((r?.version ?? 0) === e.version) {
        remote.delete(k)
        if (e.dirty) send.push(e)
        continue
      }
      if (e.dirty) {
        // Never replace offline work with the server copy. Preserve the full
        // branch graph in a private copy for comparison after reconnecting.
        const backup = entry(fork(e.project, ' (offline copy)'), owner)
        await tx.store.add(backup, keyOf(backup))
        send.push(backup)
        conflicts++
      }
      if (!r) await tx.store.delete(k)
    }
    for (const [k, r] of remote)
      await tx.store.put({ ...entry(r.data, owner), version: r.version, dirty: false }, k)
    await tx.done
    for (const e of send) {
      try {
        await this.upload(e)
      } catch (err) {
        if (err instanceof ApiError && err.status === 409)
          errors.push('New cloud edits arrived. Refresh to reconcile.')
        else errors.push(err instanceof Error ? err.message : 'Could not sync changes.')
      }
    }
    if (errors.length) throw Error(errors[0])
    return conflicts
  }
}
export async function synchronized<T>(fn: () => Promise<T>): Promise<T> {
  return navigator.locks ? await navigator.locks.request('circuitslib-sync', fn) : fn()
}

// Serialize durable saves without holding up the editor's animation clock.
export class WorkingCopy {
  private pending = Promise.resolve()
  private timer?: number
  project: Project
  constructor(
    private store: ProjectStore,
    public record: Entry,
    private notify: (text: string) => void,
    private changed: () => void,
  ) {
    this.project = record.project
  }
  static joined(store: ProjectStore, w: World, notify: (s: string) => void, changed: () => void) {
    const e = entry(createProject(detached(w)))
    const copy = new WorkingCopy(store, e, notify, changed)
    copy.pending = store
      .insert(e)
      .then(() => {})
      .catch(() => {
        copy.failed = true
        notify('Could not save the joined design.')
      })
    changed()
    return copy
  }
  private failed = false
  async flushed() {
    await this.pending
    if (this.failed) throw Error('Could not save changes. Export a backup before leaving.')
  }
  private suspended = false
  suspendUploads() {
    this.suspended = true
    clearTimeout(this.timer)
  }
  async flushCloud() {
    clearTimeout(this.timer)
    this.timer = undefined
    await this.flushed()
    if (!this.record.owner || this.suspended) return
    const key = keyOf(this.record)
    await synchronized(async () => {
      const current = await this.store.get(key)
      if (current) await this.store.upload(current)
      const latest = await this.store.get(key)
      if (latest && latest.revision === this.record.revision) {
        this.record = latest
        this.changed()
      }
    })
  }
  autosave(w: World) {
    const p = this.project,
      old = working(p)
    const next = detached({ ...w, id: p.id, saved: old.saved })
    if (
      next.tick === old.tick &&
      next.running === old.running &&
      !!next.frozen === !!old.frozen &&
      next.mode === old.mode &&
      old.board === next.board &&
      old.runtime === next.runtime &&
      old.lights === next.lights &&
      old.charges === next.charges
    )
      return
    const edited = old.board !== w.board && JSON.stringify(old.board) !== JSON.stringify(w.board)
    next.saved = edited ? Date.now() : p.saved
    this.write(updateWorking(old.board.title === next.board.title ? p : { ...p, copyLabel: undefined }, next))
  }
  write(project: Project) {
    this.project = project
    this.changed()
    this.pending = this.pending
      .then(async () => {
        const old = this.record
        const next = await this.store.write(
          old,
          project.id === old.project.id
            ? project
            : { ...rekey(project, old.project.id), copyLabel: old.project.copyLabel },
        )
        this.record = next
        this.failed = false
        if (keyOf(old) !== keyOf(next)) {
          this.notify('Changed in another tab. Saved a separate copy.')
          // Writes already queued by the UI may include newer branches.
          this.project =
            this.project === project
              ? next.project
              : { ...rekey(this.project, next.project.id), copyLabel: next.project.copyLabel }
        }
        this.changed()
        if (next.owner && !this.suspended && !this.timer) {
          this.timer = window.setTimeout(() => {
            this.timer = undefined
            this.flushCloud().catch(() => this.notify('Saved on this device. Open Home to retry cloud sync.'))
          }, 3500)
        }
      })
      .catch(() => {
        this.failed = true
        this.notify('Could not save changes. Export a backup.')
      })
  }
}

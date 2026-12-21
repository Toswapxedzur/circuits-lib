import { devices, released } from '../board'
import { feedbackOf, initial, newerCopy, save, uid, validate, world, type Mode, type World } from '../worlds'
import type { Board, Charges, Frame } from '../types'

export const speeds = [0.25, 0.5, 1, 2, 4]
const colors = ['#62d9ee', '#ffc36e', '#fd94bb', '#86e4a3', '#b2a1ff', '#8abaff']
type Cursor = { x: number; y: number } | null
export type Collaborator = {
  id: number
  name: string
  color: string
  cursor: Cursor
  selected: string | null
}
type StorageHooks = {
  save: (w: World) => void
  recover: (w: World) => void
}
type State = World & {
  speed: number
  collaborators: Collaborator[]
  frame: Frame
  connection: 'loading' | 'connected' | 'lost'
  peers: number
  error: string
  storageError: boolean
  undo: boolean
  redo: boolean
  revision: number
}
type Snapshot = Pick<World, 'board' | 'charges'>
type Command = {
  restore?: Charges
  type: 'edit' | 'run' | 'step' | 'speed'
  speed?: number
  board?: Board
  running?: boolean
  charges?: Charges
}
const empty = (tick = 0): Frame => ({ tick, readings: {}, ms: 0 })
const stateOf = (w: World): State => ({
  ...w,
  lights: w.lights,
  room: w.room,
  speed: 1,
  collaborators: [],
  frame: empty(w.tick),
  peers: 1,
  connection: 'loading',
  error: '',
  undo: false,
  redo: false,
  revision: -1,
  storageError: false,
})

// Own the simulation clock separately from the canvas animation loop.
// A local solve holds a versioned snapshot. Cloud sessions serialize edits by revision.
export class Session {
  private s: State
  private listeners = new Set<() => void>()
  private worker?: Worker
  private watchdog?: number
  private acknowledged?: World
  private reconnectRevision?: number
  private recoveryKey?: string
  private recoveredBoard?: Board
  private timer?: number
  private retry?: number
  private socket?: WebSocket
  private version = 0
  private workerVersion = -1
  private busy = false
  private stepping = false
  private sent?: string
  private pending: Command[] = []
  private past: Snapshot[] = []
  private future: Snapshot[] = []
  private group = ''
  private groupTime = 0
  private tentative?: World
  private saveTimer?: number
  private presenceTimer?: number
  private presenceMessage = ''
  constructor(
    item?: World,
    private storage?: StorageHooks,
  ) {
    this.s = stateOf(
      item ?? (storage ? world({ title: 'Untitled', mode: '3d', cols: 12, rows: 8, parts: [] }) : initial()),
    )
  }
  get = () => this.s
  subscribe = (cb: () => void) => {
    this.listeners.add(cb)
    return () => {
      this.listeners.delete(cb)
    }
  }
  private set(fields: Partial<State>) {
    this.s = { ...this.s, ...fields, undo: !!this.past.length, redo: !!this.future.length }
    this.listeners.forEach((cb) => cb())
  }
  canSwitch = () => this.s.connection === 'connected' && !this.sent && !this.pending.length && !this.stepping

  private checkpoint(source: World): World {
    const { running, mode, id, tick, charges, room, saved } = source
    const board = released(source.board)
    const lights = board === source.board ? source.lights : undefined
    return { board, running, mode, id, tick, charges, lights, room, saved }
  }
  // Never pair tentative edits with the last confirmed capacitor/lighting values.
  snapshot = () => this.checkpoint(this.tentative ?? (this.sent ? this.acknowledged : undefined) ?? this.s)

  persist = () => {
    window.clearTimeout(this.saveTimer)
    this.saveTimer = undefined
    if (this.sent) {
      this.recover()
      return
    }
    if (this.tentative || (this.s.mode !== 'local' && (!this.s.room || this.s.connection !== 'connected')))
      return
    try {
      const snapshot = this.snapshot()
      if (this.storage) {
        this.storage.save(snapshot)
        if (this.s.storageError) this.set({ storageError: false })
      } else if (snapshot.mode === 'local' && newerCopy(snapshot)) {
        snapshot.id = uid()
        snapshot.board = { ...snapshot.board, title: snapshot.board.title.slice(0, 235) + ' (tab copy)' }
        snapshot.saved = save(snapshot)
        this.set({ ...snapshot, error: 'Another tab saved this world. Your changes are in a separate copy.' })
      } else {
        this.set({ saved: save(snapshot) })
      }
    } catch {
      if (!this.s.storageError) this.set({ storageError: true })
    }
  }
  // A disconnected or superseded edit must not replace the saved room.
  private recover() {
    if (!this.sent || !this.acknowledged || this.recoveredBoard === this.s.board) return
    if (
      this.acknowledged.board === this.s.board ||
      JSON.stringify(this.acknowledged.board) === JSON.stringify(this.s.board)
    )
      return
    const { board, charges, lights, tick } = this.checkpoint(this.s)
    const copy = world({ ...board, title: board.title.slice(0, 234) + ' (recovered)' })
    this.recoveryKey ??= copy.id
    try {
      const recovered = { ...copy, id: this.recoveryKey, running: false, charges, lights, tick }
      if (this.storage) this.storage.recover(recovered)
      else save(recovered, false)
      this.recoveredBoard = this.s.board
    } catch {
      this.set({ storageError: true })
    }
  }
  private saveSoon() {
    if (!this.saveTimer)
      this.saveTimer = window.setTimeout(() => {
        this.saveTimer = undefined
        if (!this.sent) this.persist()
      }, 400)
  }
  private clearHistory() {
    this.past = []
    this.future = []
    this.group = ''
  }
  start() {
    if (this.s.mode !== 'local') {
      this.connect()
      return
    }
    this.persist()
    this.spawn()
    this.set({ connection: 'connected' })
    this.schedule()
  }
  private spawn() {
    const worker = (this.worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }))
    worker.onerror = () =>
      worker === this.worker && this.fail('Could not load ngspice. Check the offline cache or reconnect.')
    worker.onmessage = ({ data }) => {
      if (worker !== this.worker) return
      window.clearTimeout(this.watchdog)
      this.busy = false
      if (data.version !== this.version) {
        this.schedule()
        return
      }
      if (data.error) {
        this.fail(data.error)
        return
      }
      if (!this.s.running && !this.stepping) return
      this.stepping = false
      this.frame({ ms: data.ms, tick: this.s.tick + 1, readings: data.readings })
      this.schedule()
    }
  }
  private frame(frame: Frame) {
    const committed = { tick: frame.tick, ...feedbackOf(frame) }
    if (this.acknowledged) this.acknowledged = { ...this.acknowledged, ...committed }
    this.set({ frame, ...committed })
    if (frame.tick % 20 === 0 || !this.s.running) this.saveSoon()
  }
  private fail(error: string) {
    window.clearTimeout(this.watchdog)
    this.worker?.terminate()
    this.worker = undefined
    this.workerVersion = -1
    this.stepping = this.busy = false
    this.set({ error, running: false, frame: empty(this.s.tick) })
    this.saveSoon()
  }
  private due = 0
  private schedule() {
    window.clearTimeout(this.timer)
    if (this.s.mode !== 'local' || this.busy || (!this.s.running && !this.stepping)) return
    if (!this.worker) this.spawn()
    this.timer = window.setTimeout(
      () => {
        if (!this.worker) return
        this.busy = true
        this.watchdog = window.setTimeout(
          () => this.fail('ngspice stopped responding. Check the circuit and try Run again.'),
          30000,
        )
        this.due = performance.now() + 50 / this.s.speed
        const d = this.workerVersion !== this.version ? devices(this.s.board) : undefined
        this.workerVersion = this.version
        this.worker.postMessage({
          version: this.version,
          devices: d,
          charges: this.s.charges,
          lights: this.s.lights,
          temperature: this.s.board.temperature,
        })
      },
      Math.max(0, this.due - performance.now()),
    )
  }
  stop() {
    this.persist()
    this.disconnect()
  }
  private disconnect() {
    window.clearTimeout(this.saveTimer)
    this.saveTimer = undefined
    window.clearTimeout(this.presenceTimer)
    this.presenceTimer = undefined
    this.presenceMessage = ''
    this.due = 0
    window.clearTimeout(this.timer)
    window.clearTimeout(this.retry)
    window.clearTimeout(this.watchdog)
    this.acknowledged = undefined
    this.reconnectRevision = undefined
    this.recoveryKey = undefined
    this.recoveredBoard = undefined
    this.worker?.terminate()
    this.worker = undefined
    const sock = this.socket
    this.socket = undefined
    sock?.close()
    this.pending = []
    this.sent = undefined
    this.busy = this.stepping = false
    this.workerVersion = -1
    this.tentative = undefined
  }
  open(item: World) {
    this.persist()
    this.restore(item)
  }
  restore(item: World) {
    this.disconnect()
    this.clearHistory()
    this.set({ ...stateOf(item), speed: this.s.speed })
    this.start()
  }
  switchMode(mode: Mode, room?: string) {
    if (mode === this.s.mode && (!room || room === this.s.room) && this.s.connection === 'connected') return
    // A disconnected room can always be detached to continue with its last confirmed state.
    if (!this.canSwitch() && !(mode === 'local' && this.s.connection === 'lost')) {
      this.set({ error: 'Wait for the current change to finish before switching.' })
      return
    }
    this.persist()
    const prior = this.snapshot()
    this.disconnect()
    const w = { ...prior, mode, room }
    if (mode !== 'local') this.tentative = prior
    this.set({ ...stateOf(w), speed: this.s.speed })
    this.start()
  }
  retryConnection = () => {
    if (this.s.mode === 'local' || this.s.connection !== 'lost') return
    const lastRevision = this.reconnectRevision ?? this.s.revision
    this.disconnect()
    this.reconnectRevision = lastRevision
    this.set({ connection: 'loading', error: '', revision: -1 })
    this.start()
  }
  private fallback(error: string) {
    const prior = this.tentative ?? { ...this.snapshot(), mode: 'local' as const, room: undefined }
    this.disconnect()
    this.set({ ...stateOf(prior), speed: this.s.speed, error })
    this.start()
  }
  setSpeed = (speed: number) => {
    if (!speeds.includes(speed) || this.s.speed === speed || this.s.connection !== 'connected') return
    this.set({ speed })
    this.send({ type: 'speed', speed })
    this.due = 0
    this.schedule()
  }
  presence = (cursor: Cursor, selected: string | null) => {
    if (this.s.mode !== 'shared' || this.s.connection !== 'connected') return
    const point = cursor && cursor.x >= 0 && cursor.x <= 1 && cursor.y >= 0 && cursor.y <= 1 ? cursor : null
    const message = JSON.stringify({
      type: 'presence',
      x: point?.x,
      y: point?.y,
      selected: selected ?? undefined,
    })
    if (message === this.presenceMessage) return
    this.presenceMessage = message
    if (this.presenceTimer !== undefined) return
    this.presenceTimer = window.setTimeout(() => {
      this.presenceTimer = undefined
      if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(this.presenceMessage)
    }, 60)
  }
  private connect() {
    const socket = (this.socket = new WebSocket(new URL('/ws', location.href.replace(/^http/, 'ws'))))
    const s = this.s
    socket.onopen = () => {
      if (this.socket !== socket) return
      socket.send(
        JSON.stringify({
          type: 'open',
          shared: s.mode === 'shared',
          ...(s.room
            ? { room: s.room }
            : {
                board: s.board,
                devices: devices(s.board),
                charges: s.charges,
                lights: s.lights,
                speed: s.speed,
                tick: s.tick,
                running: s.running,
              }),
        }),
      )
    }
    socket.onclose = () => {
      if (this.socket !== socket) return
      this.socket = undefined
      this.recover()
      if (this.acknowledged && this.sent) {
        this.clearHistory()
        this.set({ ...this.acknowledged, saved: this.s.saved, frame: empty(this.acknowledged.tick) })
      }
      this.pending = []
      this.sent = undefined
      if (this.tentative) {
        this.fallback('Could not connect to the simulation server. Kept the previous world.')
      } else {
        this.persist()
        this.set({ connection: 'lost', collaborators: [], peers: 1, error: 'Connection lost. Reconnecting…' })
        this.retry = window.setTimeout(this.retryConnection, 3500)
      }
    }
    socket.onmessage = (event) => {
      if (this.socket !== socket) return
      const msg = JSON.parse(event.data)
      if (msg.type === 'presence' || msg.type === 'departure') {
        const collaborators = this.s.collaborators.filter((peer) => peer.id !== msg.id)
        if (msg.type === 'presence')
          collaborators.push({
            id: msg.id,
            name: 'Player ' + msg.id,
            color: colors[(msg.id - 1) % colors.length],
            cursor: msg.x == null ? null : { x: msg.x, y: msg.y },
            selected: msg.selected ?? null,
          })
        this.set({ collaborators })
      } else if (msg.type === 'error') {
        if (msg.requestId && this.sent !== msg.requestId) {
          this.set({ error: msg.message })
          return
        }
        this.recover()
        if (this.tentative) return this.fallback(msg.message)
        if (this.s.revision < 0 && msg.code === 'expired')
          return this.fallback('The session expired. Continuing locally from the last confirmed change.')
        if (this.s.revision < 0 && msg.code === 'busy')
          this.retry = window.setTimeout(this.retryConnection, 3500)
        const rollback = this.sent ? this.acknowledged : undefined
        this.pending = []
        this.sent = undefined
        this.clearHistory()
        this.set({
          ...(rollback && { ...rollback, saved: this.s.saved, frame: empty(rollback.tick) }),
          error: msg.message,
          ...(this.s.mode !== 'local' && this.s.revision < 0 ? { connection: 'lost' as const } : {}),
        })
      } else if (msg.type === 'frame' && msg.revision === this.s.revision && !this.sent) {
        this.frame({ tick: msg.tick, readings: msg.readings, ms: msg.ms })
      } else if (msg.type === 'state') {
        try {
          validate(msg.board)
        } catch {
          this.fallback('The server sent an incompatible board.')
          return
        }
        const own = this.sent && this.sent === msg.requestId
        if (this.sent && !own && msg.revision === this.s.revision) {
          this.set({ peers: msg.peers })
          return
        }
        const first = this.s.revision < 0
        // After a restart an old room code may resolve to its original legacy file.
        // Never replace confirmed work with that earlier board or electrical state.
        const prior = this.reconnectRevision
        if (
          prior !== undefined &&
          (msg.revision < prior || (msg.revision === prior && msg.tick < this.s.tick))
        )
          return this.fallback(
            'The server has an older version. Continuing locally with your latest changes.',
          )
        this.reconnectRevision = undefined
        const joining = first && !!this.tentative && !!this.s.room
        const changedWhileAway =
          first && this.s.room && JSON.stringify(this.s.board) !== JSON.stringify(msg.board)
        if (!own && (joining || changedWhileAway || (!first && msg.revision !== this.s.revision))) {
          this.recover()
          this.pending = []
          this.clearHistory()
        }
        this.sent = undefined
        this.recoveryKey = undefined
        this.recoveredBoard = undefined
        this.tentative = undefined
        const keep = own && this.pending.length > 0
        const lights = msg.lights ?? (msg.revision === this.s.revision ? this.s.lights : undefined)
        this.set({
          connection: 'connected',
          id: joining ? uid() : this.s.id,
          speed: keep ? this.s.speed : (msg.speed ?? 1),
          room: msg.room,
          revision: msg.revision,
          peers: msg.peers,
          board: keep ? this.s.board : msg.board,
          running: keep ? this.s.running : msg.running,
          charges: keep ? this.s.charges : msg.charges,
          lights: keep ? this.s.lights : lights,
          tick: keep ? this.s.tick : msg.tick,
          frame: msg.revision === this.s.revision || keep ? this.s.frame : empty(msg.tick),
        })
        this.acknowledged = {
          board: msg.board,
          running: msg.running,
          mode: this.s.mode,
          id: this.s.id,
          tick: msg.tick,
          charges: msg.charges,
          lights,
          room: msg.room,
          saved: this.s.saved,
        }
        this.flush()
        if (first && this.s.mode === 'shared') this.presence(null, null)
        if (first) this.persist()
        else this.saveSoon()
      }
    }
  }
  private send(cmd: Command) {
    if (!this.socket) return
    const prev = this.pending.at(-1)
    if (
      cmd.type === 'edit' &&
      prev?.type === 'edit' &&
      !cmd.charges &&
      !prev.charges &&
      !prev.restore &&
      !cmd.restore
    )
      this.pending.pop()
    this.pending.push(cmd)
    this.flush()
  }
  private flush() {
    const socket = this.socket
    if (this.sent || !socket || socket.readyState !== WebSocket.OPEN || this.s.revision < 0) return
    const cmd = this.pending.shift()
    if (!cmd) return
    this.sent = uid()
    socket.send(
      JSON.stringify({
        ...cmd,
        revision: this.s.revision,
        requestId: this.sent,
        devices: cmd.board ? devices(cmd.board) : undefined,
      }),
    )
  }
  private update(board: Board, history?: Charges) {
    this.version++
    const charges: Charges = {},
      restore: Charges = {}
    for (const p of board.parts) {
      if (this.s.charges[p.id] !== undefined) charges[p.id] = this.s.charges[p.id]
      else if (history?.[p.id] !== undefined) charges[p.id] = restore[p.id] = history[p.id]
    }
    this.set({ board, charges, lights: undefined, error: '', frame: empty(this.s.tick) })
    this.send({
      type: 'edit',
      board,
      restore: Object.keys(restore).length ? restore : undefined,
      running: this.s.running,
    })
    this.saveSoon()
    this.schedule()
  }
  change = (board: Board, group = '') => {
    if (this.s.connection !== 'connected' || board === this.s.board) return
    try {
      validate(board)
    } catch (e) {
      this.set({ error: e instanceof Error ? e.message : 'Invalid change' })
      return
    }
    if (group === 'momentary') {
      this.update(board)
      return
    }
    if (!group || group !== this.group || performance.now() - this.groupTime > 500) {
      this.past.push({ board: released(this.s.board), charges: this.s.charges })
      if (this.past.length > 100) this.past.shift()
    }
    this.group = group
    this.groupTime = performance.now()
    this.future = []
    this.update(board)
  }
  undo = (redo = false) => {
    if (this.s.connection !== 'connected') return
    const snapshot = (redo ? this.future : this.past).pop()
    if (!snapshot) return
    this.group = ''
    ;(redo ? this.past : this.future).push({ board: released(this.s.board), charges: this.s.charges })
    this.update(snapshot.board, snapshot.charges)
  }
  run = () => {
    if (this.s.connection !== 'connected') return
    const running = !this.s.running
    this.set({ running, error: '' })
    this.send({ type: 'run', running })
    this.schedule()
    this.saveSoon()
  }
  step = () => {
    if (this.s.running || this.stepping || this.s.connection !== 'connected') return
    if (this.s.mode === 'local') this.stepping = true
    this.set({ error: '' })
    this.send({ type: 'step' })
    this.schedule()
  }
  reset = () => {
    if (this.s.connection !== 'connected') return
    this.version++
    this.stepping = false
    this.set({ tick: 0, frame: empty(), charges: {}, lights: undefined, error: '' })
    this.send({ type: 'edit', board: this.s.board, charges: {}, running: this.s.running })
    this.saveSoon()
    this.schedule()
  }
  dismiss = () => this.set({ error: '' })
}

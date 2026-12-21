import { devices, released } from '../board'
import { feedbackOf, initial, newerCopy, save, uid, validate, world, type Mode, type World } from '../worlds'
import type { Board, Charges, Frame } from '../types'

type State = World & {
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
  type: 'edit' | 'run' | 'step'
  board?: Board
  running?: boolean
  charges?: Charges
}
const empty = (tick = 0): Frame => ({ tick, readings: {}, ms: 0 })
const stateOf = (w: World): State => ({
  ...w,
  lights: w.lights,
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
  private recoveryKey?: string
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
  constructor(item = initial()) {
    this.s = stateOf(item)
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
  persist = () => {
    window.clearTimeout(this.saveTimer)
    this.saveTimer = undefined
    const { board, running, mode, id, tick, charges, lights, room, saved } = this.s
    if (this.sent) {
      this.recover()
      return
    }
    if (this.tentative || (mode !== 'local' && (!room || this.s.connection !== 'connected'))) return
    try {
      const snapshot = { board, running, mode, id, tick, charges, lights, room, saved }
      if (mode === 'local' && newerCopy(snapshot)) {
        snapshot.id = uid()
        snapshot.board = { ...board, title: board.title.slice(0, 235) + ' (tab copy)' }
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
    if (!this.sent || !this.acknowledged || this.acknowledged.board === this.s.board) return
    const { board, charges, lights, tick } = this.s
    const copy = world({ ...board, title: board.title.slice(0, 234) + ' (recovered)' })
    this.recoveryKey ??= copy.id
    try {
      save({ ...copy, id: this.recoveryKey, running: false, charges, lights, tick }, false)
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
        this.due = performance.now() + 50
        const d = this.workerVersion !== this.version ? devices(this.s.board) : undefined
        this.workerVersion = this.version
        this.worker.postMessage({ version: this.version, devices: d, charges: this.s.charges, lights: this.s.lights })
      },
      Math.max(0, this.due - performance.now()),
    )
  }
  stop() {
    this.persist()
    window.clearTimeout(this.timer)
    window.clearTimeout(this.retry)
    window.clearTimeout(this.watchdog)
    this.acknowledged = undefined
    this.recoveryKey = undefined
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
    this.stop()
    this.clearHistory()
    this.set(stateOf(item))
    this.start()
  }
  switchMode(mode: Mode, room?: string) {
    if (mode === this.s.mode && !room && this.s.connection === 'connected') return
    const prior = this.tentative ?? this.s
    this.stop()
    this.clearHistory()
    const board = released(prior.board)
    const w = {
      ...world(board),
      mode,
      room,
      charges: prior.charges,
      lights: board === prior.board ? prior.lights : undefined,
      tick: prior.tick,
      running: prior.running,
    }
    if (mode !== 'local') this.tentative = prior
    this.set(stateOf(w))
    this.start()
  }
  retryConnection = () => {
    const prior = this.tentative
    const current = this.s
    this.stop()
    this.tentative = prior
    this.set({ connection: 'loading', error: '', revision: -1, room: current.room })
    this.start()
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
      if (this.acknowledged && this.sent)
        this.set({ ...this.acknowledged, frame: empty(this.acknowledged.tick) })
      this.pending = []
      this.sent = undefined
      if (this.tentative) {
        const previous = this.tentative
        this.tentative = undefined
        this.open(previous)
        this.set({ error: 'Could not connect to the simulation server. Kept the previous world.' })
      } else {
        this.set({ connection: 'lost', error: 'Connection lost. Reconnecting…' })
        this.retry = window.setTimeout(this.retryConnection, 3500)
      }
    }
    socket.onmessage = (event) => {
      if (this.socket !== socket) return
      const msg = JSON.parse(event.data)
      if (msg.type === 'error') {
        this.recover()
        if (this.tentative) this.open(this.tentative)
        this.pending = []
        this.sent = undefined
        this.clearHistory()
        this.set({
          error: msg.message,
          ...(this.s.mode !== 'local' && this.s.revision < 0 ? { connection: 'lost' as const } : {}),
        })
      } else if (msg.type === 'frame' && msg.revision === this.s.revision && !this.sent) {
        this.frame({ tick: msg.tick, readings: msg.readings, ms: msg.ms })
      } else if (msg.type === 'state') {
        try {
          validate(msg.board)
        } catch {
          if (this.tentative) this.open(this.tentative)
          else this.switchMode('local')
          this.set({ error: 'The server sent an incompatible board.' })
          return
        }
        const own = this.sent && this.sent === msg.requestId
        if (this.sent && !own && msg.revision === this.s.revision) {
          this.set({ peers: msg.peers })
          return
        }
        if (!own && msg.revision !== this.s.revision) {
          this.recover()
          this.pending = []
          this.clearHistory()
        }
        const first = this.s.revision < 0
        this.sent = undefined
        this.recoveryKey = undefined
        this.tentative = undefined
        const keep = own && this.pending.length > 0
        const lights = msg.revision === this.s.revision ? this.s.lights : undefined
        this.set({
          connection: 'connected',
          room: msg.room,
          revision: msg.revision,
          peers: msg.peers,
          board: keep ? this.s.board : msg.board,
          running: keep ? this.s.running : msg.running,
          charges: msg.charges,
          lights,
          tick: msg.tick,
          frame: msg.revision === this.s.revision ? this.s.frame : empty(msg.tick),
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
          saved: Date.now(),
        }
        this.flush()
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

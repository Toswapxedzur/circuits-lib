import { structure } from '../projectChanges'
import { isPivotBody } from '../studTypes'
import { receiveCables } from '../cables'
import { clientDevices, devices, released } from '../board'
import { blockedEdit } from '../clearance'
import { settleMounts } from '../mounts'
import type { PlayerPose } from '../player'
import { reconcile, validateRuntime } from '../worldModel'
import {
  design,
  feedbackOf,
  initial,
  newerCopy,
  save,
  uid,
  validate,
  world,
  type Mode,
  type World,
} from '../worlds'
import type { Board, Charges, Frame, PhysicalState, Part } from '../types'

export const speeds = [0.25, 0.5, 1, 2, 4]
const colors = ['#62d9ee', '#ffc36e', '#fd94bb', '#86e4a3', '#b2a1ff', '#8abaff']
type Cursor = { x: number; y: number } | null
function samePose(a: PlayerPose | undefined, b: PlayerPose | undefined) {
  return (
    a === b ||
    (!!a &&
      !!b &&
      a.x === b.x &&
      a.y === b.y &&
      a.z === b.z &&
      a.yaw === b.yaw &&
      a.pitch === b.pitch &&
      a.skin === b.skin &&
      a.flying === b.flying)
  )
}
export type Collaborator = {
  id: number
  name: string
  color: string
  cursor: Cursor
  selected: string | null
  player?: PlayerPose
}
type StorageHooks = {
  design?: () => Board
  save: (w: World) => void
  recover: (w: World) => void
}
type State = World & {
  speed: number
  collaborators: Collaborator[]
  frame: Frame & { preview?: Frame['readings'] }
  connection: 'loading' | 'connected' | 'lost'
  peers: number
  error: string
  storageError: boolean
  undo: boolean
  redo: boolean
  revision: number
}
type Snapshot = Pick<World, 'board' | 'charges'> & { authored?: Board }
type Command = {
  restore?: Charges
  type: 'edit' | 'run' | 'step' | 'speed'
  speed?: number
  board?: Board
  running?: boolean
  charges?: Charges
  runtime?: PhysicalState
}
const empty = (tick: number, runtime?: PhysicalState): Frame => ({ tick, runtime, readings: {}, ms: 0 })
// An optical edit retraces the scene with the last solved emitter drive. Keep
// this out of instruments, history, simulation feedback and saved snapshots.
import { network } from '../net'
function editedFrame(s: State, board: Board, runtime?: PhysicalState): State['frame'] {
  const result: State['frame'] = empty(s.tick, runtime)
  const readings = s.frame.preview ?? s.frame.readings
  if (
    !s.tick ||
    board.mode !== '3d' ||
    s.board.mode !== '3d' ||
    s.board.temperature !== board.temperature ||
    !Object.keys(readings).length
  )
    return result
  const plan = (b: Board, r?: PhysicalState) =>
    devices({ ...b, runtime: r }, false, false).filter((d) => d.kind !== 'NONE')
  const next = plan(board, runtime)
  const emitters = next.filter((d) => d.emitter && readings[d.id])
  if (emitters.length) {
    const previous = network(plan(s.board, s.runtime)),
      current = network(next)
    const same = emitters.filter((d) => previous(d.id) === current(d.id))
    if (same.length) result.preview = Object.fromEntries(same.map((d) => [d.id, readings[d.id]]))
  }
  return result
}
const hasBodies = (board: Board, runtime?: PhysicalState) =>
  board.mode === '3d' &&
  board.parts.some(
    (p) =>
      p.loose ||
      p.grab ||
      p.ejected ||
      isPivotBody(p) ||
      (['wire', 'audio', 'jumper'].includes(p.model) && (runtime?.cords?.[p.id] ?? 0) < 48),
  )
function stateOf(w: World): State {
  const runtime = w.board.mode === '3d' ? w.runtime : undefined
  return {
    ...w,
    frozen: (!w.running && w.frozen) || undefined,
    board: design(w.board),
    runtime,
    lights: w.lights,
    room: w.room,
    speed: 1,
    collaborators: [],
    frame: empty(w.tick, runtime),
    peers: 1,
    connection: 'loading',
    error: '',
    undo: false,
    redo: false,
    revision: -1,
    storageError: false,
  }
}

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
  // Grab targets change the next force, but an in-flight step still belongs
  // to this scene. Other edits invalidate all earlier worker replies.
  private minimumVersion = 0
  private lastGrab?: Board
  private workerVersion = -1
  private busy = false
  private stepping = false
  private moving = false
  private sent?: string
  private pending: Command[] = []
  // Keep initial values for newly placed controls until the server has
  // acknowledged the whole edit queue, even if operated in the meantime.
  private pendingDesign?: Board
  private past: Snapshot[] = []
  private future: Snapshot[] = []
  private group = ''
  private groupTime = 0
  private tentative?: World
  private presenceTimer?: number
  private presenceMessage = ''
  private pointer: { x?: number; y?: number; selected?: string } = {}
  private localPlayer?: PlayerPose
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
    const { running, mode, id, tick, charges, room, saved, runtime } = source
    const board = released(source.board)
    const lights = board === source.board ? source.lights : undefined
    return {
      board,
      running,
      ...(source.frozen && { frozen: true }),
      mode,
      id,
      tick,
      charges,
      lights,
      room,
      saved,
      runtime,
    }
  }
  // Keep tentative edits separate from the last confirmed simulation state.
  snapshot = () => this.checkpoint(this.tentative ?? (this.sent ? this.acknowledged : undefined) ?? this.s)

  persist = () => {
    if (this.sent) {
      this.recover()
      return
    }
    if (this.tentative || (this.s.mode !== 'local' && (!this.s.room || this.s.connection !== 'connected')))
      return
    try {
      const snapshot = this.snapshot()
      if (this.storage) {
        if (this.pendingDesign) snapshot.board = structure(this.pendingDesign, snapshot.board)
        this.storage.save(snapshot)
        this.pendingDesign = undefined
        if (this.s.storageError) this.set({ storageError: false })
      } else if (snapshot.mode === 'local' && newerCopy(snapshot)) {
        // Legacy standalone worlds have no branch graph. Leave both the
        // saved world and the local editor intact on a stale write.
        this.set({ storageError: true })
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
    const live = this.pendingDesign ? structure(this.pendingDesign, this.s.board) : this.s.board
    const board = structure(this.acknowledged.board, live)
    if (board === this.acknowledged.board) return
    const copy = world({ ...board, title: board.title.slice(0, 234) + ' (recovered)' })
    this.recoveryKey ??= copy.id
    try {
      const recovered = { ...copy, id: this.recoveryKey, running: false }
      if (this.storage) this.storage.recover(recovered)
      else save(recovered, false)
      this.recoveredBoard = this.s.board
    } catch {
      this.set({ storageError: true })
    }
  }
  private clearHistory() {
    this.pendingDesign = undefined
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
    this.moving = hasBodies(this.s.board, this.s.runtime)
    this.set({ connection: 'connected' })
    this.schedule()
  }
  private spawn() {
    let lighting: Frame['lighting']
    const worker = (this.worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }))
    worker.onerror = () =>
      worker === this.worker && this.fail('Could not load ngspice. Check the offline cache or reconnect.')
    worker.onmessage = ({ data }) => {
      if (worker !== this.worker) return
      window.clearTimeout(this.watchdog)
      this.busy = false
      if (data.version < this.minimumVersion) {
        this.schedule()
        return
      }
      if (data.error) {
        this.fail(data.error)
        return
      }
      if (data.released && (data.physics || this.s.running || this.stepping)) {
        // During a solve only hand targets can advance without invalidating
        // its version. Keep the latest pointer (including a pointer-up).
        const current = new Map(this.s.board.parts.map((p) => [p.id, p]))
        const board: Board = {
          ...data.released,
          parts: data.released.parts.map((p: Part) => ({ ...p, grab: current.get(p.id)?.grab })),
        }
        this.past.push(this.historySnapshot())
        if (this.past.length > 100) this.past.shift()
        this.future = []
        this.group = ''
        this.set({ board, runtime: data.runtime })
        if (this.storage) this.persist()
      }
      if (data.cables?.length) receiveCables(this.s.board, data.cables)
      if (data.physics) {
        this.moving = data.moving || data.version !== this.version
        this.physics(data.runtime)
      } else {
        if (!this.s.running && !this.stepping) return
        if (this.stepping) this.moving = hasBodies(this.s.board, data.runtime)
        this.stepping = false
        const runtime = this.s.board.mode === '3d' ? data.runtime : undefined
        lighting = data.light ?? lighting
        this.frame({ lighting, ms: data.ms, tick: this.s.tick + 1, readings: data.readings, runtime })
      }
      this.schedule()
    }
  }
  private frame(frame: Frame) {
    // A disconnected or tripped capacitor has no output edge. It retains
    // its charge until it is reconnected, removed or explicitly reset.
    const { charges, lights } = feedbackOf(frame)
    const committed = {
      tick: frame.tick,
      runtime: frame.runtime,
      lights,
      charges: { ...this.s.charges, ...charges },
    }
    if (this.acknowledged) this.acknowledged = { ...this.acknowledged, ...committed }
    this.set({ frame, ...committed })
  }
  // A design opened at rest can settle without advancing the electrical clock.
  private physics(runtime: PhysicalState) {
    if (this.acknowledged) this.acknowledged = { ...this.acknowledged, runtime }
    this.set({ runtime, frame: { ...this.s.frame, lighting: undefined, runtime } })
  }
  private fail(error: string) {
    window.clearTimeout(this.watchdog)
    this.worker?.terminate()
    this.worker = undefined
    this.workerVersion = -1
    this.stepping = this.busy = false
    this.set({ error, running: false, frame: empty(this.s.tick, this.s.runtime) })
  }
  private due = 0
  private schedule() {
    window.clearTimeout(this.timer)
    const physics = !this.s.running && !this.stepping
    if (this.s.mode !== 'local' || this.busy || (physics && !this.moving)) return
    if (physics && this.s.frozen) return
    if (!this.worker) this.spawn()
    this.timer = window.setTimeout(
      () => {
        if (!this.worker) return
        this.busy = true
        this.watchdog = window.setTimeout(
          () => this.fail('ngspice stopped responding. Check the circuit and try Run again.'),
          30000,
        )
        this.due = performance.now() + (physics ? 50 : 50 / this.s.speed)
        const configure = this.workerVersion !== this.version
        this.workerVersion = this.version
        this.worker.postMessage({
          version: this.version,
          physics,
          render: true,
          ...(configure && {
            board: this.s.board,
            runtime: this.s.runtime,
            readings: this.s.frame.readings,
          }),
          charges: this.s.charges,
          lights: this.s.lights,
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
    window.clearTimeout(this.presenceTimer)
    this.presenceTimer = undefined
    this.presenceMessage = ''
    this.pointer = {}
    this.localPlayer = undefined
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
    this.pendingDesign = undefined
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
    this.pointer = { x: point?.x, y: point?.y, selected: selected ?? undefined }
    this.queuePresence()
  }
  player = (pose: PlayerPose) => {
    if (this.s.mode !== 'shared' || this.s.connection !== 'connected' || samePose(this.localPlayer, pose))
      return
    // The movement controller may reuse its mutable pose between frames.
    const { x, y, z, yaw, pitch, skin, flying } = pose
    this.localPlayer = { x, y, z, yaw, pitch, skin, flying }
    this.queuePresence()
  }
  // Publish a single complete sample even when pointer and movement events interleave.
  private queuePresence() {
    if (this.presenceTimer !== undefined) return
    this.presenceTimer = window.setTimeout(() => {
      this.presenceTimer = undefined
      if (this.socket?.readyState !== WebSocket.OPEN) return
      const message = JSON.stringify({ type: 'presence', ...this.pointer, player: this.localPlayer })
      if (message === this.presenceMessage) return
      this.presenceMessage = message
      this.socket.send(message)
    }, 50)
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
                devices: clientDevices(s.board),
                charges: s.charges,
                lights: s.lights,
                runtime: s.runtime,
                speed: s.speed,
                tick: s.tick,
                running: s.running,
                frozen: s.frozen,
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
        const rollback = this.acknowledged
        this.set({ ...rollback, saved: this.s.saved, frame: empty(rollback.tick, rollback.runtime) })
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
    const supersededGrabs = new Set<string>()
    socket.onmessage = (event) => {
      if (this.socket !== socket) return
      const msg = JSON.parse(event.data)
      if (msg.type === 'presence' || msg.type === 'departure') {
        const peers = this.s.collaborators
        const index = peers.findIndex((peer) => peer.id === msg.id)
        if (msg.type === 'departure') {
          if (index >= 0) this.set({ collaborators: peers.filter((peer) => peer.id !== msg.id) })
          return
        }
        const prior = peers[index]
        const selected = msg.selected ?? null
        if (
          prior &&
          prior.cursor?.x === msg.x &&
          prior.cursor?.y === msg.y &&
          prior.selected === selected &&
          samePose(prior.player, msg.player)
        )
          return
        const collaborators = peers.slice()
        collaborators[index < 0 ? peers.length : index] = {
          id: msg.id,
          name: 'Player ' + msg.id,
          color: colors[(msg.id - 1) % colors.length],
          cursor: msg.x == null ? null : { x: msg.x, y: msg.y },
          selected,
          player: msg.player,
        }
        this.set({ collaborators })
      } else if (msg.type === 'error') {
        if (supersededGrabs.delete(msg.requestId)) return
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
          ...(rollback && {
            ...rollback,
            saved: this.s.saved,
            frame: empty(rollback.tick, rollback.runtime),
          }),
          error: msg.message,
          ...(this.s.mode !== 'local' && this.s.revision < 0 ? { connection: 'lost' as const } : {}),
        })
      } else if (msg.type === 'frame' || msg.type === 'physics') {
        if (this.sent || msg.revision !== this.s.revision || msg.tick < this.s.tick) return
        if (msg.type === 'physics') {
          if (!this.s.running && msg.tick === this.s.tick && msg.runtime) this.physics(msg.runtime)
          return
        }
        this.frame({ tick: msg.tick, readings: msg.readings, ms: msg.ms, runtime: msg.runtime })
      } else if (msg.type === 'state') {
        const sameRevision = msg.revision === this.s.revision
        if (msg.revision < this.s.revision || (sameRevision && msg.tick < this.s.tick)) return
        let board: Board
        try {
          board = design(msg.board)
          validate(board)
          validateRuntime(board, msg.runtime)
        } catch {
          this.fallback('The server sent an incompatible board.')
          return
        }
        const own = this.sent && this.sent === msg.requestId
        if (this.sent && !own && sameRevision) {
          this.set({ peers: msg.peers })
          return
        }
        // A membership update keeps the same design. Preserve the reference so
        // a paused body can continue updating the recorder's current sample.
        if (sameRevision) board = this.s.board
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
          first && this.s.room && JSON.stringify(this.s.board) !== JSON.stringify(board)
        let retry: Board | undefined
        // The server can break a joint while a drag is in flight. Rebase
        // only our changed hands (including pointer-up) on its new layout.
        if (
          msg.released &&
          !own &&
          !first &&
          !sameRevision &&
          this.sent &&
          this.s.board === this.lastGrab &&
          !this.pendingDesign &&
          this.acknowledged &&
          this.pending.every((c) => c.type === 'edit' && !!c.board && !c.restore)
        ) {
          const priorHands = new Map(this.acknowledged.board.parts.map((p) => [p.id, p.grab]))
          const hands = new Map(
            this.s.board.parts
              .filter((p) => JSON.stringify(p.grab) !== JSON.stringify(priorHands.get(p.id)))
              .map((p) => [p.id, p.grab]),
          )
          supersededGrabs.add(this.sent)
          this.pending = []
          retry = {
            ...board,
            parts: board.parts.map((p) => (hands.has(p.id) ? { ...p, grab: hands.get(p.id) } : p)),
          }
        }
        if (!own && !retry && (joining || changedWhileAway || (!first && !sameRevision))) {
          this.recover()
          this.pending = []
          this.clearHistory()
        }
        this.sent = undefined
        this.recoveryKey = undefined
        this.recoveredBoard = undefined
        this.tentative = undefined
        const keep = own && this.pending.length > 0
        const lights = msg.lights ?? (sameRevision ? this.s.lights : undefined)
        this.set({
          connection: 'connected',
          id: joining ? uid() : this.s.id,
          speed: keep ? this.s.speed : (msg.speed ?? 1),
          room: msg.room,
          revision: msg.revision,
          peers: msg.peers,
          board: keep ? this.s.board : board,
          running: keep ? this.s.running : msg.running,
          frozen: keep ? this.s.frozen : msg.frozen || undefined,
          charges: keep ? this.s.charges : msg.charges,
          lights: keep ? this.s.lights : lights,
          runtime: keep ? this.s.runtime : msg.runtime,
          tick: keep ? this.s.tick : msg.tick,
          frame: keep
            ? this.s.frame
            : (sameRevision || (own && this.lastGrab === this.s.board)) && msg.tick === this.s.tick
              ? { ...this.s.frame, runtime: msg.runtime }
              : !first && msg.tick === this.s.tick
                ? editedFrame(this.s, board, msg.runtime)
                : empty(msg.tick, msg.runtime),
        })
        this.acknowledged = {
          board,
          running: msg.running,
          frozen: msg.frozen || undefined,
          mode: this.s.mode,
          id: this.s.id,
          tick: msg.tick,
          charges: msg.charges,
          lights,
          runtime: msg.runtime,
          room: msg.room,
          saved: this.s.saved,
        }
        // A later command (even pause) may never be acknowledged. Preserve
        // the confirmed structure before sending the next command.
        if (keep && this.pendingDesign && this.storage) {
          try {
            this.storage.save({ ...this.acknowledged, board: structure(this.pendingDesign, board) })
          } catch {
            this.set({ storageError: true })
          }
        }
        this.flush()
        if (first && this.s.mode === 'shared') this.presence(null, null)
        if (first || (!this.sent && (!sameRevision || this.pendingDesign))) this.persist()
        if (retry) this.change(retry, 'grab')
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
        devices: cmd.board ? clientDevices(cmd.board) : undefined,
      }),
    )
  }
  private update(board: Board, history?: Charges) {
    if (this.s.mode !== 'local' && this.storage?.design)
      this.pendingDesign = structure(this.pendingDesign ?? this.storage.design(), board)
    this.minimumVersion = ++this.version
    const charges: Charges = {},
      restore: Charges = {}
    for (const p of board.parts) {
      if (this.s.charges[p.id] !== undefined) charges[p.id] = this.s.charges[p.id]
      else if (history?.[p.id] !== undefined) charges[p.id] = restore[p.id] = history[p.id]
    }
    const runtime = board.mode === '3d' ? reconcile(board, this.s.runtime, this.s.board) : undefined
    this.moving = hasBodies(board, runtime)
    this.set({
      board,
      charges,
      runtime,
      lights: undefined,
      error: '',
      frame: editedFrame(this.s, board, runtime),
    })
    this.send({
      type: 'edit',
      board,
      restore: Object.keys(restore).length ? restore : undefined,
      running: this.s.running,
    })
    // Persist accepted design edits immediately. Simulation frames,
    // settling physics and run/pause never schedule background writes.
    if (this.s.mode === 'local' && this.storage) this.persist()
    this.schedule()
  }
  // Read the latest board here. A short tap or a blur can end before the
  // next React render, and the release must not replay a stale board.
  crank = (id: string, rate: number) => {
    const { board } = this.s
    const part = board.parts.find((p) => p.id === id)
    if (!part || part.model !== 'generator' || board.mode !== '3d') return
    if (rate ? part.loose || (part.cranking && part.control === rate) : !part.cranking) return
    const next = { ...part, control: rate, cranking: rate ? (true as const) : undefined }
    this.change({ ...board, parts: board.parts.map((p) => (p === part ? next : p)) }, 'momentary')
  }
  private historySnapshot(): Snapshot {
    return {
      board: released(this.s.board),
      charges: this.s.charges,
      authored: this.pendingDesign ?? this.storage?.design?.(),
    }
  }
  change = (board: Board, group = '') => {
    if (this.s.connection !== 'connected' || board === this.s.board) return
    board = design(board)
    try {
      if (board.mode === '3d' && group !== 'grab') {
        board = settleMounts(board, this.s.board)
        // Test the same pose that the solver will receive. A moved hinge
        // can still have a runtime body at its previous position.
        const runtime = this.s.runtime && reconcile(board, this.s.runtime, this.s.board)
        if (blockedEdit({ ...board, runtime }, this.s.board)) throw Error('This space is occupied')
      }
      validate(board)
    } catch (e) {
      this.set({ error: e instanceof Error ? e.message : 'Invalid change' })
      return
    }
    if (group === 'grab') {
      this.lastGrab = board
      this.version++
      this.moving = true
      this.set({ board })
      this.send({ type: 'edit', board, running: this.s.running })
      this.schedule()
      return
    }
    if (group === 'momentary') {
      this.update(board)
      return
    }
    if (!group || group !== this.group || performance.now() - this.groupTime > 500) {
      this.past.push(this.historySnapshot())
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
    ;(redo ? this.past : this.future).push(this.historySnapshot())
    // Reinsert deleted devices with their authored initial state. A switch
    // operated just before deletion must not turn on permanently after undo.
    let board = snapshot.board
    if (snapshot.authored) {
      const current = new Set(this.s.board.parts.map((p) => p.id))
      const missing = snapshot.authored.parts.filter((p) => !current.has(p.id))
      if (missing.length) board = structure({ ...snapshot.authored, parts: missing }, board)
    }
    this.update(board, snapshot.charges)
  }
  run = () => {
    if (this.s.connection !== 'connected') return
    const running = !this.s.running
    // An in-flight solve advances worker-owned motion even if its reply is
    // discarded. On resume reconfigure it from the last accepted tick.
    if (!running && this.busy) this.minimumVersion = ++this.version
    // An explicit pause freezes motion between single steps, even across edits.
    if (!running) this.moving = hasBodies(this.s.board, this.s.runtime)
    this.stepping = false
    this.set({ running, frozen: !running || undefined, error: '' })
    this.send({ type: 'run', running })
    this.schedule()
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
    this.minimumVersion = ++this.version
    this.stepping = false
    const runtime = this.s.board.mode === '3d' ? reconcile(this.s.board) : undefined
    this.moving = hasBodies(this.s.board, runtime)
    this.set({ tick: 0, frame: empty(0, runtime), charges: {}, runtime, lights: undefined, error: '' })
    this.send({ type: 'edit', board: this.s.board, charges: {}, runtime, running: this.s.running })
    this.schedule()
  }
  dismiss = () => this.set({ error: '' })
}

import { t } from '../i18n'
import { released } from '../board'
import type { Board, Frame, Reading } from '../types'
import type { World } from '../worlds'

export const tickMs = 50
export const seconds = (tick: number) => ((tick * tickMs) / 1000).toFixed(2)

export const units = { voltage: 'V', current: 'mA', power: 'mW', charge: 'mC', light: '%' }
export type Quantity = keyof typeof units

export function measure(r: Reading | undefined, quantity: Quantity) {
  if (!r) return
  switch (quantity) {
    case 'voltage':
      return r.voltage
    case 'current':
      return r.current * 1000
    case 'power':
      return r.voltage * r.current * 1000
    case 'charge':
      return r.charge == null ? undefined : r.charge * 1000
    case 'light':
      return r.light == null ? undefined : r.light * 100
  }
}

// Session publishes immutable boards, charge maps and frames. Share them across
// ticks, but never retain the connection or invite in a recording.
export type Sample = Pick<World, 'id' | 'board' | 'tick' | 'charges' | 'lights' | 'runtime'> &
  Pick<Frame, 'readings'>
type State = World & { frame: Frame }

export class Recorder {
  readonly live: Sample[] = []
  readonly tape: Sample[] = []
  recording = false
  private endReason: 'world' | 'time' | 'full' | undefined
  get ended() {
    switch (this.endReason) {
      case 'world':
        return t('Recording ended when the world changed.', '设计已切换，记录已停止。')
      case 'time':
        return t('Recording ended when the world or time changed.', '设计或仿真时间已变更，记录已停止。')
      case 'full':
        return t('Recording full. Export it before recording again.', '记录已满。请先导出再继续记录。')
      default:
        return ''
    }
  }
  private previous?: Frame
  private sourceId?: string
  private liveParts = 0
  private tapeParts = 0

  disconnect() {
    this.previous = undefined
    this.live.length = this.liveParts = 0
    if (this.recording) this.stop('world')
  }

  capture({ id, board, tick, charges, lights, runtime, frame }: State) {
    if ((this.previous === frame && id === this.sourceId) || frame.tick !== tick) return
    if (this.sourceId && this.sourceId !== id) {
      this.disconnect()
      this.tape.length = this.tapeParts = 0
      this.endReason = undefined
    }
    this.previous = frame
    this.sourceId = id
    const last = this.live.at(-1)
    if (last && tick < last.tick) {
      this.live.length = this.liveParts = 0
      if (this.recording) this.stop('time')
    } else if (last?.tick === tick) {
      // Gravity can advance on a paused electrical tick. Keep one sample
      // at the latest pose, without pairing a new design with old meters.
      // A new server revision (e.g. Pause) replays an equal design and
      // readings in freshly deserialized objects before streaming poses.
      const motion =
        runtime !== last.runtime &&
        (board === last.board || JSON.stringify(board) === JSON.stringify(last.board)) &&
        (frame.readings === last.readings || JSON.stringify(frame.readings) === JSON.stringify(last.readings))
      if (!motion && Object.keys(last.readings).length) return
      this.liveParts -= this.live.pop()!.board.parts.length
      if (this.recording && this.tape.at(-1) === last) this.tapeParts -= this.tape.pop()!.board.parts.length
    }

    const sample = { id, board, tick, charges, lights, runtime, readings: frame.readings }
    this.live.push(sample)
    this.liveParts += board.parts.length
    while (this.live.length > 600 || this.liveParts > 120000)
      this.liveParts -= this.live.shift()!.board.parts.length
    if (this.recording) this.append(sample)
  }

  private append(sample: Sample) {
    if (this.tape.length >= 3600 || this.tapeParts + sample.board.parts.length > 240000) {
      this.stop('full')
      return
    }
    this.tape.push(sample)
    this.tapeParts += sample.board.parts.length
  }

  start() {
    this.tape.length = this.tapeParts = 0
    this.endReason = undefined
    this.recording = true
    const last = this.live.at(-1)
    if (last) this.append(last)
  }

  stop(reason?: Recorder['endReason']) {
    this.recording = false
    this.endReason = reason
  }
}

type RewindState = World & { connection: string }

export function rewindTarget(
  current: RewindState,
  sample: Sample,
  readOnly: boolean,
  canSwitch: boolean,
): World | undefined {
  if (
    readOnly ||
    !canSwitch ||
    current.running ||
    current.connection !== 'connected' ||
    current.mode !== 'local' ||
    current.id !== sample.id ||
    sample.tick >= current.tick
  )
    return
  const board = released(sample.board)
  return {
    id: current.id,
    saved: current.saved,
    mode: 'local',
    running: false,
    tick: sample.tick,
    board,
    runtime: sample.runtime,
    charges: sample.charges,
    lights: board === sample.board ? sample.lights : undefined,
  }
}

export function experimentJSON(samples: Sample[]) {
  const boards = new Map<Board, number>()
  const frames = samples.map(({ board, tick, charges, lights, runtime, readings }) => {
    if (!boards.has(board)) boards.set(board, boards.size)
    return { tick, board: boards.get(board), charges, lights, runtime, readings }
  })
  return JSON.stringify({ format: 'circuitslib-experiment-1', tickMs, boards: [...boards.keys()], frames })
}

function cell(text: string) {
  return '"' + (/^[=+@-]/.test(text) ? "'" : '') + text.replaceAll('"', '""') + '"'
}

export function measurementsCSV(samples: Sample[]) {
  const rows = ['tick,time_s,part_id,model,voltage_V,current_A,power_W,charge_C,light_fraction']
  for (const { board, tick, readings } of samples) {
    const models = new Map(board.parts.map((p) => [p.id, p.model]))
    for (const [id, r] of Object.entries(readings)) {
      const model = models.get(id.split('~')[0])
      if (!model) continue
      if (!r) continue
      rows.push(
        [
          tick,
          seconds(tick),
          cell(id),
          cell(model),
          r.voltage,
          r.current,
          r.voltage * r.current,
          r.charge,
          r.light,
        ].join(','),
      )
    }
  }
  return rows.join('\r\n') + '\r\n'
}

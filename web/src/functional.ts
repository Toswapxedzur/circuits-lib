import type { Board, Device, Part, Readings } from './types'

// The audio lead connects the first and last snaps of its host. Use these
// as OUT and GND, including on the three-pin radio. No virtual nodes.
const pins: Record<string, readonly string[]> = {
  speaker: ['+', '−'],
  piezo: ['+', '−'],
  radio: ['OUT', '+', 'GND'],
  amp: ['OUT', '+', 'IN', 'BOOST', 'GND'],
  recording: ['OUT', '+', 'IN', 'REC', 'GND'],
  music: ['OUT', '+', 'PLAY', 'ALT', 'GND'],
  alarm: ['OUT', '+', 'PLAY', 'ALT', 'GND'],
  space: ['OUT', '+', 'PLAY', 'ALT', 'GND'],
  ic: ['OUT', '+', 'A', 'B', 'INV', 'GND'],
  digit: ['+', '1', '2', '4', '8', 'BCD', 'GND'],
}
export const functionalPins = (model: string) => (Object.hasOwn(pins, model) ? pins[model] : undefined)
// The piezo retains the user-editable resistor already in the catalog.
export const isFunctional = (model: string) => model !== 'piezo' && !!functionalPins(model)
export const soundModel = (model: string) => model !== 'ic' && model !== 'digit' && !!functionalPins(model)
const clamp = (n: number) => Math.max(0, Math.min(1, n))
type State = Record<string, number>

export function functionalDevices(board: Board, p: Part, xz: number[]): Device[] {
  const { id, model } = p
  const labels = pins[model]
  const ground = labels.length - 1
  const branch = (r: number, a: number, b = ground, suffix = ''): Device => ({
    id: suffix ? id + '~' + suffix : id,
    xz: [xz[2 * a], xz[2 * a + 1], xz[2 * b], xz[2 * b + 1]],
    kind: 'RESISTOR',
    params: [r],
  })
  if (model === 'speaker') return [branch(32, 0)]
  const digit = model === 'digit'
  const supply = digit ? 0 : 1
  const result = [branch(digit ? 330 : 1000, supply)]
  for (let i = supply + 1; i < ground; i++) result.push(branch(1e6, i, ground, labels[i].toLowerCase()))
  if (digit) return result

  // Supply-fed output stage. The previous tick sets the target voltage
  // fraction. A short or speaker load changes both output and supply current.
  // A disconnected module can never supply energy from a stale checkpoint.
  const state = board.runtime?.instruments?.[id]
  const ratio = clamp(state?.output ?? 0)
  const resistance = model === 'amp' ? 16 : 100
  if (state?.active && ratio > 0) result.push(branch(resistance / Math.max(1e-6, ratio), supply, 0, 'out_in'))
  result.push(branch(state?.active ? resistance / Math.max(1e-6, 1 - ratio) : 1e6, 0, ground, 'out'))
  return result
}

export function digitFrame(p: Part, readings: Readings) {
  const high = (key: string) => (readings[p.id + '~' + key]?.voltage ?? 0) >= 1.5
  if ((readings[p.id]?.voltage ?? 0) < 1.5) return '$digit_off'
  const value = high('bcd')
    ? [1, 2, 4, 8].reduce((sum, n) => sum + (high(String(n)) ? n : 0), 0)
    : Math.round((p.control ?? 8 / 9) * 9)
  return value > 9 ? '$digit_off' : 'digit_' + value
}

export const amplifierGain = (p: Part) => 1 + Math.round(99 * (p.control ?? 0.19))
export const radioChannel = (p: Part) => 1 + Math.round(2 * (p.control ?? 0))
const melody = [262, 330, 392, 523, 494, 392, 330, 294]

// The electrical clock is 20 Hz. OUT carries a slow control envelope,
// never an aliased audio carrier. The optional monitor synthesizes tones
// locally and never sends or captures audio.
export function stepFunctional(board: Board, p: Part, readings: Readings): State {
  const { id, model } = p
  const old = board.runtime?.instruments?.[id] ?? {}
  const voltage = readings[id]?.voltage ?? 0
  const input = (key: string) => readings[id + '~' + key]?.voltage ?? 0
  const high = (key: string) => input(key) >= 1.5
  const active = Number(voltage >= 1.5)
  const tick = active ? (Math.floor(Math.abs(old.tick ?? 0)) + 1) % 1200 : 0
  if (model === 'speaker') {
    // A passive coil clicks on a step and is silent under steady DC.
    const delta = Math.abs(voltage - (old.voltage ?? 0))
    return {
      voltage: Math.max(-1e12, Math.min(1e12, voltage)),
      tone: delta >= 0.05 ? 350 : 0,
      level: clamp(delta / 3),
    }
  }
  if (model === 'piezo') return { tick, tone: active * 1800, level: clamp(voltage / 5) }
  if (model === 'recording') {
    // One circular second of terminal-voltage samples. Only finite scalar
    // values are kept in the ordinary bounded instrument checkpoint.
    const recording = active && (high('rec') || (p.control ?? 0) > 0.5)
    const state: State = { active, tick, recording: Number(recording), output: 0, tone: 0 }
    let count = Math.floor(clamp((old.count ?? 0) / 20) * 20)
    if (recording && !old.recording) count = 0
    for (let i = 0; i < count; i++) state['v' + i] = old['v' + i] ?? 0
    let cursor = Math.floor(Math.abs(old.cursor ?? 0)) % 20
    if (recording) {
      if (!old.recording) cursor = 0
      state['v' + cursor] = Math.max(0, Math.min(1e6, input('in')))
      cursor = (cursor + 1) % 20
      count = Math.min(20, count + 1)
    } else if (active && count) {
      cursor %= count
      state.output = clamp(state['v' + cursor] / voltage)
      state.tone = state.output ? 220 + state.output * 660 : 0
      cursor = (cursor + 1) % count
    }
    return { ...state, count, cursor }
  }
  if (!active) return { active, tick, output: 0, tone: 0 }
  if (model === 'ic') return { active, output: Number((high('a') && high('b')) !== high('inv')) }
  if (model === 'amp') {
    const output = clamp((input('in') * amplifierGain(p) * (high('boost') ? 2 : 1)) / voltage)
    return { active, tick, output, tone: output ? 220 + output * 660 : 0 }
  }
  if (model === 'radio') {
    const channel = radioChannel(p)
    const tone = melody[Math.floor(tick / (3 + channel)) % melody.length] * channel
    return { active, tick, tone, output: tone / 1600 }
  }
  if (!high('play') && (p.control ?? 1) < 0.5) return { active, tick: 0, output: 0, tone: 0 }
  const pitch = high('alt') ? 1.5 : 1
  const tone =
    pitch *
    (model === 'music'
      ? melody[Math.floor(tick / 5) % melody.length]
      : model === 'alarm'
        ? tick % 10 < 5
          ? 640
          : 960
        : 1200 - (tick % 10) * 100)
  return { active, tick, tone, output: tone / 1800 }
}

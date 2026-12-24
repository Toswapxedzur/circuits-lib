import { Quaternion } from 'three'
import { linear } from '../driveKit'
import { enabled } from '../mechanics'
import { builtIn } from '../worldModel'
import type { Board, BodyState, PhysicalState, RotorState, Part } from '../types'

// Fit a monotone cubic to the two sampled positions and their velocities.
// At a collision the outgoing velocity can point back up. Limit each slope
// so no intermediate coordinate can cross either solved endpoint.
function coordinate(a: number, b: number, v: number, w: number, t: number) {
  const d = b - a
  if (!d) return b
  const m = Math.max(0, Math.min(3, (v * 0.05) / d))
  const n = Math.max(0, Math.min(3, (w * 0.05) / d))
  return a + d * t * (t * (3 - 2 * t) + (1 - t) * (m * (1 - t) - n * t))
}
function body(a: BodyState, b: BodyState, t: number): BodyState {
  const at = (i: number) => coordinate(a.position[i], b.position[i], a.velocity[i], b.velocity[i], t)
  const q = new Quaternion(...a.rotation).normalize().slerp(new Quaternion(...b.rotation).normalize(), t)
  return { ...b, position: [at(0), at(1), at(2)], rotation: q.toArray() }
}
const cycle = 4 * Math.PI
function rotorDelta(board: Board, p: Part, a: RotorState, b: RotorState) {
  const d = b.angle - a.angle
  if (linear(p)) return d
  // Only free-running drives wrap after two turns. A fast coupled shaft
  // can legitimately turn several times per sample, including in reverse.
  if (Math.abs(d) > 2 * Math.PI && ((builtIn(p) && !enabled(board, p)) || Math.abs(a.angle) > 999900)) {
    return d + cycle * Math.round((b.speed * 0.05 - d) / cycle)
  }
  return d
}
type Dial = Record<string, number>
const channels: Record<string, string[]> = {
  gate: ['pose'],
  anemometer: ['angle'],
  compass: ['heading'],
  motion_shaft2: ['pose'],
  motion_27: ['pose'],
  motion_29: ['swivel'],
  motion_34: ['pose'],
  motion_39: ['pose'],
  motion_42: ['pose'],
}
function dial(p: Part, a: Dial, b: Dial) {
  const keys = channels[p.model] ?? ['pan', 'tilt']
  const changes: [string, number][] = []
  for (const k of keys) {
    if (a[k] === undefined || b[k] === undefined || a[k] === b[k]) continue
    let d = b[k] - a[k]
    if (k === 'heading' || k === 'angle') {
      const arc = k === 'angle' ? (((a.rate ?? 0) + (b.rate ?? 0)) * 0.025 * 180) / Math.PI : 0
      d += 360 * Math.round((arc - d) / 360)
    }
    changes.push([k, d])
  }
  return changes
}
type Track = (out: PhysicalState, t: number) => void
// A pair of solver snapshots remains read-only. Build a track only for
// channels that actually moved, preserving the identity of stationary boards.
function tracks(board: Board, before: PhysicalState, after: PhysicalState) {
  const list: Track[] = []
  let bodies = false,
    rotors = false,
    instruments = false
  for (const id in after.bodies) {
    const a = before.bodies[id],
      b = after.bodies[id]
    if (
      !a ||
      a === b ||
      (a.position.every((v, i) => v === b.position[i]) && a.rotation.every((v, i) => v === b.rotation[i]))
    )
      continue
    list.push((out, t) => {
      out.bodies[id] = body(a, b, t)
    })
    bodies = true
  }
  if (Object.keys(after.rotors).length || after.instruments) {
    for (const p of board.parts) {
      const id = p.id
      const a = before.rotors[id],
        b = after.rotors[id]
      if (a && b && a.angle !== b.angle) {
        const delta = rotorDelta(board, p, a, b)
        list.push((out, t) => {
          out.rotors[id] = { ...b, angle: a.angle + delta * t }
        })
        rotors = true
      }
      const old = before.instruments?.[id],
        next = after.instruments?.[id]
      if (old && next && old !== next) {
        const changes = dial(p, old, next)
        if (changes.length) {
          list.push((out, t) => {
            const frame = (out.instruments![id] = { ...next })
            for (const [key, d] of changes) frame[key] = old[key] + d * t
          })
          instruments = true
        }
      }
    }
  }
  if (!list.length) return
  return (t: number) => {
    const out = { ...after }
    if (bodies) out.bodies = { ...after.bodies }
    if (rotors) out.rotors = { ...after.rotors }
    if (instruments) out.instruments = { ...after.instruments }
    for (const sample of list) sample(out, t)
    return out
  }
}
function grabOnly(parts: Part[], last: Part[]) {
  return (
    parts.length === last.length &&
    parts.every(
      (p, i) =>
        p === last[i] || (p.id === last[i].id && p.model === last[i].model && !!(p.grab || last[i].grab)),
    )
  )
}

export class SnapshotMotion {
  private previous?: Board
  private tick?: number
  private running?: boolean
  private speed?: number
  private interpolate?: ReturnType<typeof tracks>
  private elapsed = 0
  private duration = 0
  private sinceUpdate = 0
  private average = 0
  alpha = 1
  reset = true
  frame(board: Board, tick: number, speed: number, running: boolean, dt: number, instant = false) {
    const prior = this.previous
    const period = 0.05 / (running ? speed : 1)
    const change = tick !== this.tick
    const movingPaused = !running && !change && board.runtime !== prior?.runtime
    this.elapsed += dt
    this.sinceUpdate += dt
    this.reset =
      instant ||
      !prior ||
      this.running !== running ||
      this.speed !== speed ||
      (board.parts !== prior.parts && !grabOnly(board.parts, prior.parts)) ||
      (change && (!running || tick !== this.tick! + 1)) ||
      // At e.g. 4x on a 60 Hz display, starting a fresh blend on every
      // delivered frame repeats poses and then skips several at once.
      (change && this.sinceUpdate <= dt + 1e-6 && dt > period * 1.05) ||
      dt >= 0.1
    if (this.reset) {
      this.interpolate = undefined
      this.duration = 0
      this.elapsed = 0
      this.sinceUpdate = 0
      this.average = period
    } else if (change || movingPaused) {
      // Carry the small overshoot of a display frame into the next segment.
      // Drop accumulated delay after a network stall. Never extrapolate.
      const lag = this.elapsed - this.duration
      // A complex optical scene may take longer to solve than the nominal
      // interval. Follow sustained slowdowns, never a single long stall.
      const cap = Math.max(period, 0.16)
      if (this.duration && this.sinceUpdate < cap * 1.75) {
        const observed = Math.min(cap, this.sinceUpdate)
        this.average += (observed - this.average) * 0.35
      }
      this.sinceUpdate = 0
      this.elapsed = this.duration && lag > 0 && lag <= period * 0.45 ? lag : 0
      this.duration = this.average > period * 1.18 ? this.average : period
      this.interpolate =
        prior?.runtime && board.runtime && prior.runtime !== board.runtime
          ? tracks(board, prior.runtime, board.runtime)
          : undefined
    }
    this.previous = board
    this.running = running
    this.speed = speed
    this.tick = tick
    this.alpha = this.duration ? Math.min(1, this.elapsed / this.duration) : 1
    if (this.alpha >= 1 || !this.interpolate) return board
    return { ...board, runtime: this.interpolate(this.alpha) }
  }
}

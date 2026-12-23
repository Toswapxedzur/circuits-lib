// At full travel a generator turns twice per second. A short stroke moves
// the crank about a third of a turn. Four taps per second match a steady hold.
const heldRate = 0.75
const holdMs = 200
const strokeMs = 250
const repeatMs = 1000

type Stroke = { id: string; down: number; x: number; y: number; rate: number; held: boolean }

export class HandCrank {
  private stroke?: Stroke

  constructor(private drive: (id: string, rate: number) => void) {}

  // During a tapping sequence the handle can rotate out from under the
  // cursor. Only continue a finger-sized target at the original tap point.
  repeat(now: number, x: number, y: number) {
    const s = this.stroke
    return s && !s.held && now - s.down < repeatMs && Math.hypot(x - s.x, y - s.y) <= 8
      ? s.id
      : undefined
  }

  press(id: string, now: number, x: number, y: number) {
    const last = this.stroke
    if (last?.id !== id) this.cancel()
    const interval = last?.id === id && !last.held ? now - last.down : Infinity
    const rate =
      interval > 0 && interval < repeatMs ? Math.min(1, (heldRate * strokeMs) / interval) : heldRate
    this.stroke = { id, down: now, x, y, rate, held: true }
    this.drive(id, rate)
  }

  release(now: number) {
    const s = this.stroke
    if (!s) return
    if (now - s.down >= holdMs) this.cancel()
    else s.held = false
  }

  sample(now: number) {
    const s = this.stroke
    if (!s) return
    const elapsed = now - s.down
    if (s.held) {
      if (elapsed >= holdMs && s.rate !== heldRate) {
        s.rate = heldRate
        this.drive(s.id, heldRate)
      }
    } else if (elapsed >= strokeMs && s.rate) {
      s.rate = 0
      this.drive(s.id, 0)
    }
  }

  cancel() {
    const s = this.stroke
    this.stroke = undefined
    if (s?.rate) this.drive(s.id, 0)
  }
}

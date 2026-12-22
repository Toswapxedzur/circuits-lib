import type { Board, Part } from '../types'
import { flexible } from '../cables'

// Use the same rigid transform for every member of a rotating selection.
// Only the visible mesh pass sees the transition. Simulation snapshots and
// saved thumbnail poses always use the committed lattice coordinates.
export class EditMotion {
  private last?: Part[]
  private time = 1
  private from = new Map<string, Part>()
  private removed: Part[] = []
  private delta = new Map<string, number>()
  private anchor?: Part
  private incoming = new Set<string>()
  frame(board: Board, dt: number) {
    if (this.last !== board.parts) {
      const before = this.last
      this.last = board.parts
      if (
        !before ||
        typeof matchMedia === 'undefined' ||
        matchMedia('(prefers-reduced-motion: reduce)').matches
      )
        return board
      const ids = new Set(board.parts.map((q) => q.id))
      this.from = new Map(before.map((q) => [q.id, q]))
      this.removed = before.filter((p) => !ids.has(p.id) && !p.loose && !p.ejected && !flexible(p))
      this.incoming.clear()
      this.delta.clear()
      this.anchor = undefined
      for (const p of board.parts) {
        if (p.loose || p.ejected || flexible(p)) continue
        const old = this.from.get(p.id)
        if (!old) this.incoming.add(p.id)
        else if (p.turn !== old.turn) {
          this.delta.set(p.id, ((p.turn - old.turn + 5) % 4) - 1)
          this.anchor ??= p
        }
      }
      this.time = this.removed.length + this.incoming.size + this.delta.size > 0 ? 0 : 1
    }
    if (this.time >= 1) return board
    this.time = Math.min(1, this.time + dt / 0.18)
    const t = 1 - (1 - this.time) ** 3
    const parts = board.parts.map((p) => {
      if (this.incoming.has(p.id)) return { ...p, y: p.y + 3 * (1 - t), turn: p.turn - 0.12 * (1 - t) }
      const delta = this.delta.get(p.id)
      if (!delta) return p
      const old = this.from.get(p.id)!,
        anchor = this.anchor!,
        origin = this.from.get(anchor.id)!
      const a = (delta * t * Math.PI) / 2,
        c = Math.cos(a),
        s = Math.sin(a)
      const u = old.x - origin.x,
        v = old.z - origin.z
      return {
        ...p,
        x: origin.x + (anchor.x - origin.x) * t + c * u + s * v,
        z: origin.z + (anchor.z - origin.z) * t - s * u + c * v,
        turn: old.turn + delta * t,
      }
    })
    if (t < 1) for (const p of this.removed) parts.push({ ...p, y: p.y - 6 * t, turn: p.turn + 0.12 * t })
    return { ...board, parts }
  }
}

import { finishSample } from '../expansion'
import { devices } from '../board'
import { reconcile } from '../worldModel'
import type { Board, Charges, Device, PhysicalState, Readings } from '../types'
import type { LightLevels } from '../worlds'
import type { createSolver } from './spice'
import { PhysicalWorld } from './physicalWorld'

type Engine = Awaited<ReturnType<typeof createSolver>>
export class Live {
  private readings: Readings = {}
  private board?: Board
  private runtime?: PhysicalState
  private plan?: Device[]
  constructor(
    private engine: Engine,
    private world = new PhysicalWorld(),
    private prepare?: (board: Board, readings: Readings) => Promise<void>,
  ) {}

  configure(board: Board, runtime?: PhysicalState, readings: Readings = {}) {
    this.readings = readings
    this.board = board
    this.runtime = board.mode === '3d' ? reconcile(board, runtime) : undefined
    if (!this.runtime || !Object.keys(this.runtime.bodies).length) this.world.dispose()
    this.plan = devices({ ...board, runtime: this.runtime })
    this.engine.configure(this.plan, board.temperature)
  }

  private update(runtime: PhysicalState) {
    if (runtime === this.runtime) return false
    this.runtime = runtime
    const next = devices({ ...this.board!, runtime })
    if (JSON.stringify(this.plan) === JSON.stringify(next)) return false
    this.plan = next
    this.engine.configure(next, this.board!.temperature)
    return true
  }

  async physics() {
    const old = this.runtime!
    const { runtime, board } = await this.world.step(this.board!, old, this.readings, true)
    const changed = board !== this.board
    this.board = board
    this.update(runtime)
    return {
      physics: true,
      ...(changed && { released: board }),
      runtime,
      moving: runtime.cords !== old.cords || JSON.stringify(runtime.bodies) !== JSON.stringify(old.bodies),
    }
  }

  async solve(charges: Charges, lights?: LightLevels) {
    const before = this.board
    let readings = await this.engine.solve(charges, lights)
    if (this.runtime) {
      const { runtime, board } = await this.world.step(this.board!, this.runtime, readings)
      this.board = board
      // Measure the final optical paths, reed contacts, overloads and back
      // EMF from the original capacitor state. Only one 50 ms interval elapses.
      if (this.prepare && runtime !== this.runtime) await this.prepare({ ...this.board!, runtime }, readings)
      const corrected = this.update(runtime)
      if (corrected) readings = await this.engine.solve(charges, lights)
      if (
        runtime.instruments &&
        this.board!.parts.some(
          ({ model }) => model === 'inductor' || (corrected && (model === 'signal' || model === 'scope')),
        )
      )
        this.update(finishSample(this.board!, runtime, readings))
    }
    this.readings = readings
    return { readings, runtime: this.runtime, ...(before !== this.board && { released: this.board }) }
  }
}

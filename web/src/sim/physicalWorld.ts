import { isExpansion } from '../board'
import { stepInstruments } from '../expansion'
import { fields } from '../fields'
import { mechanicalForces, stepRotors } from '../mechanics'
import { BoardPhysics, loadBullet } from '../render/physics'
import type { Board, PhysicalState, Readings } from '../types'
import { validateRuntime } from '../worldModel'

const dt = 1 / 60

// A checkpoint owns all gameplay state. This object only caches the native
// collision world. The same stepping code runs in a browser worker and Node.
export class PhysicalWorld {
  private physics?: BoardPhysics
  constructor(private readonly bullet: () => ReturnType<typeof loadBullet> = loadBullet) {}

  async advance(board: Board, state: PhysicalState, readings: Readings, paused = false) {
    if (state.cords && Object.values(state.cords).some((n) => n < 48))
      state = {
        ...state,
        cords: Object.fromEntries(Object.entries(state.cords).map(([id, n]) => [id, Math.min(48, n + 1)])),
      }
    const mobile = Object.keys(state.bodies).length > 0
    if (!mobile) this.dispose()
    if (!paused) {
      if (board.parts.some((p) => isExpansion(p.model))) {
        const instruments = stepInstruments({ ...board, runtime: state }, readings, 3 * dt, true)
        if (Object.keys(instruments).length || state.instruments) state = { ...state, instruments }
      }
      let tripped = state.tripped
      for (const p of board.parts) {
        if (
          p.model !== 'fuse' &&
          p.model !== 'breaker' &&
          p.tripCurrent &&
          !tripped?.[p.id] &&
          Math.abs(readings[p.id]?.current ?? 0) > p.tripCurrent
        ) {
          if (tripped === state.tripped) tripped = { ...tripped }
          tripped![p.id] = true
        }
      }
      if (tripped !== state.tripped) state = { ...state, tripped }
    }
    const rotary = Object.keys(state.rotors).length > 0
    const switches = board.parts.some((p) => p.model === 'reed')
    if (!mobile && (paused || (!rotary && !switches))) return state
    if (mobile) this.physics ??= new BoardPhysics(await this.bullet())
    let runtime = state
    for (let i = 0; i < 3; i++) {
      const scene = { ...board, runtime }
      const { forces, loads, reeds } = fields(scene, readings)
      const rotors = paused || !rotary ? runtime.rotors : stepRotors(scene, readings, dt, loads)
      const driven = { ...scene, runtime: { ...runtime, rotors, reeds } }
      if (mobile) mechanicalForces(driven, forces)
      const bodies = this.physics?.advance(driven, dt, forces) ?? runtime.bodies
      runtime = { ...driven.runtime, bodies }
    }
    if (switches) runtime = { ...runtime, reeds: fields({ ...board, runtime }, readings).reeds }
    validateRuntime(board, runtime)
    return runtime
  }
  dispose() {
    this.physics?.dispose()
    this.physics = undefined
  }
}

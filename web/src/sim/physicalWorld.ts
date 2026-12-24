import { constrainVehicles, coupleVehicles, lockPoints, interlockDecks } from '../vehicleKit'
import { StudLoads } from '../studRelease'
import { constrainCables } from '../cableLimits'
import { isExpansion } from '../board'
import { stepInstruments } from '../expansion'
import { constrainBodies, reactToContacts, solveBelts } from '../constraints'
import { interfaces } from '../interfaces'
import { stopAtContacts } from '../shaftContacts'
import { fields, coilTurns } from '../fields'
import { grabForces } from '../grab'
import { mechanicalForces, stepRotors } from '../mechanics'
import { BoardPhysics, loadJolt } from '../render/physics'
import type { Board, Part, PhysicalState, Readings } from '../types'
import { validateRuntime } from '../worldModel'

const dt = 1 / 60

// A checkpoint owns all gameplay state. This object only caches the native
// collision world. The same stepping code runs in a browser worker and Node.
export class PhysicalWorld {
  private physics?: BoardPhysics
  private layout?: Part[]
  private joints?: string
  constructor(private readonly jolt: () => ReturnType<typeof loadJolt> = loadJolt) {}

  async step(board: Board, state: PhysicalState, readings: Readings, paused = false) {
    const loads = new StudLoads()
    const runtime = await this.advance(board, state, readings, paused, loads)
    return loads.release(board, runtime, 3 * dt)
  }
  async advance(board: Board, state: PhysicalState, readings: Readings, paused = false, stress?: StudLoads) {
    if (state.cords && Object.values(state.cords).some((n) => n < 48))
      state = {
        ...state,
        cords: Object.fromEntries(Object.entries(state.cords).map(([id, n]) => [id, Math.min(48, n + 1)])),
      }
    const mobile = Object.keys(state.bodies).length > 0
    if (!mobile) this.dispose()
    const vehicles = board.parts.some((p) => p.model.startsWith('motion_'))
    if (!paused) {
      const before = state
      if (board.parts.some((p) => isExpansion(p.model))) {
        const instruments = stepInstruments({ ...board, runtime: state }, readings, 3 * dt, true)
        if (Object.keys(instruments).length || state.instruments) state = { ...state, instruments }
      }
      if (vehicles) state = lockPoints({ ...board, runtime: before }, state)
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
    const pulling = board.parts.some((p) => p.grab)
    if (
      !mobile &&
      !pulling &&
      (paused ||
        (!rotary &&
          !switches &&
          !board.parts.some((p) => p.magnetic || p.model === 'magnet' || coilTurns(p))))
    )
      return state
    if (mobile && this.layout !== board.parts) {
      // Jolt keeps contact manifolds and hinge impulses between steps.
      // A released wire must not inherit the old hinge's collision history.
      const joints = JSON.stringify(
        board.parts.filter((p) => p.studs || p.free).map((p) => [p.id, p.studs, p.free]),
      )
      if (this.joints !== joints) this.dispose()
      this.layout = board.parts
      this.joints = joints
    }
    if (mobile) this.physics ??= new BoardPhysics(await this.jolt())
    const rig = interfaces(board.parts)
    let runtime = state
    for (let i = 0; i < 3; i++) {
      const scene = { ...board, runtime }
      const { forces, loads, reeds } = fields(scene, readings)
      if (vehicles) coupleVehicles(scene, forces, loads)
      const rotors = paused || !rotary ? runtime.rotors : stepRotors(scene, readings, dt, loads, rig)
      if (rotary && !paused) {
        solveBelts(rig, rotors, dt, scene)
        if (vehicles) interlockDecks(scene, rotors, dt, readings)
        stopAtContacts(scene, rig, rotors, dt, readings, loads)
      }
      const driven = { ...scene, runtime: { ...runtime, rotors, reeds } }
      if (mobile || pulling || rotary) {
        mechanicalForces(driven, forces)
        grabForces(driven, forces)
      }
      const impulses = mobile && rotary && !paused ? new Map<Part, number>() : undefined
      const bodies =
        this.physics?.advance(driven, dt, forces, impulses, (bodies) => {
          if (impulses?.size) reactToContacts(rig, rotors, impulses)
          constrainBodies(rig, bodies, rotors, board.gravity ?? 1, paused ? 0 : dt, board)
          constrainCables(driven, bodies)
          if (vehicles && !paused) {
            const projected = { ...driven.runtime, bodies }
            constrainVehicles({ ...driven, runtime: projected }, rig, dt, runtime)
            if (projected.instruments) driven.runtime.instruments = projected.instruments
          }
        }) ?? runtime.bodies
      stress?.sample(driven, bodies, forces, dt)
      runtime = { ...driven.runtime, bodies }
    }
    if (switches) runtime = { ...runtime, reeds: fields({ ...board, runtime }, readings).reeds }
    validateRuntime(board, runtime)
    return runtime
  }
  dispose() {
    this.physics?.dispose()
    this.physics = undefined
    this.layout = undefined
    this.joints = undefined
  }
}

// Private line protocol with WorldWorker.java. No socket, files or client
// scripts are evaluated. Java validates designs and owns room checkpoints.
import { readFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { finishSample } from '../src/expansion'
import { fitsStuds } from '../src/cables'
import { devices, invalidPlacementIndex } from '../src/board'
import { loadBullet } from '../src/render/physics'
import { PhysicalWorld } from '../src/sim/physicalWorld'
import type { Board, PhysicalState, Readings } from '../src/types'
import { reconcile, validateDynamics, validateRuntime } from '../src/worldModel'

interface Request {
  room: string
  board: Board
  runtime?: PhysicalState
  previous?: Board
  readings?: Readings
  sample?: boolean
  physics?: boolean
  dispose?: boolean
}
const rooms = new Map<string, PhysicalWorld>()
// Each request decodes a fresh board. Keep only the last compiled netlist
// per room, never a retained ray scene. Reuse requires identical inputs.
const layouts = new WeakMap<PhysicalWorld, { key: string; parts: Board['parts'] }>()
const plans = new WeakMap<PhysicalWorld, { key: string; devices: ReturnType<typeof devices> }>()
let ready: ReturnType<typeof loadBullet> | undefined
const bullet = () =>
  (ready ??= loadBullet(
    readFileSync(new URL('../node_modules/ammojs3/dist/ammo.wasm.wasm', import.meta.url)),
  ))

async function compute(request: Request) {
  const { room, board, previous, readings, physics } = request
  if (request.dispose) {
    rooms.get(room)?.dispose()
    rooms.delete(room)
    return { ok: true }
  }
  validateDynamics(board)
  if (board.parts.some((p) => !fitsStuds(board, p))) throw Error('Invalid stud position')
  validateRuntime(previous ?? board, request.runtime)
  let world = rooms.get(room)
  if (!world) rooms.set(room, (world = new PhysicalWorld(bullet)))
  // Validation runs on every request. Only reuse immutable geometry after
  // an exact value match so layout indexes survive JSON round trips.
  const layout = layouts.get(world)
  const layoutKey = JSON.stringify([board.cols, board.rows, board.noBase, board.parts])
  if (layout?.key === layoutKey) board.parts = layout.parts
  else {
    if (
      (board.noBase || board.parts.some((p) => p.panel || p.studs || p.yaw !== undefined)) &&
      invalidPlacementIndex(board, 'restore') >= 0
    )
      throw Error('Invalid board placement')
    layouts.set(world, { key: layoutKey, parts: board.parts })
  }
  let runtime = reconcile(board, request.runtime, previous)
  if (request.sample && readings) runtime = finishSample(board, runtime, readings)
  let resolved = board
  if (!request.sample && (readings || physics)) {
    const next = await world.step(board, runtime, readings ?? {}, physics)
    resolved = next.board
    runtime = next.runtime
  }
  validateRuntime(resolved, runtime)
  const scene = { ...resolved, runtime }
  const key = JSON.stringify(scene)
  let plan = plans.get(world)
  if (plan?.key !== key) {
    plan = { key, devices: devices(scene) }
    plans.set(world, plan)
  }
  return { runtime, devices: plan.devices, ...(resolved !== board && { released: resolved }) }
}
for await (const line of createInterface({ input: process.stdin, crlfDelay: Infinity })) {
  try {
    const result = await compute(JSON.parse(line))
    process.stdout.write(JSON.stringify(result) + '\n')
  } catch (error) {
    process.stdout.write(
      JSON.stringify({ error: error instanceof Error ? error.message : 'Invalid world' }) + '\n',
    )
  }
}
for (const world of rooms.values()) world.dispose()

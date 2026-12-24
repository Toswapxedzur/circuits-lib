import { connectTerminal, disconnectTerminal } from '../src/terminalEdit'
import { drop } from '../src/construction'
import { movingPost, overload, dynamicFixture } from '../tests/dynamicFixture'
import { twoPanels } from '../tests/studFixture'
import { PhysicalWorld } from '../src/sim/physicalWorld'
import { loadJolt } from '../src/render/physics'
import { placementPlanesFixture } from '../tests/placementPlanesFixture'
import { fitFixture } from '../tests/fitFixture'
import { mountFixture } from '../tests/mountFixture'
import { hybridFixture, impactFixture } from '../tests/hybridFixture'
import { fieldFixture } from '../tests/fieldFixture'
import { rotateEnd } from '../src/cables'
import { studFixture, cableFixture } from '../tests/cableFixture'
// Node 22+. Run from web/ against a local :server:runWeb instance.
import assert from 'node:assert/strict'
import { on, once } from 'node:events'
import { collection } from '../src/kit'
import { opticsLab } from '../src/opticsLab'
import { showcase } from '../src/showcase'
import { demo, clientDevices } from '../src/board'
import { flatDemo } from '../src/flat/circuit'
import { bench, transitions } from '../tests/expansionFixture'
import { illuminationFixture, sunFixture } from '../tests/illuminationFixture'
import { motionExample } from '../tests/motionExample'
import { controlKitFixture, railLineFixture } from '../tests/controlKitFixture'
import { sweep } from '../tests/motionFixture'
import { Live } from '../src/sim/live'
import { createSolver } from '../src/sim/spice'
import type { Board, Charges, Readings } from '../src/types'

type Component = [model: string, params?: number[], pins?: number[]]
function schematic(title: string, components: Component[]): Board {
  const parts = components.map(([model, params, pins = [0, 0, 12, 0]], i) => ({
    id: 'p' + i,
    model,
    x: 0,
    y: 0,
    z: 0,
    turn: 0,
    pins,
    params,
  }))
  return { title, cols: 20, rows: 20, mode: '2d', parts }
}

const blocked = opticsLab()
blocked.title = 'Optics lab blocked'
blocked.parts.find((p) => p.model === 'spotlight')!.beamWidth = 56
Object.assign(blocked.parts.find((p) => p.model === 'speaker')!, { x: 24, z: 48 })
const warm = { ...opticsLab(), title: 'Warm sensor', gravity: 0, ambient: 0.5, temperature: 77 }
warm.parts.find((p) => p.model === 'photo')!.control = 0.5
const fog: Board = {
  ...opticsLab(),
  title: 'Scattering',
  air: 'fog',
  plateFilter: '#99ccff',
  plateOpacity: 0.6,
  plateIndex: 1.4,
  plateReflectivity: 0.2,
  plateAbsorption: 0.02,
  plateRoughness: 0.45,
}
Object.assign(fog.parts.find((p) => p.model === 'spotlight')!, {
  sourceSize: 3.5,
  beamWidth: 52,
  reflectivity: 0.4,
  absorption: 0.1,
  roughness: 0.5,
})
const stopped = sweep()
stopped.title = 'Overload disconnect'
stopped.parts.find((p) => p.model === 'slowmotor')!.tripCurrent = 0.08
const turned = studFixture()
turned.title = 'Rotated jumper clip'
turned.parts[2] = rotateEnd(turned.parts[2], 1)
const protectedSensor = fieldFixture()
protectedSensor.title = 'Sensor input overload'
protectedSensor.parts.find((p) => p.model === 'color_sensor')!.tripCurrent = 0.01
const impact = impactFixture()
impact.parts.push(
  {
    id: 'hand',
    model: 'probe',
    x: 48,
    y: 70,
    z: 18,
    turn: 0,
    free: true,
    loose: true,
    grab: { target: [52, 72, 18], local: [0, 3, 0], turn: 1 },
  },
  {
    id: 'rider',
    model: 'hooks',
    x: 48,
    y: 70,
    z: 18,
    turn: 0,
    mount: { host: 'hand', port: 'rod', u: 4.375, twist: 1.25 },
  },
)
// Compare off-board contact on the same uninterrupted clock as rotor impacts.
impact.parts.push({
  model: 'battery_cell',
  id: 'outside',
  free: true,
  loose: true,
  turn: 0,
  x: -24,
  y: 1.25,
  z: 48,
  impulse: [-12, -4, 0],
})
const paired = twoPanels()
const second = paired.parts.at(-1)!
const open = disconnectTerminal(paired, second, 1)
assert.ok(open.valid)
const angle = 0.08
const plate = paired.parts[1]
const swung = drop(paired, [
  open.part,
  { ...plate, yaw: angle, panelOffset: [-12 * Math.sin(angle), 12 * (1 - Math.cos(angle))] },
])
const fit = connectTerminal(swung, open.part, 1, second.studs![1])
assert.ok(fit.valid && fit.adjusted)
const solved = drop(swung, fit.group!)
const released = disconnectTerminal(drop(paired, [open.part]), open.part, 0)
assert.ok(released.valid)
const yaw = 0.61
const stacked: Board = {
  title: 'Angled switch',
  mode: '3d',
  cols: 9,
  rows: 8,
  parts: [
    { id: 'post', model: 'wire_1', x: 36, y: 0, z: 36, turn: 0 },
    {
      id: 'upper',
      model: 'switch',
      turn: 0,
      x: 36 + 12 * Math.cos(yaw),
      y: 5,
      z: 36 - 12 * Math.sin(yaw),
      yaw,
      studs: [{ pin: 0, x: 36, y: 5, z: 36 }],
    },
  ],
}
const stackPull = movingPost()
stackPull.title = 'Release with passenger'
stackPull.parts[0].grab = { local: [-12, 0, 0], target: [36, 100, 48], turn: 0 }
const magnets = dynamicFixture(
  { model: 'wire_1', id: 'north', x: 48, y: 0, z: 48, turn: 0, magnetic: 5 },
  { model: 'wire_1', id: 'south', x: 60, y: 0, z: 48, turn: 0, magnetic: 5 },
)
magnets.title = 'Magnetic retention'
const cases: [Board, number][] = [
  [stackPull, 3],
  [magnets, 3],
  [movingPost(), 8],
  [overload(), 1],
  [stacked, 8],
  [solved, 12],
  [{ ...drop(paired, [released.part]), title: 'Detached wire' }, 4],
  [twoPanels(), 8],
  [placementPlanesFixture(), 3],
  [protectedSensor, 3],
  [turned, 3],
  [fieldFixture(), 12],
  [cableFixture(), 3],
  [studFixture(), 3],
  [{ ...bench(), finish: 'azure' }, 24],
  [transitions(), 24],
  [hybridFixture(), 10],
  [hybridFixture(true), 22],
  [{ ...sweep(), finish: 'clear' }, 22],
  [stopped, 3],
  [opticsLab(), 3],
  [warm, 3],
  [fog, 3],
  [sunFixture(), 2],
  [sunFixture('photo'), 2],
  [illuminationFixture('normal', 2.5), 2],
  [illuminationFixture('normal'), 2],
  [illuminationFixture('haze'), 2],
  [illuminationFixture('fog'), 2],
  [blocked, 3],
  [demo(), 1],
  [showcase(), 1],
  [collection(), 1],
  [flatDemo(), 1],
  [
    schematic('BJT', [
      ['battery'],
      ['resistor', [10000], [0, 0, 24, 0]],
      ['transistor_npn', [], [0, 0, 12, 0, 24, 0]],
    ]),
    1,
  ],
  [
    schematic('Solar', [
      ['solar_panel', [0.5]],
      ['resistor', [10]],
    ]),
    1,
  ],
  [
    schematic('RC', [
      ['battery', [12, 0.01]],
      ['capacitor_big', [1, 1]],
    ]),
    100,
  ],
  [fitFixture(0, false, false), 2],
  [fitFixture(1), 2],
  [fitFixture(), 4],
  [mountFixture(false), 4],
  // Paused rooms continue settling free bodies between step requests.
  [motionExample(), 10],
  [controlKitFixture(), 15],
  [controlKitFixture(true), 6],
  [railLineFixture(), 4],
  // Compare this final case on the uninterrupted 50 ms simulation clock.
  [impact, 8],
]

const wasm = await createSolver()
// Time identical local workloads without socket latency or solver startup.
async function benchmark() {
  const engine = await loadJolt()
  for (let round = 0; round < 6; round++) {
    let ticks = 0,
      mobile = 0,
      mobileMs = 0
    const start = performance.now()
    for (const [board, count] of cases) {
      const world = new PhysicalWorld(async () => engine)
      const live = new Live(wasm, world)
      const charges: Charges = {},
        lights: Record<string, number> = {}
      try {
        const t = performance.now()
        live.configure(board)
        let dynamic = false
        for (let i = 0; i < count; i++) {
          const { readings, runtime } = await live.solve(charges, lights)
          if (runtime && Object.keys(runtime.bodies).length) dynamic = true
          for (const [id, r] of Object.entries(readings)) {
            if (r.charge !== undefined) charges[id] = r.charge
            if (r.light !== undefined) lights[id] = r.light
          }
        }
        ticks += count
        if (dynamic) {
          mobile += count
          mobileMs += performance.now() - t
        }
      } finally {
        world.dispose()
      }
    }
    console.log(
      JSON.stringify({
        round,
        scenarios: cases.length,
        ticks,
        ms: performance.now() - start,
        mobile,
        mobileMs,
      }),
    )
  }
}
if (process.argv[2] === '--benchmark') {
  await benchmark()
  process.exit(0)
}
const socket = new WebSocket(process.argv[2] ?? 'ws://127.0.0.1:4876/ws')
const closed = new AbortController()
socket.onclose = socket.onerror = () => closed.abort()
const signal = AbortSignal.any([closed.signal, AbortSignal.timeout(60000)])
const messages = on(socket, 'message', { signal })

async function receive(type: string, revision: number, tick: number): Promise<any> {
  const { value } = await messages.next()
  const msg = JSON.parse(value![0].data)
  if (msg.type === 'physics') {
    assert.ok(msg.runtime)
    return receive(type, revision, tick)
  }
  if (msg.type === 'error') throw Error(msg.message)
  assert.equal(msg.type, type)
  assert.equal(msg.revision, revision)
  assert.equal(msg.tick, tick)
  return msg
}

try {
  await once(socket, 'open', { signal })
  let revision = -1
  for (const [board, count] of cases) {
    const plan = clientDevices(board)
    const world = new PhysicalWorld()
    const live = new Live(wasm, world)
    live.configure(board)
    const charges: Charges = {}
    const lights: Record<string, number> = {}
    socket.send(
      JSON.stringify({
        type: revision < 0 ? 'open' : 'edit',
        shared: false,
        running: board === impact,
        // Do not let a hinged assembly settle while the local solver initializes.
        frozen: board !== impact,
        board,
        devices: plan,
        charges,
        revision: revision < 0 ? undefined : revision,
      }),
    )
    const state = await receive('state', ++revision, 0)
    if (board === protectedSensor) assert.equal(state.board.pressure, 93)
    if (board === turned) assert.deepEqual(state.board.parts[2].lead, turned.parts[2].lead)
    if (board.finish) assert.equal(state.board.finish, board.finish)
    let maxError = 0
    for (let tick = 1; tick <= count; tick++) {
      if (tick === 51) {
        // A live board edit should preserve the capacitor's solved charge and elapsed ticks.
        socket.send(
          JSON.stringify({
            type: 'edit',
            revision,
            running: false,
            board: { ...board, title: 'RC edited' },
            devices: plan,
          }),
        )
        await receive('state', ++revision, tick - 1)
      }
      const { readings: local, runtime, released: layout } = await live.solve(charges, lights)
      if (board !== impact) {
        socket.send(JSON.stringify({ type: 'step', revision }))
        const result = await receive('state', ++revision, tick)
        if (board === stackPull && tick === 1) assert.equal(layout?.parts[0].studs?.length, 0)
        if (board === magnets && tick === 1) assert.ok(layout?.parts.some((p) => p.free))
        if (layout) assert.deepEqual(result.board.parts, JSON.parse(JSON.stringify(layout.parts)))
        if (board.title === 'Stud overload') {
          assert.equal(layout?.parts[0].studs?.length, 1)
          assert.deepEqual(result.board.parts[0].studs, layout.parts[0].studs)
        }
      }
      const frame = await receive('frame', revision, tick)
      const remote: Readings = frame.readings
      if (board === protectedSensor && tick === 2) assert.ok(frame.runtime.tripped.color_sensor)
      if (board.title === 'Stud circuit') assert.ok(Math.abs(remote.load.current - 5 / 100.01) < 1e-7)
      if (board.title === 'Stud loop')
        assert.ok(Math.abs(remote.load.current) > 0.001 && Math.abs(local.load.current) > 0.001)
      if (board.title === 'Program control' && tick === count) {
        assert.equal(frame.runtime.instruments.control.out1, -0.65)
        assert.equal(frame.runtime.instruments.control.out2, 0.8)
      }
      if (board.title === 'Turnout control' && tick === count)
        assert.equal(frame.runtime.instruments.turnout.pose, 1)
      if (runtime) {
        assert.deepEqual({ ...runtime.reeds }, frame.runtime.reeds)
        assert.deepEqual(runtime.tripped, frame.runtime.tripped)
        for (const [id, state] of Object.entries(runtime.instruments ?? {}))
          for (const [key, v] of Object.entries(state))
            assert.ok(
              Math.abs(frame.runtime.instruments[id][key] - v) < 1e-5,
              board.title + ' ' + tick + ' ' + id + ' ' + key,
            )
        if (board === impact && tick === count) {
          const [x, y] = runtime.bodies.outside.position
          assert.ok(x < -26 && y > 0.9 && y < 2)
        }
        for (const [id, body] of Object.entries(runtime.bodies)) {
          for (const k of ['position', 'rotation', 'velocity', 'angular'] as const)
            assert.ok(
              body[k].every((v, i) => Math.abs(frame.runtime.bodies[id][k][i] - v) < 1e-4),
              board.title +
                ' ' +
                tick +
                ' ' +
                id +
                ' ' +
                k +
                ' ' +
                JSON.stringify([body[k], frame.runtime.bodies[id][k]]),
            )
        }
        for (const [id, rotor] of Object.entries(runtime.rotors)) {
          for (const k of ['speed', 'torque', 'angle'] as const)
            assert.ok(
              Math.abs(frame.runtime.rotors[id][k] - rotor[k]) < 1e-5,
              board.title + ' ' + tick + ' ' + id + ' ' + k,
            )
        }
      }
      assert.deepEqual(Object.keys(local).sort(), Object.keys(remote).sort())
      for (const [id, reading] of Object.entries(local)) {
        if (reading.charge !== undefined) charges[id] = reading.charge
        if (reading.light !== undefined) lights[id] = reading.light
        for (const key of ['current', 'voltage', 'charge', 'light'] as const) {
          const a = reading[key],
            b = remote[id][key]
          if (a === undefined && b === undefined) continue
          assert.ok(
            a !== undefined && b !== undefined && Math.abs(a - b) < 1e-5,
            `${board.title} tick ${tick} ${id} ${key} WASM ${a}, Java ${b}`,
          )
          maxError = Math.max(maxError, Math.abs(a - b))
        }
      }
    }
    world.dispose()
    console.log(board.title, { ticks: count, maxError })
  }
} finally {
  socket.close()
}

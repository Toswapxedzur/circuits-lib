import { deviceKey } from '../contactPlane'
import { drive } from '../emitterPower'
import { Simulation } from 'eecircuit-engine'
import type { Charges, Device, Readings } from '../types'
import type { LightLevels } from '../worlds'

const dt = 0.05
const number = (value: number) => {
  if (!Number.isFinite(value)) throw Error('Invalid electrical parameter')
  return value.toPrecision(12)
}

type Sensor = {
  id: string
  input: NonNullable<Device['optical']>
  index: number
  prefix: string
  suffix: string
  light: number
}

function opticalValue(model: Sensor['input']['kind'], light: number) {
  if (model === 'photo') return 100 + 99900 * (1 - light)
  return model === 'photodiode' ? 0.01 * light : light
}

function validateSensors(devices: Device[]) {
  if (!devices.some((d) => d.optical)) return
  const byId = new Map(devices.map((d) => [d.id, d]))
  const fraction = (v: number) => Number.isFinite(v) && v >= 0 && v <= 1
  for (const { optical, kind, xz, params } of devices) {
    if (!optical) continue
    const { kind: model, base, links } = optical
    const validKind =
      model === 'photo'
        ? kind === 'RESISTOR'
        : (model === 'photodiode' || model === 'solar_panel') && kind === 'SOLAR'
    if (
      !validKind ||
      xz.length !== 4 ||
      !fraction(base) ||
      params[0] !== opticalValue(model, base) ||
      !Array.isArray(links) ||
      links.length > 32
    )
      throw Error('Invalid light sensor')
    const seen = new Set<string>()
    for (const { id, weight } of links) {
      const source = byId.get(id)
      if (
        !source ||
        source.optical ||
        !['DIODE', 'RESISTOR'].includes(source.kind) ||
        seen.has(id) ||
        !(source.emitter ? Number.isFinite(weight) && weight >= 0 && weight <= 320.001 : fraction(weight))
      )
        throw Error('Invalid light source')
      seen.add(id)
    }
  }
}

// Match PhysicalCircuitBuilder: coincident studs conduct vertically, and all pins
// of a wire (including a tee) share one net. Keep a separate set for grounding.
class Nets {
  private parent = new Map<string, string>()
  root(name: string): string {
    let r = name
    while (this.parent.has(r)) r = this.parent.get(r)!
    while (r !== name) {
      const next = this.parent.get(name)!
      this.parent.set(name, r)
      name = next
    }
    return r
  }
  join(a: string, b: string) {
    const left = this.root(a),
      right = this.root(b)
    if (left !== right) this.parent.set(right, left)
  }
}

export function compile(input: Device[], temperature = 27) {
  if (!Number.isFinite(temperature) || temperature < -40 || temperature > 125)
    throw Error('Invalid circuit temperature')
  validateSensors(input)
  const emitters = new Map(input.map((d) => [d.id, d.emitter ?? (d.kind === 'DIODE' ? 'led' : 'lamp')]))
  // The three-post potentiometer has one 1,010 Ω track and a centre wiper.
  // Meter the left leg. The other leg completes the divider even if shorted at one end.
  const devices = input.flatMap((d) =>
    d.kind === 'RESISTOR' && d.xz.length === 6
      ? [
          { ...d, nodes: d.nodes && [d.nodes[0], d.nodes[2]], xz: [...d.xz.slice(0, 2), ...d.xz.slice(4)] },
          { ...d, id: '', nodes: d.nodes?.slice(1), xz: d.xz.slice(2), params: [1010 - d.params[0]] },
        ]
      : [d],
  )
  const wires = new Nets(),
    islands = new Nets()
  const pins = devices.map((d) => {
    const keys: string[] = []
    for (let j = 0; j + 1 < d.xz.length; j += 2) {
      keys.push(deviceKey(d, j))
    }
    if (d.kind === 'CONDUCTOR') for (const k of keys) wires.join(keys[0], k)
    return keys
  })
  const branches = devices.flatMap((device, i) => {
    const { kind } = device
    if (kind === 'NONE' || kind === 'CONDUCTOR') return []
    const keys = pins[i].map((k) => wires.root(k))
    if (keys.length < (kind === 'TRANSISTOR' ? 3 : 2)) throw Error('Device is missing a terminal')
    if (keys[0] === keys[1] && kind !== 'TRANSISTOR') return []
    for (const k of keys) islands.join(keys[0], k)
    return [{ keys, device, i }]
  })
  const names = new Map<string, string>()
  const node = (key: string) => {
    if (islands.root(key) === key) return '0'
    if (!names.has(key)) names.set(key, 'n' + names.size)
    return names.get(key)!
  }
  const lines = ['CircuitsLib physical board', '.temp ' + number(temperature)]
  const caps: { index: number; id: string; c: number; prefix: string }[] = []
  const sensors: Sensor[] = []
  const outputs = branches.map(({ keys, device, i }) => {
    let [a, b, base] = keys.map(node)
    const [value, resistance] = device.params
    const m = 'm' + i,
      k = 'k' + i
    let sensor: Sensor | undefined
    // Track only the resistance or photovoltaic current line for light updates.
    const parameter = (prefix: string, value: number, suffix = '') => {
      const input = device.optical
      if (input) {
        sensor = { id: device.id, input, index: lines.length, prefix, suffix, light: input.base }
        sensors.push(sensor)
      }
      lines.push(prefix + number(value) + suffix)
    }
    let end = m
    const series = (from: string, r: number) => {
      if (r < 1e-6) return from
      // Match SpiceSolver.series: a common 100 ppm/°C coefficient at 27 °C.
      parameter(`r${i} ${from} ${m} `, r, ' tc1=0.0001')
      return m
    }
    // All SPICE identifiers are generated here. No user text enters the deck.
    switch (device.kind) {
      case 'RESISTOR':
        end = series(a, value)
        break
      case 'BATTERY':
        lines.push(`v${i} ${a} ${k} dc ${number(value)}`)
        end = series(k, resistance)
        break
      case 'CAPACITOR': {
        const prefix = `c${i} ${a} ${k} ${number(value)} ic=`
        caps.push({ index: lines.length, id: device.id, c: value, prefix })
        lines.push(prefix + '0')
        end = series(k, resistance)
        break
      }
      case 'DIODE': {
        const f = number(value),
          r = number(resistance)
        lines.push(`r${i} ${a} ${m} r='${f}+(${r}-${f})*(1-tanh(v(${a},${m})*1000))/2'`)
        break
      }
      case 'SOLAR':
        lines.push(`r${i} ${a} ${m} 1`)
        parameter(`i${i} ${k} ${m} dc `, 0.1 * value)
        lines.push(`d${i} ${m} ${k} dmod${i}`, `.model dmod${i} d(is=1e-9 n=6)`, `rsh${i} ${m} ${k} 1000`)
        end = k
        break
      case 'TRANSISTOR':
        // Desktop BJT has a 1-ohm emitter leg and an ideal base ammeter.
        // Give even a disconnected current source a DC path. The WASM
        // engine can still report a singular matrix with rshunt alone.
        lines.push(`rleak${i} ${k} ${m} 1e12`)
        lines.push(`vb${i} ${k} ${base} dc 0`, `re${i} ${k} ${b} 1`, `f${i} ${k} ${m} vb${i} 100`)
        b = a
        a = k
        break
    }
    lines.push(`vm${i} ${end} ${b} dc 0`)
    return { a, b, i, k, device, sensor }
  })
  lines.push(
    '.options rshunt=1e12 reltol=1e-6 abstol=1e-12 vntol=1e-9 chgtol=1e-16',
    '.tran 0.001 0.05 uic',
    '.end',
  )
  function applyLight(sensor: Sensor, light: number) {
    if (sensor.light === light) return false
    if (!Number.isFinite(light) || light < 0 || light > 1) throw Error('Invalid stored light level')
    const { input, index, prefix } = sensor
    const value = opticalValue(input.kind, light)
    lines[index] = prefix + number(input.kind === 'photo' ? value : 0.1 * value) + sensor.suffix
    sensor.light = light
    return true
  }
  return {
    restore(lights?: LightLevels) {
      // A paused or superseded solve may never have been committed by the session.
      for (const sensor of sensors) applyLight(sensor, lights?.[sensor.id] ?? sensor.input.base)
    },
    illuminate(readings: Readings) {
      let changed = false
      for (const sensor of sensors) {
        const { input } = sensor
        let light = input.base
        for (const { id, weight } of input.links) light += drive(emitters.get(id), readings[id]) * weight
        if (applyLight(sensor, Math.min(light, 1))) changed = true
      }
      return changed
    },
    netlist(charges: Charges) {
      if (!outputs.length) return ''
      for (const { index, id, c, prefix } of caps) lines[index] = prefix + number((charges[id] ?? 0) / c)
      return lines.join('\n')
    },
    read(values: Map<string, number>) {
      const get = (name: string) => {
        const x = values.get(name)
        if (x === undefined || !Number.isFinite(x)) throw Error('Missing or invalid result for ' + name)
        return x
      }
      if (Math.abs(get('time') - dt) > dt * 1e-6) throw Error('Simulation stopped before the end of a tick')
      const v = (n: string) => (n === '0' ? 0 : get('v(' + n + ')'))
      const readings: Readings = Object.create(null)
      for (const { a, b, i, k, device, sensor } of outputs) {
        if (!device.id) continue // Internal wiper branch
        const row = (readings[device.id] = { current: get('i(vm' + i + ')'), voltage: v(a) - v(b) })
        if (sensor) readings[device.id].light = sensor.light
        if (device.kind === 'CAPACITOR') {
          const charge = device.params[0] * (v(a) - v(k))
          if (!Number.isFinite(charge) || Math.abs(charge) > 1e12)
            throw Error('Charge exceeds the supported range')
          readings[device.id].charge = charge
        }
        if (!Number.isFinite(row.voltage)) throw Error('Invalid voltage')
      }
      // Sensor divider inputs also draw from the primary supply. Keep the
      // raw output branches for probes and report total signed input current.
      // The native solver uses the same ~<channel>_in naming convention.
      for (const { device: { id } } of outputs) {
        if (!id?.endsWith('_in')) continue
        const split = id.indexOf('~')
        if (split < 0) continue
        const supply = readings[id.slice(0, split)]
        if (supply) supply.current += readings[id].current
      }
      return readings
    },
  }
}

export async function createSolver() {
  const engine = new Simulation()
  await engine.start()
  let plan = compile([])
  // Each deck fully specifies the interval including charge, temperature,
  // back EMF and sensor drive. When a correction repeats a deck, read its
  // validated final vectors through the current device mapping.
  const recent = new Map<string, Map<string, number>>()
  return {
    info: engine.getInitInfo().match(/ngspice-[\d.]+/)?.[0] ?? 'ngspice',
    configure(devices: Device[], temperature?: number) {
      plan = compile(devices, temperature)
    },
    async solve(charges: Charges, lights?: LightLevels): Promise<Readings> {
      plan.restore(lights)
      // One correction at most, even if a sensor controls its own light source.
      // Both passes start at the same charge, so just one 50 ms tick elapses.
      const readings = await run(charges)
      return plan.illuminate(readings) ? run(charges) : readings
    },
  }
  async function run(charges: Charges): Promise<Readings> {
    const netlist = plan.netlist(charges)
    if (!netlist) return {}
    const cached = recent.get(netlist)
    if (cached) return plan.read(cached)
    engine.setNetList(netlist)
    // On an aborted run ngspice may leave the previous raw file in memory,
    // or produce no file and never resolve runSim. Check both paths.
    const pending = engine.runSim()
    const check = () => {
      if (engine.getError().some((line) => /aborted|^error|no writable vector/i.test(line)))
        throw Error('ngspice could not solve this circuit. Check sources and connections.')
    }
    const result = await new Promise<Awaited<typeof pending>>((resolve, reject) => {
      const watch = setInterval(() => {
        try {
          check()
        } catch (error) {
          clearInterval(watch)
          reject(error)
        }
      }, 250)
      pending.then(resolve, reject).finally(() => clearInterval(watch))
    })
    check()
    if (result.dataType !== 'real' || !result.numPoints) throw Error('Could not solve this circuit')
    const values = new Map(result.data.map((vec) => [vec.name.toLowerCase(), vec.values.at(-1)!]))
    const readings = plan.read(values)
    if (recent.size >= 3) recent.delete(recent.keys().next().value!)
    recent.set(netlist, values)
    return readings
  }
}

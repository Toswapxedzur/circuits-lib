import { demo, devices } from '../src/board'
import type { Device, Charges, Frame } from '../src/types'
const pre = document.querySelector('pre')!
const print = (v: unknown) => {
  pre.textContent += JSON.stringify(v) + '\n'
}
const worker = new Worker(new URL('../src/sim/worker.ts', import.meta.url), { type: 'module' })
function solve(version: number, devices: Device[] | undefined, charges: Charges): Promise<Frame> {
  return new Promise((resolve, reject) => {
    worker.onmessage = ({ data }) => (data.error ? reject(Error(data.error)) : resolve(data))
    worker.onerror = (e) => reject(Error(e.message))
    worker.postMessage({ version, devices, charges })
  })
}
async function main() {
  const loop: Device[] = [
    { id: 'v', kind: 'BATTERY', xz: [0, 0, 12, 0], params: [10, 1e-9] },
    { id: 'cap', kind: 'CAPACITOR', xz: [0, 0, 12, 0], params: [1, 1] },
  ]
  const samples: number[] = []
  const start = performance.now()
  let cap = 0,
    error = 0
  for (let i = 1; i <= 200; i++) {
    const t = performance.now(),
      response = await solve(1, i === 1 ? loop : undefined, { cap })
    if (i === 1) {
      pre.textContent = ''
      print({ startup: performance.now() - start, engine: (response as any).info })
    } else samples.push(performance.now() - t)
    cap = response.readings.cap.charge!
    error = Math.max(error, Math.abs(cap - 10 * (1 - Math.exp(-i * 0.05))))
  }
  samples.sort((a, b) => a - b)
  print({ ticks: 200, median: samples[99], p95: samples[189], max: samples.at(-1), error })
  if (!(error < 0.002)) throw Error('RC drift')
  const example = devices(demo())
  const times: number[] = []
  for (let i = 0; i < 100; i++) {
    const t = performance.now()
    const response = await solve(2, i ? undefined : example, {})
    if (!i) print({ example: response.readings })
    times.push(performance.now() - t)
  }
  times.sort((a, b) => a - b)
  print({ board: example.length, median: times[49], p95: times[94], max: times.at(-1) })
  print('Done')
}
main()
  .catch((e) => print(String(e)))
  .finally(() => worker.terminate())

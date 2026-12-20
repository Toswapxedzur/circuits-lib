import { createRenderer } from '../src/render'
import { demo } from '../src/board'
import type { Board } from '../src/types'
const pre = document.querySelector('pre')!
const frame = () => new Promise<number>((resolve) => requestAnimationFrame(resolve))
async function measure() {
  const canvas = document.createElement('canvas')
  canvas.style.cssText = 'width:' + 1920 / devicePixelRatio + 'px;height:' + 1080 / devicePixelRatio + 'px'
  document.body.append(canvas)
  const r = await createRenderer(canvas)
  const gl = canvas.getContext('webgl2')!
  pre.textContent = gl.getParameter(gl.RENDERER) + '\n'
  for (const count of [17, 100, 1000, 10000, -100, -1000, -10000]) {
    const total = Math.abs(count)
    const mixed = count < 0,
      pitch = mixed ? 4 : 2
    const n = Math.ceil(Math.sqrt(total / pitch))
    const board: Board =
      count === 17
        ? demo()
        : {
            title: mixed ? 'Mixed' : 'Wire grid',
            mode: '3d',
            cols: pitch * n,
            rows: Math.ceil(total / n) * (mixed ? 2 : 1),
            parts: Array.from({ length: total }, (_, i) => ({
              model: mixed ? ['resistor', 'led', 'lamp', 'motor', 'capacitor_small'][i % 5] : 'wire_2',
              id: 'part' + i,
              turn: 0,
              x: (i % n) * pitch * 12 + pitch * 3,
              y: 0,
              z: Math.floor(i / n) * (mixed ? 24 : 12),
            })),
          }
    // Synthetic readings isolate dynamic light binning, animation and shadow draws from ngspice.
    let readings = mixed
      ? Object.fromEntries(board.parts.map((p) => [p.id, { current: 0.016, voltage: 4.4 }]))
      : {
          p16: { current: 0.044, voltage: 4.4 },
          p7: { current: 0.016, voltage: 4.4 },
          p4: { current: 0.016, voltage: 0.8 },
        }
    const times: number[] = []
    const x = (board.cols - 1) * 6,
      z = (board.rows - 1) * 6,
      d = (board.cols + 2) * 10
    let last = await frame()
    for (let i = 0; i < 150; i++) {
      const angle = (i - 75) * 0.006
      r.camera.position.set(x + d * 0.65 * Math.sin(angle), d * 0.8, z + d * 0.65 * Math.cos(angle))
      r.camera.lookAt(x, 0, z)
      if (mixed && i % 3 === 0) readings = { ...readings }
      r.draw(board, readings, null, true, null, 1 / 60)
      const t = await frame()
      if (i >= 30) times.push(t - last)
      last = t
    }
    times.sort((a, b) => a - b)
    pre.textContent +=
      JSON.stringify({
        count: total,
        mixed,
        width: canvas.width,
        height: canvas.height,
        fps: 120000 / times.reduce((a, b) => a + b),
        median: times[59],
        p95: times[113],
        ...r.stats,
      }) + '\n'
  }
  r.dispose()
  pre.textContent += 'Done'
}
measure().catch((e) => (pre.textContent += String(e)))

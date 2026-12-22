import type { Board, Readings } from '../types'
import { drive } from '../emitterPower'
import { emission, lightSourceId, opticalKey } from '../lightPaths'
import { LightingEncoder, type LightingFrame } from './lightingFrame'

type Request = { board: Board; readings: Readings; key: string }
function requestKey(board: Board, readings: Readings) {
  const gains = []
  for (const p of board.parts)
    if (emission(p, board)) gains.push(drive(p.model, readings[lightSourceId(board, p)]))
  return JSON.stringify([opticalKey(board), gains])
}

// One in flight and one latest request. Never accumulate ray trees or
// allow the response from a cancelled placement to light the real board.
export class LightingQueue {
  private worker?: Worker
  private failed = false
  private current?: Request
  private busy = false
  private ready?: LightingFrame
  private key?: string
  constructor(
    private create = () => new Worker(new URL('./rayWorker.ts', import.meta.url), { type: 'module' }),
  ) {}
  request(board: Board, readings: Readings) {
    const key = requestKey(board, readings)
    if (this.current?.key === key) return
    this.current = { board, readings, key }
    this.pump()
  }
  cancel() {
    this.current = undefined
    this.key = undefined
    this.ready = undefined
  }
  get result() {
    return this.current?.key === this.key ? this.ready : undefined
  }
  private pump() {
    const next = this.current
    if (!next || this.busy || this.result) return
    const fallback = () => {
      this.worker?.terminate()
      this.failed = true
      this.busy = false
      if (this.current) {
        this.ready = new LightingEncoder().encode(this.current.board, this.current.readings, true)
        this.key = this.current.key
      }
    }
    if (this.failed) return fallback()
    try {
      const worker = (this.worker ??= this.create())
      worker.onmessage = ({ data }) => {
        this.busy = false
        if (this.current?.key === next.key) {
          this.key = next.key
          this.ready = data
        }
        this.pump()
      }
      worker.onmessageerror = fallback
      worker.onerror = fallback
      this.busy = true
      worker.postMessage({ board: next.board, readings: next.readings })
    } catch {
      fallback()
    }
  }
  dispose() {
    this.cancel()
    this.worker?.terminate()
  }
}

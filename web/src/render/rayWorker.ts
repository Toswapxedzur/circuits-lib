import { LightingEncoder, transfer } from './lightingFrame'
import type { Board, Readings } from '../types'

// One disposable request at a time. A preview never drives a sensor in the circuit.
self.onmessage = ({ data }: { data: { board: Board; readings: Readings } }) => {
  const result = new LightingEncoder().encode(data.board, data.readings, true)!
  self.postMessage(result, { transfer: transfer(result) })
}

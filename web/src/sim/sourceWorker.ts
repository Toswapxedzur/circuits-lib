import { traceBatch } from './sourceBatch'
import type { Board } from '../types'

self.onmessage = ({ data }: { data: { board: Board; ids: string[] } }) => {
  const batch = traceBatch(data.board, data.ids)
  self.postMessage(batch, { transfer: batch.map((s) => s.volume.buffer as ArrayBuffer) })
}

import { Vector3 } from 'three'
import { faceMatrix } from './panelPose'
import { contactKeys, deviceKey, topPinKey } from './contactPlane'
import { poseOf } from './worldModel'
import { contacts, devices } from './board'
import type { Board, Part, Readings } from './types'
import { t } from './i18n'

export function terminalAt(p: Part, point: { x: number; y: number; z: number }, board?: Board) {
  if (board && p.studs) {
    point = new Vector3(point.x, point.y, point.z).applyMatrix4(poseOf(board, p).invert())
    p = { ...p, x: 0, y: 0, z: 0, turn: 0, yaw: undefined }
  } else if (board && p.boardId) {
    const host = board.parts.find((q) => q.id === p.boardId)
    if (!host) return -1
    point = new Vector3(point.x, point.y, point.z).applyMatrix4(faceMatrix(board, host, p.under).invert())
  }
  if (p.loose || point.y < p.y + 3.5 || point.y > p.y + 5.1) return -1
  const pins = contacts(p, true)
  for (let j = 0; j < pins.length; j += 2)
    if (Math.hypot(pins[j] - point.x, pins[j + 1] - point.z) <= 3.6) return j / 2
  return -1
}
// Recover node potentials from solved branch drops, referencing the negative
// battery terminal on each connected circuit. Unknown branches stay unknown.
export function potentials(board: Board, readings: Readings) {
  const graph = new Map<string, [string, number][]>(),
    roots: string[] = []
  function edge(a: string, b: string, v: number) {
    if (!graph.has(a)) graph.set(a, [])
    graph.get(a)!.push([b, v])
  }
  for (const d of devices(board, false, false)) {
    const pins = d.xz,
      a = deviceKey(d, 0)
    if (d.kind === 'CONDUCTOR') {
      for (let j = 2; j < pins.length; j += 2) {
        const b = deviceKey(d, j)
        edge(a, b, 0)
        edge(b, a, 0)
      }
    } else if (d.kind !== 'NONE' && d.kind !== 'TRANSISTOR' && readings[d.id]) {
      const b = deviceKey(d, pins.length === 6 ? 4 : 2)
      edge(a, b, -readings[d.id].voltage)
      edge(b, a, readings[d.id].voltage)
      if (d.kind === 'BATTERY') roots.unshift(b)
      else roots.push(b)
    }
  }
  const values = new Map<string, number>()
  for (const root of roots) {
    if (values.has(root)) continue
    values.set(root, 0)
    const queue = [root]
    for (const node of queue)
      for (const [other, v] of graph.get(node) ?? []) {
        if (values.has(other)) continue
        values.set(other, values.get(node)! + v)
        queue.push(other)
      }
  }
  return values
}
export function terminalInfo(p: Part, pin: number, board: Board, values: Map<string, number>) {
  const name = topPinKey(p, pin, board)
  const v = values.get(name)
  const count = board.parts.filter((q) => {
    if (q.loose || q.id === p.id) return false
    if (
      q.lead?.ends.some(
        (e) =>
          e.target === p.id &&
          (e.pin === pin || (e.pin === -1 && (pin === 0 || pin === contacts(p, true).length / 2 - 1))),
      )
    )
      return true
    return contactKeys(board, q).includes(name)
  }).length
  return (
    t('Pin', '引脚') +
    ' ' +
    (pin + 1) +
    ' · ' +
    (v === undefined ? '—' : v.toFixed(3)) +
    ' V · ' +
    t(count + ' connected', '连接 ' + count)
  )
}
export function powerInfo(p: Part, readings: Readings) {
  const r = readings[p.id]
  if (!r) return ''
  const current = (r.current * 1000).toFixed(2) + ' mA'
  return p.model.startsWith('transistor_')
    ? current
    : current + ' · ' + (r.current * r.voltage * 1000).toFixed(2) + ' mW'
}

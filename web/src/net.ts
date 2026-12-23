import { deviceKey, pinKey } from './contactPlane'
import type { Device } from './types'
// Components sharing a solver node belong to one electrical island. Use
// closed conductors alone for the hover net, every branch for drive reuse.
export function network(plan: Device[], conductors = false) {
  const nodes = new Map<string, Device[]>()
  const pins = new Map<Device, string[]>()
  for (const d of plan) {
    const keys: string[] = []
    for (let i = 0; i < d.xz.length; i += 2) {
      const key = deviceKey(d, i)
      keys.push(key)
      if (!nodes.has(key)) nodes.set(key, [])
      nodes.get(key)!.push(d)
    }
    pins.set(d, keys)
  }
  const seen = new Map<string, string>()
  const byId = new Map(plan.map((d) => [d.id, d]))
  // A multi-channel device can use a reordered subset of its physical
  // terminals in each branch. Recover the requested one from its footprint.
  function footprintNode(first: Device, pin: number, footprint: number[]) {
    if (!first.nodes) return pinKey(footprint, 2 * pin, first.plane)
    for (const branch of plan) {
      if (branch !== first && !branch.id.startsWith(first.id + '~')) continue
      for (let i = 0; i < branch.xz.length; i += 2)
        if (branch.xz[i] === footprint[pin * 2] && branch.xz[i + 1] === footprint[pin * 2 + 1])
          return deviceKey(branch, i)
    }
    return ''
  }
  return (id: string, pin = 0, footprint?: number[] | string) => {
    const first = byId.get(id)
    if (!first) return ''
    if (!conductors && seen.has(id)) return seen.get(id)!
    const start =
      typeof footprint === 'string'
        ? footprint
        : footprint
          ? footprintNode(first, pin, footprint)
          : pins.get(first)![pin]
    const queue = new Set<string>(conductors ? [start] : pins.get(first))
    const found = new Set<Device>()
    for (const key of queue)
      for (const d of nodes.get(key) ?? []) {
        if (found.has(d)) continue
        found.add(d)
        if (!conductors || d.kind === 'CONDUCTOR') for (const k of pins.get(d)!) queue.add(k)
      }
    if (conductors) return [...new Set(Array.from(found, (d) => d.id.split('~')[0]))].join(' ')
    // Number nodes in stable part/pin order so rigid moves keep the drive.
    const ids = new Map<string, number>()
    const fingerprint = JSON.stringify(
      [...found]
        .sort((a, b) => a.id.localeCompare(b.id))
        .map((d) => ({
          ...d,
          nodes: undefined,
          xz: pins.get(d)!.map((k) => {
            if (!ids.has(k)) ids.set(k, ids.size)
            return ids.get(k)
          }),
        })),
    )
    for (const d of found) seen.set(d.id, fingerprint)
    return fingerprint
  }
}

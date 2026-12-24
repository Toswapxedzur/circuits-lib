import { physical } from './kit'
import type { Part } from './types'

export const starter = [
  '',
  'battery',
  'wire_2',
  'wire_3',
  'switch',
  'lamp',
  'led',
  'resistor',
  'spotlight',
  'mirror',
]
export const slotFor = (key: string) => (/^\d$/.test(key) ? Number(key) : 0)
type List = 'slots' | 'favorites' | 'recent'
const key = (name: List) => 'circuitslib:inventory:1:' + name
export function slots(items: string[]) {
  return ['', ...Array.from({ length: 9 }, (_, i) => (physical.includes(items[i + 1]) ? items[i + 1] : ''))]
}
export function loadList(name: List): string[] {
  try {
    const data = JSON.parse(localStorage.getItem(key(name)) ?? 'null')
    if (name === 'slots' && Array.isArray(data) && data.length === 11) {
      if (data[10]) remember(data[10])
      saveList(name, slots(data))
    }
    if (Array.isArray(data)) return name === 'slots' ? slots(data) : data.filter((m) => physical.includes(m))
  } catch {}
  return name === 'slots' ? starter : []
}
export function saveList(name: List, items: string[]) {
  try {
    localStorage.setItem(key(name), JSON.stringify(name === 'slots' ? slots(items) : items))
    return true
  } catch {
    return false
  }
}
export function remember(model: string) {
  if (physical.includes(model))
    saveList('recent', [model, ...loadList('recent').filter((m) => m !== model)].slice(0, 20))
}
// Picking a block copies its settings, never its identity or connections.
export function configured(part: Part, source?: Part): Part {
  if (!source || part.model !== source.model) return part
  const {
    id,
    model,
    x,
    y,
    z,
    turn,
    locked,
    loose,
    free,
    releaseRotation,
    grab,
    cranking,
    mount,
    boardId,
    studs,
    yaw,
    panelOffset,
    under,
    ejected,
    driver,
    fibre,
    group,
    lead,
    pins,
    pivot,
    ...settings
  } = source
  return { ...settings, ...part, control: cranking ? 0 : (source.control ?? part.control) }
}

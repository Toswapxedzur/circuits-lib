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
  'varres_clock',
]
export const slotFor = (key: string) => (/^\d$/.test(key) ? Number(key) || 10 : 0)
type List = 'slots' | 'favorites' | 'recent'
const key = (name: List) => 'circuitslib:inventory:1:' + name
export function slots(items: string[]) {
  return ['', ...Array.from({ length: 10 }, (_, i) => (physical.includes(items[i + 1]) ? items[i + 1] : ''))]
}
export function loadList(name: List): string[] {
  try {
    const data = JSON.parse(localStorage.getItem(key(name)) ?? 'null')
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
  const { id, model, x, y, z, turn, locked, loose, ejected, driver, fibre, pins, pivot, ...settings } = source
  return { ...settings, ...part, control: source.control }
}

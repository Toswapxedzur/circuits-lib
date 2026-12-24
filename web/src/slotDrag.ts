import type { Part } from './types'
import { isInsert } from './opticalParts'
import { validate } from './worlds'
import type { viewport } from './viewport'
export type Templates = Record<number, Part[]>
const key = 'circuitslib:inventory:assemblies'
export function templates(): Templates {
  const result: Templates = {}
  try {
    const stored = JSON.parse(localStorage.getItem(key) ?? '{}')
    for (let i = 1; i <= 9; i++)
      if (stored[i]?.length) {
        try {
          const slot: Part[] = stored[i]
          let parts = slot
          // Bare insert and turnout presets need a temporary seat to pass
          // world validation. Retain only the preset in the quickbar.
          const p = slot[0]
          const turnout = p.model === 'motion_42'
          if (slot.length === 1 && (turnout || isInsert(p.model)) && !p.mount) {
            const host: Part = {
              id: p.id === 'stand' ? 'support' : 'stand',
              model: turnout ? 'motion_railway1' : 'panel_dual_12',
              empty: turnout ? undefined : true,
              x: p.x,
              y: 0,
              z: p.z,
              turn: p.turn,
            }
            parts = [host, { ...p, mount: { host: host.id, port: turnout ? 'track' : 'insert' } }]
          }
          validate({ mode: '3d', cols: 1, rows: 1, title: 'Slot', parts })
          result[i] = slot
        } catch {
          continue
        }
      }
  } catch {}
  return result
}
export function saveTemplates(next: Templates) {
  try {
    localStorage.setItem(key, JSON.stringify(next))
    return true
  } catch {
    return false
  }
}
export function startDrag(
  e: PointerEvent,
  view: ReturnType<typeof viewport>,
  get: (n: number) => Part[] | undefined,
  drop: (from: number, to: number, model: string) => void,
  done: () => void,
) {
  if (e.button !== 0 || !(e.target instanceof Element)) return
  const button = e.target.closest<HTMLElement>('[data-model]')
  const image = button?.querySelector('img')
  if (!button || !image || !button.dataset.model) return
  const model = button.dataset.model,
    from = Number(button.dataset.slot ?? 0)
  const abort = new AbortController(),
    options = { signal: abort.signal, capture: true }
  const rect = image.getBoundingClientRect()
  let grab: ReturnType<typeof view.grab>
  let drag: HTMLImageElement | undefined,
    over: HTMLElement | null = null
  function clear() {
    abort.abort()
    over?.classList.remove('drop-here')
    document.body.classList.remove('dragging-item', 'from-slot')
    if (!drag) return
    view.external()
    drag.remove()
  }
  function move(event: PointerEvent) {
    if (event.pointerId !== e.pointerId) return
    if (!drag) {
      if (Math.hypot(event.clientX - e.clientX, event.clientY - e.clientY) < 5) return
      if (rect.width && rect.height)
        grab = view.grab(
          model,
          !!from,
          (e.clientX - rect.left) / rect.width,
          (e.clientY - rect.top) / rect.height,
          get(from),
        )
      button!.setPointerCapture(e.pointerId)
      drag = image!.cloneNode() as HTMLImageElement
      drag.className = 'drag-item'
      document.body.append(drag)
      document.body.classList.add('dragging-item')
      if (from) document.body.classList.add('from-slot')
    }
    const x = event.clientX,
      y = event.clientY
    drag.style.left = x + 'px'
    drag.style.top = y + 'px'
    over?.classList.remove('drop-here')
    const hit = document.elementFromPoint(x, y)
    over = hit?.closest<HTMLElement>('[data-slot]:not([data-slot="0"]),.trash-slot') ?? null
    over?.classList.add('drop-here')
    const board = hit instanceof HTMLCanvasElement
    drag.hidden = board
    view.external(board ? { x, y, model, parts: get(from), grab } : undefined)
  }
  window.addEventListener('pointermove', move, options)
  window.addEventListener(
    'pointerup',
    (event) => {
      if (event.pointerId !== e.pointerId) return
      if (drag) {
        move(event)
        const suppress = (e: MouseEvent) => {
          e.stopImmediatePropagation()
          e.preventDefault()
        }
        window.addEventListener('click', suppress, { capture: true, once: true })
        window.setTimeout(() => window.removeEventListener('click', suppress, true), 100)
        if (over) drop(from, Number(over.dataset.slot ?? 0), model)
        else if (view.externalDrop()) done()
      }
      clear()
    },
    options,
  )
  window.addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'Escape') clear()
    },
    options,
  )
  window.addEventListener('blur', clear, options)
  window.addEventListener('pointercancel', clear, options)
  return clear
}

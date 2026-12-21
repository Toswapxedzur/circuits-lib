import type { ComponentProps, ReactNode } from 'react'
import { X } from 'lucide-react'
import { catalog } from './board'
import type { Part, Board } from './types'
export function Button({ label, children, ...rest }: ComponentProps<'button'> & { label: string }) {
  return (
    <button type="button" title={label} aria-label={label} {...rest}>
      {children}
    </button>
  )
}
export function Panel({
  title,
  close,
  children,
  side = 'left',
}: {
  title: string
  close: () => void
  children: ReactNode
  side?: string
}) {
  return (
    <section aria-label={title} role="dialog" className={'panel surface ' + side}>
      <header>
        <h2>{title}</h2>
        <Button label="Close" onClick={close}>
          <X />
        </Button>
      </header>
      {children}
    </section>
  )
}
const names: Record<string, string> = {
  '': 'Cursor',
  junction: 'Junction',
  tee_blue: 'Tee',
  wire_2: 'Wire #2',
  base_yellow: 'Blank plate',
  led: 'Red LED',
  resistor: 'Resistor',
  varres_bar: 'Slider',
  varres_clock: 'Dial',
  capacitor_small: 'Capacitor S',
  capacitor_medium: 'Capacitor M',
  capacitor_big: 'Capacitor L',
  battery_cell: 'Cell',
  press: 'Push button',
  solar_panel: 'Solar panel',
  transistor_npn: 'NPN',
  transistor_pnp: 'PNP',
}
export const label = (id: string) => names[id] ?? catalog.find((c) => c.model === id)?.label ?? id
export function replace(board: Board, part: Part) {
  return { ...board, parts: board.parts.map((p) => (p.id === part.id ? part : p)) }
}

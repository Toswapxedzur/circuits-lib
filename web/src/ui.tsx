import type { ComponentProps, ReactNode } from 'react'
import { X } from 'lucide-react'
import { t, language } from './i18n'
import { partName } from './partNames'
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
        <Button label={t('Close', '关闭')} onClick={close}>
          <X />
        </Button>
      </header>
      {children}
    </section>
  )
}
export const label = (id: string) => partName(id, language())
export function replace(board: Board, part: Part) {
  return { ...board, parts: board.parts.map((p) => (p.id === part.id ? part : p)) }
}

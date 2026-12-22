import {
  Children,
  Fragment,
  isValidElement,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
} from 'react'
import { ChevronDown } from 'lucide-react'
import { t } from './i18n'

type Option = ComponentProps<'option'>
function entries(children: ReactNode): Option[] {
  return Children.toArray(children).flatMap((c) =>
    !isValidElement<Option>(c) ? [] : c.type === Fragment ? entries(c.props.children) : [c.props],
  )
}
export function Choice({
  children,
  value,
  onChange,
  disabled,
  title,
  'aria-label': label,
}: ComponentProps<'select'>) {
  const ref = useRef<HTMLDivElement>(null)
  const list = entries(children),
    current = list.find((o) => String(o.value) === String(value))
  return (
    <span className="pick-list">
      <button
        type="button"
        disabled={disabled}
        title={title}
        aria-label={label}
        aria-haspopup="listbox"
        onClick={(e) => {
          const popup = ref.current!,
            rect = e.currentTarget.getBoundingClientRect()
          if (popup.matches(':popover-open')) {
            popup.hidePopover()
            return
          }
          popup.showPopover()
          popup.style.left = Math.min(innerWidth - popup.offsetWidth - 6, rect.left) + 'px'
          popup.style.top =
            (rect.bottom + popup.offsetHeight < innerHeight
              ? rect.bottom + 3
              : Math.max(4, rect.top - popup.offsetHeight - 3)) + 'px'
          popup.querySelector<HTMLElement>('[aria-selected=true]')?.focus()
        }}
      >
        <span>{current?.children}</span>
        <ChevronDown />
      </button>
      <div
        popover="auto"
        role="listbox"
        className="choice-popup"
        ref={ref}
        onKeyDown={(e) => {
          e.stopPropagation()
          if (['ArrowUp', 'ArrowDown'].includes(e.key)) {
            e.preventDefault()
            const buttons = Array.from(
              e.currentTarget.querySelectorAll('button:enabled'),
            ) as HTMLButtonElement[]
            buttons[
              (buttons.indexOf(document.activeElement as HTMLButtonElement) +
                (e.key === 'ArrowDown' ? 1 : -1) +
                buttons.length) %
                buttons.length
            ]?.focus()
          }
        }}
      >
        {list.map((o) => (
          <button
            type="button"
            role="option"
            value={String(o.value)}
            aria-selected={o === current}
            key={String(o.value)}
            disabled={o.disabled}
            onClick={() => {
              ref.current!.hidePopover()
              const target = { value: String(o.value) } as HTMLSelectElement
              onChange?.({ target, currentTarget: target } as React.ChangeEvent<HTMLSelectElement>)
            }}
          >
            {o.children}
          </button>
        ))}
      </div>
    </span>
  )
}

type Input = ComponentProps<'input'>
export function Field(props: Input) {
  const { type, value, checked, onChange, disabled } = props
  const [exact, editing] = useState(false)
  const label = props['aria-label']
  function set(x: string, flag = false) {
    const target = { value: x, checked: flag, valueAsNumber: Number(x) } as HTMLInputElement
    onChange?.({ target, currentTarget: target } as React.ChangeEvent<HTMLInputElement>)
  }
  if (type === 'number') return <Scrub {...props} />
  if (type === 'color')
    return (
      <span className="tints">
        {[
          '#ffffff',
          '#ff514c',
          '#ffa636',
          '#fff35e',
          '#67fa99',
          '#60e7ff',
          '#6489ff',
          '#be72ff',
          '#ed69bd',
          '#222535',
        ].map((c) => (
          <button
            type="button"
            key={c}
            title={c}
            style={{ background: c }}
            aria-pressed={value === c}
            onClick={() => set(c)}
          />
        ))}
        <input
          type="text"
          key={String(value)}
          defaultValue={value}
          maxLength={7}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur()
          }}
          onBlur={(e) => {
            if (/^#[a-f0-9]{6}$/i.test(e.target.value)) set(e.target.value)
            else e.target.value = String(value)
          }}
        />
      </span>
    )
  if (type === 'checkbox')
    return (
      <button
        type="button"
        className="tiny-toggle"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => set('', !checked)}
      />
    )
  const lo = Number(props.min ?? 0),
    hi = Number(props.max ?? 100),
    step = Number(props.step ?? 1),
    v = Number(value)
  const adjust = (x: number) =>
    set(String(+Math.min(hi, Math.max(lo, lo + step * Math.round((x - lo) / step))).toFixed(8)))
  if (exact)
    return (
      <input
        autoFocus
        type="text"
        className="scrub"
        inputMode="decimal"
        aria-label={label}
        defaultValue={v}
        onFocus={(e) => e.currentTarget.select()}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.stopPropagation()
            editing(false)
          } else if (e.key === 'Enter') e.currentTarget.blur()
        }}
        onBlur={(e) => {
          const value = e.target.value.trim()
          if (value && Number.isFinite(Number(value))) adjust(Number(value))
          editing(false)
        }}
      />
    )
  function slide(e: React.PointerEvent<HTMLButtonElement>) {
    const b = e.currentTarget,
      r = b.getBoundingClientRect()
    const next = lo + ((hi - lo) * (e.clientX - r.left)) / r.width
    adjust(e.shiftKey ? Number(b.dataset.start) + (next - Number(b.dataset.down)) * 0.1 : next)
  }
  return (
    <button
      type="button"
      className="track"
      role="slider"
      title={t('Double-click to enter a value · Shift for fine control', '双击输入数值 · Shift 微调')}
      onDoubleClick={() => editing(true)}
      disabled={disabled}
      aria-label={label}
      aria-valuemin={lo}
      aria-valuemax={hi}
      aria-valuenow={v}
      aria-valuetext={props['aria-valuetext']}
      onPointerDown={(e) => {
        const b = e.currentTarget,
          r = b.getBoundingClientRect()
        b.dataset.start = String(v)
        b.dataset.down = String(lo + ((hi - lo) * (e.clientX - r.left)) / r.width)
        b.setPointerCapture(e.pointerId)
        slide(e)
      }}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) slide(e)
      }}
      onKeyDown={(e) => {
        if (e.key.startsWith('Arrow') || e.key === 'Home' || e.key === 'End') {
          e.preventDefault()
          e.stopPropagation()
          adjust(
            e.key === 'Home'
              ? lo
              : e.key === 'End'
                ? hi
                : v + step * (['ArrowLeft', 'ArrowDown'].includes(e.key) ? -1 : 1),
          )
        }
      }}
    >
      <i style={{ width: ((v - lo) / (hi - lo)) * 100 + '%' }} />
    </button>
  )
}
function Scrub({ defaultValue, onBlur, min, max, title, ...props }: Input) {
  const ref = useRef({ start: 0, v: 0, moved: false })
  return (
    <input
      {...props}
      className="scrub"
      min={min}
      max={max}
      type="text"
      inputMode="decimal"
      defaultValue={defaultValue}
      title={title ?? t('Drag to adjust · Shift for fine control', '拖动调整 · Shift 微调')}
      onPointerDown={(e) => {
        const input = e.currentTarget
        input.setPointerCapture(e.pointerId)
        ref.current = { start: e.clientX, v: Number(input.value) || 0, moved: false }
      }}
      onPointerMove={(e) => {
        const input = e.currentTarget
        if (!input.hasPointerCapture(e.pointerId)) return
        const { start, v } = ref.current,
          delta = e.clientX - start
        if (Math.abs(delta) < 3 && !ref.current.moved) return
        ref.current.moved = true
        input.value = String(
          +Math.max(
            Number(min ?? -Infinity),
            Math.min(Number(max ?? Infinity), v + delta * (Math.abs(v) || 1) * (e.shiftKey ? 0.001 : 0.01)),
          ).toPrecision(6),
        )
      }}
      onPointerUp={(e) => {
        if (ref.current.moved) e.currentTarget.blur()
        else e.currentTarget.select()
      }}
      onBlur={onBlur}
    />
  )
}

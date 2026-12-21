import { limits } from './dynamics'
import type { EditorProps, V3 } from './types'

type NumericProps = {
  label: string
  name: keyof typeof limits
  value?: number
  clear?: () => void
  change: (value: number) => void
  notice: EditorProps['notice']
}

export function Numeric({ label, name, value, change, notice, clear }: NumericProps) {
  const [min, max] = limits[name]
  return (
    <input
      key={value}
      type="number"
      aria-label={label}
      min={min}
      max={max}
      step="any"
      title={`${min} to ${max}`}
      defaultValue={value ?? ''}
      placeholder={clear ? 'Off' : undefined}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur()
      }}
      onBlur={({ currentTarget: input }) => {
        const n = input.valueAsNumber
        if (clear && !input.value && !input.validity.badInput) {
          if (value !== undefined) clear()
        } else if (!Number.isFinite(n) || n < min || n > max) {
          input.value = String(value ?? '')
          notice(`Enter a value from ${min} to ${max}`)
        } else if (n !== value) change(n)
      }}
    />
  )
}

type VectorProps = Pick<NumericProps, 'label' | 'notice'> & {
  name: 'impulse' | 'wind' | 'flow'
  value?: V3
  change: (value: V3) => void
}

export function VectorInput({ label, name, value = [0, 0, 0], change, notice }: VectorProps) {
  return (
    <div className="physics-vector" role="group" aria-label={label}>
      <span>{label} (units/s)</span>
      {['X', 'Y', 'Z'].map((axis, i) => (
        <label key={axis}>
          {axis}
          <Numeric
            name={name}
            label={label + ' ' + axis}
            value={value[i]}
            notice={notice}
            change={(n) => {
              const next: V3 = [...value]
              next[i] = n
              change(next)
            }}
          />
        </label>
      ))}
    </div>
  )
}

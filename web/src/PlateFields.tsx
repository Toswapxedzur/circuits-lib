import { useState } from 'react'
import { Check } from 'lucide-react'
import { Field } from './Controls'
import { finishName } from './BoardFields'
import { finishes, palettes } from './baseboard'
import { panelOf, type Panel } from './panels'
import { reshape, cutPanel, resizePanel } from './panelPlacement'
import { SurfaceControls } from './SurfaceControls'
import type { Part } from './types'
import { t } from './i18n'

export function PlateFields({
  part,
  change,
  notice,
}: {
  part: Part
  change: (p: Part) => void
  notice: (message: string) => void
}) {
  const s = panelOf(part),
    { cols, rows, finish, fixed, faces } = s
  const [mode, setMode] = useState<'cell' | 'row' | 'column'>('cell')
  const [offset, page] = useState([0, 0])
  const w = Math.min(cols, 12),
    h = Math.min(rows, 6)
  const x = Math.min(offset[0], cols - w),
    z = Math.min(offset[1], rows - h)
  const holes = new Set(s.holes)
  const patch = (next: Partial<Panel>) => change(reshape(part, { ...s, ...next }))
  function dimension(key: 'cols' | 'rows', label: string) {
    const value = s[key],
      max = Math.min(4096, Math.floor(100000 / (key === 'cols' ? rows : cols)))
    return (
      <div className="placement-number">
        <span>{label}</span>
        <Field
          type="number"
          aria-label={label}
          key={value}
          defaultValue={value}
          min={1}
          max={max}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur()
          }}
          onBlur={({ currentTarget: input }) => {
            const n = Number(input.value)
            if (Number.isInteger(n) && n >= 1 && n <= max)
              patch(resizePanel(s, key === 'cols' ? n : cols, key === 'rows' ? n : rows))
            else input.value = String(value)
          }}
        />
      </div>
    )
  }
  return (
    <div className="placement-fields">
      {dimension('cols', t('Columns', '列数'))}
      {dimension('rows', t('Rows', '行数'))}
      <div className="placement-choice">
        <span>{t('Mount', '固定方式')}</span>
        <button aria-pressed={fixed} onClick={() => patch({ fixed: true, faces: 1 })}>
          {t('Glued', '粘合')}
        </button>
        <button aria-pressed={!fixed} onClick={() => patch({ fixed: false })}>
          {t('Free', '自由')}
        </button>
      </div>
      <div className="placement-choice">
        <span>{t('Studs', '接点')}</span>
        <button aria-pressed={faces === 1} onClick={() => patch({ faces: 1 })}>
          {t('Top', '单面')}
        </button>
        <button aria-pressed={faces === 2} onClick={() => patch({ faces: 2, fixed: false })}>
          {t('Both sides', '双面')}
        </button>
      </div>
      <div className="placement-choice">
        <span>{t('Finish', '颜色')}</span>
        {finishName(finish)}
      </div>
      <div className="placement-colors">
        {finishes.map((f) => (
          <button
            key={f}
            title={finishName(f)}
            aria-label={finishName(f)}
            aria-pressed={finish === f}
            style={{
              background:
                f === 'clear' ? 'linear-gradient(135deg,#d5edff,#8298ad55)' : '#' + palettes[f].split(' ')[3],
            }}
            onClick={() => patch({ finish: f })}
          >
            {finish === f && <Check size={14} />}
          </button>
        ))}
      </div>
      <div className="placement-choice">
        <span>{t('Cut', '开孔')}</span>
        {(['cell', 'row', 'column'] as const).map((m, i) => (
          <button key={m} aria-pressed={mode === m} onClick={() => setMode(m)}>
            {[t('Cell', '单格'), t('Row', '整行'), t('Column', '整列')][i]}
          </button>
        ))}
      </div>
      <div className="cut-preview" style={{ gridTemplateColumns: 'repeat(' + w + ',1fr)', width: w * 23 }}>
        {Array.from({ length: w * h }, (_, k) => {
          const a = x + (k % w),
            b = z + Math.floor(k / w),
            i = a + cols * b
          const label = a + 1 + ' × ' + (b + 1)
          return (
            <button
              key={i}
              aria-label={label}
              title={label}
              aria-pressed={holes.has(i)}
              onClick={() => {
                const next = cutPanel(s, i, mode)
                if (next === s) notice(t('Keep at least one stud', '请至少保留一个接点'))
                else patch(next)
              }}
            />
          )
        })}
      </div>
      <div className="placement-choice">
        {cols > w && (
          <>
            <button disabled={!x} onClick={() => page([Math.max(0, x - w), z])}>
              ←
            </button>
            {x + 1}–{x + w}
            <button disabled={x + w >= cols} onClick={() => page([x + w, z])}>
              →
            </button>
          </>
        )}
        {rows > h && (
          <>
            <button disabled={!z} onClick={() => page([x, Math.max(0, z - h)])}>
              ↑
            </button>
            {z + 1}–{z + h}
            <button disabled={z + h >= rows} onClick={() => page([x, z + h])}>
              ↓
            </button>
          </>
        )}
        {!!holes.size && (
          <button onClick={() => patch({ holes: undefined })}>
            {t('Fill all', '全部填上')} ({holes.size})
          </button>
        )}
      </div>
      <details>
        <summary>{t('Optical surface', '光学表面')}</summary>
        <SurfaceControls p={part} update={(v) => change({ ...part, ...v })} notice={notice} />
      </details>
    </div>
  )
}

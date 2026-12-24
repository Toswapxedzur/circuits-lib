import { Check } from 'lucide-react'
import { toggled } from './board'
import { Choice, Field } from './Controls'
import { beamWidthRange, drivePrograms } from './dynamics'
import { language, t } from './i18n'
import { isColorLed, ledColor, ledLens, ledModels } from './ledColors'
import { surfaceOf } from './opticalMaterials'
import { filterLight } from './opticalParts'
import { partName } from './partNames'
import { hasPane, placementStats, sensorFilter } from './placementStats'
import { standModel, standSpec, standWidths } from './stands'
import type { Part } from './types'
import './placementFields.css'

export { hasPlacementStats } from './placementStats'

type Props = { part: Part; change: (part: Part) => void }
type Stat = ReturnType<typeof placementStats>[number]

function StatField({ row, update }: { row: Stat; update: (patch: Partial<Part>) => void }) {
  const { label, value, min, max, unit, step, patch } = row
  if (step)
    return (
      <div className="placement-slider">
        <span>{label}</span>
        <Field
          type="range"
          min={min}
          max={max}
          value={value}
          step={step}
          aria-label={label}
          aria-valuetext={String(value) + unit}
          onChange={(e) => update(patch(e.target.valueAsNumber))}
        />
        <output>
          {value}
          {unit}
        </output>
      </div>
    )
  return (
    <div className="placement-number">
      <span>{label}</span>
      <Field
        key={value}
        type="number"
        aria-label={label}
        defaultValue={value}
        min={min}
        max={max}
        title={t(`${min} to ${max} ${unit}`, `${min} 至 ${max} ${unit}`)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
        }}
        onBlur={({ currentTarget: input }) => {
          const n = input.value.trim() ? Number(input.value) : NaN
          if (!Number.isFinite(n) || n < min || n > max) input.value = String(value)
          else if (n !== value) update(patch(n))
        }}
      />
      <span>{unit}</span>
    </div>
  )
}

function Binary({
  label,
  values,
  selected,
  set,
}: {
  label: string
  values: [string, string]
  selected: boolean
  set: (value: boolean) => void
}) {
  return (
    <div className="placement-choice" role="group" aria-label={label}>
      <span>{label}</span>
      {values.map((value, index) => (
        <button key={value} type="button" aria-pressed={selected === !!index} onClick={() => set(!!index)}>
          {value}
        </button>
      ))}
    </div>
  )
}

function initialStates(model: string): [string, string] {
  switch (model) {
    case 'motion_42':
      return [t('Branch', '岔道'), t('Straight', '直行')]
    case 'selector':
      return ['A1 ↔ A2', 'B1 ↔ B2']
    case 'tilt':
      return [t('Pin 1', '引脚 1'), t('Pin 2', '引脚 2')]
    case 'motion':
      return [t('Still', '静止'), t('Moving', '运动')]
    case 'wet':
      return [t('Dry', '干燥'), t('Wet', '浸水')]
    case 'fork':
      return [t('Clear', '无遮挡'), t('Blocked', '遮挡')]
    default:
      return [t('Open', '断开'), t('Closed', '闭合')]
  }
}

function PaneTint({ part, change }: Props) {
  const surface = surfaceOf(part)
  const { reflect, transmit } = filterLight(surface, [1, 1, 1])
  return (
    <>
      <div className="placement-choice" role="group" aria-label={t('Tint', '着色')}>
        <span>{t('Tint', '着色')}</span>
        <Field
          type="color"
          value={surface.color}
          onChange={(e) => change({ ...part, color: e.target.value })}
        />
      </div>
      <div className="placement-throughput">
        {t('White light', '白光')} · {t('Reflected', '反射')} {+(reflect * 100).toFixed(1)}% ·{' '}
        {t('Through', '透射')} {+(transmit * 100).toFixed(1)}%
      </div>
    </>
  )
}

export function PlacementFields({ part, change }: Props) {
  const { model } = part
  const update = (patch: Partial<Part>) => change({ ...part, ...patch })
  if (isColorLed(model)) {
    const active = ledLens(model, part.tint)
    return (
      <div className="placement-fields">
        <div className="placement-choice">
          <span>{t('LED color', '发光颜色')}</span>
          {partName(active, language())}
        </div>
        <div className="placement-colors" role="group" aria-label={t('LED color', '发光颜色')}>
          {ledModels.map((id) => {
            const label = partName(id, language())
            return (
              <button
                type="button"
                key={id}
                title={label}
                aria-label={label}
                aria-pressed={active === id}
                style={{ background: ledColor(id) }}
                onClick={() => update({ model: id, tint: undefined })}
              >
                {active === id && <Check size={14} strokeWidth={3} />}
              </button>
            )
          })}
        </div>
      </div>
    )
  }
  const stand = standSpec(model)
  const filter = sensorFilter(model)
  const source = beamWidthRange(model) && model !== 'signal' && model !== 'rgb'
  const tintLabel = filter ? t('Color filter', '滤光片') : t('Light tint', '光源颜色')
  return (
    <div className="placement-fields">
      {model === 'motion_73' && (
        <div className="placement-choice">
          <span>{t('Program', '程序')}</span>
          <Choice
            aria-label={t('Program', '程序')}
            value={part.program ?? 'manual'}
            onChange={(e) => update({ program: e.target.value as Part['program'] })}
          >
            {drivePrograms.map((key) => (
              <option value={key} key={key}>
                {
                  {
                    manual: t('Manual', '手动'),
                    inputs: t('Follow inputs', '跟随输入'),
                    line: t('Follow dark line', '黑线循迹'),
                    avoid: t('Avoid obstacles', '避障'),
                  }[key]
                }
              </option>
            ))}
          </Choice>
        </div>
      )}
      {stand && (
        <>
          <div className="placement-choice">
            <span>{t('Width', '宽度')}</span>
            <Choice
              aria-label={t('Width', '宽度')}
              value={stand.width}
              onChange={(e) => update({ model: standModel(model, Number(e.target.value)) })}
            >
              {standWidths.map((n) => (
                <option key={n} value={n}>
                  {n} px
                </option>
              ))}
            </Choice>
          </div>
          <Binary
            label={t('Insert', '插片')}
            values={[t('Empty', '空架'), stand.tube ? t('Tube', '镜筒') : t('Glass', '玻璃')]}
            selected={!part.empty}
            set={(filled) => update({ empty: !filled })}
          />
        </>
      )}
      {toggled(model) && (
        <Binary
          label={t('Initial state', '初始状态')}
          values={initialStates(model)}
          selected={(part.control ?? 0) > 0.5}
          set={(on) => update({ control: +on })}
        />
      )}
      {(filter || source) && (
        <div className="placement-choice">
          <span>{tintLabel}</span>
          <Choice
            aria-label={tintLabel}
            value={(filter ? part.filter : part.tint) ?? ''}
            onChange={(e) => update({ [filter ? 'filter' : 'tint']: e.target.value || undefined })}
          >
            <option value="">{filter ? t('None', '无') : t('Original', '原色')}</option>
            <option value="red">{t('Red', '红色')}</option>
            <option value="green">{t('Green', '绿色')}</option>
            <option value="blue">{t('Blue', '蓝色')}</option>
            {!filter && <option value="white">{t('White', '白色')}</option>}
          </Choice>
        </div>
      )}
      {placementStats(part).map((row) => (
        <StatField key={row.label} row={row} update={update} />
      ))}
      {hasPane(part) && <PaneTint part={part} change={change} />}
    </div>
  )
}

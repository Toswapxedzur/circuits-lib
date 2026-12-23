import { Choice, Field } from './Controls'
import { RotateCcw } from 'lucide-react'
import { limits } from './dynamics'
import { t } from './i18n'
import { isSplitter } from './opticalParts'
import { plateSurface, surfaceOf } from './opticalMaterials'
import { Numeric } from './PhysicsInputs'
import type { Board, Part, PhysicalPart } from './types'

const plateKeys = {
  reflectivity: 'plateReflectivity',
  roughness: 'plateRoughness',
  opacity: 'plateOpacity',
  absorption: 'plateAbsorption',
  refractiveIndex: 'plateIndex',
  color: 'plateFilter',
} as const satisfies Partial<Record<keyof Part, keyof Board>>
type Key = keyof typeof plateKeys
const keys = Object.keys(plateKeys) as Key[]
const resetPart = Object.fromEntries(keys.map((k) => [k, undefined]))
export const resetPlate = Object.fromEntries(keys.map((k) => [plateKeys[k], undefined]))

type Props = { notice: (message: string) => void } & (
  | { board: Board; change: (patch: Partial<Board>, key: string) => void }
  | { p: Part; update: (patch: PhysicalPart, group?: string) => void }
)

// Only store the field being edited. The rest continue to follow the selected
// material or board finish, including after a save and reload.
export function SurfaceControls(props: Props) {
  const plate = 'board' in props
  const surface = plate ? plateSurface(props.board) : surfaceOf(props.p)
  const custom = keys.some((k) => (plate ? props.board[plateKeys[k]] : props.p[k]) !== undefined)
  function change<K extends Key>(key: K, value: NonNullable<Part[K]>) {
    if ('board' in props) props.change({ [plateKeys[key]]: value }, plateKeys[key])
    else props.update({ [key]: value }, key + '-' + props.p.id)
  }
  function slider(key: Exclude<Key, 'color' | 'refractiveIndex'>, label: string) {
    const value = surface[key]
    const text = +(value * 100).toFixed(1) + '%'
    return (
      <label className="surface-slider">
        {label}
        <Field
          aria-label={label}
          aria-valuetext={text}
          type="range"
          min={limits[key][0]}
          max={limits[key][1]}
          step={0.001}
          value={value}
          onChange={(e) => change(key, e.target.valueAsNumber)}
        />
        <span>{text}</span>
      </label>
    )
  }
  const index = t('Refractive index', '折射率')
  return (
    <details className="surface-controls">
      <summary>{plate ? t('Board surface', '底板表面') : t('Surface optics', '表面光学属性')}</summary>
      <label>
        {t('Surface tint', '表面色调')}
        <Field type="color" value={surface.color} onChange={(e) => change('color', e.target.value)} />
      </label>
      {(plate || !isSplitter(props.p.model)) && slider('reflectivity', t('Reflectivity', '反射率'))}
      {slider('roughness', t('Roughness', '粗糙度'))}
      {slider('opacity', t('Opacity', '不透明度'))}
      {slider('absorption', t('Absorption', '吸收率'))}
      <label>
        {index}
        <Numeric
          name={plate ? 'plateIndex' : 'refractiveIndex'}
          label={index}
          value={surface.refractiveIndex}
          notice={props.notice}
          change={(value) => change('refractiveIndex', value)}
        />
      </label>
      {custom && (
        <button onClick={() => (plate ? props.change(resetPlate, 'surface') : props.update(resetPart))}>
          <RotateCcw /> {t('Reset surface', '重置表面属性')}
        </button>
      )}
    </details>
  )
}

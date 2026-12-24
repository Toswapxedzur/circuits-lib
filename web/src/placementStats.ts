import { catalog, toggled } from './board'
import { beamWidthRange, limits } from './dynamics'
import { rangeDistance, trimCapacitance, tripLimit, waveFrequency } from './expansion'
import { coilTurns } from './fields'
import { amplifierGain, radioChannel } from './functional'
import { t } from './i18n'
import { apertureLimit, beamWidth, sourceSize } from './illumination'
import { isColorLed } from './ledColors'
import { brightness } from './lightPaths'
import { surfaceOf } from './opticalMaterials'
import { isOptic, isInsert, isLens, isSplitter, isTube, focalLength, opticYaw } from './opticalParts'
import { standAngles, standSpec } from './stands'
import type { Part } from './types'

const ratings = new Map(catalog.map(({ model, params }) => [model, params]))
export const sensorFilter = (model: string) => ['solar_panel', 'photo', 'photodiode'].includes(model)
export const hasPane = (part: Part) => isOptic(part.model) || (!!standSpec(part.model) && !part.empty)

type Stat = {
  label: string
  value: number
  min: number
  max: number
  unit: string
  step?: number
  patch: (value: number) => Partial<Part>
}

// Keep units and inverse conversions together. A missing step means a wide
// dynamic range, where a scrub field is more useful than a linear slider.
export function placementStats(p: Part) {
  const { model } = p
  const rows: Stat[] = []
  const slider = (
    label: string,
    value: number,
    [min, max]: readonly [number, number],
    patch: Stat['patch'],
    unit = '',
    step = 1,
  ) => rows.push({ label, value: +value.toFixed(6), min, max, unit, step, patch })
  const control = (label: string, value: number, min: number, max: number, unit = '', step = 1) =>
    slider(label, value, [min, max], (n) => ({ control: (n - min) / (max - min) }), unit, step)
  const spec = standSpec(model)
  if (spec) {
    const { pan, tilt } = standAngles(p)
    if (spec.pan) slider(t('Pan', '水平转角'), pan, limits.pan, (pan) => ({ pan }), '°')
    if (spec.tilt) slider(t('Tilt', '俯仰角'), tilt, limits.tilt, (tilt) => ({ tilt }), '°')
  } else if (isOptic(model) && !isInsert(model)) control(t('Yaw', '水平转角'), opticYaw(p), -90, 90, '°')

  if (hasPane(p)) {
    const s = surfaceOf(p)
    const splitter = isSplitter(model)
    if (isTube(model))
      slider(t('Lens power', '透镜屈光力'), p.power ?? 2, limits.power, (power) => ({ power }))
    if (isLens(model))
      slider(t('Focal length', '焦距'), focalLength(p), [12, 120], (focalLength) => ({ focalLength }))
    slider(
      splitter ? t('Split ratio', '分光比') : t('Reflectivity', '反射率'),
      s.reflectivity * 100,
      [0, 100],
      (n) => (splitter ? { splitRatio: n / 100 } : { reflectivity: n / 100 }),
      '%',
    )
    slider(
      t('Transparency', '透明度'),
      (1 - s.opacity) * 100,
      [0, 100],
      (n) => ({ opacity: (100 - n) / 100 }),
      '%',
    )
    slider(t('Absorption', '吸收率'), s.absorption * 100, [0, 100], (n) => ({ absorption: n / 100 }), '%')
    slider(t('Roughness', '粗糙度'), s.roughness * 100, [0, 100], (n) => ({ roughness: n / 100 }), '%')
    slider(
      t('Refractive index', '折射率'),
      s.refractiveIndex,
      limits.refractiveIndex,
      (refractiveIndex) => ({ refractiveIndex }),
      '',
      0.01,
    )
    return rows
  }
  if (isColorLed(model)) return rows
  if (model === 'rgb') {
    control(t('Hue', '色相'), (p.control ?? 0) * 360, 0, 360, '°')
    return rows
  }

  if (['laser', 'spotlight', 'electromagnet'].includes(model))
    control(t('Elevation', '仰角'), (p.control ?? 25 / 65) * 65 - 25, -25, 40, '°')
  const width = beamWidthRange(model)
  if (width) {
    slider(
      t('Brightness', '亮度'),
      brightness(p) * 100,
      [0, limits.brightness[1] * 100],
      (n) => ({ brightness: n / 100 }),
      '%',
    )
    slider(
      t('Beam width', '光束宽度'),
      beamWidth(p),
      width,
      (beamWidth) => ({ beamWidth }),
      '°',
      model === 'laser' ? 0.1 : 1,
    )
    slider(
      t('Half-width', '发光面半宽'),
      sourceSize(p),
      [limits.sourceSize[0], apertureLimit(model)],
      (sourceSize) => ({ sourceSize }),
      '',
      0.1,
    )
  }
  if (model === 'magnet')
    slider(
      t('Strength (±X)', '磁力 (±X)'),
      p.magnetic ?? 1,
      limits.magnetic,
      (magnetic) => ({ magnetic }),
      '',
      0.05,
    )
  if (['electromagnet', 'relay', 'solenoid', 'inductor'].includes(model))
    slider(t('Coil turns', '线圈匝数'), coilTurns(p), limits.coil, (coil) => ({ coil }))
  if (sensorFilter(model))
    control(
      t('Background light', '背景光'),
      100 * (p.control ?? (model === 'solar_panel' ? 1 : 0)),
      0,
      100,
      '%',
    )
  if (model.startsWith('varres_'))
    control(
      model === 'varres_tee' ? t('Wiper', '滑动触点') : t('Resistance', '电阻'),
      10 + 990 * (p.control ?? 0),
      10,
      1000,
      ' Ω',
    )
  switch (model) {
    case 'motion_73':
      if (!p.program || p.program === 'manual') {
        slider('OUT1', 100 * (p.out1 ?? 0), [-100, 100], (n) => ({ out1: n / 100 }), '%')
        slider('OUT2', 100 * (p.out2 ?? 0), [-100, 100], (n) => ({ out2: n / 100 }), '%')
      }
      break
    case 'motion_79':
      control(t('Simulated rain', '模拟降雨'), 100 * (p.control ?? 0), 0, 100, ' mm/h')
      break
    case 'radio':
      control(t('Station', '电台'), radioChannel(p), 1, 3)
      break
    case 'amp':
      control(t('Voltage gain', '电压增益'), amplifierGain(p), 1, 100, '×')
      break
    case 'mic':
      control(t('Signal', '信号'), 100 * (p.control ?? 0), 0, 100, '%')
      break
    case 'digit':
      control(t('Digit', '显示数字'), Math.round(9 * (p.control ?? 8 / 9)), 0, 9)
      break
    case 'range':
      control(t('Distance', '目标距离'), rangeDistance(p), 0, 10, t(' posts', ' 格'), 0.1)
      break
    case 'trim':
      control(t('Capacitance', '电容量'), trimCapacitance(p), 100, 1000, ' µF')
      break
    case 'wave':
      control(t('Frequency', '频率'), waveFrequency(p), 0.25, 4, ' Hz', 0.01)
      break
    case 'fuse':
    case 'breaker': {
      const [min, max] = limits.tripCurrent
      rows.push({
        label: t('Trip current', '动作电流'),
        value: tripLimit(p),
        min,
        max,
        unit: 'A',
        patch: (tripCurrent) => ({ tripCurrent }),
      })
    }
  }

  const defaults = ratings.get(model)
  if (defaults) {
    function param(label: string, index: number, unit = 'Ω', scale = 1, min = 1e-12) {
      if (defaults?.[index] === undefined) return
      const params = defaults.map((v, i) => p.params?.[i] ?? v)
      rows.push({
        label,
        value: +(params[index] * scale).toPrecision(12),
        min: min * scale,
        max: 1e12 * scale,
        unit,
        patch: (n) => ({ params: params.map((v, i) => (i === index ? n / scale : v)) }),
      })
    }
    if (model === 'resistor' || model.startsWith('resistor_')) param(t('Resistance', '电阻'), 0)
    if (model.startsWith('capacitor_') || model === 'film20' || model === 'film100') {
      param(t('Capacitance', '电容量'), 0, 'µF', 1e6)
      param(t('Series resistance', '串联电阻'), 1, 'Ω', 1, 0)
    }
    if (model === 'diode') {
      param(t('Forward', '正向电阻'), 0)
      param(t('Reverse', '反向电阻'), 1)
    }
  }
  return rows
}

export function hasPlacementStats(model: string) {
  return (
    isColorLed(model) ||
    toggled(model) ||
    !!standSpec(model) ||
    placementStats({ model, id: '', x: 0, y: 0, z: 0, turn: 0 }).length > 0
  )
}

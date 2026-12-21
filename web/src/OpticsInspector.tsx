import { t } from './i18n'
import { invalidPlacementIndex, terminals } from './board'
import { fibreRoute, isFibreSource, isFibreTarget, suggestedLinks } from './fibre'
import { focalLength } from './opticalParts'
import { standAngles, standModel, standSpec, standWidths } from './stands'
import type { Board, Part } from './types'
import { label, replace } from './ui'

type Props = {
  scene: Board
  p: Part
  edit: (part: Part, group?: string) => boolean
  notice: (message: string) => void
}

// The 4-post base is half a pitch off the 3-post centre. Keep the ground
// terminal in place if possible, then try holding the positive terminal.
export function resizedStand(board: Board, p: Part, width: number) {
  const model = standModel(p.model, width)
  if (model === p.model || p.loose || p.locked) return
  const from = terminals(p)
  const to = terminals({ ...p, model })
  for (const i of [0, 2]) {
    const part = { ...p, model, x: p.x + from[i] - to[i], z: p.z + from[i + 1] - to[i + 1] }
    if (invalidPlacementIndex(replace(board, part)) < 0) return part
  }
}

const percent = (v: number) => +(v * 100).toFixed(1) + '%'
const sizeNames = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL']

export function StandControls({ scene, p, edit, notice }: Props) {
  const spec = standSpec(p.model)
  if (!spec) return null
  const { pan, tilt } = standAngles(p, scene)
  const { reflectivity = 0, opacity = 0, power = 2 } = p
  const insert = spec.tube ? t('lens tube', '透镜筒') : t('glass', '玻璃板')
  function slider(
    key: 'pan' | 'tilt' | 'power' | 'reflectivity' | 'opacity',
    title: string,
    value: number,
    max: number,
  ) {
    const fraction = max === 1
    return (
      <label>
        {title} · {fraction ? percent(value) : key === 'power' ? (value > 0 ? '+' : '') + value : value + '°'}
        <input
          type="range"
          min={fraction ? 0 : -max}
          max={max}
          step={fraction ? 0.01 : 1}
          value={value}
          onChange={(e) => edit({ ...p, [key]: e.target.valueAsNumber }, key + '-' + p.id)}
        />
      </label>
    )
  }

  return (
    <>
      <label className="physics-choice stand-size">
        {t('Glass size', '玻璃尺寸')}
        <select
          disabled={p.loose || p.locked}
          value={spec.width}
          onChange={(e) => {
            const part = resizedStand(scene, p, +e.target.value)
            if (part) edit(part)
            else
              notice(
                t(
                  'Leave room for the stand and support every terminal',
                  '请为支架留出空间，并确保每个接线柱都有支撑',
                ),
              )
          }}
        >
          {standWidths.map((w, i) => (
            <option key={w} value={w}>
              {sizeNames[i]} · {w} px
            </option>
          ))}
        </select>
      </label>
      {spec.pan && slider('pan', t('Pan', '水平转角'), p.pan ?? 0, 90)}
      {spec.tilt && slider('tilt', t('Tilt', '俯仰角'), p.tilt ?? 0, 60)}
      {(pan !== (p.pan ?? 0) || tilt !== (p.tilt ?? 0)) && (
        <p>
          {t('Driven ·', '电控角度 ·')}{' '}
          {[
            spec.pan && t(`${Math.round(pan)}° pan`, `水平 ${Math.round(pan)}°`),
            spec.tilt && t(`${Math.round(tilt)}° tilt`, `俯仰 ${Math.round(tilt)}°`),
          ]
            .filter(Boolean)
            .join(' · ')}
        </p>
      )}
      {!p.empty &&
        (spec.tube ? (
          <>
            {slider('power', t('Lens power', '透镜强度'), power, 3)}
            <p>
              {power
                ? `${t('Focal length', '焦距')} · ${focalLength(p)} px`
                : t('Flat glass · no focus', '平面玻璃 · 不聚焦')}
            </p>
          </>
        ) : (
          <>
            <label className="physics-choice">
              {t('Glass tint', '玻璃颜色')}
              <input
                type="color"
                value={p.color ?? '#ffffff'}
                onChange={(e) => edit({ ...p, color: e.target.value }, 'color-' + p.id)}
              />
            </label>
            {slider('reflectivity', t('Reflectivity', '反射率'), reflectivity, 1)}
            {slider('opacity', t('Opacity', '不透明度'), opacity, 1)}
            <p>
              {t('Transmission before tint ·', '着色前透射率 ·')}{' '}
              {percent((1 - reflectivity) * (1 - opacity))}
            </p>
          </>
        ))}
      <button className="device-action" onClick={() => edit({ ...p, empty: !p.empty })}>
        {p.empty ? t('Insert ', '装入') : t('Remove ', '取下')}
        {insert}
      </button>
    </>
  )
}

const widths = [1, 2, 3, 4] as const
function position(p: Part) {
  return `${label(p.model)} · ${p.x / 12}, ${p.z / 12}` + (p.y ? ' ↑' + p.y / 5 : '')
}

export function FibreControls({ scene, p, edit }: Props) {
  if (!isFibreSource(p.model) && !isFibreTarget(p.model)) return null
  const source = p.fibre ? p : scene.parts.find((q) => q.fibre?.target === p.id)
  const cable = source?.fibre
  if (!source || !cable) {
    // A collimator may collect or emit, but its single plug cannot do both.
    const taken = new Set(scene.parts.map((q) => q.fibre?.target))
    const free = scene.parts.filter(
      (q) => q.id !== p.id && !q.fibre && !taken.has(q.id) && !q.loose && !q.empty,
    )
    function picker(outgoing: boolean) {
      const compatible = outgoing ? isFibreTarget : isFibreSource
      const options = free.filter((q) => compatible(q.model))
      return (
        <label>
          {outgoing ? t('Fibre to', '光纤接至') : t('Fibre from', '光纤来自')}
          <select
            disabled={!options.length}
            value=""
            onChange={(e) => {
              const other = options.find((q) => q.id === e.target.value)
              if (!other) return
              const [start, end] = outgoing ? [p, other] : [other, p]
              const links = suggestedLinks(scene, start, end)
              edit({ ...start, fibre: { target: end.id, width: 3, links } })
            }}
          >
            <option value="">
              {options.length
                ? t('Fit cable and adapters…', '安装光纤和接头…')
                : outgoing
                  ? t('Add a receiver', '添加接收器')
                  : t('Add a light source', '添加光源')}
            </option>
            {options.map((q) => (
              <option key={q.id} value={q.id}>
                {position(q)}
              </option>
            ))}
          </select>
        </label>
      )
    }
    if (p.loose || p.empty) return null
    return (
      <>
        {isFibreSource(p.model) && picker(true)}
        {isFibreTarget(p.model) && picker(false)}
      </>
    )
  }

  const route = fibreRoute(scene, source)
  const receiver = route?.target ?? scene.parts.find((q) => q.id === cable.target)
  return (
    <>
      <p>
        {source.id === p.id
          ? t('Fibre to ', '光纤接至 ') +
            (receiver ? position(receiver) : t('missing receiver', '接收器缺失'))
          : t('Fibre from ', '光纤来自 ') + position(source)}
        <br />
        {receiver?.empty
          ? t('Insert the lens tube to reconnect', '装入透镜筒即可重新连接')
          : route?.status === 'connected'
            ? `${t('Coupling', '耦合效率')} · ${percent(route.efficiency)}`
            : route?.status === 'bend'
              ? t('Bend too tight · adjust length or aim', '弯曲过大 · 请调整长度或朝向')
              : t('Out of reach · move closer or add links', '长度不足 · 请移近或增加节数')}
      </p>
      <label className="physics-choice">
        {t('Jacket width', '护套宽度')}
        <select
          value={cable.width}
          onChange={(e) => {
            const width = widths.find((n) => n === +e.target.value)!
            edit({ ...source, fibre: { ...cable, width } })
          }}
        >
          {widths.map((w) => (
            <option key={w} value={w}>
              {w} px
            </option>
          ))}
        </select>
      </label>
      <label>
        {cable.links} {t('links', '节')} · {cable.links * 4} px
        <input
          type="range"
          aria-label={t('Fibre links', '光纤节数')}
          min={3}
          max={128}
          value={cable.links}
          onChange={(e) =>
            edit({ ...source, fibre: { ...cable, links: e.target.valueAsNumber } }, 'links-' + source.id)
          }
        />
      </label>
      <div className="row">
        {route && (
          <button
            className="device-action"
            onClick={() =>
              edit({ ...source, fibre: { ...cable, links: suggestedLinks(scene, source, route.target) } })
            }
          >
            {t('Fit length', '自动匹配长度')}
          </button>
        )}
        <button className="device-action" onClick={() => edit({ ...source, fibre: undefined })}>
          {t('Detach fibre', '拆下光纤')}
        </button>
      </div>
    </>
  )
}

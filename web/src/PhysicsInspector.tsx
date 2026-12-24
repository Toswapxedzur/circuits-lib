import { isColorLed } from './ledColors'
import { Choice as Dropdown, Field } from './Controls'
import { t, language } from './i18n'
import { useMemo } from 'react'
import { RotateCcw } from 'lucide-react'
import { apertureLimit } from './illumination'
import { beamWidth, brightness, sourceSize } from './lightPaths'
import { mountIndex } from './mounts'
import { interfaces } from './interfaces'
import { inertia } from './mechanics'
import { coilTurns } from './fields'
import { kitRotor, linear } from './driveKit'
import { builtIn, frictionOf, massOf, restitutionOf } from './worldModel'
import { label } from './ui'
import { measure } from './flat/symbol'
import { Numeric, VectorInput } from './PhysicsInputs'
import { beamWidthRange, limits } from './dynamics'
import { SurfaceControls } from './SurfaceControls'
import type { EditorProps, Part, PhysicalPart } from './types'

type Props = {
  p: Part
  editor: Pick<EditorProps, 'board' | 'runtime' | 'notice'>
  section?: 'source' | 'other'
  update: (patch: PhysicalPart, group?: string) => boolean
}

// Every descendant would close a loop if used as the next driver.
export function drivers(parts: Part[], id: string) {
  const children = new Map<string, string[]>()
  for (const p of parts) {
    if (!p.driver) continue
    const ids = children.get(p.driver) ?? []
    ids.push(p.id)
    children.set(p.driver, ids)
  }
  const blocked = new Set([id])
  for (const node of blocked) {
    for (const child of children.get(node) ?? []) blocked.add(child)
  }
  return parts.filter((p) => !blocked.has(p.id))
}

function Driver({ p, editor, update }: Props) {
  const { parts } = editor.board
  const options = useMemo(
    () =>
      drivers(parts, p.id).map((part) => (
        <option key={part.id} value={part.id}>
          {label(part.model)} · {part.x / 12}, {part.z / 12}
          {part.y ? ' ↑' + part.y / 5 : ''}
        </option>
      )),
    [parts, p.id, language()],
  )
  return (
    <label className="physics-driver">
      {p.joint === 'spring' ? t('Anchor', '锚点') : t('Driver', '驱动元件')}
      <Dropdown
        title={p.driver ?? t('Choose a part', '选择元件')}
        value={p.driver ?? ''}
        onChange={(e) => update({ driver: e.target.value || undefined })}
      >
        <option value="">
          {p.joint === 'spring' ? t('Starting position', '初始位置') : t('Independent', '独立')}
        </option>
        {options}
      </Dropdown>
    </label>
  )
}

const choiceNames: Record<string, string> = {
  red: '红色',
  green: '绿色',
  blue: '蓝色',
  white: '白色',
  shaft: '转轴',
  gear: '齿轮',
  hinge: '铰链',
  spring: '弹簧',
  plastic: '塑料',
  wood: '木材',
  rubber: '橡胶',
  steel: '钢',
  glass: '玻璃',
}
function choiceName(value: string, capitalize = false) {
  const english = capitalize ? value[0].toUpperCase() + value.slice(1) : value
  return t(english, choiceNames[value] ?? english)
}

function Choice<T extends string>({
  title,
  values,
  value,
  change,
  empty,
}: {
  title: string
  values: readonly T[]
  value?: T
  change: (value?: T) => void
  empty?: string
}) {
  return (
    <label className="physics-choice">
      {title}
      <Dropdown value={value ?? ''} onChange={(e) => change(values.find((v) => v === e.target.value))}>
        {empty && <option value="">{empty}</option>}
        {values.map((v) => (
          <option key={v} value={v}>
            {choiceName(v, true)}
          </option>
        ))}
      </Dropdown>
    </label>
  )
}

const rotary = (p: Part) => !!p.joint && p.joint !== 'spring'

export function PhysicsInspector({ p, editor, update, section }: Props) {
  const { board, notice, runtime } = editor
  const builtin = builtIn(p)
  const fixedDrive =
    kitRotor(p.model) || ['winch', 'servo_b', 'servo_f', 'servo_compact', 'servo_heavy'].includes(p.model)
  const fitted = mountIndex(board).children.has(p.id) || mountIndex(board).linked.has(p.id)
  const engaged = interfaces(board.parts).seats.has(p.id)
  const linked = engaged || rotary(p) || board.parts.some((q) => q.driver === p.id && rotary(q))
  const rotating = linked || fixedDrive || (builtin && p.motor)
  const rotor = runtime?.rotors[p.id]
  const body = runtime?.bodies[p.id]
  const spring = p.joint === 'spring'
  const material = p.material ?? (p.model === 'battery_cell' ? 'steel' : 'plastic')
  const width = beamWidthRange(p.model)
  function source(
    key: 'brightness' | 'beamWidth' | 'sourceSize',
    title: string,
    value: number,
    range: readonly [number, number],
    step: number,
  ) {
    const text =
      key === 'brightness'
        ? Math.round(value * 100) + '%'
        : value + (key === 'beamWidth' ? '°' : t(' units', ' 单位'))
    return (
      <label>
        {title} · {text}
        <Field
          aria-label={title}
          aria-valuetext={text}
          type="range"
          min={range[0]}
          max={range[1]}
          step={step}
          value={value}
          onChange={(e) => update({ [key]: e.target.valueAsNumber }, key + '-' + p.id)}
        />
      </label>
    )
  }
  function number(
    name: Exclude<keyof PhysicalPart & keyof typeof limits, 'impulse'>,
    title: string,
    fallback: number,
  ) {
    return (
      <label>
        {title}
        <Numeric
          name={name}
          label={title}
          value={p[name] ?? +fallback.toPrecision(5)}
          notice={notice}
          change={(n) => update({ [name]: n })}
        />
      </label>
    )
  }

  return (
    <>
      {width && section !== 'other' && (
        <>
          {p.model !== 'signal' && !isColorLed(p.model) && (
            <Choice
              title={t('Light tint', '光源颜色')}
              empty={t('Original', '原色')}
              values={['red', 'green', 'blue', 'white'] as const}
              value={p.tint}
              change={(tint) => update({ tint })}
            />
          )}
          {source('brightness', t('Brightness', '亮度'), brightness(p), limits.brightness, 0.01)}
          {source(
            'beamWidth',
            t('Beam width', '光束宽度'),
            beamWidth(p),
            width,
            p.model === 'laser' ? 0.1 : 1,
          )}
          {source(
            'sourceSize',
            t('Source half-width', '发光面半宽'),
            sourceSize(p),
            [limits.sourceSize[0], apertureLimit(p.model)],
            0.05,
          )}
          {[p.tint, p.brightness, p.beamWidth, p.sourceSize].some((v) => v !== undefined) && (
            <button
              className="meter-reset"
              onClick={() =>
                update({
                  tint: undefined,
                  brightness: undefined,
                  beamWidth: undefined,
                  sourceSize: undefined,
                })
              }
            >
              <RotateCcw /> {t('Reset light source', '重置光源')}
            </button>
          )}
        </>
      )}
      {section !== 'source' && (
        <>
          {['photo', 'photodiode', 'solar_panel'].includes(p.model) && (
            <Choice
              title={t('Color filter', '滤光片')}
              empty={t('None', '无')}
              values={['red', 'green', 'blue'] as const}
              value={p.filter}
              change={(filter) => update({ filter })}
            />
          )}
          {!p.empty &&
            !['photo', 'photodiode', 'solar_panel', 'color_sensor', 'collimator'].includes(p.model) && (
              <SurfaceControls p={p} update={update} notice={notice} />
            )}
          {engaged && <p>{t('Square shaft engaged', '方轴已接合')}</p>}
          {builtin && !fixedDrive && (
            <label
              className="motor-enable"
              title={
                linked
                  ? t('The mechanical link enables motor physics', '建立机械连接后，自动启用电机物理模拟')
                  : undefined
              }
            >
              {linked
                ? t('Motor physics · linked', '电机物理模拟 · 已连接')
                : t('Motor physics', '电机物理模拟')}
              <Field
                type="checkbox"
                checked={!!rotating}
                disabled={linked}
                onChange={(e) => update({ motor: e.target.checked })}
              />
            </label>
          )}
          {rotating && rotor && (
            <div className="meters">
              <div>
                <small>{t('Speed', '转速')}</small>
                <strong>
                  {linear(p)
                    ? rotor.speed.toFixed(1) + ' px/s'
                    : +((rotor.speed * 30) / Math.PI).toFixed(1) + ' rpm'}
                </strong>
              </div>
              <div>
                <small>{t('Torque', '扭矩')}</small>
                <strong>{measure(rotor.torque, 'N·m')}</strong>
              </div>
            </div>
          )}
          {p.loose && (
            <>
              {!p.free && (
                <button className="primary" onClick={() => update({ loose: undefined })}>
                  {t('Return to board', '放回底板')}
                </button>
              )}
              <p>
                {t('Disconnected', '已断开')}
                {body ? ' · ' + Math.hypot(...body.velocity).toFixed(1) + t(' units/s', ' 单位/秒') : ''}
              </p>
            </>
          )}
          <details className="physics-group">
            <summary>
              {t('Mechanical link', '机械连接')}
              {p.joint && ' · ' + choiceName(p.joint)}
            </summary>
            <Choice
              title={t('Joint', '连接类型')}
              empty={t('None', '无')}
              values={
                p.mount
                  ? (['shaft', 'gear', 'hinge'] as const)
                  : (['shaft', 'gear', 'hinge', 'spring'] as const)
              }
              value={p.joint}
              change={(joint) =>
                update({
                  joint,
                  driver: joint ? p.driver : undefined,
                  stiffness: undefined,
                  ratio: joint && joint !== 'spring' ? p.ratio : undefined,
                })
              }
            />
            {p.model === 'rotor' && !p.joint && p.axis && p.axis !== 'y' && (
              <button className="meter-reset" onClick={() => update({ axis: undefined })}>
                <RotateCcw /> {t('Restore square shaft axis', '恢复方轴方向')}
              </button>
            )}
            {p.joint && <Driver p={p} editor={editor} update={update} />}
            {rotary(p) &&
              p.driver &&
              number(
                'ratio',
                p.joint === 'gear' ? t('Speed × (reversed)', '转速比（反向）') : t('Speed ratio', '转速比'),
                1,
              )}
            {spring && number('stiffness', t('Spring stiffness', '弹簧刚度'), 12)}
            {spring && !p.loose && (
              <p>{t('Release one end to stretch the spring.', '释放一端即可拉伸弹簧。')}</p>
            )}
            {p.joint === 'hinge' && number('stiffness', t('Return (N·m/rad)', '复位刚度 (N·m/rad)'), 0.01)}
            {rotating && (
              <>
                {!builtin && !engaged && (
                  <Choice
                    title={t('Axis', '旋转轴')}
                    values={['x', 'y', 'z'] as const}
                    value={p.axis ?? 'y'}
                    change={(axis) => update({ axis })}
                  />
                )}
                {number('load', t('Load (N·m)', '负载 (N·m)'), 0)}
                {number('inertia', t('Inertia (kg·m²)', '转动惯量 (kg·m²)'), inertia(p))}
                {rotor && (
                  <p>
                    {linear(p)
                      ? t('Travel · ', '行程 · ') + rotor.angle.toFixed(1) + ' px'
                      : t('Angle · ', '角度 · ') + +(((rotor.angle * 180) / Math.PI) % 360).toFixed(1) + '°'}
                  </p>
                )}
              </>
            )}
          </details>
          <details className="physics-group">
            <summary>
              {t('Body', '物体')} · {choiceName(material)}
            </summary>
            <Choice
              title={t('Material', '材质')}
              values={['plastic', 'wood', 'rubber', 'steel', 'glass'] as const}
              value={material}
              change={(material) => update({ material })}
            />
            {number('mass', t('Mass', '质量'), massOf(p))}
            {number('friction', t('Friction', '摩擦系数'), frictionOf(p))}
            {number('restitution', t('Restitution', '恢复系数'), restitutionOf(p))}
            {[p.mass, p.friction, p.restitution].some((v) => v !== undefined) && (
              <button
                className="meter-reset"
                onClick={() => update({ mass: undefined, friction: undefined, restitution: undefined })}
              >
                <RotateCcw /> {t('Material defaults', '恢复材质默认值')}
              </button>
            )}
            {!p.loose && (
              <>
                <VectorInput
                  label={t('Launch velocity', '初速度')}
                  name="impulse"
                  value={p.impulse}
                  notice={notice}
                  change={(impulse) => update({ impulse })}
                />
                <p>
                  {fitted
                    ? t('Detach accessories first.', '请先取下配件。')
                    : p.ejected
                      ? t('Reinsert the cell first.', '请先装回电池。')
                      : p.locked
                        ? t('Unlock to release.', '请先解锁再释放。')
                        : t(
                            'Release disconnects the part and reserves its spot.',
                            '释放后，元件会断开连接，原位置保留。',
                          )}
                </p>
                <button
                  className="primary"
                  disabled={p.ejected || p.locked || fitted}
                  onClick={() => update({ loose: true })}
                >
                  {t('Release part', '释放元件')}
                </button>
              </>
            )}
          </details>
          <details className="physics-group">
            <summary>{t('Magnetism & flow', '磁场与流体')}</summary>
            {number('magnetic', t('Magnet (±X)', '磁力 (±X)'), p.model === 'magnet' ? 1 : 0)}
            {number('coil', t('Coil turns', '线圈匝数'), coilTurns(p))}
            {number('area', t('Area ×', '面积倍数'), 1)}
            {number('lift', t('Lift coefficient', '升力系数'), 0)}
          </details>
        </>
      )}
    </>
  )
}

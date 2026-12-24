import { flexible, leadOf, lengths, relink } from './cables'
import { Choice, Field } from './Controls'
import { t } from './i18n'
import { useMemo } from 'react'
import { RotateCcw, RotateCw, Trash2 } from 'lucide-react'
import { measurable, catalog, invalidPlacementIndex, isHolder, momentary, toggled } from './board'
import { Button, label, Panel, replace } from './ui'
import type { EditorProps, Part } from './types'
import { caseVoltage } from './cells'
import { drawerName } from './partNames'
import { language } from './i18n'
import {
  sealedCell,
  attachments,
  coverOn,
  fibrePort,
  mountIndex,
  physicalTools,
  settleMounts,
  guided,
} from './mounts'
import { validate, uid } from './worlds'
import { measure } from './flat/symbol'
import { neighbors } from './modules'
import { focalLength, isLens, isOptic, isSplitter, opticYaw, splitRatio } from './opticalParts'
import { MotionInspector } from './MotionInspector'
import { kitRotor } from './driveKit'
import { PhysicsInspector } from './PhysicsInspector'
import { DeviceControls, PinMap, deviceAdjustment, toggleLabel } from './DeviceInspector'
import { StandControls, FibreControls, InsertControls, focusText } from './OpticsInspector'
import { pinLabels } from './expansion'
import { amplifierGain, isFunctional, radioChannel, soundModel } from './functional'
import { Numeric } from './PhysicsInputs'
import './physicsInputs.css'
import './inspector.css'
import './deviceInspector.css'
import { brightness, emission, lightSourceId, paths } from './lightPaths'
import { beamWidthRange } from './dynamics'
import { drive } from './emitterPower'

const fields: Record<string, [string, string][]> = {
  RESISTOR: [['Resistance (Ω)', '电阻 (Ω)']],
  CAPACITOR: [
    ['Capacitance (F)', '电容量 (F)'],
    ['Series resistance (Ω)', '串联电阻 (Ω)'],
  ],
  BATTERY: [
    ['Voltage (V)', '电压 (V)'],
    ['Internal resistance (Ω)', '内阻 (Ω)'],
  ],
  DIODE: [
    ['Forward (Ω)', '正向电阻 (Ω)'],
    ['Reverse (Ω)', '反向电阻 (Ω)'],
  ],
  SOLAR: [['Irradiance (0–1)', '辐照度 (0–1)']],
}
// A manual stimulus represents the environment. Never request browser sensor
// permissions or suggest that these idealized devices sample the room.
function adjustment(p: Part, params: number[]): { text: string; value: number; max?: number } | undefined {
  const v = p.control ?? 0
  if (isOptic(p.model))
    return {
      text: `${t('Yaw', '水平转角')} · ${Math.round(opticYaw(p))}°`,
      value: opticYaw(p) + 90,
      max: 180,
    }
  if (p.model.startsWith('varres_')) {
    const ohms = Math.round(10 + 990 * v)
    const text =
      p.model === 'varres_tee'
        ? `${t('Wiper', '滑动触点')} · ${ohms} Ω / ${1010 - ohms} Ω`
        : `${t('Resistance', '电阻')} · ${ohms} Ω`
    return { text, value: v }
  }
  switch (p.model) {
    case 'laser':
    case 'electromagnet':
    case 'spotlight': {
      const value = p.control ?? 25 / 65
      return { text: `${t('Elevation', '仰角')} · ${Math.round(value * 65 - 25)}°`, value }
    }
    case 'generator':
      return {
        text: `${t('Crank', '手摇转速')} · ${Math.round(v * 120)} rpm · ${(params[0] * v).toFixed(2)} V`,
        value: v,
      }
    case 'mic':
      return { text: `${t('Signal', '信号')} · ${(params[0] * v * 1000).toFixed(1)} mV`, value: v }
    case 'radio':
      return {
        text: `${t('Simulated station', '模拟电台')} · ${radioChannel(p)}`,
        value: radioChannel(p) - 1,
        max: 2,
      }
    case 'amp':
      return {
        text: `${t('Voltage gain', '电压增益')} · ×${amplifierGain(p)}`,
        value: amplifierGain(p) - 1,
        max: 99,
      }
    case 'photo':
    case 'photodiode': {
      const value = p.control ?? 1
      return { text: `${t('Background light', '背景光')} · ${Math.round(value * 100)}%`, value }
    }
    case 'rgb':
      return { text: `${t('Hue', '色相')} · ${Math.round(360 * v)}°`, value: v }
    case 'digit': {
      const value = Math.round((p.control ?? 8 / 9) * 9)
      return { text: `${t('Display', '显示数字')} · ${value}`, value, max: 9 }
    }
    default:
      return deviceAdjustment(p)
  }
}

const description: Record<string, [string, string]> = {
  collimator: [
    'Place on a single snap to raise the beam. Aim the open end to collect or project light.',
    '将准直器放在单扣导线上可抬高光束。用开口端接收或发射光线。',
  ],
  optic_base: ['Fit a mirror, lens or beam splitter.', '装入反射镜、透镜或分光镜。'],
  mirror: ['Drag the mirror to steer a beam.', '拖动反射镜可改变光束方向。'],
  splitter: ['The split ratio applies after absorption.', '分光比按吸收后的剩余光强计算。'],
  lens: ['One post spacing equals 12 units.', '相邻接线柱间距为 12 个单位。'],
  varres_tee: [
    'The stem is the wiper. Readings are for the first leg.',
    '中间端为滑动触点，读数对应第一段电阻。',
  ],
  voltmeter: ['Connect in parallel. The scale spans 0–6 V.', '并联接入，量程为 0–6 V。'],
  ammeter: ['Connect in series. The scale spans 0–100 mA.', '串联接入，量程为 0–100 mA。'],
  piezo: [
    'Active buzzer. Apply at least 1.5 V for a steady tone.',
    '有源蜂鸣器，正向电压达到 1.5 V 时持续发声。',
  ],
  speaker: [
    '32 Ω speaker. Voltage changes produce clicks. Steady DC is silent.',
    '32 Ω 扬声器。电压变化时发出短音，直流稳定时静音。',
  ],
  amp: [
    'IN drives OUT up to the supply voltage. BOOST doubles the gain.',
    'OUT 放大 IN 信号，最高为电源电压。BOOST 高电平时增益加倍。',
  ],
  radio: ['Three local tone patterns. OUT follows the pitch.', '内置三组模拟音调。OUT 电压随音高变化。'],
  recording: [
    'Record the last second of IN voltage. Stop to loop it at OUT. REC high also records.',
    '记录 IN 最近一秒的电压，停止后由 OUT 循环回放。REC 高电平也可启动记录。',
  ],
  ic: [
    'Two-input AND gate. Set INV high for NAND. Inputs switch at 1.5 V.',
    '双输入与门。INV 高电平时切换为与非门。输入阈值为 1.5 V。',
  ],
  mic: ['Set a simulated DC signal.', '设置模拟直流信号。'],
  photo: [
    'Simulated light varies resistance from 100 kΩ to 100 Ω.',
    '模拟光照越强，电阻越小，范围为 100 kΩ 至 100 Ω。',
  ],
  photodiode: [
    'Simulated light drives a photovoltaic model up to 1 mA.',
    '模拟光照下，光伏模型的最大电流为 1 mA。',
  ],
  ir: ['Click to simulate an IR signal across the two end contacts.', '点击可模拟红外信号，接通两端触点。'],
  tilt: ['Click to switch which end connects to the stem.', '点击可切换与公共端相连的触点。'],
  digit: [
    'Power with at least 1.5 V. Set BCD high to read pins 1, 2, 4 and 8. Codes above 9 go blank.',
    '电源电压至少为 1.5 V。BCD 高电平时读取 1、2、4、8 引脚，大于 9 的编码不显示。',
  ],
}
for (const model of ['music', 'alarm', 'space'])
  description[model] = [
    'Play manually or drive PLAY high. ALT raises the pitch. OUT follows the pitch.',
    '手动播放或将 PLAY 置高。ALT 高电平时升调。OUT 电压随音高变化。',
  ]

export function Inspector({
  part: p,
  left,
  editor,
  rotate,
  endIndex,
  rotateKey = 'r',
  remove,
  tick,
}: {
  left: boolean
  part: Part
  editor: EditorProps
  rotate: () => void
  endIndex?: number
  rotateKey?: string
  remove: () => void
  tick?: number
}) {
  const { board, select, change, readings, notice, runtime } = editor
  const tripped = runtime?.tripped?.[p.id]
  const reading = p.loose || p.ejected || tripped ? undefined : readings[p.id]
  const spec = catalog.find((c) => c.model === p.model)
  const schematicOnly = board.mode === '2d' && isFunctional(p.model)
  const pins = schematicOnly ? undefined : pinLabels(p.model)
  const state = runtime?.instruments?.[p.id]
  const manualPlay = (p.control ?? 1) >= 0.5
  const params = spec?.params.map((v, i) => p.params?.[i] ?? v) ?? []
  const panel = board.mode === '3d' && p.model === 'solar_panel'
  const slider = panel
    ? {
        text: `${t('Sunlight', '日照强度')} · ${Math.round((p.control ?? 1) * 100)}%`,
        value: p.control ?? 1,
        max: 1,
      }
    : p.model === 'generator' && board.mode === '3d'
      ? undefined
      : p.mount?.port === 'insert' && mountIndex(board).byId.get(p.mount.host)?.model !== 'optic_base'
        ? undefined
        : adjustment(p, params)
  const sensor = panel || p.model === 'photo' || p.model === 'photodiode'
  const scene = useMemo(() => (runtime ? { ...board, runtime } : board), [board, runtime])
  const links = useMemo(() => (p.loose ? [] : neighbors(board, p).filter((q) => !q.loose)), [board, p])
  const emitter = board.mode === '3d' && beamWidthRange(p.model)
  const preview = editor.previewReadings
  const output =
    emitter && !p.loose && !tripped && emission(p, scene)
      ? brightness(p) * drive(p.model, (preview ?? readings)[lightSourceId(scene, p)])
      : 0
  const beam = p.model === 'laser' && output > 0 ? paths(scene).beam(p) : undefined
  function received() {
    const guide = paths(scene)
    const base = guide.background(p)
    if (!preview) return base
    return Math.min(
      1,
      base +
        (guide.receiver(p, base, true)?.links ?? []).reduce(
          (v, l) => v + l.weight * drive(guide.model(l.id), preview[l.id]),
          0,
        ),
    )
  }
  const on = (p.control ?? 0) > 0.5
  function update(properties: Partial<Part>, group?: string) {
    return edit({ ...p, ...properties }, group)
  }
  function edit(part: Part, group?: string) {
    let next = replace(board, part)
    try {
      // The one-click shortcut fits the same individual caps as manual assembly.
      if (part.fibre && !mountIndex(board).byId.get(part.id)?.fibre) {
        for (const id of [part.id, part.fibre.target]) {
          const host = mountIndex(board).byId.get(id)!
          if (
            host.model === 'collimator' ||
            mountIndex(board)
              .children.get(id)
              ?.some((q) => q.model === 'adapters')
          )
            continue
          next = {
            ...next,
            parts: [
              ...next.parts,
              { model: 'adapters', id: uid(), turn: 0, x: 0, y: 0, z: 0, mount: { host: id, port: 'optic' } },
            ],
          }
        }
      }
      next = settleMounts(next, board)
      if (part.loose && invalidPlacementIndex(next) >= 0) {
        notice(t('Remove the part above first', '请先移除上方元件'))
        return false
      }
      validate(next)
      change(next, group)
      return true
    } catch {
      notice(t('Check the value and its range', '请检查输入值及其范围'))
      return false
    }
  }
  const cell = board.mode === '3d' && p.model === 'battery_cell' && (p.mount || p.free)
  const custom = !p.caseCells && !cell && p.params?.some((v, i) => v !== spec?.params[i])
  const name =
    p.caseCells || cell
      ? drawerName(p.model, language())
      : custom && p.model.startsWith('resistor_')
        ? t('Resistor', '电阻')
        : custom && spec?.kind === 'CAPACITOR'
          ? t('Capacitor', '电容')
          : custom && p.model === 'battery_3v'
            ? t('Battery', '电池组')
            : label(p.model)
  return (
    <Panel title={name} side={left ? 'left inspector' : 'right inspector'} close={() => select(null)}>
      {board.mode === '3d' && (
        <div className="mount-options">
          {attachments(board, p).map((model) => (
            <button key={model} onClick={() => editor.setTool(model)}>
              + {drawerName(model, language())}
            </button>
          ))}
          {p.mount && physicalTools.has(p.model) && !sealedCell(board, p) && (
            <button
              disabled={p.locked}
              onClick={() =>
                update({
                  mount: undefined,
                  loose: true,
                  free: true,
                  y: p.model === 'battery_cell' ? p.y + 8 : p.y,
                })
              }
            >
              {t('Detach', '取下')}
            </button>
          )}
        </div>
      )}
      {tripped && <p role="status">{t('Tripped · Reset time to restore', '已跳闸 · 重置时间即可恢复')}</p>}
      {reading &&
        spec?.kind !== 'CONDUCTOR' &&
        !['scope', 'signal', 'knife', 'limit', 'rocker', 'selector', 'compass'].includes(p.model) && (
          <div className="meters">
            <div>
              <small>
                {p.model === 'transformer'
                  ? t('Primary', '初级电压')
                  : p.model === 'bridge'
                    ? 'AC1 → +'
                    : t('Voltage', '电压')}
              </small>
              <strong>{measure(reading.voltage, 'V')}</strong>
            </div>
            <div>
              <small>{t('Current', '电流')}</small>
              <strong>{measure(reading.current, 'A')}</strong>
            </div>
            {spec?.kind !== 'TRANSISTOR' && p.model !== 'varres_tee' && (
              <div>
                <small>{t('Power', '功率')}</small>
                <strong>{measure(reading.current * reading.voltage, 'W')}</strong>
              </div>
            )}
            {reading.charge != null && (
              <div>
                <small>{t('Charge', '电荷量')}</small>
                <strong>{measure(reading.charge, 'C')}</strong>
              </div>
            )}
          </div>
        )}
      {board.mode === '3d' && (
        <>
          {['music', 'alarm', 'space'].includes(p.model) && (
            <button aria-pressed={manualPlay} onClick={() => update({ control: Number(!manualPlay) })}>
              {manualPlay ? t('Manual play', '手动播放') : t('Use PLAY input', '由 PLAY 控制')}
            </button>
          )}
          {p.model === 'recording' && (
            <button aria-pressed={on} onClick={() => update({ control: Number(!on) })}>
              {on ? t('Stop recording', '停止记录') : t('Record IN', '记录 IN')} · {state?.count ?? 0}/20
            </button>
          )}
          {isFunctional(p.model) && readings[p.id + '~out'] && (
            <p>OUT · {measure(readings[p.id + '~out'].voltage, 'V')}</p>
          )}
          {soundModel(p.model) && !tripped && !!state?.tone && (
            <p>
              {t('Sound monitor', '声音监听')} · {Math.round(state.tone)} Hz
            </p>
          )}
          {p.model.startsWith('motion_') && <MotionInspector p={p} state={state} update={update} />}
          {pins && <DeviceControls scene={scene} p={p} update={update} notice={notice} tick={tick} />}
          <InsertControls scene={scene} p={p} edit={edit} notice={notice} remove={remove} />
          <StandControls scene={scene} p={p} edit={edit} notice={notice} />
        </>
      )}
      {board.mode === '3d' && p.model === 'generator' ? (
        <>
          <p>
            {t(
              'Hold the crank for 90 rpm, or tap to set the pace.',
              '按住摇柄保持 90 转/分，或连续点按控制转速。',
            )}
          </p>
          {!p.cranking && !!p.control && (
            <button onClick={() => update({ control: 0 })}>{t('Stop preset drive', '停止预设驱动')}</button>
          )}
        </>
      ) : p.caseCells ? (
        <p>
          {caseVoltage(board, p) / 1.5} / 2 · {caseVoltage(board, p)} V
        </p>
      ) : cell ? null : slider ? (
        <label>
          {slider.text}
          <Field
            type="range"
            min={0}
            max={slider.max ?? 1}
            step={(slider.max ?? 1) > 1 ? 1 : 0.001}
            disabled={p.model === 'rgb' && !!p.tint}
            value={slider.value}
            onChange={(e) => update({ control: +e.target.value / (slider.max ?? 1) }, 'control-' + p.id)}
          />
        </label>
      ) : (
        params.map((v, i) => (
          <label key={i}>
            {t(...fields[spec!.kind][i])}
            <Field
              key={v}
              type="number"
              step="any"
              defaultValue={v}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur()
              }}
              onBlur={(e) => {
                const n = e.target.value.trim() ? Number(e.target.value) : NaN
                if (n !== v) {
                  if (!update({ params: params.map((value, index) => (index === i ? n : value)) }))
                    e.target.value = String(v)
                }
              }}
            />
          </label>
        ))
      )}
      {emitter && <PhysicsInspector p={p} editor={editor} update={update} section="source" />}
      {custom && !slider && p.model !== 'generator' && (
        <button className="meter-reset" onClick={() => update({ params: undefined })}>
          <RotateCcw /> {t('Restore ratings', '恢复额定值')}
        </button>
      )}
      {isLens(p.model) && (
        <label>
          {t('Focal length at n=1.5 ·', '焦距 (n=1.5) ·')} {focalLength(p)} {t('units', '单位')}
          <Field
            type="range"
            min={12}
            max={120}
            step={1}
            value={focalLength(p)}
            onChange={(e) => update({ focalLength: e.target.valueAsNumber }, 'focus-' + p.id)}
          />
        </label>
      )}
      {isLens(p.model) && (p.refractiveIndex ?? 1.5) !== 1.5 && <p>{focusText(p)}</p>}
      {isSplitter(p.model) && (
        <label>
          {t('Reflection ratio ·', '反射比例 ·')} {Math.round(splitRatio(p) * 100)}%
          <Field
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={splitRatio(p)}
            onChange={(e) => update({ splitRatio: e.target.valueAsNumber }, 'split-' + p.id)}
          />
        </label>
      )}
      {sensor && board.mode === '3d' && !p.loose && !tripped && (
        <p>
          {t('Received light ·', '接收光强 ·')} {Math.round(100 * (reading?.light ?? received()))}%
        </p>
      )}
      {emitter && (
        <p>
          {t('Light output ·', '发光强度 ·')} {Math.round(100 * output)}
          {t('% of rated', '% 额定值')}
        </p>
      )}
      {beam && (
        <p>
          {beam.surface
            ? t('Beam hits ', '光束照射到') + (beam.part ? label(beam.part.model) : t('the board', '底板'))
            : t('Clear beam', '光路畅通')}
        </p>
      )}
      {isHolder(p.model) && !p.caseCells && board.mode === '3d' && !p.loose && (
        <button
          className="primary"
          disabled={!!coverOn(board, p.id)}
          onClick={() => update({ ejected: !p.ejected })}
        >
          {p.ejected ? t('Reinsert cell', '装回电池') : t('Eject cell', '弹出电池')}
        </button>
      )}
      {board.mode === '2d' && (
        <label>
          {t('Motion', '运动方式')}
          <Choice
            value={p.locked ? 'locked' : p.oriented ? 'oriented' : p.pivot ? 'pivot' : 'free'}
            onChange={(e) => {
              const mode = e.target.value
              update({
                locked: mode === 'locked',
                oriented: mode === 'oriented',
                pivot:
                  mode === 'pivot'
                    ? p.model === 'wire_2'
                      ? [p.x, p.z]
                      : [p.pins![0], p.pins![1]]
                    : undefined,
              })
            }}
          >
            <option value="free">{t('Free', '自由')}</option>
            {p.model !== 'junction' && (
              <>
                <option value="oriented">{t('Fixed angle', '固定角度')}</option>
                <option value="pivot">{t('Pivot', '绕支点旋转')}</option>
              </>
            )}
            <option value="locked">{t('Locked', '已锁定')}</option>
          </Choice>
        </label>
      )}
      {p.model === 'reed' && board.mode === '3d' ? (
        <>
          <p>
            {t('Reed ·', '干簧开关 ·')} {on || runtime?.reeds[p.id] ? t('Closed', '闭合') : t('Open', '断开')}
          </p>
          <button aria-pressed={on} onClick={() => update({ control: Number(!on) })}>
            {on ? t('Use magnetic field', '由磁场控制') : t('Force closed', '强制闭合')}
          </button>
        </>
      ) : (
        toggled(p.model) && (
          <button aria-pressed={on} onClick={() => update({ control: Number(!on) })}>
            {toggleLabel(p.model, on)}
          </button>
        )
      )}
      {momentary(p.model) && (
        <p>{t('Hold this part on the board to close the circuit.', '按住底板上的此元件即可接通电路。')}</p>
      )}
      {flexible(p) ? (
        <>
          <p>
            {t('Fixed length', '固定长度')} · {lengths(p).join(' / ')} px
          </p>
          <p>
            {t(
              'Drag a tip onto a stud or terminal. Drag the line to bend it. Double-click to release the bend.',
              '把线端拖到底板接点或接线柱上，拖动线身弯折，双击取消弯折。',
            )}
          </p>
          {endIndex !== undefined && endIndex >= 0 && !(p.model === 'audio' && endIndex === 1) && (
            <button onClick={rotate}>
              <RotateCw />
              {t('Rotate end', '旋转线端')} <kbd>{rotateKey.toUpperCase()}</kbd>
            </button>
          )}
          {p.model === 'wire' && (
            <label>
              {t('Resistance', '电阻')} · {p.lead?.ohms ?? 0} Ω
              <Field
                type="range"
                value={p.lead?.ohms ?? 0}
                min={0}
                max={100}
                step={0.1}
                onChange={(e) =>
                  update({ lead: { ...leadOf(p), ohms: e.target.valueAsNumber } }, 'ohms-' + p.id)
                }
              />
            </label>
          )}
          {p.lead?.ends.some((e) => e.target || e.stud) && (
            <button onClick={() => update({ lead: relink(p, board.parts, new Map(), true) })}>
              {t('Unplug all', '全部拔出')}
            </button>
          )}
          {p.lead && (
            <button onClick={() => update({ lead: undefined })}>{t('Reset cable', '重置线缆')}</button>
          )}
        </>
      ) : !schematicOnly && description[p.model] ? (
        <p>{t(...description[p.model])}</p>
      ) : (
        spec?.kind === 'NONE' &&
        !guided(p.model) &&
        !pins &&
        !p.model.startsWith('motion_') && (
          <p>{t('This part has no electrical model.', '此元件没有电气模型。')}</p>
        )
      )}
      {p.model === 'transistor_pnp' && (
        <p>{t('Uses the desktop NPN approximation.', '采用桌面版的 NPN 近似模型。')}</p>
      )}
      {p.model === 'wire_2' && board.mode === '2d' && (
        <button aria-pressed={!!p.rigid} onClick={() => update({ rigid: !p.rigid })}>
          {p.rigid ? t('Rigid wire', '刚性导线') : t('Flexible wire', '柔性导线')}
        </button>
      )}
      {board.mode === '3d' && spec && !flexible(p) && (
        <>
          <details className="advanced">
            <summary>{t('Connections and physics', '连接与物理')}</summary>
            <FibreControls scene={scene} p={fibrePort(scene, p) ?? p} edit={edit} notice={notice} />
            {pins && <PinMap p={p} labels={pins} />}
            {measurable.has(p.model) && !['fuse', 'breaker'].includes(p.model) && (
              <label className="trip-current">
                {t('Trip current (A)', '脱扣电流 (A)')}
                <Numeric
                  label={t('Trip current (A)', '脱扣电流 (A)')}
                  name="tripCurrent"
                  value={p.tripCurrent}
                  notice={notice}
                  change={(tripCurrent) => update({ tripCurrent })}
                  clear={() => update({ tripCurrent: undefined })}
                />
              </label>
            )}
            {(!p.mount || kitRotor(p.model)) && (
              <PhysicsInspector p={p} editor={editor} update={update} section="other" />
            )}
          </details>
        </>
      )}
      {!!links.length && (
        <details className="part-links">
          <summary>
            {t('Touching parts ·', '接触元件 ·')} {links.length}
          </summary>
          {links.map((q) => (
            <button key={q.id} onClick={() => select(q.id)}>
              {label(q.model)}
              <small>
                {[q.x, q.z].map((v) => +(v / (board.mode === '3d' ? 12 : 1)).toFixed(1)).join(', ')}
              </small>
            </button>
          ))}
        </details>
      )}
      {board.mode === '2d' && (
        <div className="row part-actions">
          <Button
            label={`${t('Rotate', '旋转')} (${rotateKey.toUpperCase()})`}
            disabled={p.loose || p.locked || p.oriented || p.model === 'junction'}
            onClick={rotate}
          >
            <RotateCw />
          </Button>
          <Button label={t('Delete', '删除')} className="danger" disabled={p.locked} onClick={remove}>
            <Trash2 />
          </Button>
        </div>
      )}
    </Panel>
  )
}

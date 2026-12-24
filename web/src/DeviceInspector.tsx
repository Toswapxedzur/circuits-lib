import { t } from './i18n'
import { useEffect, useState } from 'react'
import { terminals } from './board'
import { controlValue, rangeDistance, trimCapacitance, tripLimit, waveFrequency } from './expansion'
import { measure } from './flat/symbol'
import { angleOf, latched, signalColor } from './partState'
import { seconds } from './lab/recorder'
import { Numeric } from './PhysicsInputs'
import { standSpec } from './stands'
import type { Board, Part } from './types'

export function toggleLabel(model: string, on: boolean) {
  const toggles: Record<string, [string, string]> = {
    tilt: [t('Stem to pin 1', '公共端接引脚 1'), t('Stem to pin 2', '公共端接引脚 2')],
    selector: ['A1 ↔ A2', 'B1 ↔ B2'],
    motion: [t('Simulate motion', '模拟运动'), t('Motion simulated', '正在模拟运动')],
    wet: [t('Simulate water', '模拟浸水'), t('Water simulated', '正在模拟浸水')],
    motion_42: [t('Branch', '岔道'), t('Straight', '直行')],
    fork: [t('Block beam', '遮挡光束'), t('Beam blocked', '光束已遮挡')],
  }
  return toggles[model]?.[+on] ?? (on ? t('Closed · on', '闭合') : t('Open · off', '断开'))
}

export function deviceAdjustment(p: Part) {
  const value = controlValue(p)
  switch (p.model) {
    case 'wave':
      return { text: `${t('Square wave', '方波')} · ${+waveFrequency(p).toFixed(2)} Hz`, value }
    case 'trim':
      return { text: `${t('Capacitance', '电容量')} · ${+trimCapacitance(p).toFixed(1)} µF`, value }
    case 'range':
      return {
        text: `${t('Target distance', '目标距离')} · ${+rangeDistance(p).toFixed(2)} ${t('posts', '格')}`,
        value,
      }
  }
}

const hints: Record<string, [string, string]> = {
  relay: ['The coil moves COM from NC to NO.', '线圈通电后，公共端 COM 从常闭端 NC 切换到常开端 NO。'],
  transformer: [
    'Drive P with AC. Measure the output across S.',
    '将交流电接至初级线圈 P，在次级线圈 S 两端测量输出。',
  ],
  bridge: [
    'Connect the source to AC1 and AC2. Take DC from + and −.',
    '交流电源接 AC1 和 AC2，从 + 和 − 端取直流电。',
  ],
  fork: ['When powered, a blocked beam connects IN to OUT.', '通电后，遮挡光束即可接通 IN 与 OUT。'],
  motion: ['When powered, motion connects + to OUT.', '通电后，检测到运动时 + 与 OUT 导通。'],
  range: [
    'OUT scales IN from zero to full voltage over 10 posts.',
    '距离从 0 增至 10 格时，OUT 电压从零升至 IN 电压。',
  ],
  counter: ['Counts rising edges at 1.5 V on IN.', 'IN 端电压每次上升至 1.5 V 时计数一次。'],
  scope: ['Measure A and B across separate pairs of probes.', '用两对探头分别测量 A、B 通道。'],
  compass: ['The needle follows the field. Both pins are isolated.', '指针随磁场转动。两个引脚互不相连。'],
  color_sensor: [
    'R, G and B output the light received in each channel.',
    'R、G、B 分别输出各通道接收的光强。',
  ],
  anemometer: [
    'OUT reaches supply voltage at 100 units/s along the shaft.',
    '沿轴风速达到 100 单位/秒时，OUT 达到电源电压。',
  ],
  rangefinder: [
    'OUT reaches supply voltage at 10 posts or without a return.',
    '距离达到 10 格或无回波时，OUT 达到电源电压。',
  ],
  barometer: ['OUT scales from zero to supply over 30–120 kPa.', '30–120 kPa 对应从零到电源电压。'],
  servo_b: [
    'SIG controls the angle from ground to supply voltage.',
    '在 SIG 端施加从零到电源电压的信号以控制角度。',
  ],
}
for (const id of ['servo_f', 'servo_compact', 'servo_heavy']) hints[id] = hints.servo_b

// Sort each axis separately so a missing centre pin stays blank and the
// labels follow the board orientation through all four quarter turns.
export function PinMap({ p, labels }: { p: Part; labels: readonly string[] }) {
  if (p.loose || labels[0] === '1') return null
  const coords = terminals(p)
  const axis = (n: number) => [...new Set(coords.filter((_, i) => i % 2 === n))].sort((a, b) => a - b)
  const cols = axis(0),
    rows = axis(1)
  const stand = standSpec(p.model)
  const hint = stand
    ? [
        t('Aim by voltage when powered.', '通电后可用电压控制方向。'),
        stand.pan && t('H pans.', 'H 控制水平转角。'),
        stand.tilt && t('V tilts.', 'V 控制俯仰角。'),
      ]
        .filter(Boolean)
        .join(' ')
    : hints[p.model] && t(...hints[p.model])
  return (
    <details className="physics-group">
      <summary>{t('Pin layout · top view', '引脚布局 · 俯视图')}</summary>
      <div className="device-pins" style={{ gridTemplateColumns: `repeat(${cols.length}, 1fr)` }}>
        {labels.map((name, i) => {
          const x = coords[i * 2],
            z = coords[i * 2 + 1]
          const post = `${x / 12}, ${z / 12}`
          return (
            <span key={i} style={{ gridColumn: cols.indexOf(x) + 1, gridRow: rows.indexOf(z) + 1 }}>
              {name === 'Red' || name === 'Green' || name === 'Amber'
                ? t(name, { Red: '红灯', Green: '绿灯', Amber: '黄灯' }[name])
                : name.startsWith('Coil')
                  ? t(name, '线圈' + name.slice(4))
                  : name}
              <small>{post}</small>
            </span>
          )
        })}
      </div>
      {hint && <p>{hint}</p>}
    </details>
  )
}

type Props = {
  p: Part
  scene: Board
  update: (properties: Partial<Part>) => boolean
  notice: (message: string) => void
  tick?: number
}

type Sample = { a: number; b: number; tick: number }
// Keep the last four seconds while selected. Repeated frames while paused
// replace their sample, and a rewind starts a fresh sweep.
function Scope({ tick, a, b }: Sample) {
  const [samples, setSamples] = useState<Sample[]>([])
  useEffect(() => {
    setSamples((prev) => [
      ...(tick < (prev.at(-1)?.tick ?? 0) ? [] : prev.filter((s) => s.tick < tick && tick - s.tick <= 80)),
      { tick, a, b },
    ])
  }, [a, b, tick])
  const peak = Math.max(1, ...samples.map((s) => Math.max(Math.abs(s.a), Math.abs(s.b))))
  const y = (v: number) => 42 - (36 * v) / peak
  return (
    <>
      <div className="meters scope-values">
        <div>
          <small>{t('Channel A', '通道 A')}</small>
          <strong>{measure(a, 'V')}</strong>
        </div>
        <div>
          <small>{t('Channel B', '通道 B')}</small>
          <strong>{measure(b, 'V')}</strong>
        </div>
      </div>
      <svg
        viewBox="0 0 248 84"
        className="lab-scope"
        role="img"
        aria-label={t('Channel A and B voltage history', '通道 A 和 B 的电压记录')}
      >
        <path d="M4 42h240" stroke="#53617b" />
        {(['a', 'b'] as const).map((channel) => (
          <polyline
            key={channel}
            points={samples.map((s) => `${244 - 3 * (tick - s.tick)},${y(s[channel]).toFixed(2)}`).join(' ')}
            stroke={channel === 'a' ? '#7fe5ff' : '#ffc67d'}
            strokeWidth="2"
            strokeLinejoin="round"
            fill="none"
          />
        ))}
      </svg>
      <div className="lab-line">
        <small>{seconds(80)} s</small>
        <small>±{measure(peak, 'V')}</small>
      </div>
    </>
  )
}

function signalName(lens: 'red' | 'amber' | 'green' | 'off') {
  return t(lens, { red: '红灯', amber: '黄灯', green: '绿灯', off: '熄灭' }[lens])
}

export function DeviceControls({ p, scene, update, notice, tick }: Props) {
  const data = scene.runtime?.instruments?.[p.id]
  const reset = () => update({ reset: !p.reset })
  switch (p.model) {
    case 'fuse':
    case 'breaker': {
      const fuse = p.model === 'fuse'
      return (
        <>
          <label className="trip-current">
            {t('Trip current (A)', fuse ? '熔断电流 (A)' : '脱扣电流 (A)')}
            <Numeric
              label={t('Trip current (A)', fuse ? '熔断电流 (A)' : '脱扣电流 (A)')}
              name="tripCurrent"
              value={tripLimit(p)}
              notice={notice}
              change={(tripCurrent) => update({ tripCurrent })}
            />
          </label>
          {latched(p, data) && (
            <>
              <p role="status">
                {fuse ? t('Fuse blown', '保险丝已熔断') : t('Breaker tripped', '断路器已跳闸')} ·{' '}
                {t('clear the fault first', '请先排除故障')}
              </p>
              <button className="device-action" onClick={reset}>
                {fuse ? t('Replace fuse', '更换保险丝') : t('Reset breaker', '复位断路器')}
              </button>
            </>
          )}
        </>
      )
    }
    case 'scope':
      return <Scope a={data?.a ?? 0} b={data?.b ?? 0} tick={tick ?? 0} />
    case 'counter': {
      const count = !!data?.reset === !!p.reset ? (data?.count ?? 0) : 0
      return (
        <div className="row">
          <strong>
            {count} {t(count === 1 ? 'pulse' : 'pulses', '个脉冲')}
          </strong>
          <button className="device-action" disabled={!count} onClick={reset}>
            {t('Reset count', '计数清零')}
          </button>
        </div>
      )
    }
    case 'signal':
      return (
        <div
          className="device-lamps"
          aria-label={`${t('Signal', '信号灯')} · ${signalName(signalColor(scene, p) ?? 'off')}`}
        >
          {(['red', 'amber', 'green'] as const).map((lens) => (
            <div key={lens}>
              <small>{signalName(lens)}</small>
              <strong>{Math.round(100 * (data?.[lens] ?? 0))}%</strong>
            </div>
          ))}
        </div>
      )
    case 'relay':
      return <p>COM ↔ {data?.pose ? 'NO' : 'NC'}</p>
    case 'solenoid':
      return (
        <p>
          {t('Plunger ·', '柱塞 ·')} {data?.pose ? t('retracted', '已缩回') : t('extended', '已伸出')}
        </p>
      )
    case 'limit':
      return (
        <p>
          {t('Contact ·', '触点 ·')}{' '}
          {data?.pose || controlValue(p) > 0.5 ? t('closed', '闭合') : t('open', '断开')}
        </p>
      )
    case 'motion':
    case 'fork':
      return (
        <p>
          {t('Output ·', '输出 ·')} {data?.active ? t('closed', '闭合') : t('open', '断开')}
        </p>
      )
    case 'color_sensor':
    case 'rangefinder':
    case 'barometer':
    case 'anemometer':
      if (data?.wet) return <p>{t('Submerged', '已浸水')}</p>
      if (!data?.active) return <p>{t('Unpowered', '未通电')}</p>
      if (p.model === 'color_sensor')
        return (
          <div className="device-lamps">
            {['red', 'green', 'blue'].map((channel) => (
              <div key={channel}>
                <small>{channel[0].toUpperCase()}</small>
                <strong>{Math.round((data[channel] ?? 0) * 100)}%</strong>
              </div>
            ))}
          </div>
        )
      if (p.model === 'anemometer')
        return (
          <p>
            {(data.speed ?? 0).toFixed(1)} {t('units/s', '单位/秒')}
          </p>
        )
      if (p.model === 'barometer') return <p>{(data.pressure ?? 0).toFixed(2)} kPa</p>
      return (
        <p>
          {data.detected
            ? ((data.output ?? 0) * 10).toFixed(2) + ' ' + t('posts', '格')
            : t('No return', '无回波')}
        </p>
      )
    case 'range':
      return (
        <p>
          {data?.active
            ? `${t('Detected', '检测距离')} · ${+(data.distance * 10).toFixed(2)} ${t('posts', '格')}`
            : t('Unpowered', '未通电')}
        </p>
      )
    case 'wet':
      return (
        <p>
          {t('Probe ·', '探头 ·')}{' '}
          {controlValue(p) > 0.5 || (scene.waterLevel ?? -Infinity) >= p.y + 5
            ? t('wet', '已浸水')
            : t('dry', '干燥')}
        </p>
      )
    case 'transformer':
      return (
        <p>
          {t('Induced ·', '感应电压 ·')} {measure(data?.secondary ?? 0, 'V')} · 1∶2
        </p>
      )
    case 'gate':
    case 'servo_compact':
    case 'servo_heavy':
    case 'servo_b':
    case 'servo_f':
    case 'compass':
      return (
        <p>
          {p.model === 'compass' ? t('Heading', '方位角') : t('Angle', '角度')} ·{' '}
          {Math.round(angleOf(scene, p)!)}°
        </p>
      )
    case 'wave':
      return <p>{t('±5 V output', '输出 ±5 V')}</p>
    case 'coin':
      return <p>{t('3 V · 12 Ω internal resistance', '3 V · 内阻 12 Ω')}</p>
    case 'jack':
      return <p>{t('5 V · 0.1 Ω internal resistance', '5 V · 内阻 0.1 Ω')}</p>
    case 'inductor':
      return <p>{t('5 H · 25 Ω winding', '5 H · 绕组电阻 25 Ω')}</p>
    case 'crystal':
      return (
        <p>{t('Static model · 1 µF with 100 Ω series resistance', '静态模型 · 1 µF 电容串联 100 Ω 电阻')}</p>
      )
  }
  return null
}

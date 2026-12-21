import { t } from '../i18n'
import { partName } from '../partNames'
import { angleOf } from './physics'
import type { Part, Reading } from '../types'
import { catalog } from '../board'
import { isNode, isWire, terminals } from './circuit'

const specs = new Map(catalog.map((c) => [c.model, c]))
const canvas = 'var(--flat-sheet)'
const ink = 'var(--flat-ink)'
export const blue = 'var(--flat-active)'

export function measure(n: number, unit: string) {
  const scale = !n ? 0 : Math.max(-3, Math.min(3, Math.floor(Math.log10(Math.abs(n)) / 3)))
  const prefix = ['n', 'µ', 'm', '', 'k', 'M', 'G'][scale + 3]
  return Number((n / 1000 ** scale).toPrecision(3)) + ' ' + prefix + unit
}

function caption(p: Part) {
  const spec = specs.get(p.model)
  const value = p.params?.[0] ?? spec?.params[0] ?? 0
  if (p.model === 'resistor') return measure(value, 'Ω')
  if (p.model.startsWith('varres_')) return measure(10 + 990 * (p.control ?? 0), 'Ω')
  if (spec?.kind === 'BATTERY') return measure(value, 'V')
  if (spec?.kind === 'CAPACITOR') return measure(value, 'F')
  if (p.model === 'switch') return (p.control ?? 0) > 0.5 ? t('Closed', '闭合') : t('Open', '断开')
  if (p.model === 'press') return (p.control ?? 0) > 0.5 ? t('Pressed', '已按下') : t('Button', '按钮')
  if (p.model === 'tee_blue') return ''
  return t(spec?.label ?? 'Junction', partName(p.model, 'zh-CN'))
}

// The desktop simulation gives us signed device currents. Positive travels
// from terminal 0 to terminal 1 except on the BJT's internal collector edge.
function Flow({ d, amps, running }: { d: string; amps: number; running: boolean }) {
  if (Math.abs(amps) < 1e-9) return null
  const speed = 1 / (0.75 + Math.min(4, Math.sqrt(Math.abs(amps)) * 8))
  return (
    <path
      d={d}
      stroke="#319cff"
      strokeWidth=".46"
      strokeDasharray=".84 2.16"
      className="flat-flow"
      style={{
        animationDuration: speed + 's',
        animationDirection: amps < 0 ? 'reverse' : 'normal',
        animationPlayState: running ? 'running' : 'paused',
      }}
    />
  )
}

function body(p: Part, amps: number) {
  const model = p.model
  const closed = (p.control ?? 0) > 0.5
  if (model === 'resistor' || model.startsWith('varres_'))
    return (
      <>
        <path d="M-8 0H-4L-3 -2L-2 2L-1 -2L0 2L1 -2L2 2L3 -2L4 0H8" />
        {model !== 'resistor' && <path d="M-3.8 3.5L3.8 -3.5L3.5 -1.8M3.8 -3.5L2.1 -3.4" />}
      </>
    )
  if (model.startsWith('capacitor_')) return <path d="M-8 0H-1M1 0H8M-1 -3.5V3.5M1 -3.5V3.5" />
  if (model === 'battery' || model === 'battery_cell')
    return (
      <>
        <path d="M-8 0H-1M1 0H8M-1 -3.6V3.6M1 -2V2" />
        <path
          d="M-.8 0H.8M0 -.8V.8"
          transform={`translate(-3.7 -2.1) rotate(${(-angleOf(p) * 180) / Math.PI})`}
        />
        <path d="M-.8 0H.8" transform={`translate(3.8 -2.1) rotate(${(-angleOf(p) * 180) / Math.PI})`} />
      </>
    )
  if (model === 'led' || model === 'diode' || model === 'solar_panel') {
    const lit = model === 'led' && amps > 1e-6
    return (
      <>
        {lit && <circle r="4.2" stroke="none" fill="#ff8980" opacity=".36" />}
        <path d="M-8 0H-2M2 0H8M2 -2.5V2.5" />
        <path d="M-2 -2.5L2 0L-2 2.5Z" fill={lit ? '#ff6852' : 'var(--flat-paper)'} />
        {model === 'led' && (
          <path d="M0 -2.7L1.8 -4.5V-3.6M1.8 -4.5H.9M2.4 -2L4.2 -3.8V-2.9M4.2 -3.8H3.3" strokeWidth=".36" />
        )}
        {model === 'solar_panel' && (
          <path d="M1.8 -4.5L0 -2.7V-3.6M0 -2.7H.9M4.2 -3.8L2.4 -2V-2.9M2.4 -2H3.3" strokeWidth=".36" />
        )}
      </>
    )
  }
  if (model === 'switch' || model === 'press')
    return (
      <>
        <path d="M-8 0H-3M3 0H8" />
        {model === 'switch' ? (
          <path d={closed ? 'M-3 0H3' : 'M-3 0L2 -2.8'} />
        ) : (
          <path d="M-3 0H3M0 0V-2M-1 -2H1" transform={closed ? '' : 'translate(0 -1.5)'} />
        )}
        <circle cx="-3" r=".66" fill="var(--flat-paper)" />
        <circle cx="3" r=".66" fill="var(--flat-paper)" />
      </>
    )
  if (model === 'lamp' || model === 'motor') {
    const lit = model === 'lamp' && Math.abs(amps) > 1e-6
    return (
      <>
        <path d="M-8 0H-3.2M3.2 0H8" />
        {lit && <circle r="5" stroke="none" fill="#ffcf50" opacity=".25" />}
        <circle r="3.2" fill={lit ? '#ffe081' : 'var(--flat-paper)'} />
        {model === 'lamp' ? (
          <path d="M-2.25 -2.25L2.25 2.25M-2.25 2.25L2.25 -2.25" />
        ) : (
          <path transform={`rotate(${(-angleOf(p) * 180) / Math.PI})`} d="M-1.4 1.3V-1.3L0 .4L1.4 -1.3V1.3" />
        )}
      </>
    )
  }
  if (model.startsWith('transistor_'))
    return (
      <>
        <circle r="5.2" fill="var(--flat-paper)" />
        <path d="M-8 0H-1.4M-1.4 -3V3M-1.4 -1L4 -4V-8M-1.4 1L4 4V8" />
        <path
          d={model === 'transistor_pnp' ? 'M0 1.8L2.25 1.9L1.2 3.55Z' : 'M3.55 3.8L1.3 3.65L2.35 2Z'}
          fill="currentColor"
        />
      </>
    )
  if (model === 'ic')
    return (
      <>
        <path d="M-8 -4H8M-8 0H8M-8 4H8" />
        <rect x="-4.5" y="-6" width="9" height="12" rx=".8" fill="var(--flat-paper)" />
        <circle cx="-2.8" cy="-4.2" r=".4" fill="currentColor" />
      </>
    )
  if (model === 'speaker') return <path d="M-8 0H-3V-1.8H-1L2 -3.8V3.8L-1 1.8H-3V0M2 0H8M3.5 -2Q5 0 3.5 2" />
  if (model === 'tee_blue')
    return (
      <>
        <path d="M-8 0H8M0 0V-8" />
        <circle r=".6" fill="currentColor" />
      </>
    )
  return null
}

interface SymbolProps {
  p: Part
  highlighted?: boolean
  reading?: Reading
  current?: number
  running: boolean
  zoom: number
}

export function SymbolView({ p, highlighted, reading, current = 0, running, zoom }: SymbolProps) {
  if (isNode(p)) return null
  const color = highlighted ? blue : ink
  const stroke = Math.max(0.38, 1.6 / zoom)
  if (isWire(p)) {
    const [a, b] = terminals(p)
    const d = 'M' + a + 'L' + b
    return (
      <g strokeWidth={stroke} data-id={p.id}>
        <path d={d} stroke={canvas} strokeWidth={stroke * 3} />
        {highlighted && <path d={d} stroke={blue} strokeWidth={stroke * 4} opacity=".15" />}
        <path d={d} stroke={color} />
        <Flow d={d} amps={current} running={running} />
      </g>
    )
  }
  const amps = reading?.current ?? current
  const vertical = Math.abs(Math.sin(angleOf(p))) > 0.707
  // Keep a slanted symbol's caption clear of its departing lead.
  const lift = vertical && Math.abs(Math.cos(angleOf(p))) > 0.15 ? -2.3 : 0
  const label = caption(p)
  const size = Math.min(3.3, Math.max(1.5, 14 / zoom))
  const value = reading || current ? measure(Math.abs(amps) < 1e-9 ? 0 : Math.abs(amps), 'A') : ''
  const large = p.model === 'ic' || p.model.startsWith('transistor_')
  const extent = large ? 8 : 5
  return (
    <g transform={`translate(${p.x} ${p.z})`} data-id={p.id} color={color}>
      <title>
        {label + (reading ? ' · ' + measure(reading.voltage, 'V') + ' · ' + measure(amps, 'A') : '')}
      </title>
      <g transform={`rotate(${(angleOf(p) * 180) / Math.PI})`} stroke={color} strokeWidth={stroke}>
        {highlighted && (
          <rect
            x="-8.7"
            y={-extent}
            width="17.4"
            height={2 * extent}
            rx="2"
            stroke="none"
            fill={blue}
            opacity=".12"
          />
        )}
        {body(p, amps)}
        {!large && p.model !== 'tee_blue' && <Flow d="M-8 0H-4.5M4.5 0H8" amps={amps} running={running} />}
      </g>
      {label && zoom >= 2.6 && (
        <g
          transform={`translate(0 ${lift})`}
          fontSize={size}
          textAnchor={vertical ? 'start' : 'middle'}
          fontWeight="760"
          paintOrder="stroke"
          stroke={canvas}
          strokeWidth=".65"
          fill="var(--flat-text)"
        >
          <text x={vertical ? extent + 1 : 0} y={vertical ? (value ? -0.25 : size * 0.35) : -extent - 0.5}>
            {label}
          </text>
          {value && (
            <text
              x={vertical ? extent + 1 : 0}
              y={vertical ? size * 1.1 : extent + size * 0.7}
              fontWeight="660"
              fill="var(--flat-muted)"
            >
              {value}
            </text>
          )}
        </g>
      )}
    </g>
  )
}

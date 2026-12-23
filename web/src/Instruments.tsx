import { useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'react'
import { Circle, Download, Pause, Play, Rewind, Square } from 'lucide-react'
import { t, language } from './i18n'
import { measurementChannels } from './board'
import { Button, label, Panel } from './ui'
import type { Session } from './sim/session'
import type { Board, Readings } from './types'
import { draw, layers, overlay, type Layer, type Project } from './lab/layers'
import {
  experimentJSON,
  measure,
  measurementsCSV,
  Recorder,
  rewindTarget,
  seconds,
  tickMs,
  units,
  type Quantity,
  type Sample,
} from './lab/recorder'
import './instruments.css'

type Props = {
  session: Session
  open: boolean
  close: () => void
  selected: string | null
  projectPoint: Project
  notice: (m: string) => void
  readOnly: boolean
}

const quantityLabels: Record<Quantity, string> = {
  voltage: '电压',
  current: '电流',
  power: '功率',
  charge: '电荷量',
  light: '光照',
}
const channels: Record<string, string> = {
  pan: '水平',
  tilt: '俯仰',
  contact: '触点',
  secondary: '次级',
  amber: '黄灯',
  green: '绿灯',
  input: '输入',
  output: '输出',
}
function channelLabel(id: string) {
  const channel = id.split('~')[1]
  return channel ? t(channel.toUpperCase(), channels[channel] ?? channel.toUpperCase()) : ''
}
const hints: Record<Layer, () => string> = {
  off: () => '',
  current: () => t('Conventional current along measured branches.', '箭头表示各测量支路的电流方向。'),
  voltage: () => t('Signed terminal voltage across each part.', '显示各元件两端的电压，正负号表示极性。'),
  heat: () =>
    t('Estimated resistive losses. Brighter means more watts.', '估算电阻损耗。越亮表示损耗功率越大。'),
  field: () =>
    t('Local magnetic direction · ⊙ out of board · ⊗ into board.', '局部磁场方向 · ⊙ 垂直向外 · ⊗ 垂直向内'),
  light: () => t('Laser beams and light paths reaching sensors.', '显示激光束和到达传感器的光路。'),
}

const format = (value: number) => String(Number(value.toPrecision(4)))

function LayerView({
  board,
  readings,
  layer,
  project,
  probes,
}: {
  board: Board
  readings: Readings
  layer: Layer
  project: Project
  probes: string[]
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const marks = useMemo(() => overlay(board, readings, layer), [board, readings, layer])
  const pins = useMemo(
    () => probes.map((id) => board.parts.find((part) => part.id === id.split('~')[0])),
    [board, probes[0], probes[1]],
  )
  const scene = useRef({ marks, project, pins })
  useLayoutEffect(() => {
    scene.current = { marks, project, pins }
  })
  useEffect(() => {
    const el = canvas.current!
    const context = el.getContext('2d')
    if (!context) return
    const ctx = context
    let frame = 0
    function refresh() {
      const scale = Math.min(2, devicePixelRatio)
      const w = Math.round(el.clientWidth * scale),
        h = Math.round(el.clientHeight * scale)
      if (el.width !== w || el.height !== h) {
        el.width = w
        el.height = h
      }
      ctx.setTransform(scale, 0, 0, scale, 0, 0)
      const { marks, project, pins } = scene.current
      draw(ctx, marks, project)
      pins.forEach((p, i) => {
        if (!p) return
        const xy = project(p.x, p.y, p.z)
        if (!xy) return
        ctx.globalAlpha = 1
        ctx.beginPath()
        ctx.arc(xy[0], xy[1] - 18, 6, 0, 2 * Math.PI)
        ctx.fillStyle = i ? '#ffc67d' : '#7fe5ff'
        ctx.fill()
        ctx.lineWidth = 2
        ctx.strokeStyle = '#14253b'
        ctx.stroke()
      })
      frame = requestAnimationFrame(refresh)
    }
    refresh()
    return () => cancelAnimationFrame(frame)
  }, [])
  return <canvas className="lab-overlay" aria-hidden ref={canvas} />
}

function Scope({
  samples,
  index,
  probes,
  quantity,
}: {
  samples: Sample[]
  index: number
  probes: string[]
  quantity: Quantity
}) {
  const first = samples[0].tick
  const last = samples.at(-1)!.tick
  const x = (sample: Sample) => ((sample.tick - first) * 288) / Math.max(1, last - first) + 3
  const series = probes.map((id) => samples.map((f) => measure(f.readings[id], quantity)))
  const values = series.flat().filter((x): x is number => x !== undefined && Number.isFinite(x))
  if (!values.length)
    return (
      <p>
        {t(
          `No ${quantity} samples. Run the circuit or choose another probe.`,
          `暂无${quantityLabels[quantity]}数据。请运行仿真或选择其他探头。`,
        )}
      </p>
    )
  const lo = Math.min(0, ...values),
    hi = Math.max(0, ...values)
  const y = (v: number) => (hi === lo ? 51 : 92 - ((v - lo) * 82) / (hi - lo))
  const cursor = x(samples[index])
  return (
    <>
      <svg
        viewBox="0 0 294 102"
        className="lab-scope"
        role="img"
        aria-label={t(quantity + ' over simulated time', quantityLabels[quantity] + '随仿真时间的变化')}
      >
        <path d={'M3 ' + y(0) + 'h288'} stroke="#53617b" />
        <path d={'M' + cursor + ' 0v102'} stroke="#b1bdcf" strokeDasharray="2 4" />
        {series.map((trace, i) => {
          const value = trace[index]
          const d = trace
            .map((v, j) =>
              v === undefined
                ? ''
                : (trace[j - 1] === undefined ? 'M' : 'L') + x(samples[j]).toFixed(2) + ' ' + y(v).toFixed(2),
            )
            .join(' ')
          return (
            <g key={i} color={i ? '#ffc67d' : '#7fe5ff'}>
              <path d={d} stroke="currentColor" strokeWidth={2} strokeLinejoin="round" fill="none" />
              {value !== undefined && <circle cx={cursor} cy={y(value)} r={3} fill="currentColor" />}
            </g>
          )
        })}
      </svg>
      <div className="lab-line">
        <small>
          {seconds(first)} – {seconds(last)} s
        </small>
        <small>
          {format(lo)} – {format(hi)} {units[quantity]}
        </small>
      </div>
    </>
  )
}

function download(samples: Sample[], format: 'json' | 'csv') {
  const link = document.createElement('a')
  const csv = format === 'csv'
  const data = csv ? measurementsCSV(samples) : experimentJSON(samples)
  link.download = 'experiment-' + samples[0].tick + '-' + samples.at(-1)!.tick + '.' + format
  link.href = URL.createObjectURL(new Blob([data], { type: csv ? 'text/csv' : 'application/json' }))
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(link.href), 10000)
}

type Playback = { samples: Sample[]; index: number; playing: boolean; source: 'History' | 'Recording' }

export function Instruments({ session, open, close, selected, projectPoint, notice, readOnly }: Props) {
  const recorder = useMemo(() => new Recorder(), [session])
  const [, refresh] = useReducer((n) => n + 1, 0)
  const [playback, seek] = useState<Playback>()
  const [layer, setLayer] = useState<Layer>('off')
  const [quantity, setQuantity] = useState<Quantity>('voltage')
  const [probe, setProbe] = useState('')
  const [compare, setCompare] = useState('')
  const [replace, confirmReplace] = useState(false)
  const [restore, confirmRestore] = useState<Sample>()
  const state = session.get()

  useLayoutEffect(() => {
    function sample() {
      const s = session.get()
      if (s.connection !== 'connected') {
        recorder.disconnect()
        seek(undefined)
        setLayer('off')
      } else if (session.canSwitch()) recorder.capture(s)
    }
    sample()
    refresh()
    return session.subscribe(sample)
  }, [session, recorder])

  useEffect(() => {
    if (!open) {
      seek(undefined)
      confirmReplace(false)
    } else setProbe(selected ?? '')
  }, [open, selected, state.id])

  useEffect(() => {
    if (!playback?.playing || !open) return
    const handle = window.setInterval(() => {
      seek((view) => {
        if (!view?.playing) return view
        const index = Math.min(view.index + 1, view.samples.length - 1)
        return { ...view, index, playing: index < view.samples.length - 1 }
      })
    }, tickMs)
    return () => clearInterval(handle)
  }, [open, playback?.playing])

  const samples = playback?.samples ?? recorder.live
  const index = playback?.index ?? samples.length - 1
  const sample = samples[index]
  const { board, runtime } = playback && sample ? sample : state
  const scene = useMemo(() => (runtime ? { ...board, runtime } : board), [board, runtime])
  const primary = useMemo(
    () =>
      open
        ? board.parts.flatMap((p) => measurementChannels(board, p).map((id) => ({ model: p.model, id })))
        : [],
    [board, open],
  )
  const first = primary.some((p) => p.id === probe) ? probe : primary[0]?.id
  const locale = language()
  const options = useMemo(() => {
    const list = (second: boolean) =>
      primary.map((part, i) => (
        <option key={part.id} disabled={second && part.id === first} value={part.id}>
          {label(part.model)} {channelLabel(part.id)} · {i + 1}
        </option>
      ))
    return [list(false), list(true)]
  }, [primary, first, locale])
  useEffect(() => {
    confirmRestore(undefined)
  }, [playback, state.board, state.running, open])
  if (!open && layer === 'off') return null
  const second = first !== compare && primary.some((p) => p.id === compare) ? compare : ''
  const probes = [first, second].filter(Boolean)
  const local = !readOnly && state.mode === 'local'
  const canRewind =
    playback &&
    !playback.playing &&
    !recorder.recording &&
    sample &&
    recorder.live.includes(sample) &&
    rewindTarget(state, sample, readOnly, session.canSwitch())

  function rewind() {
    if (!sample || recorder.recording || !recorder.live.includes(sample)) return
    const target = rewindTarget(session.get(), sample, readOnly, session.canSwitch())
    if (!target) return notice(t('Pause a local simulation before rewinding.', '请先暂停本地仿真，再回退。'))
    if (sample !== restore) return confirmRestore(sample)
    confirmRestore(undefined)
    session.restore(target)
    seek(undefined)
    notice(t(`Restored at ${seconds(sample.tick)} s`, `已恢复到 ${seconds(sample.tick)} 秒`))
  }

  function record() {
    if (recorder.recording) recorder.stop()
    else {
      if (recorder.tape.length && !replace) return confirmReplace(true)
      recorder.start()
      confirmReplace(false)
      seek(undefined)
    }
    refresh()
  }
  function replay() {
    if (playback) {
      const start = playback.index === playback.samples.length - 1 ? 0 : playback.index
      seek({ ...playback, index: start, playing: !playback.playing })
    } else {
      const tape = recorder.tape.length > 0 && !recorder.recording
      seek({
        samples: (tape ? recorder.tape : recorder.live).slice(),
        index: 0,
        playing: true,
        source: tape ? 'Recording' : 'History',
      })
    }
  }

  const exportSamples = recorder.tape.length ? recorder.tape : samples
  return (
    <>
      {(layer !== 'off' || probes.length > 0) && (
        <LayerView
          probes={probes}
          board={scene}
          readings={playback && sample ? sample.readings : state.frame.readings}
          layer={layer}
          project={projectPoint}
        />
      )}
      {open && (
        <Panel title={t('Instruments', '仪器')} side="right instruments" close={close}>
          <div className="row">
            <select
              aria-label={t('Probe 1', '探头 1')}
              disabled={!first}
              value={first ?? ''}
              onChange={(e) => setProbe(e.target.value)}
            >
              {!first && <option value="">{t('No probes', '暂无探头')}</option>}
              {options[0]}
            </select>
            <select
              aria-label={t('Measurement', '测量项目')}
              value={quantity}
              onChange={(e) => setQuantity(e.target.value as Quantity)}
            >
              {Object.entries(units).map(([key, unit]) => (
                <option key={key} value={key}>
                  {t(key[0].toUpperCase() + key.slice(1), quantityLabels[key as Quantity])} · {unit}
                </option>
              ))}
            </select>
          </div>
          {first && (
            <div className="row">
              <select
                aria-label={t('Probe 2', '探头 2')}
                value={second}
                onChange={(e) => setCompare(e.target.value)}
              >
                <option value="">{t('Compare…', '对比…')}</option>
                {options[1]}
              </select>
              <div className="lab-values">
                {probes.map((id) => {
                  const value = sample && measure(sample.readings[id], quantity)
                  return (
                    <output key={id}>
                      {value === undefined ? '—' : format(value) + ' ' + units[quantity]}
                    </output>
                  )
                })}
              </div>
            </div>
          )}
          {sample && first && <Scope samples={samples} index={index} probes={probes} quantity={quantity} />}
          <div className="lab-line">
            <strong>
              {playback
                ? playback.source === 'Recording'
                  ? t('Recording', '实验记录')
                  : t('History', '历史记录')
                : t('Live', '实时')}
              {playback && sample && ' · ' + seconds(sample.tick) + ' s'}
            </strong>
            {playback && <button onClick={() => seek(undefined)}>{t('Live', '实时')}</button>}
            {local && (
              <Button
                label={state.running ? t('Pause simulation', '暂停仿真') : t('Run simulation', '运行仿真')}
                disabled={state.connection !== 'connected'}
                onClick={session.run}
              >
                {state.running ? <Pause /> : <Play />}
              </Button>
            )}
          </div>
          <input
            type="range"
            aria-label={t('Inspect time', '查看时间点')}
            min={0}
            max={Math.max(0, samples.length - 1)}
            value={Math.max(index, 0)}
            disabled={samples.length < 2}
            onChange={(e) =>
              seek({
                samples: playback?.samples ?? samples.slice(),
                index: e.target.valueAsNumber,
                playing: false,
                source: playback?.source ?? 'History',
              })
            }
          />
          {canRewind && restore === sample ? (
            <>
              <p>
                {t(
                  `Restore the circuit and charge at ${seconds(sample.tick)} s? Later edits and undo history will be lost.`,
                  `要恢复到 ${seconds(sample.tick)} 秒时的电路和电荷量吗？此后的编辑和撤销记录将丢失。`,
                )}
              </p>
              <div className="row">
                <button onClick={() => confirmRestore(undefined)}>{t('Cancel', '取消')}</button>
                <button className="primary" onClick={rewind}>
                  {t('Restore', '恢复')}
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="row">
                <button disabled={samples.length < 2 && !recorder.tape.length} onClick={replay}>
                  {playback?.playing ? <Pause /> : <Play />}
                  {playback?.playing ? t('Hold', '暂停回放') : t('Replay', '回放')}
                </button>
                <button
                  disabled={!canRewind}
                  title={t('Pause and select a recent local sample', '暂停仿真并选择最近的本地采样点')}
                  onClick={rewind}
                >
                  <Rewind />
                  {t('Rewind', '回退')}
                </button>
              </div>
              {playback && (
                <p>
                  {local
                    ? t(
                        'Pause to restore a recent sample. The board stays live.',
                        '暂停仿真后可恢复到最近的采样点。电路仍显示实时状态。',
                      )
                    : t('Replay is view only. The board stays live.', '回放仅供查看。电路仍显示实时状态。')}
                </p>
              )}
            </>
          )}
          <h3>
            {t(`Experiment · ${recorder.tape.length} samples`, `实验 · ${recorder.tape.length} 个采样点`)}
          </h3>
          <div className="row">
            <button
              className="primary"
              disabled={!recorder.recording && !session.canSwitch()}
              onClick={record}
            >
              {recorder.recording ? <Square /> : <Circle />}
              {recorder.recording ? t('Stop', '停止') : replace ? t('Replace', '覆盖') : t('Record', '记录')}
            </button>
            {replace ? (
              <button onClick={() => confirmReplace(false)}>{t('Cancel', '取消')}</button>
            ) : (
              (['csv', 'json'] as const).map((format) => (
                <button
                  key={format}
                  disabled={!exportSamples.length}
                  title={
                    recorder.tape.length
                      ? t('Export recording', '导出实验记录')
                      : t('Export history', '导出历史记录')
                  }
                  onClick={() => download(exportSamples, format)}
                >
                  <Download />
                  {format.toUpperCase()}
                </button>
              ))
            )}
          </div>
          {replace ? (
            <p>{t('Replace the previous recording?', '覆盖上次的记录？')}</p>
          ) : recorder.ended ? (
            <p>{recorder.ended}</p>
          ) : (
            recorder.tape.length > 0 && (
              <p>{t('Export before leaving this project.', '离开此项目之前，请先导出记录。')}</p>
            )
          )}
          <h3>{t('Visualization', '可视化')}</h3>
          <select
            aria-label={t('Visualization layer', '可视化图层')}
            value={layer}
            onChange={(e) => setLayer(e.target.value as Layer)}
          >
            {Object.entries(layers).map(([id, name]) => (
              <option key={id} value={id} disabled={id === 'light' && board.mode !== '3d'}>
                {name()}
              </option>
            ))}
          </select>
          {layer !== 'off' && <p>{hints[layer]()}</p>}
        </Panel>
      )}
    </>
  )
}

import { presets } from './scenery'
import { t } from './i18n'
import { useState } from 'react'
import { Camera, Cog, Magnet, RotateCcw, Trash2, Waves, Wind } from 'lucide-react'
import type { Session } from './sim/session'
import type { viewport } from './viewport'
import { Button, Panel } from './ui'
import { VectorInput } from './PhysicsInputs'
import { airOptions, limits } from './dynamics'
import { resetPlate, SurfaceControls } from './SurfaceControls'
import {
  camerasKey,
  defaults,
  displaySun,
  saveGraphics,
  loadBookmarks,
  sunAngles,
  sunDirection,
  type Bookmark,
  type Graphics,
} from './viewSettings'
import './environment.css'
import './physicsInputs.css'

type Controls = ReturnType<typeof viewport>
type Notice = (message: string) => void

function Slider({
  label,
  min = 0,
  max,
  step = 1,
  unit,
  value,
  change,
}: {
  label: string
  min?: number
  max: number
  step?: number
  value: number
  unit: string
  change: (value: number) => void
}) {
  return (
    <label className="env-range">
      {label}
      <output>
        {value}
        {unit}
      </output>
      <input
        aria-label={label}
        aria-valuetext={value + unit}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => change(e.target.valueAsNumber)}
      />
    </label>
  )
}

function Conditions({
  session,
  notice,
  controls,
}: {
  session: Session
  notice: Notice
  controls?: Controls
}) {
  const { board, connection } = session.get()
  const { azimuth, altitude } = sunAngles(displaySun(board.sun, controls?.graphics.scenery))
  const snap = board.mode === '3d'
  const airNames = {
    clear: t('Clear', '清澈'),
    normal: t('Normal', '正常'),
    haze: t('Haze', '薄霾'),
    fog: t('Fog', '浓雾'),
  }
  const change = (patch: Partial<typeof board>, key: string) =>
    session.change({ ...session.get().board, ...patch }, 'environment-' + key)
  return (
    <fieldset disabled={connection !== 'connected'}>
      {snap && (
        <>
          <Slider
            label={t('Ambient light', '环境光')}
            max={100}
            value={Math.round((board.ambient ?? 1) * 100)}
            unit="%"
            change={(v) => change({ ambient: v / 100 }, 'ambient')}
          />
          <Slider
            label={t('Sun azimuth', '太阳方位角')}
            max={359}
            value={Math.round(azimuth) % 360}
            unit="°"
            change={(v) => change({ sun: sunDirection(v, altitude) }, 'azimuth')}
          />
          <Slider
            label={t('Sun elevation', '太阳高度角')}
            min={1}
            max={90}
            value={Math.max(1, Math.round(altitude))}
            unit="°"
            change={(v) => change({ sun: sunDirection(azimuth, v) }, 'altitude')}
          />
          {board.sun && (
            <button onClick={() => change({ sun: undefined }, 'sun')}>
              <RotateCcw />
              {t('Reset sunlight', '重置日照方向')}
            </button>
          )}
          <label className="env-option">
            {t('Air', '空气')}
            <select
              value={board.air ?? 'normal'}
              onChange={(e) =>
                change({ air: airOptions.find((v) => v !== 'normal' && v === e.target.value) }, 'air')
              }
            >
              {airOptions.map((v) => (
                <option key={v} value={v}>
                  {airNames[v]}
                </option>
              ))}
            </select>
          </label>
          {!board.noBase && <SurfaceControls board={board} change={change} notice={notice} />}
          <Slider
            label={t('Gravity', '重力')}
            max={4}
            step={0.05}
            value={board.gravity ?? 1}
            unit="×"
            change={(gravity) => change({ gravity }, 'gravity')}
          />
        </>
      )}
      <Slider
        label={t('Temperature', '温度')}
        min={-40}
        max={125}
        value={board.temperature ?? 27}
        unit=" °C"
        change={(temperature) => change({ temperature }, 'temperature')}
      />
      {snap && (
        <>
          <Slider
            label={t('Air pressure', '气压')}
            min={limits.pressure[0]}
            max={limits.pressure[1]}
            step={0.1}
            unit=" kPa"
            value={board.pressure ?? 101.3}
            change={(pressure) => change({ pressure }, 'pressure')}
          />
          <VectorInput
            label={t('Wind', '风速')}
            name="wind"
            value={board.wind}
            notice={notice}
            change={(wind) => change({ wind }, 'wind')}
          />
          <label className="env-option">
            {t('Water', '水')}
            <input
              type="checkbox"
              checked={board.waterLevel !== undefined}
              onChange={(e) => change({ waterLevel: e.target.checked ? 12 : undefined }, 'water')}
            />
          </label>
          {board.waterLevel !== undefined && (
            <>
              <Slider
                label={t('Water level', '水位')}
                min={limits.waterLevel[0]}
                max={limits.waterLevel[1]}
                value={board.waterLevel}
                unit={t(' units', ' 单位')}
                step={0.5}
                change={(waterLevel) => change({ waterLevel }, 'level')}
              />
              <VectorInput
                label={t('Water current', '水流速度')}
                name="flow"
                value={board.flow}
                notice={notice}
                change={(flow) => change({ flow }, 'flow')}
              />
            </>
          )}
          <label className="env-option">
            {t('Show fields', '显示物理场')}
            <input
              type="checkbox"
              checked={!!board.showFields}
              onChange={(e) => change({ showFields: e.target.checked }, 'fields')}
            />
          </label>
          {board.showFields && (
            <div className="field-key" aria-label={t('Field colors', '物理场图例')}>
              <span>
                <Wind color="#76f2cf" /> {t('Airflow', '气流')}
              </span>
              <span>
                <Waves color="#66c6ff" /> {t('Water', '水')}
              </span>
              <span>
                <Magnet color="#dbabff" /> {t('Magnetism', '磁场')}
              </span>
              <span>
                <Cog color="#ffc45c" /> {t('Link', '机械连接')}
              </span>
            </div>
          )}
        </>
      )}
      {snap && board.parts.some((p) => (p.loose && !p.free && !p.panel) || p.ejected) && (
        <button
          onClick={() =>
            change(
              {
                parts: board.parts.map((p) =>
                  (p.loose && !p.free && !p.panel) || p.ejected
                    ? { ...p, loose: undefined, ejected: undefined, grab: undefined }
                    : p,
                ),
              },
              'return',
            )
          }
        >
          {t('Return detached parts', '将脱落元件归位')}
        </button>
      )}
      <button
        onClick={() =>
          session.change(
            snap
              ? {
                  ...board,
                  ...resetPlate,
                  air: undefined,
                  ambient: undefined,
                  gravity: undefined,
                  temperature: undefined,
                  sun: undefined,
                  waterLevel: undefined,
                  pressure: undefined,
                  wind: undefined,
                  flow: undefined,
                  showFields: undefined,
                }
              : { ...board, temperature: undefined },
          )
        }
      >
        <RotateCcw />
        {t('Reset conditions', '重置环境参数')}
      </button>
    </fieldset>
  )
}

function Display({
  controls,
  notice,
  customSun,
}: {
  controls: Controls
  notice: Notice
  customSun: boolean
}) {
  const [options, setOptions] = useState(controls.graphics)
  function update(patch: Partial<Graphics>) {
    const next = { ...options, ...patch }
    controls.setGraphics(next)
    setOptions(next)
    try {
      saveGraphics(next)
    } catch {
      notice(
        t(
          'Browser storage unavailable. Graphics will reset on reload.',
          '浏览器存储不可用。重新加载后将恢复默认画面设置。',
        ),
      )
    }
  }
  return (
    <>
      <div className="bay-heading">
        <h3>{t('Open Bay', '海湾')}</h3>
        <button onClick={() => controls.view('horizon')}>
          <Camera />
          {t('Horizon', '地平线')}
        </button>
      </div>
      {customSun && (
        <p>{t('World sunlight overrides the preset direction.', '当前使用场景中自定的日照方向。')}</p>
      )}
      <div className="bay-skies">
        {(
          [
            ['morning', t('Morning', '清晨')],
            ['sunset', t('Sunset', '日落')],
            ['night', t('Night', '夜晚')],
            ['mist', t('Mist', '薄雾')],
            ['rain', t('Rain', '雨天')],
            ['snow', t('Snow', '雪天')],
          ] as const
        ).map(([name, label]) => (
          <button
            key={name}
            aria-pressed={options.scenery === name}
            onClick={() => update({ scenery: name, cover: undefined })}
          >
            <i className={name} aria-hidden />
            {label}
          </button>
        ))}
      </div>
      <label className="env-option">
        {t('Plain backdrop', '纯色背景')}
        <input
          type="checkbox"
          checked={options.scenery === 'plain'}
          onChange={(e) => update({ scenery: e.target.checked ? 'plain' : 'morning', cover: undefined })}
        />
      </label>
      {options.scenery !== 'plain' && (
        <>
          <Slider
            label={t('Cloud cover', '云量')}
            max={100}
            unit="%"
            value={Math.round((options.cover ?? presets[options.scenery].clouds) * 100)}
            change={(v) => update({ cover: v / 100 })}
          />
          <Slider
            label={t('Sea glass', '海玻璃纹理')}
            max={175}
            unit="%"
            value={Math.round(options.groundOpacity * 100)}
            change={(v) => update({ groundOpacity: v / 100 })}
          />
          {(options.scenery === 'rain' || options.scenery === 'snow') && (
            <label className="env-option">
              {t('Pause weather', '暂停天气动画')}
              <input
                type="checkbox"
                checked={options.weatherPaused}
                onChange={(e) => update({ weatherPaused: e.target.checked })}
              />
            </label>
          )}
        </>
      )}
      <h3>{t('Render quality', '渲染质量')}</h3>
      <div className="row">
        {(
          [
            ['Fast', t('Fast', '流畅')],
            ['Balanced', t('Balanced', '均衡')],
            ['Fine', t('Fine', '精细')],
          ] as const
        ).map(([quality, text]) => (
          <button
            key={quality}
            aria-pressed={quality === options.quality}
            onClick={() => update({ quality })}
          >
            {text}
          </button>
        ))}
      </div>
      <h3>{t('Shaders', '着色器')}</h3>
      {(
        [
          ['contact', t('Contact shading', '接触阴影')],
          ['reflections', t('Reflections', '反射')],
          ['volumes', t('Volumetric lighting', '体积光')],
        ] as const
      ).map(([key, label]) => (
        <label className="env-option" key={key}>
          {label}
          <input
            type="checkbox"
            checked={options[key]}
            onChange={(e) => update({ [key]: e.target.checked })}
          />
        </label>
      ))}
      <h3>{t('Workbench colors', '工作台配色')}</h3>
      <div className="row">
        {(
          [
            ['background', t('Backdrop', '背景')],
            ['plate', t('Translucent tint', '半透明板色调')],
          ] as const
        ).map(([key, label]) => (
          <label key={key} className="env-option">
            {label}
            <input
              type="color"
              value={options[key]}
              onChange={(e) =>
                update(
                  key === 'background'
                    ? { background: e.target.value, scenery: 'plain' }
                    : { plate: e.target.value },
                )
              }
            />
          </label>
        ))}
      </div>
      <button onClick={() => update({ ...defaults, cover: undefined })}>
        <RotateCcw />
        {t('Reset graphics', '重置画面设置')}
      </button>
    </>
  )
}

function Cameras({
  controls,
  worldId,
  notice,
  close,
}: {
  controls: Controls
  worldId: string
  notice: Notice
  close: () => void
}) {
  const [views, setViews] = useState(() => loadBookmarks(worldId))
  const [title, setTitle] = useState('')
  function save(next: Bookmark[]) {
    try {
      localStorage.setItem(camerasKey(worldId), JSON.stringify(next))
      setViews(next)
      return true
    } catch {
      notice(
        t(
          'Browser storage unavailable. Camera positions could not be saved.',
          '浏览器存储不可用，无法保存视角。',
        ),
      )
      return false
    }
  }
  return (
    <>
      <p>{t('Saved in this browser for this world.', '当前设计的视角保存在此浏览器中。')}</p>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault()
          const position = controls.capture()
          if (!position) return notice(t('Wait for the 3D board to load', '请等待 3D 拼装板加载完成'))
          const name = title.trim()
          if (!name) return
          if (views.some((v) => v.name === name))
            return notice(t('Choose a different camera name', '视角名称已存在，请换一个名称'))
          if (save([...views, { name, ...position }])) setTitle('')
        }}
      >
        <input
          aria-label={t('Camera name', '视角名称')}
          placeholder={t('Camera name', '视角名称')}
          value={title}
          maxLength={48}
          onChange={(e) => setTitle(e.target.value)}
        />
        <button className="primary" disabled={!title.trim()}>
          {t('Save view', '保存视角')}
        </button>
      </form>
      {views.map((view, i) => (
        <div key={view.name} className="row env-view">
          <button
            className="entry"
            title={view.name}
            onClick={() => {
              controls.restore(view)
              close()
            }}
          >
            <Camera />
            <span>{view.name}</span>
          </button>
          <Button
            label={t('Delete camera ', '删除视角 ') + view.name}
            onClick={() => save(views.filter((_, j) => j !== i))}
          >
            <Trash2 />
          </Button>
        </div>
      ))}
    </>
  )
}

export function Environment({
  session,
  controls,
  close,
  notice,
}: {
  session: Session
  controls: Controls | undefined
  close: () => void
  notice: Notice
}) {
  const { board, id } = session.get()
  const [tab, setTab] = useState('World')
  const three = board.mode === '3d' && controls
  return (
    <Panel title={t('Environment', '环境')} side="view" close={close}>
      <div className="environment">
        {three && (
          <div className="row">
            {[
              ['World', t('World', '场景')],
              ['Graphics', t('Graphics', '画面')],
              ['Cameras', t('Cameras', '视角')],
            ].map(([name, text]) => (
              <button key={name} aria-pressed={tab === name} onClick={() => setTab(name)}>
                {text}
              </button>
            ))}
          </div>
        )}
        {(!three || tab === 'World') && <Conditions controls={controls} session={session} notice={notice} />}
        {three && tab === 'Graphics' && <Display customSun={!!board.sun} controls={three} notice={notice} />}
        {three && tab === 'Cameras' && (
          <Cameras key={id} worldId={id} controls={three} notice={notice} close={close} />
        )}
      </div>
    </Panel>
  )
}

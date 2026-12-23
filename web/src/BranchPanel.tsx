import { message as localizeMessage } from './messages'
import { isBoardFinish } from './baseboard'
import { finishName } from './BoardFields'
import { t, language } from './i18n'
import { useMemo, useState } from 'react'
import { GitBranch, GitMerge, Plus, Trash2 } from 'lucide-react'
import { Button, Panel, label } from './ui'
import {
  branch,
  commit,
  compare,
  createBranch,
  deleteBranch,
  dirty,
  merge,
  previewMerge,
  renameBranch,
  restore,
  revision,
  switchBranch,
  working,
  type Change,
  type Choices,
  type Commit,
  type Project,
  type Value,
} from './history'
import './history.css'

const propertyNames: Record<string, string> = {
  title: '设计名称',
  noBase: '独立底板',
  mode: '模式',
  cols: '列数',
  rows: '行数',
  sun: '阳光方向',
  air: '空气',
  plateReflectivity: '底板反射率',
  plateRoughness: '底板粗糙度',
  plateOpacity: '底板不透明度',
  plateAbsorption: '底板吸收率',
  plateIndex: '底板折射率',
  plateFilter: '底板表面色调',
  ambient: '环境光',
  gravity: '重力',
  temperature: '温度',
  pressure: '气压',
  wind: '风速',
  waterLevel: '水位',
  flow: '水流',
  showFields: '显示场分布',
  turn: '旋转档位',
  control: '控制值',
  beamWidth: '光束宽度',
  sourceSize: '发光面半宽',
  focalLength: '焦距',
  splitRatio: '分光比',
  params: '参数',
  locked: '锁定',
  rigid: '刚性',
  ejected: '已弹出',
  oriented: '方向锁定',
  pivot: '支点',
  angle: '角度',
  pins: '引脚',
  loose: '自由移动',
  tripCurrent: '跳闸电流',
  mass: '质量',
  friction: '摩擦系数',
  restitution: '恢复系数',
  impulse: '冲量',
  material: '材质',
  joint: '连接',
  driver: '驱动元件',
  ratio: '传动比',
  axis: '转轴',
  inertia: '转动惯量',
  load: '负载',
  stiffness: '刚度',
  motor: '电机',
  magnetic: '磁性',
  coil: '线圈',
  area: '面积',
  lift: '升力',
  filter: '滤色',
  tint: '光色',
  brightness: '亮度',
  refractiveIndex: '折射率',
  pan: '水平角',
  tilt: '俯仰角',
  empty: '空支架',
  reset: '复位',
  power: '光焦度',
  color: '颜色',
  opacity: '不透明度',
  reflectivity: '反射率',
  roughness: '粗糙度',
  absorption: '吸收率',
  fibre: '光纤',
}
const opticalNames: Record<string, string> = {
  plateReflectivity: 'Board reflectivity',
  plateRoughness: 'Board roughness',
  plateOpacity: 'Board opacity',
  plateAbsorption: 'Board absorption',
  plateIndex: 'Board refractive index',
  plateFilter: 'Board surface tint',
  sourceSize: 'Source half-width',
  beamWidth: 'Beam width',
  refractiveIndex: 'Refractive index',
  roughness: 'Roughness',
  absorption: 'Absorption',
}
const settingNames: Record<string, string> = {
  clear: '清澈',
  normal: '正常',
  haze: '薄霾',
  fog: '浓雾',
  plastic: '塑料',
  steel: '钢',
  rubber: '橡胶',
  wood: '木材',
  glass: '玻璃',
  shaft: '传动轴',
  gear: '齿轮',
  hinge: '铰链',
  spring: '弹簧',
  red: '红色',
  green: '绿色',
  blue: '蓝色',
  white: '白色',
}
function describe(key: string, value: Value) {
  if (key === 'finish') return finishName(isBoardFinish(value) ? value : 'clear')
  if (key === 'air') {
    const air = typeof value === 'string' ? value : 'normal'
    return t(air[0].toUpperCase() + air.slice(1), settingNames[air])
  }
  if (value === undefined) return t('Default', '默认值')
  if (Array.isArray(value)) return value.join(', ')
  if (typeof value === 'boolean') return t(String(value), value ? '是' : '否')
  if (typeof value !== 'object') return String(value)
  const { model, id, x, y, z, ...properties } = value
  const info = Object.entries(properties)
    .filter(([, v]) => v !== undefined)
    .map(([key, v]) => {
      const name = t(opticalNames[key] ?? key, propertyNames[key] ?? key)
      if (typeof v === 'object' && 'ends' in v)
        return (
          t('Cable ends', '线端') +
          ' ' +
          v.ends
            .map(
              (e) =>
                (e.target ?? e.at.map((x) => +x.toFixed(1)).join(',')) +
                (e.turn ? ' · ' + e.turn * 90 + '°' : ''),
            )
            .join(' / ')
        )
      if (typeof v === 'object' && 'host' in v)
        return (
          t('Mount', '安装点') +
          ' ' +
          v.host +
          ' · ' +
          v.port +
          ' ' +
          [v.u, v.v, v.w, v.twist]
            .filter((n) => n !== undefined)
            .map((n) => +n!.toFixed(2))
            .join(', ')
        )
      if (typeof v === 'object' && 'faces' in v)
        return [
          v.cols + ' × ' + v.rows,
          v.finish,
          v.faces === 2 ? t('Both sides', '双面') : t('Top', '单面'),
          v.fixed ? t('Glued', '粘合') : t('Free', '自由'),
          (v.holes?.length ?? 0) + t(' holes', ' 个孔'),
        ].join(' · ')
      if (typeof v === 'object' && 'local' in v) return t('Held', '抓取中')
      if (typeof v === 'object' && !Array.isArray(v))
        return name + ' ' + v.target + ' · ' + v.width + ' px · ' + v.links + t(' links', ' 节')
      if (typeof v === 'boolean') return name + ' ' + t(String(v), v ? '是' : '否')
      if (typeof v === 'string' && ['material', 'joint', 'filter', 'tint'].includes(key))
        return name + ' ' + t(v, settingNames[v] ?? v)
      return name + ' ' + v
    })
  return [label(model), '(' + [x, y, z].join(', ') + ')', ...info].join(' · ')
}

function title(change: Change) {
  const { key, before, after } = change
  if (key === 'layout') return t('Incompatible layouts', '布局不兼容')
  if (key === 'finish') return t('Board color', '底板颜色')
  if (!key.startsWith('part/'))
    return t(opticalNames[key] ?? key[0].toUpperCase() + key.slice(1), propertyNames[key] ?? key)
  const verb =
    before === undefined
      ? t('Added', '新增')
      : after === undefined
        ? t('Removed', '移除')
        : t('Edited', '修改')
  return verb + t(' part ', '元件 ') + key.slice(5, 13)
}

function Diff({ changes, caption }: { changes: Change[]; caption: string }) {
  const [open, setOpen] = useState(false)
  if (!changes.length) return <p>{t('No design changes', '设计没有变化')}</p>
  return (
    <details className="history-diff" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>
        {caption} · {changes.length}
      </summary>
      {open &&
        changes.map((change) => {
          const { key, before, after } = change
          return (
            <div key={key}>
              <strong>{title(change)}</strong>
              {(!key.startsWith('part/') || before !== undefined) && <small>− {describe(key, before)}</small>}
              {(!key.startsWith('part/') || after !== undefined) && <small>+ {describe(key, after)}</small>}
            </div>
          )
        })}
    </details>
  )
}

function TextAction({
  prompt,
  initial = '',
  action,
  run,
}: {
  prompt: string
  initial?: string
  action: string
  run: (text: string) => void
}) {
  const [text, set] = useState(initial)
  return (
    <form
      className="row"
      onSubmit={(e) => {
        e.preventDefault()
        run(text)
      }}
    >
      <input
        aria-label={prompt}
        placeholder={prompt}
        value={text}
        onChange={(e) => set(e.target.value)}
        maxLength={64}
        required
        autoFocus
      />
      <button className="primary" disabled={!text.trim() || text.trim() === initial}>
        {action}
      </button>
    </form>
  )
}

type Run = (action: () => Project) => void

function MergeBranch({ p, name, run }: { p: Project; name: string; run: Run }) {
  const [choices, set] = useState<Choices>({})
  const target = branch(p),
    source = branch(p, name)
  const locale = language()
  const { conflicts, blocked, board } = useMemo(
    () => previewMerge(p, name, choices),
    [choices, name, p.commits, target.world.board, target.head, source.world.board, source.head, locale],
  )
  const differences = useMemo(() => compare(target.world.board, board), [target.world.board, board])
  if (blocked) return <p>{localizeMessage(blocked)}</p>
  const ready = conflicts.every(({ key }) => choices[key])
  return (
    <>
      {conflicts.map((change) => {
        const { key, before, after } = change
        return (
          <div key={key} className="history-choice">
            <h3>{title(change)}</h3>
            {key === 'layout' && (
              <p>
                {t(
                  'The combined circuit is invalid. Choose one entire board.',
                  '合并后电路无效，请选择保留其中一个分支的完整电路。',
                )}
              </p>
            )}
            {(['ours', 'theirs'] as const).map((side) => {
              const value = side === 'ours' ? before : after
              return (
                <button
                  key={side}
                  aria-pressed={choices[key] === side}
                  onClick={() => set({ ...choices, layout: undefined, [key]: side })}
                >
                  <strong>{side === 'ours' ? p.active : name}</strong>
                  <small>
                    {key === 'layout'
                      ? value + t(' parts', ' 个元件')
                      : key.startsWith('part/') && value === undefined
                        ? t('Deleted', '已删除')
                        : describe(key, value)}
                  </small>
                </button>
              )
            })}
          </div>
        )
      })}
      {ready && <Diff caption={t('Merge changes', '合并的改动')} changes={differences} />}
      <button className="primary" disabled={!ready} onClick={() => run(() => merge(p, name, choices))}>
        <GitMerge /> {t('Merge into current branch', '合并到当前分支')}
      </button>
    </>
  )
}

// Walk newest to oldest. Keep pending parents in separate columns until their
// commits are reached, so a merge visibly splits into both histories.
function graph(commits: Commit[]) {
  const lanes: (string | null)[] = []
  return [...commits].reverse().map((c) => {
    const incoming = lanes.slice()
    let index = incoming.indexOf(c.id)
    if (index < 0) index = incoming.indexOf(null)
    if (index < 0) index = incoming.length
    const lines: { a: number; b: number; incoming: boolean; node: boolean }[] = []
    incoming.forEach((id, i) => {
      if (!id) return
      if (id === c.id) lanes[i] = null
      lines.push({ a: i, b: id === c.id ? index : i, incoming: true, node: id === c.id })
    })
    c.parents.forEach((id, i) => {
      let slot = i === 0 ? index : lanes.indexOf(null)
      if (slot < 0) slot = lanes.length
      lanes[slot] = id
      lines.push({ a: index, b: slot, incoming: false, node: true })
    })
    return { c, index, lines }
  })
}
function CommitGraph({ row }: { row: ReturnType<typeof graph>[number] }) {
  const colors = ['#8ebaff', '#8ce1c8', '#d4a3ff', '#ffc58e']
  const x = (slot: number) => 8 + slot * 12
  const width = x(Math.max(row.index, ...row.lines.flatMap((l) => [l.a, l.b]))) + 8
  return (
    <span className="commitGraph" aria-hidden="true" style={{ width }}>
      <svg viewBox={'0 0 ' + width + ' 100'} preserveAspectRatio="none">
        {row.lines.map(({ a, b, incoming, node }, i) => {
          const y1 = incoming ? 0 : 50,
            y2 = incoming && node ? 50 : 100,
            mid = (y1 + y2) / 2
          return (
            <path
              key={i}
              d={`M${x(a)},${y1} C${x(a)},${mid} ${x(b)},${mid} ${x(b)},${y2}`}
              stroke={colors[Math.max(a, b) % 4]}
              vectorEffect="non-scaling-stroke"
              strokeWidth="2"
              fill="none"
            />
          )
        })}
      </svg>
      <i style={{ left: x(row.index), background: colors[row.index % 4] }} />
    </span>
  )
}
function Commits({ p, run }: { p: Project; run: Run }) {
  const [message, setMessage] = useState('')
  const [selected, select] = useState<Commit>()
  const [confirm, setConfirm] = useState(false)
  const [creating, setCreating] = useState(false)
  const rows = useMemo(() => graph(p.commits), [p.commits])
  const b = branch(p)
  const head = revision(p, b.head)
  const changes = useMemo(() => compare(head.board, b.world.board), [head.board, b.world.board])
  return (
    <>
      <Diff caption={t('Uncommitted changes', '未提交的修改')} changes={changes} />
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault()
          run(() => commit(p, message))
        }}
      >
        <input
          aria-label={t('Commit message', '提交说明')}
          placeholder={t('Commit message', '提交说明')}
          maxLength={256}
          required
          value={message}
          onChange={(e) => setMessage(e.target.value)}
        />
        <button className="primary" disabled={!changes.length || !message.trim()}>
          {t('Commit', '提交')}
        </button>
      </form>
      <h3>{t('All commits', '所有提交')}</h3>
      {rows.map((row) => {
        const { c } = row
        const expanded = c.id === selected?.id
        const names = p.branches.filter((b) => b.head === c.id).map((b) => b.name)

        return (
          <div key={c.id}>
            <button
              className="entry"
              aria-expanded={expanded}
              onClick={() => {
                select(expanded ? undefined : c)
                setCreating(false)
                setConfirm(false)
              }}
            >
              <CommitGraph row={row} />
              <div>
                {c.parents.length === 0 && c.message === 'Initial circuit'
                  ? t('Initial circuit', '初始电路')
                  : c.message}
                <small>
                  {c.id.slice(0, 8)} · {new Date(c.time).toLocaleString(language())}
                </small>
                {!!names.length && <small>{names.join(' · ')}</small>}
              </div>
            </button>
            {expanded && (
              <div
                className="history-detail"
                style={{
                  position: 'relative',
                  paddingLeft: 37 + Math.min(5, Math.max(0, ...row.lines.map((l) => l.b))) * 12,
                }}
              >
                {row.lines
                  .filter((l) => !l.incoming || !l.node)
                  .map((l) => (
                    <i
                      key={l.b}
                      aria-hidden="true"
                      style={{
                        position: 'absolute',
                        left: 16 + 12 * l.b,
                        top: 0,
                        bottom: 0,
                        width: 2,
                        background: ['#8ebaff', '#8ce1c8', '#d4a3ff', '#ffc58e'][l.b % 4],
                      }}
                    />
                  ))}
                {!!c.parents.length && (
                  <small>
                    {t('From ', '父提交 ')}
                    {c.parents.map((id) => id.slice(0, 8)).join(' + ')}
                  </small>
                )}
                <Diff
                  caption={t('Changes since this commit', '与此次提交相比的改动')}
                  changes={compare(c.board, b.world.board)}
                />
                <div className="row">
                  <button
                    onClick={() => {
                      setCreating(!creating)
                      setConfirm(false)
                    }}
                  >
                    {t('Branch here', '从此处创建分支')}
                  </button>
                  <button
                    onClick={() => {
                      setConfirm(!confirm)
                      setCreating(false)
                    }}
                    disabled={c.id === b.head && !changes.length}
                  >
                    {t('Restore', '还原')}
                  </button>
                </div>
                {creating && (
                  <TextAction
                    action={t('Create', '创建')}
                    prompt={t('Branch name', '分支名称')}
                    run={(name) => run(() => createBranch(p, name, c.id))}
                  />
                )}
                {confirm && (
                  <>
                    <p>
                      {t(
                        'Restore as a new commit and reset the simulation?',
                        '要将此版本还原为新提交并重置仿真吗？',
                      )}
                      {!!changes.length &&
                        t(' Your edits will be committed first.', '系统将先提交你当前的修改。')}
                    </p>
                    <button className="primary" onClick={() => run(() => restore(p, c.id))}>
                      {t('Restore as commit', '还原并提交')}
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        )
      })}
    </>
  )
}

type Props = { project: Project; apply: (p: Project) => void; close: () => void }
export function History({ project: p, apply, close }: Props) {
  const [page, setPage] = useState('Commits')
  const [error, setError] = useState('')
  const [creating, setCreating] = useState(false)
  const [remove, setRemove] = useState('')
  const others = p.branches.filter((b) => b.name !== p.active)
  const [source, setSource] = useState('')
  const incoming = others.find((b) => b.name === source) ?? others[0]
  const current = working(p).board
  const differences = useMemo(
    () => (page === 'Merge' && incoming ? compare(current, incoming.world.board) : []),
    [page, current, incoming?.world.board],
  )
  function reset() {
    setCreating(false)
    setRemove('')
    setError('')
  }
  const run: Run = (fn) => {
    try {
      apply(fn())
      reset()
      setPage('Commits')
    } catch (e) {
      setError(e instanceof Error ? e.message : t('Could not update history.', '无法更新历史记录。'))
    }
  }
  return (
    <Panel title={t('History', '历史记录')} close={close}>
      <div className="history">
        <div className="row history-switch">
          <GitBranch />
          <select
            aria-label={t('Current branch', '当前分支')}
            value={p.active}
            onChange={(e) => run(() => switchBranch(p, e.target.value))}
          >
            {p.branches.map((b) => (
              <option key={b.name} value={b.name}>
                {b.name}
              </option>
            ))}
          </select>
          <Button
            label={t('New branch', '新建分支')}
            aria-expanded={creating}
            onClick={() => setCreating(!creating)}
          >
            <Plus />
          </Button>
        </div>
        {creating && (
          <>
            <h3>{t('Branch from current work', '基于当前设计创建分支')}</h3>
            <TextAction
              action={t('Create', '创建')}
              prompt={t('Branch name', '分支名称')}
              run={(name) => run(() => createBranch(p, name))}
            />
          </>
        )}
        <div className="row history-nav">
          {[
            ['Commits', '提交'],
            ['Branches', '分支'],
            ['Merge', '合并'],
          ].map(([tab, cn]) => (
            <button
              key={tab}
              aria-pressed={page === tab}
              onClick={() => {
                reset()
                setPage(tab)
              }}
            >
              {t(tab, cn)}
            </button>
          ))}
        </div>
        {error && <p role="alert">{localizeMessage(error)}</p>}
        {page === 'Commits' && <Commits key={branch(p).head + p.active} p={p} run={run} />}
        {page === 'Branches' && (
          <>
            <h3>{t('Rename current branch', '重命名当前分支')}</h3>
            <TextAction
              prompt={t('New branch name', '新分支名称')}
              initial={p.active}
              action={t('Rename', '重命名')}
              run={(name) => run(() => renameBranch(p, p.active, name))}
            />
            {!others.length && (
              <p>
                {t(
                  'Use + for a new branch, or select any commit to start there.',
                  '点击 + 创建分支，也可从任意一次提交创建分支。',
                )}
              </p>
            )}
            {!!others.length && <h3>{t('Switch branch', '切换分支')}</h3>}
            {others.map((b) => (
              <div key={b.name} className="row">
                <button className="entry" onClick={() => run(() => switchBranch(p, b.name))}>
                  <GitBranch />
                  <div>
                    {b.name}
                    <small>
                      {dirty(p, b) ? t('Uncommitted changes', '未提交的修改') : b.head.slice(0, 8)}
                    </small>
                  </div>
                </button>
                <Button
                  label={t('Delete branch ', '删除分支 ') + b.name}
                  onClick={() => (remove === b.name ? run(() => deleteBranch(p, b.name)) : setRemove(b.name))}
                >
                  {remove === b.name ? t('Delete?', '删除？') : <Trash2 />}
                </Button>
              </div>
            ))}
          </>
        )}
        {page === 'Merge' &&
          (incoming ? (
            <>
              <label>
                {t('Incoming branch', '待合并分支')}
                <select
                  value={incoming.name}
                  onChange={(e) => {
                    setSource(e.target.value)
                    setError('')
                  }}
                >
                  {others.map((b) => (
                    <option key={b.name} value={b.name}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </label>
              <Diff caption={t('Branch differences', '分支差异')} changes={differences} />
              <MergeBranch
                key={branch(p).head + incoming.head + incoming.name}
                p={p}
                name={incoming.name}
                run={run}
              />
            </>
          ) : (
            <p>
              {t(
                'Create a second branch to compare and merge circuits.',
                '创建另一个分支后，即可对比和合并电路。',
              )}
            </p>
          ))}
      </div>
    </Panel>
  )
}

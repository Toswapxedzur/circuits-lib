import { useLayoutEffect, useRef, type ReactNode } from 'react'
import {
  Activity,
  Box,
  CircleHelp,
  Earth,
  GitBranch,
  Grid2X2,
  Keyboard,
  LogOut,
  NotebookPen,
  Pause,
  Play,
  Redo2,
  RotateCcw,
  SkipForward,
  SlidersHorizontal,
  Undo2,
  Users,
} from 'lucide-react'
import { t } from './i18n'
import { BellSound } from './BellSound'
import { modes } from './Simulation'
import { Panel, Button } from './ui'
import { perspectives, perspectiveLabel, skinName, type Perspective } from './player'
import { portraits } from './render/portraits'
import type { Session } from './sim/session'
import type { readKeys } from './Shortcuts'
import './gameMenu.css'

export type Menu =
  | 'game'
  | 'worlds'
  | 'simulation'
  | 'help'
  | 'view'
  | 'parts'
  | 'history'
  | 'environment'
  | 'instruments'
  | 'shortcuts'
  | 'stats'
  | 'character'
interface Props {
  visible: boolean
  session: Session
  name: string
  branch: string
  skin: number
  keys: ReturnType<typeof readKeys>
  open: (menu: Menu) => void
  close: () => void
  home: () => void
  editable: boolean
  configure?: () => void
  publication?: ReactNode
  exitGroup?: () => void
}
export function GameMenu({
  visible,
  session,
  name,
  branch,
  skin,
  keys,
  open,
  close,
  home,
  editable,
  configure,
  publication,
  exitGroup,
}: Props) {
  const s = session.get(),
    flat = s.board.mode === '2d',
    disabled = s.connection !== 'connected'
  const resume = useRef<HTMLButtonElement>(null)
  useLayoutEffect(() => {
    if (visible) resume.current?.focus({ preventScroll: true })
  }, [visible])
  const Mode = modes[s.mode].icon
  function entry(to: Menu, icon: ReactNode, title: string, key?: string) {
    return (
      <button onClick={() => open(to)}>
        {icon}
        <span>{title}</span>
        {key && <kbd>{key.toUpperCase()}</kbd>}
      </button>
    )
  }
  return (
    <Panel title={t('Game menu', '游戏菜单')} side={visible ? 'game-menu' : 'game-menu asleep'} close={close}>
      <div className="world-line">
        <img src="/circuit.svg" alt="" />
        <strong>{name}</strong>
        {!publication && (
          <small>
            <GitBranch />
            {branch}
          </small>
        )}
        <BellSound key={s.id} board={s.board} runtime={s.runtime} />
        {editable && (
          <>
            <Button label={t('Undo', '撤销')} disabled={!s.undo} onClick={() => session.undo()}>
              <Undo2 />
            </Button>
            <Button label={t('Redo', '重做')} disabled={!s.redo} onClick={() => session.undo(true)}>
              <Redo2 />
            </Button>
          </>
        )}
      </div>
      {publication}
      <div className="world-time">
        <button disabled={disabled} onClick={session.run}>
          {s.running ? <Pause /> : <Play />}
          {disabled
            ? t('Connecting…', '连接中…')
            : s.running
              ? t('Pause time', '暂停时间')
              : t('Resume time', '继续时间')}
          <kbd>F2</kbd>
        </button>
        <Button disabled={s.running || disabled} label={t('Step once', '单步运行')} onClick={session.step}>
          <SkipForward />
        </Button>
        <Button
          disabled={disabled}
          label={t('Reset charge and motion', '重置电荷和运动状态')}
          onClick={session.reset}
        >
          <RotateCcw />
        </Button>
      </div>
      <div className="game-options">
        {editable && entry('parts', <Grid2X2 />, t('Parts', '元件'), keys.parts)}
        {!flat &&
          entry(
            'character',
            <img className="skin-face" alt="" src={portraits[skin]} />,
            t('Character', '角色'),
            'F4',
          )}
        {!publication && entry('worlds', <NotebookPen />, t('Design', '设计'))}
        {!publication && entry('history', <GitBranch />, t('Branches', '分支与历史'), keys.history)}
        {!flat && entry('view', <Box />, t('Camera', '视角'), 'F5')}
        {!publication && entry('environment', <Earth />, t('Environment', '环境'))}
        {!publication &&
          entry(
            'simulation',
            s.mode === 'shared' ? <Users /> : <Mode />,
            t('Simulation', '仿真') + ' · ' + modes[s.mode].title,
          )}
        {entry('instruments', <Activity />, t('Instruments', '仪器'), keys.lab)}
        {entry('shortcuts', <Keyboard />, t('Shortcuts', '快捷键'))}
        {entry('help', <CircleHelp />, t('Controls', '操作说明'), '?')}
        {configure && (
          <button onClick={configure}>
            <SlidersHorizontal />
            {t('Placement', '放置设置')}
            <kbd>,</kbd>
          </button>
        )}
        {exitGroup && (
          <button onClick={exitGroup}>
            <Box />
            {t('Exit group view', '退出组合视图')}
          </button>
        )}
      </div>
      <div className="world-actions">
        <button onClick={home}>
          <LogOut />
          {t('Quit world', '退出世界')}
        </button>
        <button className="primary" onClick={close} ref={resume}>
          {t('Back to game', '返回游戏')}
          <kbd>Esc</kbd>
        </button>
      </div>
    </Panel>
  )
}

export function CharacterMenu({
  skin,
  select,
  close,
}: {
  skin: number
  select: (skin: number) => void
  close: () => void
}) {
  return (
    <Panel title={t('Character', '角色')} side="character-menu" close={close}>
      <div className="wardrobe">
        {portraits.map((src, i) => (
          <button key={i} aria-pressed={skin === i} onClick={() => select(i)}>
            <img src={src} alt="" draggable={false} />
            <span>{skinName(i)}</span>
          </button>
        ))}
      </div>
    </Panel>
  )
}
export function CameraOptions({ mode, select }: { mode: Perspective; select: (p: Perspective) => void }) {
  return (
    <div className="camera-choices">
      {perspectives.map((p) => (
        <button key={p} aria-pressed={p === mode} onClick={() => select(p)}>
          {perspectiveLabel(p)}
        </button>
      ))}
    </div>
  )
}

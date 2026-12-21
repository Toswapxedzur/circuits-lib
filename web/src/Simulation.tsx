import { t } from './i18n'
import { useEffect, useState } from 'react'
import { Monitor, Cloud, Users, Copy, Check } from 'lucide-react'
import { Panel } from './ui'
import { speeds, type Session } from './sim/session'

export const modes = {
  local: {
    icon: Monitor,
    get title() {
      return t('Local', '本地')
    },
    get detail() {
      return t('ngspice runs in this browser.', '在此浏览器中运行 ngspice。')
    },
  },
  cloud: {
    icon: Cloud,
    get title() {
      return t('Cloud', '云端')
    },
    get detail() {
      return t('Run privately in a temporary server session.', '在服务器上启动临时会话，独立运行仿真。')
    },
  },
  shared: {
    icon: Users,
    get title() {
      return t('Live', '协作')
    },
    get detail() {
      return t(
        'Anyone with the invite can edit and run this circuit.',
        '收到邀请的任何人都能编辑和运行此电路。',
      )
    },
  },
}
export function Simulation({
  session,
  close,
  invite,
  notice,
}: {
  session: Session
  close: () => void
  invite: string
  notice: (s: string) => void
}) {
  const s = session.get()
  const [code, setCode] = useState(invite)
  const [offline, ready] = useState(!!navigator.serviceWorker?.controller)
  useEffect(() => {
    const cached = () => ready(true)
    navigator.serviceWorker?.addEventListener('controllerchange', cached)
    return () => navigator.serviceWorker?.removeEventListener('controllerchange', cached)
  }, [])
  const [link, setLink] = useState(false)
  const url = location.origin + '/#join=' + s.room
  const readyToSwitch = session.canSwitch()
  return (
    <Panel title={t('Simulation', '仿真')} side="right" close={close}>
      {Object.entries(modes).map(([key, { icon: Icon, title, detail }]) => (
        <button
          key={key}
          className="entry"
          aria-pressed={s.mode === key}
          disabled={!readyToSwitch && !(s.connection === 'lost' && key === 'local')}
          onClick={() => {
            session.switchMode(key as keyof typeof modes)
            if (key !== 'shared') close()
          }}
        >
          <Icon />
          <div>
            {title}
            <small>{detail}</small>
          </div>
          {s.mode === key && <Check />}
        </button>
      ))}
      <p>{t('Switching keeps your design in the same library.', '切换仿真模式不会改变设计的存储位置。')}</p>
      {s.mode === 'shared' && s.room && s.connection === 'connected' && (
        <>
          <div className="row">
            <button
              className="primary"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(url)
                  notice(t('Invite link copied', '已复制邀请链接'))
                } catch {
                  setLink(true)
                }
              }}
            >
              <Copy />
              {t(`Copy invite · ${s.peers} connected`, `复制邀请链接 · ${s.peers} 人在线`)}
            </button>
          </div>
          {link && (
            <input
              aria-label={t('Invite link', '邀请链接')}
              value={url}
              readOnly
              onFocus={(e) => e.target.select()}
            />
          )}
          <p>
            {['localhost', '127.0.0.1'].includes(location.hostname) &&
              t('This link only works on this device. ', '此链接仅在本机有效。')}
            {t(
              'Invites expire up to five minutes after everyone leaves.',
              '所有人离开后，邀请将在五分钟内失效。',
            )}
          </p>
        </>
      )}
      <h3>{t('Simulation speed', '仿真速度')}</h3>
      <div className="row" role="group" aria-label={t('Simulation speed', '仿真速度')}>
        {speeds.map((speed) => (
          <button
            key={speed}
            aria-pressed={s.speed === speed}
            disabled={s.connection !== 'connected'}
            onClick={() => session.setSpeed(speed)}
          >
            {speed}×
          </button>
        ))}
      </div>
      <h3>{t('Join a live session', '加入实时协作')}</h3>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault()
          const room = code.trim().split('#join=').at(-1)!
          if (!/^[a-f0-9]{32}$/.test(room))
            return notice(t('Paste a valid invite link or room code', '请粘贴有效的邀请链接或房间码'))
          session.switchMode('shared', room)
          close()
        }}
      >
        <input
          placeholder={t('Invite link or code', '邀请链接或房间码')}
          aria-label={t('Invite link or code', '邀请链接或房间码')}
          value={code}
          onChange={(e) => setCode(e.target.value)}
        />
        <button className="primary" disabled={!code.trim() || !readyToSwitch}>
          {t('Join', '加入')}
        </button>
      </form>
      {s.mode === 'local' && offline && <p>{t('Ready for offline use', '已可离线使用')}</p>}
      <p>
        {s.mode === 'local' ? 'WebAssembly' : t('Native ngspice', '原生 ngspice')} ·{' '}
        {t(
          `50 ms per step · ${s.frame.ms.toFixed(2)} ms solve`,
          `每步 50 ms · 求解耗时 ${s.frame.ms.toFixed(2)} ms`,
        )}
      </p>
    </Panel>
  )
}

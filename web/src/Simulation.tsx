import { useEffect, useState } from 'react'
import { Monitor, Cloud, Users, Copy, Check } from 'lucide-react'
import { Panel } from './ui'
import { speeds, type Session } from './sim/session'

export const modes = {
  local: { icon: Monitor, title: 'Local', detail: 'ngspice runs in this browser.' },
  cloud: { icon: Cloud, title: 'Cloud', detail: 'Run privately in a temporary server session.' },
  shared: { icon: Users, title: 'Live', detail: 'Anyone with the invite can edit and run this circuit.' },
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
    <Panel title="Simulation" side="right" close={close}>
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
      <p>Switching keeps your design in the same library.</p>
      {s.mode === 'shared' && s.room && s.connection === 'connected' && (
        <>
          <div className="row">
            <button
              className="primary"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(url)
                  notice('Invite link copied')
                } catch {
                  setLink(true)
                }
              }}
            >
              <Copy />
              Copy invite · {s.peers} connected
            </button>
          </div>
          {link && <input aria-label="Invite link" value={url} readOnly onFocus={(e) => e.target.select()} />}
          <p>
            {['localhost', '127.0.0.1'].includes(location.hostname) &&
              'This link only works on this device. '}
            Invites expire up to five minutes after everyone leaves.
          </p>
        </>
      )}
      <h3>Simulation speed</h3>
      <div className="row" role="group" aria-label="Simulation speed">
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
      <h3>Join a live session</h3>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault()
          const room = code.trim().split('#join=').at(-1)!
          if (!/^[a-f0-9]{32}$/.test(room)) return notice('Paste a valid invite link or room code')
          session.switchMode('shared', room)
          close()
        }}
      >
        <input
          placeholder="Invite link or code"
          aria-label="Invite link or code"
          value={code}
          onChange={(e) => setCode(e.target.value)}
        />
        <button className="primary" disabled={!code.trim() || !readyToSwitch}>
          Join
        </button>
      </form>
      {s.mode === 'local' && offline && <p>Ready for offline use</p>}
      <p>
        {s.mode === 'local' ? 'WebAssembly' : 'Native ngspice'} · 50 ms per step · {s.frame.ms.toFixed(2)} ms
        solve
      </p>
    </Panel>
  )
}

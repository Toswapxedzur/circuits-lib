import { useState } from 'react'
import { Panel } from './ui'
const defaults = { parts: 'e', rotate: 'r', fit: 'f', lab: 'i', history: 'b', present: 'p' }
const name = 'circuitslib:shortcuts'
type Keys = typeof defaults
const valid = (keys: Keys) =>
  Object.keys(defaults).every((k) => /^[a-z0-9]$/.test(keys[k as keyof Keys])) &&
  new Set(Object.values(keys)).size === 6
export function readKeys(): Keys {
  try {
    const saved = JSON.parse(localStorage.getItem(name) ?? 'null')
    if (saved && valid(saved)) return saved
  } catch {}
  return defaults
}
export function Shortcuts({ keys, bind, close }: { keys: Keys; bind: (k: Keys) => void; close: () => void }) {
  const [draft, set] = useState(keys)
  return (
    <Panel title="Keyboard shortcuts" close={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (valid(draft)) {
            localStorage.setItem(name, JSON.stringify(draft))
            bind(draft)
            close()
          }
        }}
      >
        {(Object.keys(defaults) as (keyof Keys)[]).map((k) => (
          <label key={k} className="keyRow">
            {k === 'lab' ? 'Instruments' : k[0].toUpperCase() + k.slice(1)}
            <input
              maxLength={1}
              required
              value={draft[k]}
              onFocus={(e) => e.target.select()}
              onChange={(e) => set({ ...draft, [k]: e.target.value.toLowerCase() })}
            />
          </label>
        ))}
        {!valid(draft) && <small>Choose a different letter or number for each shortcut.</small>}
        <div className="row">
          <button type="button" onClick={() => set(defaults)}>
            Reset
          </button>
          <button className="primary" disabled={!valid(draft)}>
            Save
          </button>
        </div>
      </form>
    </Panel>
  )
}

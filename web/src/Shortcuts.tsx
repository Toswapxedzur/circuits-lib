import { t } from './i18n'
import { useState } from 'react'
import { Panel } from './ui'
const defaults = { parts: 'e', rotate: 'r', fit: 'f', lab: 'i', history: 'b', present: 'p' }
const name = 'circuitslib:shortcuts'
type Keys = typeof defaults
const valid = (keys: Keys) =>
  Object.keys(defaults).every((k) => /^(?![wasdt])[a-z]$/.test(keys[k as keyof Keys])) &&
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
  const labels = {
    parts: t('Parts', '元件'),
    rotate: t('Rotate', '旋转'),
    fit: t('Fit', '适应窗口'),
    lab: t('Instruments', '仪器'),
    history: t('History', '历史记录'),
    present: t('Present', '演示'),
  }
  return (
    <Panel title={t('Keyboard shortcuts', '键盘快捷键')} close={close}>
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
            {labels[k]}
            <input
              maxLength={1}
              required
              value={draft[k]}
              onFocus={(e) => e.target.select()}
              onChange={(e) => set({ ...draft, [k]: e.target.value.toLowerCase() })}
            />
          </label>
        ))}
        {!valid(draft) && (
          <small>
            {t(
              'Choose unique letters. WASD and T control the camera.',
              '请使用不同的字母，WASD 和 T 用于控制视角。',
            )}
          </small>
        )}
        <div className="row">
          <button type="button" onClick={() => set(defaults)}>
            {t('Reset', '重置')}
          </button>
          <button className="primary" disabled={!valid(draft)}>
            {t('Save', '保存')}
          </button>
        </div>
      </form>
    </Panel>
  )
}

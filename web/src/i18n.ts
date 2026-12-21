export type Language = 'en' | 'zh-CN'
export type Preference = Language | 'auto'
const key = 'circuitslib.language'
const isPreference = (v: unknown): v is Preference => v === 'en' || v === 'zh-CN' || v === 'auto'
const chineseZones = new Set([
  'Asia/Shanghai',
  'Asia/Chongqing',
  'Asia/Chungking',
  'Asia/Harbin',
  'Asia/Urumqi',
  'Asia/Hong_Kong',
  'Asia/Macau',
  'Asia/Macao',
  'Asia/Taipei',
])

export function resolveLanguage(
  choice: Preference,
  locale: string,
  zone: string,
  region?: Language,
): Language {
  if (choice !== 'auto') return choice
  if (/^zh(?:-|$)/i.test(locale)) return 'zh-CN'
  return region ?? (chineseZones.has(zone) ? 'zh-CN' : 'en')
}
function saved(): Preference {
  try {
    const value = window.localStorage.getItem(key)
    if (isPreference(value)) return value
  } catch {
    /* Blocked storage still permits a tab-local choice. */
  }
  return 'auto'
}
const browser = typeof window !== 'undefined' && typeof document !== 'undefined'
let preference: Preference = browser ? saved() : 'auto'
let region: Language | undefined
let active: Language = 'en'
const listeners = new Set<() => void>()
export const language = () => active
export const selection = () => preference
export const subscribeLanguage = (listener: () => void) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
export const t = (english: string, chinese: string) => (active === 'zh-CN' ? chinese : english)
export function localizedCopyLabel(value = '') {
  if (value === ' copy') return t(value, ' 副本')
  if (value === ' (offline copy)') return t(value, '（离线副本）')
  if (value === ' (tab copy)') return t(value, '（标签页副本）')
  return value
}
function apply() {
  let zone = ''
  try {
    zone = Intl.DateTimeFormat().resolvedOptions().timeZone
  } catch {}
  active = resolveLanguage(preference, browser ? window.navigator.language : '', zone, region)
  if (browser) document.documentElement.lang = active
  for (const notify of listeners) notify()
}
let checking = false
async function detectRegion() {
  if (
    checking ||
    !browser ||
    preference !== 'auto' ||
    region ||
    ['127.0.0.1', 'localhost', '[::1]'].includes(window.location.hostname)
  )
    return
  checking = true
  try {
    // The public reverse proxy returns only a language hint. GPS, cookies and
    // third-party location requests are unnecessary. Never cache it offline.
    const response = await fetch('/language-region', {
      cache: 'no-store',
      credentials: 'omit',
      signal: AbortSignal.timeout(3000),
    })
    if (!response.ok) return
    const hint = (await response.text()).trim()
    if (hint === 'zh-CN' || hint === 'en') {
      region = hint
      if (preference === 'auto') apply()
    }
  } catch {
    /* Local builds and offline sessions use device settings. */
  } finally {
    checking = false
  }
}
export function chooseLanguage(choice: Preference) {
  if (!isPreference(choice)) return
  preference = choice
  if (browser)
    try {
      window.localStorage.setItem(key, choice)
    } catch {}
  apply()
  void detectRegion()
}
export function startLanguage() {
  apply()
  void detectRegion()
  function changed(event: StorageEvent) {
    if (event.key !== null && event.key !== key) return
    preference = saved()
    apply()
    void detectRegion()
  }
  window.addEventListener('storage', changed)
  window.addEventListener('languagechange', apply)
  return () => {
    window.removeEventListener('storage', changed)
    window.removeEventListener('languagechange', apply)
  }
}

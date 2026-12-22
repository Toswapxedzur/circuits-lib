// Existing editors stay in memory. Offer the new release on the library
// screen only, once its complete offline snapshot has taken control.
let available = false
let ready = false
export const offlineReady = () => ready
const listeners = new Set<() => void>()
export const hasUpdate = () => available
export function subscribeUpdates(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export async function startUpdates() {
  const version = document.querySelector<HTMLMetaElement>('meta[name=circuitslib-release]')?.content
  const workers = navigator.serviceWorker
  const initial = workers.controller
  const checkVersion = () => workers.controller?.postMessage('circuitslib-version')
  workers.addEventListener('message', (event) => {
    if (event.source !== workers.controller || !version || typeof event.data?.release !== 'string') return
    ready = event.data.release === version
    available = !ready && event.source !== initial
    for (const listener of listeners) listener()
  })
  workers.addEventListener('controllerchange', checkVersion)
  const registration = await workers.register('/sw.js', { updateViaCache: 'none' })
  // Registration itself checks for updates. An older active worker may
  // still control a newer network page while the new worker installs.
  checkVersion()
  const refresh = () => {
    if (document.visibilityState === 'visible' && navigator.onLine && !registration.installing)
      void registration.update().catch(() => {}) // Retry when connectivity returns.
  }
  window.addEventListener('online', refresh)
  document.addEventListener('visibilitychange', refresh)
  window.setInterval(refresh, 15 * 60 * 1000)
}

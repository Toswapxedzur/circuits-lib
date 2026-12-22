// The build supplies release and files. Each release has its own offline
// snapshot. Don't retire the current worker if a download is interrupted.
const cacheName = 'circuitslib-' + release
const snapshot = /^circuitslib-[a-f0-9]{16}$/
const shell = '/index.html'
self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const existed = await caches.has(cacheName)
      const cache = await caches.open(cacheName)
      try {
        await cache.addAll(files.map((url) => new Request(url, { cache: 'reload' })))
        const page = await cache.match(shell)
        if (!page || !(await page.text()).includes('name="circuitslib-release" content="' + release + '"')) {
          throw Error('Release changed during installation')
        }
        await self.skipWaiting()
      } catch (error) {
        if (!existed) await caches.delete(cacheName)
        throw error
      }
    })(),
  )
})
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      await self.clients.claim()
      // An editor may still need the previous bundle's lazy workers. Retain
      // its hashed files without ever navigating to that cached homepage.
      const older = (await caches.keys()).filter((key) => snapshot.test(key) && key !== cacheName)
      const metadata = await caches.open('circuitslib-releases')
      const previous = await metadata.match('/active')
      await metadata.put('/active', new Response(cacheName))
      // On the initial upgrade a legacy waiting worker can own a newer
      // cache than the one still serving the editor. Keep both this time.
      if (!previous) return
      const keep = await previous.text()
      for (const key of older) if (key !== keep) await caches.delete(key)
    })(),
  )
})
self.addEventListener('message', (event) => {
  if (event.data === 'circuitslib-version') event.source?.postMessage({ release })
})

async function navigate(request) {
  const abort = new AbortController()
  const timeout = setTimeout(() => abort.abort(), 5000)
  let response
  try {
    response = await fetch(request, { cache: 'no-store', signal: abort.signal })
    if (response.ok) return response
  } catch {
    // Offline or too slow. Only use the last complete, activated snapshot.
  } finally {
    clearTimeout(timeout)
  }
  const cache = await caches.open(cacheName)
  return (await cache.match(shell)) || response || Response.error()
}

async function asset(request, path) {
  if (files.includes(path)) {
    const cache = await caches.open(cacheName)
    const hit = await cache.match(path)
    if (hit) return hit
  } else {
    for (const key of await caches.keys()) {
      if (key === cacheName || !snapshot.test(key)) continue
      const hit = await caches.match(path, { cacheName: key })
      if (hit) return hit
    }
  }
  return fetch(request)
}

self.addEventListener('fetch', (event) => {
  const { request } = event
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== location.origin) return
  const path = url.pathname
  if (path === '/' || path === shell || path === '/update.html') {
    event.respondWith(navigate(request))
  } else if (
    files.includes(path) ||
    path.startsWith('/assets/') ||
    path.startsWith('/generated/') ||
    path === '/cloud.png'
  ) {
    event.respondWith(asset(request, path))
  }
})

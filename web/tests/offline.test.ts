import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'

const origin = 'https://circuit.test'
const script = readFileSync(new URL('../scripts/offline-worker.js', import.meta.url), 'utf8')
const release = '2222222222222222'
const shell = '<meta name="circuitslib-release" content="' + release + '">'
const active = 'circuitslib-0000000000000000'
const waiting = 'circuitslib-1111111111111111'
const next = 'circuitslib-' + release
function setup(page = shell) {
  const events = new Map<string, (event: object) => void>()
  const stores = new Map<string, Map<string, string>>()
  const calls: string[] = []
  const open = async (key: string) => {
    if (!stores.has(key)) stores.set(key, new Map())
    const store = stores.get(key)!
    return {
      async match(path: string) {
        const value = store.get(path)
        return value === undefined ? undefined : new Response(value)
      },
      async put(path: string, r: Response) {
        store.set(path, await r.text())
      },
      async addAll() {
        store.set('/index.html', page)
        calls.push('download')
      },
    }
  }
  let online = true
  runInNewContext(script, {
    self: {
      addEventListener: (type: string, fn: (event: object) => void) => events.set(type, fn),
      skipWaiting: () => calls.push('activate'),
      clients: { claim: () => calls.push('claim') },
    },
    caches: {
      open,
      keys: async () => [...stores.keys()],
      has: (key: string) => stores.has(key),
      delete: (key: string) => stores.delete(key),
      match: async (path: string, options: { cacheName: string }) =>
        (await open(options.cacheName)).match(path),
    },
    location: new URL(origin),
    URL,
    AbortController,
    setTimeout,
    clearTimeout,
    Response,
    Request: class {
      constructor(public path: string) {}
    },
    files: ['/index.html'],
    release,
    fetch: async () => {
      if (!online) throw Error('offline')
      return new Response('new online page')
    },
  })
  return {
    calls,
    stores,
    open,
    disconnect() {
      online = false
    },
    async run(type: string) {
      let result: Promise<void> | undefined
      events.get(type)!({
        waitUntil: (p: Promise<void>) => {
          result = p
        },
      })
      await result
    },
    async request(path: string, method = 'GET') {
      let response: Promise<Response> | undefined
      events.get('fetch')!({
        request: new Request(new URL(path, origin), { method }),
        respondWith: (p: Promise<Response>) => {
          response = p
        },
      })
      return (await response)?.text()
    },
  }
}

test('new release takes control after download and retains both legacy caches on migration', async () => {
  const w = setup()
  await (await w.open(active)).put('/assets/old.js', new Response('old worker'))
  await w.open(waiting)
  await w.run('install')
  await w.run('activate')
  assert.deepEqual(w.calls, ['download', 'activate', 'claim'])
  assert.ok(w.stores.has(active) && w.stores.has(waiting))
  assert.equal(w.stores.get('circuitslib-releases')!.get('/active'), next)
  w.disconnect()
  assert.equal(await w.request('/assets/old.js'), 'old worker')
})

test('a mismatched release cannot replace a valid offline snapshot', async () => {
  const w = setup('different build')
  await w.open(active)
  await assert.rejects(w.run('install'), /changed during installation/)
  assert.deepEqual(w.calls, ['download'])
  assert.deepEqual([...w.stores.keys()], [active])
})

test('the network wins for navigation, offline fallback uses the active shell, and APIs bypass both', async () => {
  const w = setup()
  await (await w.open('circuitslib-releases')).put('/active', new Response(active))
  await w.open(active)
  await w.open(waiting)
  await w.run('install')
  await w.run('activate')
  assert.ok(w.stores.has(active) && !w.stores.has(waiting))
  for (const path of ['/', '/index.html?reload=1', '/update.html'])
    assert.equal(await w.request(path), 'new online page')
  assert.equal(await w.request('/api', 'POST'), undefined)
  assert.equal(await w.request('/language-region'), undefined)
  w.disconnect()
  for (const path of ['/', '/index.html', '/update.html']) assert.equal(await w.request(path), shell)
})

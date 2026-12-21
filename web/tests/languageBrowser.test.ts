import test from 'node:test'
import assert from 'node:assert/strict'

test('the language preference persists across tabs and a slow region hint cannot overwrite a choice', async (ctx) => {
  const localStorage = new Map<string, string>()
  const win = Object.assign(new EventTarget(), {
    localStorage: {
      getItem: (k: string) => localStorage.get(k),
      setItem: (k: string, v: string) => localStorage.set(k, v),
    },
    navigator: { language: 'en-US' },
    location: { hostname: 'circuit.blopybox.net' },
  })
  const doc = { documentElement: { lang: 'en' } }
  let finish!: (response: Response) => void
  const deferred = new Promise<Response>((resolve) => {
    finish = resolve
  })
  let calls = 0
  const descriptors = ['document', 'window', 'fetch'].map(
    (k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)] as const,
  )
  ctx.after(() => {
    for (const [k, d] of descriptors)
      if (d) Object.defineProperty(globalThis, k, d)
      else Reflect.deleteProperty(globalThis, k)
  })
  Object.assign(globalThis, {
    window: win,
    document: doc,
    fetch: (url: string, options: RequestInit) => {
      calls++
      assert.equal(url, '/language-region')
      assert.equal(options.credentials, 'omit')
      assert.equal(options.cache, 'no-store')
      return deferred
    },
  })
  const { startLanguage, chooseLanguage, language, selection } = await import('../src/i18n')
  const stop = startLanguage()
  assert.equal(calls, 1)
  chooseLanguage('en')
  finish(new Response('zh-CN'))
  await new Promise((resolve) => setImmediate(resolve))
  assert.equal(localStorage.get('circuitslib.language'), 'en')
  assert.equal(language(), 'en')
  assert.equal(doc.documentElement.lang, 'en')
  chooseLanguage('auto')
  assert.equal(language(), 'zh-CN')
  assert.equal(doc.documentElement.lang, 'zh-CN')
  localStorage.set('circuitslib.language', 'en')
  win.dispatchEvent(Object.assign(new Event('storage'), { key: 'circuitslib.language' }))
  assert.equal(selection(), 'en')
  assert.equal(language(), 'en')
  stop()
})

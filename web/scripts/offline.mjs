import { join, sep } from 'node:path'
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
process.chdir('dist')
const files = readdirSync('.', { recursive: true, withFileTypes: true })
  .filter((f) => f.isFile() && f.name !== 'sw.js')
  .map((f) => '/' + join(f.parentPath, f.name).split(sep).join('/'))
  .sort()
const hash = createHash('sha256')
for (const path of files) hash.update(path).update(readFileSync('.' + path))
const id = hash.digest('hex').slice(0, 16)
// A new worker only activates after the last client of the previous release closes.
writeFileSync(
  'sw.js',
  `const name='circuitslib-${id}'
const files=${JSON.stringify(files)}
self.addEventListener('install',event=>event.waitUntil(
  caches.open(name).then(cache=>cache.addAll(files.map(url=>new Request(url,{cache:'reload'}))))))
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  for(const key of await caches.keys())if(key.startsWith('circuitslib-')&&key!==name)await caches.delete(key)
  await self.clients.claim()
})()))
self.addEventListener('fetch',event=>{
  const url=new URL(event.request.url)
  const path=url.pathname==='/'?'/index.html':url.pathname
  if(event.request.method!=='GET'||url.origin!==location.origin||!files.includes(path))return
  event.respondWith(caches.open(name).then(async cache=>await cache.match(path)||fetch(event.request)))
})
`,
)

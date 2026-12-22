import { join, sep } from 'node:path'
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
const worker = readFileSync(new URL('./offline-worker.js', import.meta.url), 'utf8')
process.chdir('dist')
const files = readdirSync('.', { recursive: true, withFileTypes: true })
  .filter((f) => f.isFile() && !['sw.js', 'update.html'].includes(f.name))
  .map((f) => '/' + join(f.parentPath, f.name).split(sep).join('/'))
  // Unversioned compatibility copies stay on the server for older clients.
  .filter((path) => !path.startsWith('/generated/') && path !== '/cloud.png')
  .sort()
const html = readFileSync('index.html', 'utf8').replace(
  /<meta name="circuitslib-release" content="[a-f0-9]+">/,
  '',
)
const hash = createHash('sha256').update(worker)
for (const path of files) hash.update(path).update(path === '/index.html' ? html : readFileSync('.' + path))
const id = hash.digest('hex').slice(0, 16)
const page = html.replace('<head>', `<head><meta name="circuitslib-release" content="${id}">`)
writeFileSync('index.html', page)
// Old cache-first workers intercept "/" and "/index.html" even with a
// query string. This uncached entry can always bootstrap the current app.
writeFileSync('update.html', page)
writeFileSync('sw.js', `const release='${id}'\nconst files=${JSON.stringify(files)}\n${worker}`)

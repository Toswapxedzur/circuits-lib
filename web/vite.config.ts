import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
const target = 'http://127.0.0.1:4876'
const proxy = {
  '/ws': { target, ws: true, changeOrigin: false },
  '/api': { target, changeOrigin: false },
}
// parts.json contains offsets into parts.bin. Give the whole set one
// immutable URL prefix so a legacy worker cannot mix releases mid-load.
function kitAssets(): Plugin {
  const assets = ['generated/parts.json', 'generated/parts.bin', 'generated/atlas.png', 'cloud.png']
  let output: { fileName: string; source: Buffer }[] = []
  return {
    name: 'circuitslib-kit',
    apply: 'build',
    config() {
      const hash = createHash('sha256')
      const sources = assets.map((path) => {
        const source = readFileSync(new URL('./public/' + path, import.meta.url))
        hash.update(path).update(source)
        return { path, source }
      })
      const root = 'assets/kit-' + hash.digest('hex').slice(0, 16) + '/'
      output = sources.map(({ path, source }) => ({ fileName: root + path, source }))
      return { define: { 'import.meta.env.VITE_KIT_ROOT': JSON.stringify(root) } }
    },
    generateBundle() {
      for (const asset of output) this.emitFile({ type: 'asset', ...asset })
    },
  }
}
export default defineConfig({
  plugins: [react(), kitAssets()],
  server: { host: '127.0.0.1', port: 4875, strictPort: true, proxy },
  preview: { host: '127.0.0.1', port: 4877, strictPort: true, proxy },
  worker: { format: 'es' },
  optimizeDeps: { exclude: ['eecircuit-engine'] },
})

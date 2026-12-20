import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
const proxy = { '/ws': { target: 'http://127.0.0.1:4876', ws: true, changeOrigin: false } }
export default defineConfig({
  plugins: [react()],
  server: { host: '127.0.0.1', port: 4875, strictPort: true, proxy },
  preview: { host: '127.0.0.1', port: 4877, strictPort: true, proxy },
  worker: { format: 'es' },
  optimizeDeps: { exclude: ['eecircuit-engine'] },
})

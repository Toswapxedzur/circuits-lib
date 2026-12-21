import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
const target = 'http://127.0.0.1:4876'
const proxy = {
  '/ws': { target, ws: true, changeOrigin: false },
  '/api': { target, changeOrigin: false },
}
export default defineConfig({
  plugins: [react()],
  server: { host: '127.0.0.1', port: 4875, strictPort: true, proxy },
  preview: { host: '127.0.0.1', port: 4877, strictPort: true, proxy },
  worker: { format: 'es' },
  optimizeDeps: { exclude: ['eecircuit-engine'] },
})

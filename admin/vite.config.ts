import path from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// The panel is served by server/admin.ts on this computer only.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': path.resolve(import.meta.dirname, './src') } },
  // While developing (npm run dev:panel): the running panel answers. It accepts only its own address, so the one of this page is replaced.
  server: { host: '127.0.0.1', port: 5191, strictPort: true, proxy: { '/api': { target: 'http://127.0.0.1:5182', changeOrigin: true, configure: (p) => p.on('proxyReq', (q, r) => { if (r.headers.origin === 'http://127.0.0.1:5191') q.setHeader('origin', 'http://127.0.0.1:5182') }) } } },
  build: { chunkSizeWarningLimit: 1200 },
})

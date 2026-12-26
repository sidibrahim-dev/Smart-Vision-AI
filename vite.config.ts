import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // 5181 and 5182 belong to the phone and the panel.
  server: { port: 5190, strictPort: true, proxy: { '/api': 'http://localhost:5180' } },
});

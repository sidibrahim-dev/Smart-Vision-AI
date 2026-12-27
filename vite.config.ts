import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/** MediaPipe (Apache 2.0) sends usage statistics to Google once a minute. This build switches that off; the site's own rules would block it anyway. */
const quietMediapipe = (): Plugin => ({
  name: 'quiet-mediapipe', enforce: 'pre',
  transform(code, id) {
    if (!/tasks-vision[\\/]vision_bundle\.m?js/.test(id)) return;
    const timer = 'this.h=setInterval(()=>{this.flush()},6e4)';
    if (code.split(timer).length !== 2) this.error('MediaPipe has changed: look for its statistics again.');
    return { code: code.replace(timer, 'this.error=Error("off")'), map: null };
  },
});

export default defineConfig({
  plugins: [quietMediapipe(), react(), tailwindcss()],
  optimizeDeps: { exclude: ['@mediapipe/tasks-vision'] },
  // 5181 and 5182 belong to the phone and the panel.
  server: { port: 5190, strictPort: true, proxy: { '/api': 'http://localhost:5180' } },
});

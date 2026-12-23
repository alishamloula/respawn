import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const apiPort = Number(env.PORT || 4000);
  return {
    plugins: [react(), tailwindcss()],
    define: { __SCREENSHOT_LIMIT_MB__: JSON.stringify(process.env.VERCEL === '1' ? 4 : 5) },
    server: { port: 5173, strictPort: true, proxy: { '/api': `http://127.0.0.1:${apiPort}` } },
    build: {
      rollupOptions: {
        output: {
          manualChunks: { framework: ['react', 'react-dom', 'react-dom/client', 'react-router-dom'] }
        }
      }
    }
  };
});



import { fileURLToPath, URL } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'local-development-only',
      apply: 'serve',
      configResolved(config) {
        const hosts = [config.server.host, config.preview.host]
        if (hosts.some(host => host && !['localhost', '127.0.0.1', '::1'].includes(String(host)))) {
          throw new Error('Use a loopback address for local development and preview.')
        }
      },
    },
  ],
  server: { host: 'localhost', port: 5173, strictPort: true },
  preview: { host: 'localhost' },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
})

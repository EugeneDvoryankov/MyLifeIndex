import { fileURLToPath, URL } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv, type ViteDevServer, type PreviewServer } from 'vite'
import { POST } from './api/mli.ts'

// Use the same handler locally as Vercel runs in production.
function registerApi(server: ViteDevServer | PreviewServer) {
  const { MLI_NEON_BRANCH } = loadEnv(server.config.mode, server.config.root, 'MLI_')
  if (MLI_NEON_BRANCH) process.env.MLI_NEON_BRANCH = MLI_NEON_BRANCH
  server.middlewares.use('/api/mli', async (req, res) => {
    if (req.method !== 'POST') return void res.writeHead(405).end()
    try {
      const chunks: Buffer[] = []
      let size = 0
      for await (const chunk of req) {
        size += chunk.length
        if (size > 16384) return void res.writeHead(413).end()
        chunks.push(chunk)
      }
      const headers = new Headers()
      for (const key of ['origin', 'content-type', 'cookie', 'x-mli']) {
        const value = req.headers[key]
        if (typeof value === 'string') headers.set(key, value)
      }
      const result = await POST(new Request('http://' + req.headers.host + '/api/mli', {
        method: 'POST', headers, body: Buffer.concat(chunks).toString('utf8'),
      }))
      result.headers.forEach((value, key) => res.setHeader(key, value))
      res.writeHead(result.status).end(await result.text())
    } catch {
      res.writeHead(500).end()
    }
  })
}

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'local-development-only',
      apply: 'serve',
      configureServer: registerApi,
      configurePreviewServer: registerApi,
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

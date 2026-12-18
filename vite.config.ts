import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath } from 'node:url'
import { fontPreload } from './src/fontPreload.ts'

/* Dev ports. The defaults are the only ones anyone normally needs; the env
   overrides exist so a second worktree can run its own pair without fighting
   the first for :4300/:4400. PORT is the same variable the server reads, so
   the proxy always points at whichever backend this `npm run dev` started. */
const apiPort = Number(process.env.PORT || 4400)
const webPort = Number(process.env.VITE_PORT || 4300)
const api = `http://localhost:${apiPort}`

export default defineConfig({
  plugins: [react(), tailwindcss(), fontPreload()],
  test: {
    /* agent worktrees live under .claude/ inside the repo; their copies of the
       suite must not run as ours */
    exclude: ['**/node_modules/**', '**/.claude/**'],
    setupFiles: ['tests/setup.ts'],
    globalSetup: ['tests/globalSetup.ts'],
    /* seven files drive a real Chromium; closing one under a full parallel
       run can outlast the 10s default */
    hookTimeout: 30_000,
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    port: webPort,
    /* cargo's build output is huge and, on Windows, its binaries stay locked
       while the shell runs (EBUSY); nothing under it is ever served by vite */
    watch: {
      ignored: ['**/desktop/src-tauri/target/**'],
    },
    proxy: {
      /* changeOrigin stays OFF so the backend sees the web origin's Host and
         better-auth builds OAuth discovery/authorize URLs on that origin —
         the one that serves the login page and that MCP clients connect to */
      '/api': { target: api },
      '/mcp': { target: api },
      '/local-agent': { target: api },
      /* frame images only — a bare '/i' prefix would swallow /integrations */
      '/i/': { target: api },
      '/a/': { target: api },
      /* public image-request placeholders/results (${BETTER_AUTH_URL}/ir/<id>) */
      '/ir/': { target: api },
      '/fonts/': { target: api },
      '/u/': { target: api },
      '/blog': { target: api },
      '/robots.txt': { target: api },
      '/sitemap.xml': { target: api },
      '/.well-known': { target: api },
      '/ws': { target: `ws://localhost:${apiPort}`, ws: true },
    },
  },
})

import { resolve } from 'node:path'
import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'
import type { Plugin } from 'vite'
import { buildCsp } from './src/shared/csp'

const alias = { '@shared': resolve(__dirname, 'src/shared') }

/** Replaces %MUSE_CSP% in index.html: strict in builds, relaxed only for the Vite dev server. */
function cspPlugin(): Plugin {
  return {
    name: 'muse-csp',
    transformIndexHtml: {
      order: 'pre',
      handler(html, ctx) {
        const dev = Boolean(ctx.server)
        return html.replace('%MUSE_CSP%', buildCsp({ dev }))
      }
    }
  }
}

export default defineConfig({
  main: {
    resolve: { alias },
    build: { rollupOptions: { external: ['better-sqlite3'] } }
  },
  preload: {
    resolve: { alias }
  },
  renderer: {
    resolve: { alias },
    plugins: [react(), cspPlugin()]
  }
})

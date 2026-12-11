// vitest/config re-exports Vite's defineConfig with the `test` field typed.
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { execSync } from 'node:child_process'
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { deferStylesheets } from './src/engine/indexHtml.ts'

const crossOriginIsolationHeaders = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
}

/**
 * Which commit a build came from, for Engine Lab's "Copy diagnostics": a bug
 * report that cannot say which deploy it was seen on cannot be reproduced.
 * GitHub Actions' commit when deploying, the checkout's otherwise.
 */
function buildId(): string {
  if (process.env.GITHUB_SHA) return process.env.GITHUB_SHA.slice(0, 7)
  try {
    return execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim() || 'unknown'
  } catch {
    return 'unknown'
  }
}

const BUILD_ID = buildId()

// https://vite.dev/config/
export default defineConfig({
  define: {
    'import.meta.env.VITE_WEB_CHESS_BUILD': JSON.stringify(BUILD_ID),
  },
  plugins: [react(), {
    // Lets the boot skeleton paint before the stylesheet lands.
    name: 'defer-stylesheet',
    transformIndexHtml: (html: string) => deferStylesheets(html),
  }, {
    // Every file under assets/, which public/sw.js reads to evict chunks from
    // older deploys. Vite's build.manifest omits the bundled review worker, and
    // its .vite/ folder may not be served, so the list is written at the root.
    // With the build's commit, which scripts/check-live-site.ts compares.
    name: 'build-file-list',
    apply: 'build',
    async writeBundle(options, bundle) {
      const files = Object.keys(bundle).filter((file) => file.startsWith('assets/')).sort()
      await writeFile(join(options.dir ?? 'dist', 'build-files.json'), `${JSON.stringify({ build: BUILD_ID, files }, null, 2)}\n`)
    },
  }],
  base: '/web-chess/',
  build: {
    rollupOptions: {
      output: {
        // Libraries in their own chunks, so a deploy that changes only app
        // code leaves them cached. Matched by path: the object form names
        // package entry points, and React is reached through
        // react/jsx-runtime and react-dom/client.
        manualChunks(id: string) {
          if (/\/node_modules\/(react|react-dom|scheduler)\//.test(id)) return 'react'
          if (/\/node_modules\/(chess\.js|react-chessboard|@dnd-kit)\//.test(id)) return 'chess'
          return undefined
        },
      },
    },
  },
  test: {
    // Vitest stubs CSS imports by default, which also empties `?raw`;
    // `reviewPalette.test.ts` reads real `--quality-*` values from index.css.
    css: true,
  },
  server: {
    headers: crossOriginIsolationHeaders,
  },
  preview: {
    headers: crossOriginIsolationHeaders,
  },
})

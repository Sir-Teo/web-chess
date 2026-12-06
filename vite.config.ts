// vitest/config re-exports Vite's defineConfig with the `test` field typed.
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { execSync } from 'node:child_process'
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { deferStylesheets } from './src/engine/indexHtml'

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

// https://vite.dev/config/
export default defineConfig({
  define: {
    'import.meta.env.VITE_WEB_CHESS_BUILD': JSON.stringify(buildId()),
  },
  plugins: [react(), {
    // See `deferStylesheets`: the boot skeleton could not paint until the whole
    // stylesheet had landed, which was 2724ms behind a 3G connection.
    name: 'defer-stylesheet',
    transformIndexHtml: (html: string) => deferStylesheets(html),
  }, {
    // Every file of this build under assets/, which public/sw.js reads to
    // evict the cached chunks of builds two or more deploys old. Not Vite's
    // build.manifest: that leaves out the bundled review worker, which the
    // service worker would then have evicted on every visit. Written after
    // the bundle, when the worker's file is part of it, and at the root, where
    // a static host serves it (Vite's default .vite/ may not be).
    name: 'build-file-list',
    apply: 'build',
    async writeBundle(options, bundle) {
      const files = Object.keys(bundle).filter((file) => file.startsWith('assets/')).sort()
      await writeFile(join(options.dir ?? 'dist', 'build-files.json'), `${JSON.stringify({ files }, null, 2)}\n`)
    },
  }],
  base: '/web-chess/',
  build: {
    rollupOptions: {
      output: {
        // The libraries in their own chunks, so a deploy that changes only
        // this app's code leaves them where the browser already has them.
        // Everything was one 560 kB chunk with a hash that changed on every
        // deploy; the service worker is network-first, so every deploy was a
        // full re-download of React and the board for every returning
        // reader. These change only when a dependency is upgraded.
        //
        // By path rather than by the object form: that form names package
        // entry points, and the app reaches React through react/jsx-runtime
        // and react-dom/client, which are not those -- it produced an empty
        // "react" chunk and left everything where it was.
        manualChunks(id: string) {
          if (/\/node_modules\/(react|react-dom|scheduler)\//.test(id)) return 'react'
          if (/\/node_modules\/(chess\.js|react-chessboard|@dnd-kit)\//.test(id)) return 'chess'
          return undefined
        },
      },
    },
  },
  test: {
    // Vitest stubs CSS imports to nothing by default, which also empties
    // `?raw`. `reviewPalette.test.ts` reads the real `--quality-*` values out
    // of index.css, and a test that silently reads an empty string is worse
    // than no test at all.
    css: true,
  },
  server: {
    headers: crossOriginIsolationHeaders,
  },
  preview: {
    headers: crossOriginIsolationHeaders,
  },
})

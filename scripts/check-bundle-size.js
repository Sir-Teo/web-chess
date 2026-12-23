// Fails when the production build grows past its budget.
//
// Budgets sit about 10% above the December 2026 build: ordinary work fits; an
// eagerly imported dialog or a full engine copied into public/ does not. Raise
// one in the change that needs it, with the reason in the commit.
//
// Usage: node scripts/check-bundle-size.js [distDir]   (after `vite build`)

import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'

const KB = 1024
const BUDGETS = {
  // The app's own startup chunk, gzip: every app module the entry imports
  // statically, which vite.config.ts gathers into one chunk (`app`) so that
  // code shared with lazy chunks is not scattered over small files. The
  // entry itself is only the modulepreload polyfill and an import of it.
  // Nearly all of the next figure now, so it shares that budget.
  entryJsGzip: 136 * KB,
  // The app's own JavaScript that loads before React mounts: the entry and
  // every chunk it preloads, less the library chunks (react, chess) and
  // Rolldown's runtime. Chunking cannot flatter this one. It went from 129.9
  // to 134.4 KB when the app's own board replaced a library's (which was not
  // counted here), and the critical path below lost 15.8 KB with it. Kept
  // close, to keep what was won: anything new belongs in a lazy chunk. Raised
  // by 1 KB so that a game a new one replaces is kept and can be undone, which
  // has to be ready before the board is cleared (135.4 KB).
  appStartupJsGzip: 136 * KB,
  // Everything index.html makes the browser fetch before React can mount:
  // entry, modulepreloads and stylesheet, gzip (233.9 KB).
  criticalPathGzip: 240 * KB,
  // Any single self-hosted engine binary, raw. The Stockfish 19 lite builds
  // are 1.7-1.8 MB (18's were 7.1-7.3 MB); the full builds (~100 MB) load from
  // a CDN and must never be copied into public/.
  engineWasmRaw: 3 * KB * KB,
}

const dist = process.argv[2] ?? 'dist'
const html = readFileSync(join(dist, 'index.html'), 'utf8')
const base = '/web-chess/'

const critical = [...new Set(
  [...html.matchAll(/(?:src|href)="([^"]+\/assets\/[^"]+\.(?:js|css))"/g)].map(m => m[1]),
)]
const entry = html.match(/<script[^>]+type="module"[^>]+src="([^"]+\/assets\/[^"]+\.js)"/)?.[1]
if (!entry || critical.length === 0) {
  console.error(`check-bundle-size: could not find the entry chunk in ${join(dist, 'index.html')}`)
  process.exit(1)
}

const local = url => join(dist, url.startsWith(base) ? url.slice(base.length) : url.replace(/^\//, ''))
const gzip = url => gzipSync(readFileSync(local(url)), { level: 9 }).length
const fmt = bytes => `${(bytes / KB).toFixed(1)} kB`

const rows = []
const check = (name, actual, budget) => {
  rows.push({ name, actual, budget, ok: actual <= budget })
}

// The app chunk where vite.config.ts makes one; the entry itself otherwise.
const appChunk = critical.find(url => /\/assets\/app-[\w-]+\.js$/.test(url)) ?? entry
check(`app chunk ${appChunk.split('/').pop()} (gzip)`, gzip(appChunk), BUDGETS.entryJsGzip)
const libraryChunk = url => /\/assets\/(?:react|chess|rolldown-runtime)-[\w-]+\.js$/.test(url)
const appStartup = critical.filter(url => url.endsWith('.js') && !libraryChunk(url))
check(`app JS at startup, ${appStartup.length} files (gzip)`, appStartup.reduce((sum, url) => sum + gzip(url), 0), BUDGETS.appStartupJsGzip)
check(`critical path, ${critical.length} files (gzip)`, critical.reduce((sum, url) => sum + gzip(url), 0), BUDGETS.criticalPathGzip)

const engineDir = join(dist, 'engine')
for (const file of readdirSync(engineDir).filter(name => name.endsWith('.wasm'))) {
  check(`engine/${file} (raw)`, statSync(join(engineDir, file)).size, BUDGETS.engineWasmRaw)
}

for (const row of rows) {
  const status = row.ok ? 'ok  ' : 'OVER'
  console.log(`${status} ${row.name.padEnd(44)} ${fmt(row.actual).padStart(10)} / ${fmt(row.budget)}`)
}

const over = rows.filter(row => !row.ok)
if (over.length > 0) {
  console.error(`\ncheck-bundle-size: ${over.length} budget(s) exceeded. See the comment at the top of scripts/check-bundle-size.js.`)
  process.exit(1)
}

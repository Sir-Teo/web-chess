// Fails when the production build grows past its budget.
//
// The entry chunk went from 255 kB raw / 81 kB gzip (docs/architecture.md) to
// 425 kB / 137 kB with nothing noticing, because nothing measured it. These
// budgets sit about 10% above the December 2026 build, so ordinary work fits
// and a regression -- an eagerly imported dialog, a dependency pulled into the
// entry chunk, a full 100 MB engine copied into public/ -- does not.
//
// Raising a budget is allowed; doing it in the same change that needed it, with
// the reason in the commit, is the point.
//
// Usage: node scripts/check-bundle-size.js [distDir]   (after `vite build`)

import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'

const KB = 1024
const BUDGETS = {
  // The app's own entry chunk, gzip.
  entryJsGzip: 150 * KB,
  // Everything index.html makes the browser fetch before React can mount:
  // entry, modulepreloads and stylesheet, gzip.
  criticalPathGzip: 290 * KB,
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

check(`entry ${entry.split('/').pop()} (gzip)`, gzip(entry), BUDGETS.entryJsGzip)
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

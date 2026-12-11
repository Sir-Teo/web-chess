/**
 * Real WASM review benchmark. Start Vite first:
 * npm run dev -- --host 127.0.0.1 --port 4324
 * node scripts/benchmark-review-browser.cjs
 *
 * Reviews the first REVIEW_BENCH_PLIES plies (default 80) of the QA game at
 * REVIEW_BENCH_DEPTH (default 16, the app's), on one engine and on
 * REVIEW_BENCH_WORKERS, in ABBA order with fresh engines each run, the way the
 * app runs a review: one thread and the fixed table each, cleared before every
 * position. Every run must give the same readings, which it reports as
 * `identical`. Real engines, not fake UCI responses.
 */
const { chromium } = require('playwright')
const fs = require('node:fs')
const path = require('node:path')
const base = process.env.REVIEW_BENCH_URL || 'http://127.0.0.1:4324/web-chess/'
const parallelWorkers = Number(process.env.REVIEW_BENCH_WORKERS || 4)
const depth = Number(process.env.REVIEW_BENCH_DEPTH || 16)
const plies = Number(process.env.REVIEW_BENCH_PLIES || 80)

async function main() {
  const browser = await chromium.launch()
  try {
    const page = await browser.newPage()
    await page.goto(base)
    const pgn = fs.readFileSync(path.join(__dirname, 'fixtures/review-game.pgn'), 'utf8')
    const results = await page.evaluate(async ({ pgn, base, parallelWorkers, depth, plies }) => {
      const moduleUrl = file => new URL(`src/engine/${file}.ts`, base).href
      const { parsePgnMoveTree, flattenPgnMainLine } = await import(moduleUrl('pgn'))
      const { planBatchReview } = await import(moduleUrl('batchReview'))
      const { runReviewPool } = await import(moduleUrl('reviewPoolRunner'))
      const { profileById } = await import(moduleUrl('profiles'))
      const { REVIEW_HASH_MB, REVIEW_THREADS_PER_ENGINE } = await import(moduleUrl('reviewPool'))
      const game = parsePgnMoveTree(pgn)
      const positions = [{ fen: game.rootFen, uci: '' }, ...flattenPgnMainLine(game.moves).slice(0, plies).map(n => ({
        fen: n.fen, uci: n.move.from + n.move.to + (n.move.promotion || ''),
      }))]
      const targets = planBatchReview(positions, game.rootFen, new Map(), depth).queue
      const signatures = []
      const results = []
      for (const workers of [1, parallelWorkers, parallelWorkers, 1]) {
        const started = performance.now()
        let nodes = 0
        let completed = 0
        let scored = 0
        const readings = {}
        const run = runReviewPool({
          targets,
          plan: { workers, threadsPerWorker: REVIEW_THREADS_PER_ENGINE, hashMbPerWorker: REVIEW_HASH_MB },
          profile: profileById('lite-single-local'), depth, showWdl: true,
          callbacks: {
            onResult: (fen, snapshot) => {
              if (snapshot.depth < depth) throw new Error('Position did not reach requested depth')
              nodes += snapshot.nodes || 0
              scored++
              readings[fen] = `${snapshot.cp} ${snapshot.mate ?? ''} ${snapshot.bestMove} ${snapshot.depth}`
            },
            onProgress: () => { completed++ },
          },
        })
        await run.done
        if (completed !== targets.length || scored !== targets.length) throw new Error('Review did not score every target')
        results.push({ workers, ms: Math.round(performance.now() - started), nodes, completed, scored })
        signatures.push(JSON.stringify(Object.keys(readings).sort().map(fen => readings[fen])))
      }
      const identical = signatures.every(signature => signature === signatures[0])
      return { cores: navigator.hardwareConcurrency, depth, plies: positions.length - 1, targets: targets.length, identical, results }
    }, { pgn, base, parallelWorkers, depth, plies })
    console.log(JSON.stringify(results, null, 2))
  } finally { await browser.close() }
}
main().catch(error => { console.error(error); process.exitCode = 1 })

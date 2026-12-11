import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { buildReviewRows, summarizeAccuracy, type EvalSnapshot } from '../../src/engine/analysis'
import { planBatchReview } from '../../src/engine/batchReview'
import { profileById, type EngineProfile } from '../../src/engine/profiles'
import { REVIEW_HASH_MB, REVIEW_THREADS_PER_ENGINE } from '../../src/engine/reviewPool'
import { runReviewPool } from '../../src/engine/reviewPoolRunner'
import { nodeEngineProcess, shippedEngine } from './nodeEngine'

/**
 * A review grades a game the same however many engines run it, and on the
 * threaded build as on the single-threaded one (R1).
 *
 * Driven through the app's own pool runner, on the shipped builds, over the
 * browser suite's QA game. Before reviews cleared their engines' tables, one
 * engine and two disagreed on 56 of its 117 positions; see `reviewPool.ts`.
 * Remove the `ucinewgame` in `reviewPoolRunner.ts` and this fails.
 */
const SINGLE = shippedEngine('stockfish-19-lite-single.js')
const THREADED = shippedEngine('stockfish-19-lite.js')
const DEPTH = 10
/** Enough of the game to cover an opening, a middlegame and a blunder, and to finish in seconds. */
const PLIES = 60

function fixture() {
  const game = new Chess()
  game.loadPgn(readFileSync(join(process.cwd(), 'scripts/fixtures/review-game.pgn'), 'utf8'))
  const history = game.history({ verbose: true }).slice(0, PLIES)
  const replay = new Chess()
  const nodes = [{ fen: replay.fen(), uci: '' }]
  for (const move of history) {
    replay.move(move.san)
    nodes.push({ fen: replay.fen(), uci: move.lan })
  }
  return { history, nodes, rootFen: nodes[0]!.fen }
}

async function review(profile: EngineProfile, engine: string, workers: number) {
  const { history, nodes, rootFen } = fixture()
  const { queue } = planBatchReview(nodes, rootFen, new Map(), DEPTH)
  const evaluations = new Map<string, EvalSnapshot>()
  const run = runReviewPool({
    targets: queue,
    plan: { workers, threadsPerWorker: REVIEW_THREADS_PER_ENGINE, hashMbPerWorker: REVIEW_HASH_MB },
    profile,
    depth: DEPTH,
    showWdl: false,
    callbacks: { onResult: (fen, snapshot) => evaluations.set(fen, snapshot), onProgress: () => {} },
    create: () => nodeEngineProcess(engine),
  })
  await run.done
  expect(evaluations.size).toBe(queue.length)
  const readings = [...evaluations].sort(([a], [b]) => a.localeCompare(b))
    .map(([fen, { cp, mate, bestMove, depth }]) => ({ fen, cp, mate, bestMove, depth }))
  const rows = buildReviewRows(history, evaluations, rootFen)
  const grades = rows.map(row => ({ ply: row.ply, quality: row.quality, deltaCp: row.deltaCp, winPercentLoss: row.winPercentLoss, best: row.bestMoveSan }))
  return { readings, grades, accuracy: summarizeAccuracy(rows) }
}

describe.skipIf(!existsSync(SINGLE) || !existsSync(THREADED))('a reproducible review on the shipped builds', () => {
  it('grades a game identically on one, two and four engines, and on the threaded build', async () => {
    const single = profileById('lite-single-local')
    const one = await review(single, SINGLE, 1)
    const [two, four, threaded] = await Promise.all([
      review(single, SINGLE, 2),
      review(single, SINGLE, 4),
      review(profileById('lite-multi-local'), THREADED, 2),
    ])
    // The whole report, byte for byte: every reading, every grade, the accuracy.
    const serialized = JSON.stringify(one)
    expect(JSON.stringify(two)).toBe(serialized)
    expect(JSON.stringify(four)).toBe(serialized)
    expect(JSON.stringify(threaded)).toBe(serialized)
    // And a real game's worth of grades, not a run of pending rows.
    expect(one.grades.filter(grade => grade.quality !== 'pending')).toHaveLength(PLIES)
    expect(one.grades.some(grade => grade.quality === 'blunder' || grade.quality === 'mistake')).toBe(true)
  }, 120_000)
})

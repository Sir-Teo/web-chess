/**
 * Test-only: saved reviews made the way the background list makes them, from
 * scripted engine readings, so tests of what is read back out of saved
 * reviews (Insights) run the real review code end to end. Not imported by the app.
 */
import { Chess } from 'chess.js'
import type { EvalSnapshot } from './analysis'
import { reviewBulkGame } from './bulkReviewRunner'
import { parsePgnMoveTree } from './pgn'
import { engineProfiles } from './profiles'
import type { runReviewPool } from './reviewPoolRunner'
import { mainLineNodes } from './reviewedGame'
import type { SavedReview } from './savedReviews'

/** A Ruy Lopez with White's clock running down: 20 seconds before 7. Bb3, 15 after. */
const MOVES = `1. e4 {[%clk 0:03:00]} e5 {[%clk 0:03:00]} 2. Nf3 {[%clk 0:02:30]} Nc6 {[%clk 0:02:59]}
3. Bb5 {[%clk 0:02:00]} a6 {[%clk 0:02:58]} 4. Ba4 {[%clk 0:01:30]} Nf6 {[%clk 0:02:57]}
5. O-O {[%clk 0:01:00]} Be7 {[%clk 0:02:56]} 6. Re1 {[%clk 0:00:20]} b5 {[%clk 0:02:55]}
7. Bb3 {[%clk 0:00:15]} d6 {[%clk 0:02:54]} 8. c3 O-O 9. h3 Nb8 10. d4 Nbd7`

export const game = (white: string, black: string, result: string, site: string, date = '2026.12.03') =>
  `[Site "${site}"]\n[White "${white}"]\n[Black "${black}"]\n[Date "${date}"]\n[Result "${result}"]\n\n${MOVES} ${result}`

const ENGINE = { profile: engineProfiles[0]!.id, version: '18', name: 'Stockfish 18' }

/** Level, then a lurch against White after 7. Bb3 (ply 13), scored from the side to move. */
function readingsFor(pgn: string): Map<string, EvalSnapshot> {
  const parsed = parsePgnMoveTree(pgn)
  const readings = new Map<string, EvalSnapshot>()
  const board = new Chess(parsed.rootFen)
  mainLineNodes(parsed).forEach((node, ply) => {
    if (ply > 0) board.move(node.san)
    const whitePov = ply >= 13 ? -320 : 20
    const legal = board.moves({ verbose: true })[0]
    readings.set(node.fen, {
      cp: board.turn() === 'w' ? whitePov : -whitePov, depth: 12, engine: ENGINE, purpose: 'batch-review',
      bestMove: legal ? legal.from + legal.to + (legal.promotion ?? '') : undefined, mode: 'review', reviewRegime: 1,
    })
  })
  return readings
}

const pool = (readings: Map<string, EvalSnapshot>): typeof runReviewPool => ({ targets, callbacks }) => ({
  done: (async () => {
    for (const target of targets) {
      const reading = readings.get(target.fen)
      if (reading) callbacks.onResult(target.fen, reading)
      callbacks.onProgress()
    }
  })(),
  cancel: () => {},
})

let finished = 1000

/** A game reviewed and saved, finished a second after the last one made here. */
export async function savedReviewOf(pgn: string, id: string): Promise<SavedReview> {
  finished += 1000
  const at = finished
  const { saved } = await reviewBulkGame({
    pgn, depth: 12, profile: engineProfiles[0]!, showWdl: false, planPool: () => ({ workers: 1, threadsPerWorker: 1, hashMbPerWorker: 16 }),
    runPool: pool(readingsFor(pgn)), now: () => at, id,
  })
  return saved
}

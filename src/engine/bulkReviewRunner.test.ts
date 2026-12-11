import { Chess } from 'chess.js'
import { describe, expect, it, vi } from 'vitest'
import type { EvalSnapshot } from './analysis'
import { BulkReviewCancelled, mainLineNodes, reviewBulkGame } from './bulkReviewRunner'
import { parsePgnMoveTree } from './pgn'
import { engineProfiles } from './profiles'
import type { runReviewPool } from './reviewPoolRunner'
import { readSavedReview, reviewLineKey } from './savedReviews'

const GAME = `[Event "Club night"]
[White "Ann"]
[Black "Bob"]
[Date "2026.11.30"]

1. e4 {[%clk 0:03:00]} e5 {[%clk 0:03:00]} 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O Be7 6. Re1 b5 7. Bb3 d6
8. c3 O-O 9. h3 Nb8 10. d4 Nbd7 *`

const ENGINE = { profile: engineProfiles[0]!.id, version: '18', name: 'Stockfish 18' }
const PLAN = { workers: 1, threadsPerWorker: 1, hashMbPerWorker: 16 }

/**
 * A reading for every position: level, then a lurch against White after ply 13
 * (7. Bb3), scored from the side to move as the engine reports it.
 */
function readingsFor(pgn: string): Map<string, EvalSnapshot> {
  const parsed = parsePgnMoveTree(pgn)
  const line = mainLineNodes(parsed)
  const readings = new Map<string, EvalSnapshot>()
  const board = new Chess(parsed.rootFen)
  line.forEach((node, ply) => {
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

/** A pool that answers every target from a table, after a tick, and can be cancelled. */
function scriptedPool(readings: Map<string, EvalSnapshot>, options: { skip?: string; onTarget?: (index: number) => void } = {}) {
  const cancel = vi.fn()
  const pool: typeof runReviewPool = ({ targets, callbacks }) => {
    let cancelled = false
    cancel.mockImplementation(() => { cancelled = true })
    const done = (async () => {
      for (const [index, target] of targets.entries()) {
        await Promise.resolve()
        options.onTarget?.(index)
        if (cancelled) throw new Error('The review was cancelled.')
        const reading = readings.get(target.fen)
        if (reading && target.fen !== options.skip) callbacks.onResult(target.fen, reading)
        callbacks.onProgress()
      }
    })()
    return { done, cancel: () => cancel() }
  }
  return { pool, cancel }
}

const review = (extra: Partial<Parameters<typeof reviewBulkGame>[0]> = {}) => reviewBulkGame({
  pgn: GAME, depth: 12, profile: engineProfiles[0]!, showWdl: false, planPool: () => PLAN,
  runPool: scriptedPool(readingsFor(GAME)).pool, now: () => 1000, id: 'review-1', ...extra,
})

describe('a game reviewed in the background', () => {
  it('builds the main line with its clocks and links', () => {
    const line = mainLineNodes(parsePgnMoveTree(GAME))
    expect(line).toHaveLength(21)
    expect(line[1]).toMatchObject({ id: 'p1', san: 'e4', uci: 'e2e4', parent: 'p0', children: ['p2'], clockMs: 180_000 })
    expect(line[0]!.children).toEqual(['p1'])
  })

  it('saves the review the Review tab would have saved, and hands the deck its rows', async () => {
    const progress: Array<[number, number]> = []
    const result = await review({ onProgress: (done, total) => progress.push([done, total]) })
    expect(progress[0]).toEqual([0, 21])
    expect(progress.at(-1)).toEqual([21, 21])
    expect(result.saved).toMatchObject({ id: 'review-1', title: 'Ann – Bob', complete: true, total: 21, evaluated: 21, reused: 0 })
    expect(result.saved.settings).toMatchObject({ engine: ENGINE, depth: 12 })
    // What was saved reads back as a saved review, clocks and all.
    expect(readSavedReview(JSON.parse(JSON.stringify(result.saved)))).not.toBeNull()
    expect(result.saved.pgn).toContain('[%clk 0:03:00]')
    const line = mainLineNodes(parsePgnMoveTree(GAME))
    expect(result.review.lineKey).toBe(reviewLineKey(line))
    expect(result.review.title).toBe('Ann vs Bob (2026.11.30)')
    expect(result.review.depth).toBe(12)
    expect(result.review.fenAt(0)).toBe(line[0]!.fen)
    const lurch = result.review.rows.find(row => row.ply === 13)
    expect(['mistake', 'blunder']).toContain(lurch?.quality)
  })

  it('grades the opening from the opening table when it has one', async () => {
    const line = mainLineNodes(parsePgnMoveTree(GAME))
    const book = new Set(line.slice(1, 5).map(node => node.fen))
    const result = await review({ isBookPosition: fen => book.has(fen) })
    expect(result.review.rows.slice(0, 4).map(row => row.quality)).toEqual(['book', 'book', 'book', 'book'])
  })

  it('fails rather than saving a review with a position it never read', async () => {
    const readings = readingsFor(GAME)
    const skip = mainLineNodes(parsePgnMoveTree(GAME))[5]!.fen
    await expect(review({ runPool: scriptedPool(readings, { skip }).pool })).rejects.toThrow('no score for one position')
  })

  it('stops the engines and says it was paused when the signal fires', async () => {
    const controller = new AbortController()
    const { pool, cancel } = scriptedPool(readingsFor(GAME), { onTarget: index => { if (index === 3) controller.abort() } })
    await expect(review({ runPool: pool, signal: controller.signal })).rejects.toBeInstanceOf(BulkReviewCancelled)
    expect(cancel).toHaveBeenCalled()
  })

  it('does not start when already stopped', async () => {
    const controller = new AbortController()
    controller.abort()
    const { pool } = scriptedPool(readingsFor(GAME))
    const spy = vi.fn(pool)
    await expect(review({ runPool: spy, signal: controller.signal })).rejects.toBeInstanceOf(BulkReviewCancelled)
    expect(spy).not.toHaveBeenCalled()
  })
})

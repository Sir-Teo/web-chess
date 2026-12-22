/**
 * Reviewing one game of a background queue, start to finish, without the board.
 *
 * The same review the Review tab runs: the same targets (`planBatchReview`),
 * the review's own engines in the same regime (`runReviewPool`), the same
 * grades (`buildReviewRows`) and the same saved form (`createSavedReview`).
 * So a game reviewed in the background and opened later reads exactly as it
 * would have had it been reviewed on screen. Nothing it reads is reused: the
 * readings a PGN carries were made some other way.
 */
import { buildReviewRows, isReviewEvaluationSufficient, type EvalSnapshot } from './analysis'
import { planBatchReview } from './batchReview'
import { coachNotes } from './coachNotes'
import type { ReviewToAdd } from './deckActions'
import { deckGameTitle } from './deckSides'
import { sameEvaluationEngine } from './evaluationSource'
import { parsePgnMoveTree } from './pgn'
import { mainLineNodes } from './reviewedGame'
import type { EngineProfile } from './profiles'
import { REVIEW_HASH_MB, type ReviewPoolPlan } from './reviewPool'
import { runReviewPool } from './reviewPoolRunner'
import type { ReviewSnapshot } from './reviewSession'
import { createSavedReview, reviewLineKey, type SavedReview } from './savedReviews'

export { mainLineNodes }

export type BulkGameReview = {
  saved: SavedReview
  /** The review as the deck takes it; the sides are the queue's to give. */
  review: Omit<ReviewToAdd, 'sides'>
}

export class BulkReviewCancelled extends Error {
  constructor() {
    super('The review was paused.')
    this.name = 'BulkReviewCancelled'
  }
}

export async function reviewBulkGame(input: {
  pgn: string
  depth: number
  profile: EngineProfile
  showWdl: boolean
  /** How many engines for a game with this many positions to search. */
  planPool: (queueLength: number) => ReviewPoolPlan
  /** Whether a position is in the opening table, for the Book grade. */
  isBookPosition?: (fen: string) => boolean
  signal?: AbortSignal
  /** Positions searched so far, of how many. */
  onProgress?: (done: number, total: number) => void
  /** The engine's restart notice, when one stopped and was replaced. */
  onRestart?: (message: string) => void
  /** Tests pass a pool of scripted engines. */
  runPool?: typeof runReviewPool
  now?: () => number
  id?: string
}): Promise<BulkGameReview> {
  const now = input.now ?? Date.now
  if (input.signal?.aborted) throw new BulkReviewCancelled()
  const parsed = parsePgnMoveTree(input.pgn)
  const line = mainLineNodes(parsed)
  if (line.length < 2) throw new Error('This game has no moves to review.')

  const plan = planBatchReview(line, parsed.rootFen, new Map(), input.depth)
  const readings = new Map<string, EvalSnapshot>()
  const startedAt = now()
  let done = 0
  input.onProgress?.(0, plan.total)
  if (plan.queue.length) {
    const run = (input.runPool ?? runReviewPool)({
      targets: plan.queue,
      plan: input.planPool(plan.queue.length),
      profile: input.profile,
      depth: input.depth,
      showWdl: input.showWdl,
      callbacks: {
        onResult: (fen, snapshot) => { readings.set(fen, snapshot) },
        onProgress: () => { done += 1; input.onProgress?.(done, plan.total) },
        onRestart: input.onRestart,
      },
    })
    const cancel = () => run.cancel()
    input.signal?.addEventListener('abort', cancel, { once: true })
    try {
      await run.done
    } catch (error) {
      if (input.signal?.aborted) throw new BulkReviewCancelled()
      throw error
    } finally {
      input.signal?.removeEventListener('abort', cancel)
    }
    if (input.signal?.aborted) throw new BulkReviewCancelled()
  }

  // Every reading from one build, deep enough, for every position: anything
  // less is not the review this game would get on screen.
  const engine = readings.values().next().value?.engine
  const missing = plan.queue.filter(target => {
    const reading = readings.get(target.fen)
    return !reading || !engine || !sameEvaluationEngine(engine, reading.engine) || !isReviewEvaluationSufficient(reading, input.depth)
  }).length
  if (missing || (plan.queue.length && !engine)) {
    throw new Error(missing === 1 ? 'The engine gave no score for one position.' : `The engine gave no score for ${missing} positions.`)
  }

  const report: ReviewSnapshot = {
    lineEndId: line.at(-1)!.id,
    evaluations: readings,
    settings: {
      engine: engine ?? { profile: input.profile.id, version: 'unknown', name: 'Stockfish' },
      depth: input.depth, hashMb: REVIEW_HASH_MB, showWdl: input.showWdl,
    },
    startedAt,
    finishedAt: Math.max(startedAt, now()),
    total: plan.total,
    complete: true,
    reused: 0,
  }
  const moves = line.slice(1).map(node => node.move!)
  const rows = buildReviewRows(moves, readings, parsed.rootFen, { isBookPosition: input.isBookPosition })
  const headers = { ...parsed.headers, Result: parsed.headers.Result ?? '*' }
  const saved = createSavedReview(line, report, headers, rows.map(row => row.quality), input.id)
  const fenAt = (ply: number) => line[ply]?.fen
  return {
    saved,
    review: {
      rows,
      notes: coachNotes(rows, fenAt),
      fenAt,
      title: deckGameTitle(parsed.headers, false),
      depth: input.depth,
      lineKey: reviewLineKey(line),
      headers,
    },
  }
}

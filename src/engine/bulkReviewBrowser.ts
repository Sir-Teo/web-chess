/**
 * The background review as the browser runs it: the controller wired to
 * IndexedDB, the review's own engines, saved reviews, the opening table and
 * a Web Lock. Loaded on demand by `useBulkReview`, so none of it is in the
 * first screen's code.
 */
import { createBulkController, type BulkStatus } from './bulkReviewController'
import { reviewBulkGame } from './bulkReviewRunner'
import { updateBulkQueue } from './bulkReviewStorage'
import type { DeckAddition, ReviewToAdd } from './deckActions'
import { loadOpeningMap, openingKey } from './openingTable'
import type { EngineCapabilities, EngineProfile } from './profiles'
import { planReviewPool } from './reviewPool'
import { MAX_SAVED_REVIEWS } from './savedReviews'
import { listSavedReviews, saveReview } from './savedReviewStorage'

export type { BulkController, BulkStarted, BulkStatus } from './bulkReviewController'
export { bulkProgress, playersByGames, MAX_BULK_GAMES } from './bulkReview'
export type { BulkItem, BulkQueue, BulkSource } from './bulkReview'

/**
 * At most two engines in the background, whatever the Review tab may use: the
 * reader is still playing or reading on this device, and the board has to
 * stay quick while the list works.
 */
export const BACKGROUND_MAX_WORKERS = 2

export type BulkEnvironment = {
  profile: EngineProfile
  showWdl: boolean
  capabilities: EngineCapabilities
  threadBudget?: number
  maxWorkers?: number
}

const LOCK_NAME = 'web-chess-bulk-review'

export function createBrowserBulkController(input: {
  /** Read when each game starts, so a changed engine or setting applies to the next game. */
  environment: () => BulkEnvironment
  addToDeck: (review: ReviewToAdd) => Promise<DeckAddition>
  onChange: (status: BulkStatus) => void
  onPending: (pending: boolean) => void
}) {
  const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined
  return createBulkController({
    update: updateBulkQueue,
    async reviewGame(item, queue, signal, onProgress) {
      const table = await loadOpeningMap().catch(() => null)
      const environment = input.environment()
      return reviewBulkGame({
        pgn: item.pgn,
        depth: queue.depth,
        profile: environment.profile,
        showWdl: environment.showWdl,
        planPool: queueLength => planReviewPool({
          profile: environment.profile,
          capabilities: environment.capabilities,
          queueLength,
          threadBudget: environment.threadBudget,
          maxWorkers: Math.min(environment.maxWorkers ?? BACKGROUND_MAX_WORKERS, BACKGROUND_MAX_WORKERS),
        }),
        isBookPosition: table ? fen => Boolean(table[openingKey(fen)]) : undefined,
        signal,
        onProgress,
      })
    },
    saveReview,
    addToDeck: input.addToDeck,
    async reviewed() {
      const runs = await listSavedReviews()
      return { lineKeys: new Set(runs.map(run => run.lineKey)), room: Math.max(0, MAX_SAVED_REVIEWS - runs.length) }
    },
    lock: locks
      ? walk => locks.request(LOCK_NAME, { ifAvailable: true }, async lock => {
        if (!lock) return false
        await walk()
        return true
      }).then(took => took)
      : undefined,
    onChange: input.onChange,
    onPending: input.onPending,
  })
}

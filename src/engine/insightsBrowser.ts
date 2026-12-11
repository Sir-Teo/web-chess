/**
 * Insights in the page: read every saved review once, then read them for
 * whichever names are yours, a game at a time with the page let breathe in
 * between, so two hundred reviews never hold the board still.
 *
 * Loaded with the Insights dialog, never at startup.
 */
import { playersByGames } from './bulkReview'
import { readInsightGameAs, sideOf, summarizeInsights, type InsightGame, type Insights } from './insights'
import { loadOpeningMap, type OpeningInfo } from './openingTable'
import { readPgnHeaderSection } from './pgnHeaders'
import { loadEverySavedReview } from './savedReviewStorage'
import type { SavedReview } from './savedReviews'

export type InsightsSource = {
  reviews: SavedReview[]
  /** Stored records that no longer read as a review. */
  unreadable: number
  /** The opening names, or null when they could not be loaded (offline before they were ever cached). */
  table: Readonly<Record<string, OpeningInfo>> | null
}

export type InsightsResult = {
  insights: Insights
  games: InsightGame[]
  /** Reviews that could not be read for Insights, on top of the source's. */
  unreadable: number
}

type Options = { signal?: AbortSignal; onProgress?: (done: number, total: number) => void }

/** Long enough to do real work, short enough that a tap is answered within a frame or two. */
const SLICE_MS = 12

/**
 * Each review's reading, kept for the visit. Replaying a game is most of the
 * cost (about 15 ms for 60 moves on a laptop, several times that on a phone),
 * and a saved review's game never changes, so reopening Insights, or adding
 * a name, reads only what it has not read before. Keyed by everything the
 * reading depends on: the review, its title (a game with no names falls back
 * to it), the side, and whether the opening names were there.
 */
const readings = new Map<string, InsightGame>()
const headerCache = new Map<string, Record<string, string>>()
const readingKey = (review: SavedReview, side: 'w' | 'b', table: boolean) => `${review.id}\n${review.title}\n${side}\n${table ? 'eco' : ''}`

/** Forget every reading: for tests, and a page that wants the memory back. */
export function clearInsightsCache(): void {
  readings.clear()
  headerCache.clear()
}

function cancelled(signal?: AbortSignal): void {
  if (signal?.aborted) throw new DOMException('Insights were closed.', 'AbortError')
}

const yieldToPage = () => new Promise<void>(resolve => setTimeout(resolve, 0))

export async function loadInsightsSource({ signal }: Options = {}): Promise<InsightsSource> {
  const [stored, table] = await Promise.all([
    loadEverySavedReview(),
    loadOpeningMap().catch(() => null),
  ])
  cancelled(signal)
  return { ...stored, table }
}

/** The players across the saved reviews, most games first: who to ask "which one is you" about. */
export function playersOf(source: InsightsSource): Array<{ name: string; games: number }> {
  return playersByGames(source.reviews.map(review => review.pgn), Infinity)
}

function headersOf(review: SavedReview): Record<string, string> {
  let headers = headerCache.get(review.id)
  if (!headers) {
    headers = readPgnHeaderSection(review.pgn).headers
    headerCache.set(review.id, headers)
  }
  return headers
}

export async function insightsFor(source: InsightsSource, names: readonly string[], { signal, onProgress }: Options = {}): Promise<InsightsResult> {
  const games: InsightGame[] = []
  let notYours = 0
  let unreadable = 0
  let sliceStart = performance.now()
  for (const [index, review] of source.reviews.entries()) {
    if (index > 0 && performance.now() - sliceStart > SLICE_MS) {
      onProgress?.(index, source.reviews.length)
      await yieldToPage()
      cancelled(signal)
      sliceStart = performance.now()
    }
    try {
      const whose = sideOf(headersOf(review), names)
      if (whose.kind !== 'yours') { notYours += 1; continue }
      const key = readingKey(review, whose.side, source.table !== null)
      let game = readings.get(key)
      if (!game) {
        game = readInsightGameAs(review, whose.side, source.table)
        readings.set(key, game)
      }
      games.push(game)
    } catch {
      // A review whose game no longer parses (it was saved by an older build) is left out, and said so.
      unreadable += 1
    }
  }
  onProgress?.(source.reviews.length, source.reviews.length)
  return { insights: summarizeInsights(games, notYours), games, unreadable }
}

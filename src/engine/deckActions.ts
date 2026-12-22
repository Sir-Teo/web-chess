import { loadDeck, updateDeck, type StoredDeck } from './deckStorage'
import type { RepertoireData } from './repertoire'
import { restoreRepertoire, trackReviewedGame } from './repertoireReview'
import { loadRepertoire } from './repertoireStorage'
import {
  localDay, cardsFromReview, deckQueue, dueTodayCount, gameKeyOf, mergeDeckBackup, mergeIntoDeck, practiceStreak,
  type DeckBackup, type ReviewForDeck,
} from './mistakeDeck'

/**
 * What the app asks of the deck, in one module it loads in idle time: none
 * of this is needed to draw the first screen, and the scheduler (ts-fsrs)
 * is not here at all -- only practising needs it.
 */

export type DeckSummary = {
  /** Cards to practise today: those due, and today's share of new ones. */
  due: number
  /** Of those, the ones from your mistakes: only they can be played out. */
  mistakesDue: number
  total: number
  training?: 'resume' | 'done'
  /** Days in a row with some practice. */
  streak: number
}

export type { StoredDeck }

export function summarizeDeck(deck: StoredDeck, now: number): DeckSummary {
  const day = localDay(now)
  const played = deck.cards.filter(card => card.playOut?.day === day)
  const queue = deckQueue(deck.cards, now)
  return {
    mistakesDue: [...queue.due, ...queue.fresh].filter(card => !card.opening).length,
    training: played.length ? (played.some(card => !card.playOut?.second) ? 'resume' : 'done') : undefined,
    due: dueTodayCount(queue),
    total: deck.cards.length,
    streak: practiceStreak(deck.days, now),
  }
}

export { loadDeck, loadRepertoire }

export type ReviewToAdd = Omit<ReviewForDeck, 'gameKey' | 'now'> & {
  /** The reviewed line, which names the game: `reviewLineKey`. */
  lineKey: string
  /** The game's tags, which tell it from another that began the same way. */
  headers?: Readonly<Record<string, string>>
}

export type DeckAddition = {
  deck: StoredDeck
  /** Your repertoire with this game in it, when the game is one side's from the usual start. */
  repertoire?: RepertoireData
  /** Your costly moves in the game that went to the deck as new cards. */
  added: number
  /** Ones already in the deck from another game. */
  repeated: number
  /** All the cards the game had, including ones added before or removed. */
  found: number
}

/** Add a finished review's cards: the reader's mistakes, blunders and misses. */
export async function addReviewToDeck(review: ReviewToAdd, now = Date.now()): Promise<DeckAddition> {
  const { lineKey, headers = {}, ...rest } = review
  const incoming = cardsFromReview({ ...rest, gameKey: gameKeyOf(lineKey), now })
  let added = 0
  let repeated = 0
  const deck = await updateDeck(current => {
    if (incoming.length === 0) return null
    const merge = mergeIntoDeck(current.cards, incoming, { removed: current.removed })
    added = merge.added
    repeated = merge.repeated
    if (merge.added === 0 && merge.repeated === 0) return null
    // A card the merge left alone is the same object, so only what changed is written.
    const before = new Map(current.cards.map(card => [card.id, card]))
    const kept = new Set(merge.cards.map(card => card.id))
    return {
      put: merge.cards.filter(card => before.get(card.id) !== card),
      remove: current.cards.filter(card => !kept.has(card.id)).map(card => card.id),
    }
  })
  const addition = { deck, added, repeated, found: incoming.length }
  // After the mistakes, which can say that the move you usually play is one.
  // The mistakes are saved by now, and an opening that cannot be is no reason to say they were not.
  const tracked = await trackReviewedGame({
    rootFen: review.fenAt(0), moves: review.rows.map(row => row.uci), sides: review.sides, headers, title: review.title,
  }, now).catch(() => null)
  return tracked ? { ...addition, deck: tracked.deck, repertoire: tracked.data } : addition
}

/** The deck as a library backup carries it. */
export function deckBackup(deck: StoredDeck): DeckBackup {
  return { cards: deck.cards, days: deck.days, removed: deck.removed }
}

/** Merge the deck a library backup carried into this one. */
export async function restoreDeckBackup(
  value: unknown,
): Promise<{ deck: StoredDeck; repertoire?: RepertoireData; restored: number }> {
  let restored = 0
  const deck = await updateDeck(current => {
    const merged = mergeDeckBackup(current, value)
    restored = merged.restored
    const kept = new Set(merged.cards.map(card => card.id))
    return {
      put: merged.cards,
      remove: current.cards.filter(card => !kept.has(card.id)).map(card => card.id),
      days: merged.days,
      removed: merged.removed,
    }
  })
  const carried = (value as { repertoire?: unknown } | null)?.repertoire
  if (!carried) return { deck, restored }
  const { data, deck: synced, restored: lines } = await restoreRepertoire(carried, Date.now())
  return { deck: synced, repertoire: data, restored: restored + lines }
}

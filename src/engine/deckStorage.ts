import { readDeckCard, readPracticeDays, readRemovedCards, type DeckCard } from './mistakeDeck'

/**
 * The mistake deck in IndexedDB: one store of cards, keyed by card id, and
 * one of small records (the days practised, the cards removed). Each change
 * reads and writes in one transaction, so two tabs adding cards at once both
 * keep theirs.
 */

const DB_NAME = 'web-chess-deck'
const CARDS = 'cards'
const META = 'meta'
const DAYS_KEY = 'practice-days'
const REMOVED_KEY = 'removed-cards'

export type StoredDeck = { cards: DeckCard[]; days: string[]; removed: string[] }

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('This browser is not keeping data for the site, so the deck cannot be stored.'))
      return
    }
    const request = indexedDB.open(DB_NAME, 1)
    let blocked = false
    request.onupgradeneeded = () => {
      request.result.createObjectStore(CARDS, { keyPath: 'id' })
      request.result.createObjectStore(META, { keyPath: 'key' })
    }
    request.onsuccess = () => {
      if (blocked) { request.result.close(); return }
      request.result.onversionchange = () => request.result.close()
      resolve(request.result)
    }
    request.onerror = () => reject(request.error ?? new Error('The deck could not be opened.'))
    request.onblocked = () => {
      blocked = true
      reject(new Error('The deck is busy in another tab. Close that tab and try again.'))
    }
  })
}

export type DeckChange = {
  /** Cards to write, replacing any with the same id. */
  put?: DeckCard[]
  /** Card ids to remove. */
  remove?: string[]
  /** The practice days, replacing the stored list. */
  days?: string[]
  /** The removed cards' ids, replacing the stored list. */
  removed?: string[]
}

/**
 * Read the deck and, in the same transaction, write what `change` makes of
 * it. Resolves with the deck as written, after the transaction commits.
 */
export async function updateDeck(change: (deck: StoredDeck) => DeckChange | null): Promise<StoredDeck> {
  const db = await openDb()
  try {
    return await new Promise<StoredDeck>((resolve, reject) => {
      const tx = db.transaction([CARDS, META], 'readwrite')
      const cards = tx.objectStore(CARDS)
      const meta = tx.objectStore(META)
      let result: StoredDeck = { cards: [], days: [], removed: [] }
      let failure: unknown
      tx.oncomplete = () => resolve(result)
      tx.onabort = () => reject(failure ?? tx.error ?? new Error('The deck could not be saved.'))
      tx.onerror = () => reject(tx.error ?? new Error('The deck could not be saved.'))
      const allCards = cards.getAll()
      const storedDays = meta.get(DAYS_KEY)
      const storedRemoved = meta.get(REMOVED_KEY)
      let pending = 3
      const read = () => {
        pending -= 1
        if (pending > 0) return
        try {
          const deck: StoredDeck = {
            cards: (allCards.result as unknown[]).map(readDeckCard).filter((card): card is DeckCard => card !== null),
            days: readPracticeDays((storedDays.result as { days?: unknown } | undefined)?.days),
            removed: readRemovedCards((storedRemoved.result as { ids?: unknown } | undefined)?.ids),
          }
          const next = change(deck)
          if (!next) {
            result = deck
            return
          }
          const byId = new Map(deck.cards.map(card => [card.id, card]))
          for (const id of next.remove ?? []) {
            cards.delete(id)
            byId.delete(id)
          }
          for (const card of next.put ?? []) {
            cards.put(card)
            byId.set(card.id, card)
          }
          if (next.days) meta.put({ key: DAYS_KEY, days: next.days })
          if (next.removed) meta.put({ key: REMOVED_KEY, ids: next.removed })
          result = { cards: [...byId.values()], days: next.days ?? deck.days, removed: next.removed ?? deck.removed }
        } catch (error) {
          failure = error
          tx.abort()
        }
      }
      allCards.onsuccess = read
      storedDays.onsuccess = read
      storedRemoved.onsuccess = read
    })
  } finally {
    db.close()
  }
}

export function loadDeck(): Promise<StoredDeck> {
  return updateDeck(() => null)
}

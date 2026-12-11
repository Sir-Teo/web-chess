import { IDBFactory } from 'fake-indexeddb'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { loadDeck, updateDeck } from './deckStorage'
import { deckCardId, type DeckCard } from './mistakeDeck'

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
const AFTER_E4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1'

function card(fen: string, playedUci: string, overrides: Partial<DeckCard> = {}): DeckCard {
  return {
    id: deckCardId(fen, playedUci), fen, side: fen.split(' ')[1] as 'w' | 'b', playedUci, playedSan: 'x', bestUci: 'e2e4',
    bestSan: 'e4', label: 'mistake', depth: 14, title: 'A vs B', moveLabel: '1. x', games: ['g1'], addedAt: 1,
    schedule: null, introducedOn: null, ...overrides,
  }
}

const original = globalThis.indexedDB
beforeEach(() => { globalThis.indexedDB = new IDBFactory() })
afterEach(() => { globalThis.indexedDB = original })

describe('the deck in IndexedDB', () => {
  it('starts empty', async () => {
    expect(await loadDeck()).toEqual({ cards: [], days: [], removed: [] })
  })

  it('keeps cards, practice days and removed cards, and returns the deck as written', async () => {
    const a = card(START, 'a2a3')
    const b = card(AFTER_E4, 'h7h6', { bestUci: 'e7e5' })
    const written = await updateDeck(() => ({ put: [a, b], days: ['2026-12-10'], removed: ['gone|e2e4'] }))
    expect(written.cards.map(found => found.id).sort()).toEqual([a.id, b.id].sort())
    const read = await loadDeck()
    expect(read.cards.map(found => found.id).sort()).toEqual([a.id, b.id].sort())
    expect(read.days).toEqual(['2026-12-10'])
    expect(read.removed).toEqual(['gone|e2e4'])

    await updateDeck(() => ({ remove: [a.id] }))
    const after = await loadDeck()
    expect(after.cards.map(found => found.id)).toEqual([b.id])
    // Untouched records stay as they were.
    expect(after.days).toEqual(['2026-12-10'])
    expect(after.removed).toEqual(['gone|e2e4'])
  })

  it('drops a stored record that is not a card when reading', async () => {
    await updateDeck(() => ({ put: [card(START, 'a2a3')] }))
    await new Promise<void>((resolve, reject) => {
      const open = indexedDB.open('web-chess-deck', 1)
      open.onsuccess = () => {
        const tx = open.result.transaction('cards', 'readwrite')
        tx.objectStore('cards').put({ id: 'broken', fen: 'not a fen' })
        tx.oncomplete = () => { open.result.close(); resolve() }
        tx.onerror = () => reject(tx.error)
      }
    })
    const read = await loadDeck()
    expect(read.cards).toHaveLength(1)
  })

  it('writes nothing when the change throws, and says why', async () => {
    await updateDeck(() => ({ put: [card(START, 'a2a3')] }))
    await expect(updateDeck(() => { throw new Error('nope') })).rejects.toThrow('nope')
    expect((await loadDeck()).cards).toHaveLength(1)
  })

  it('keeps both of two changes made at once', async () => {
    const a = card(START, 'a2a3')
    const b = card(AFTER_E4, 'h7h6', { bestUci: 'e7e5' })
    await Promise.all([
      updateDeck(deck => ({ put: [a], days: [...deck.days, '2026-12-10'] })),
      updateDeck(deck => ({ put: [b], days: [...deck.days, '2026-12-11'] })),
    ])
    const read = await loadDeck()
    expect(read.cards).toHaveLength(2)
    expect(read.days).toEqual(['2026-12-10', '2026-12-11'])
  })

  it('says so when the browser keeps no data for the site', async () => {
    // @ts-expect-error -- a browser without IndexedDB
    globalThis.indexedDB = undefined
    await expect(loadDeck()).rejects.toThrow('not keeping data')
  })
})

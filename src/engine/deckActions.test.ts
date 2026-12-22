import { IDBFactory } from 'fake-indexeddb'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { ReviewRow } from './analysis'
import { addReviewToDeck, deckBackup, restoreDeckBackup, summarizeDeck, type ReviewToAdd } from './deckActions'
import { loadDeck, updateDeck } from './deckStorage'
import { deckCardId, localDay } from './mistakeDeck'

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
const AFTER_A3 = 'rnbqkbnr/pppppppp/8/8/8/P7/1PPPPPPP/RNBQKBNR b KQkq - 0 1'
const FENS = [START, AFTER_A3]
const NOON = new Date(2026, 11, 11, 12, 0).getTime()

function row(ply: number, overrides: Partial<ReviewRow>): ReviewRow {
  return {
    ply, moveNumber: Math.ceil(ply / 2), sideToMove: ply % 2 === 1 ? 'w' : 'b', san: 'x', uci: 'a2a3',
    quality: 'good', phase: 'opening', confidence: 'standard', ...overrides,
  }
}

function review(overrides: Partial<ReviewToAdd> = {}): ReviewToAdd {
  return {
    rows: [
      row(1, { quality: 'blunder', san: 'a3', uci: 'a2a3', bestMove: 'e2e4', bestMoveSan: 'e4' }),
      row(2, { quality: 'mistake', san: 'h6', uci: 'h7h6', bestMove: 'e7e5', bestMoveSan: 'e5' }),
    ],
    notes: new Map(), fenAt: ply => FENS[ply], sides: ['w', 'b'], title: 'A vs B', depth: 14,
    lineKey: 'the reviewed line', ...overrides,
  }
}

const original = globalThis.indexedDB
beforeEach(() => { globalThis.indexedDB = new IDBFactory() })
afterEach(() => { globalThis.indexedDB = original })

describe('adding a review to the deck', () => {
  it('adds the reader’s side only, and counts nothing twice when the same game is reviewed again', async () => {
    const first = await addReviewToDeck(review({ sides: ['w'] }), NOON)
    expect(first).toMatchObject({ added: 1, repeated: 0, found: 1 })
    expect(first.deck.cards.map(card => card.moveLabel)).toEqual(['1. a3'])

    const again = await addReviewToDeck(review({ sides: ['w'] }), NOON + 1000)
    expect(again).toMatchObject({ added: 0, repeated: 0, found: 1 })
    expect((await loadDeck()).cards[0].games).toHaveLength(1)
  })

  it('counts the same mistake in another game on the card it already has', async () => {
    await addReviewToDeck(review({ sides: ['w'] }), NOON)
    const other = await addReviewToDeck(review({ sides: ['w'], lineKey: 'another game' }), NOON)
    expect(other).toMatchObject({ added: 0, repeated: 1 })
    expect((await loadDeck()).cards[0].games).toHaveLength(2)
  })

  it('leaves a removed card out', async () => {
    await updateDeck(() => ({ removed: [deckCardId(START, 'a2a3')] }))
    const addition = await addReviewToDeck(review(), NOON)
    expect(addition).toMatchObject({ added: 1, found: 2 })
    expect(addition.deck.cards.map(card => card.moveLabel)).toEqual(['1... h6'])
  })

  it('says how many are due today, and how long the streak is', async () => {
    const { deck } = await addReviewToDeck(review(), NOON)
    expect(summarizeDeck(deck, NOON)).toEqual({ due: 2, mistakesDue: 2, total: 2, streak: 0 })
    expect(summarizeDeck({ ...deck, days: [localDay(NOON)] }, NOON).streak).toBe(1)
  })
})

describe('restoring the deck from a backup', () => {
  it('merges the backup’s cards, days and removals into the deck', async () => {
    const { deck } = await addReviewToDeck(review(), NOON)
    const backup = JSON.parse(JSON.stringify(deckBackup({ ...deck, days: ['2026-12-01'] })))
    // A fresh browser: nothing stored yet.
    globalThis.indexedDB = new IDBFactory()
    await addReviewToDeck(review({ lineKey: 'mine', sides: ['b'] }), NOON)
    const restored = await restoreDeckBackup({ ...backup, removed: [deckCardId(START, 'a2a3')] })
    expect(restored.restored).toBe(0)
    const read = await loadDeck()
    expect(read.cards.map(card => card.moveLabel)).toEqual(['1... h6'])
    expect(read.cards[0].games).toHaveLength(2)
    expect(read.days).toEqual(['2026-12-01'])
    expect(read.removed).toEqual([deckCardId(START, 'a2a3')])
  })

  it('leaves the deck alone for a backup with no deck in it', async () => {
    await addReviewToDeck(review(), NOON)
    const restored = await restoreDeckBackup('not a deck')
    expect(restored.restored).toBe(0)
    expect((await loadDeck()).cards).toHaveLength(2)
  })
})

it('serializes attempts in two tabs, resumes a pending answer and restores the completed backup', async () => {
  const { scheduleOnce, finishPlayOut } = await import('./deckScheduler')
  const { deck } = await addReviewToDeck(review({ sides: ['w'] }), NOON)
  const card = deck.cards[0]!
  const record = { version: 1 as const, day: localDay(NOON), first: 'first-try' as const, uci: card.bestUci }
  await Promise.all([NOON, NOON + 1].map(time =>
    updateDeck(current => scheduleOnce(current, card, record.first, time, record))))
  const pending = await loadDeck()
  expect(pending.cards[0]?.schedule?.reps).toBe(1)
  expect(summarizeDeck(pending, NOON).training).toBe('resume')
  const token = pending.cards[0]!.schedule!.lastReview!
  const finished = await updateDeck(current => finishPlayOut(current, card.id, token, 'shown'))
  expect(summarizeDeck(finished, NOON).training).toBe('done')
  const backup = JSON.parse(JSON.stringify(deckBackup(finished)))
  globalThis.indexedDB = new IDBFactory()
  const { deck: restored } = await restoreDeckBackup(backup)
  expect(restored.cards[0]?.playOut).toEqual({ ...record, second: 'shown' })
  expect(restored.cards[0]?.schedule).toEqual(pending.cards[0]?.schedule)
  await updateDeck(() => ({ remove: [card.id], removed: [card.id] }))
  await updateDeck(current => finishPlayOut(current, card.id, token, 'first-try'))
  expect((await loadDeck()).cards).toHaveLength(0)
})

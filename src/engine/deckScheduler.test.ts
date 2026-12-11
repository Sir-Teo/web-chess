import { describe, expect, it } from 'vitest'
import { practiseCard } from './deckScheduler'
import { deckQueue, endOfLocalDay, localDay, type DeckCard } from './mistakeDeck'

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
const NOON = new Date(2026, 11, 11, 12, 0).getTime()
const DAY = 86_400_000

function fresh(): DeckCard {
  return {
    id: `${START}|a2a3`, fen: START, side: 'w', playedUci: 'a2a3', playedSan: 'a3', bestUci: 'e2e4', bestSan: 'e4',
    label: 'blunder', depth: 14, title: 'A vs B', moveLabel: '1. a3', games: ['g1'], addedAt: 0, schedule: null, introducedOn: null,
  }
}

describe('scheduling a practised card', () => {
  it('never brings a card back the same day, however it went', () => {
    for (const outcome of ['first-try', 'after-retry', 'shown'] as const) {
      const practised = practiseCard(fresh(), outcome, NOON)
      expect(practised.schedule!.due, outcome).toBeGreaterThanOrEqual(endOfLocalDay(NOON))
      expect(deckQueue([practised], NOON).due, outcome).toHaveLength(0)
      expect(practised.introducedOn).toBe(localDay(NOON))
      expect(practised.schedule).toMatchObject({ reps: 1, lastReview: NOON })
    }
  })

  it('waits longer after an answer found at once than after one shown', () => {
    const good = practiseCard(fresh(), 'first-try', NOON).schedule!
    const shown = practiseCard(fresh(), 'shown', NOON).schedule!
    expect(good.due).toBeGreaterThan(shown.due)
    expect(shown.due - NOON).toBeLessThanOrEqual(2 * DAY)
  })

  it('stretches the wait each time the answer comes at once, and counts a lapse when it does not', () => {
    let card = practiseCard(fresh(), 'first-try', NOON)
    const first = card.schedule!.due - NOON
    card = practiseCard(card, 'first-try', card.schedule!.due)
    const second = card.schedule!.due - card.schedule!.lastReview!
    expect(second).toBeGreaterThan(first)
    expect(card.schedule).toMatchObject({ reps: 2, lapses: 0, state: 2 })
    const lapsed = practiseCard(card, 'shown', card.schedule!.due)
    expect(lapsed.schedule!.lapses).toBe(1)
    // The day it was first asked is what the daily cap counts, and it does not move.
    expect(lapsed.introducedOn).toBe(localDay(NOON))
  })

  it('keeps the card’s own fields', () => {
    const practised = practiseCard(fresh(), 'first-try', NOON)
    expect({ ...practised, schedule: null, introducedOn: null }).toEqual(fresh())
  })
})

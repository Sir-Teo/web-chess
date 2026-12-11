import { describe, expect, it } from 'vitest'
import type { ReviewRow } from './analysis'
import type { CoachNote } from './coachNotes'
import {
  cardsFromReview, deckCardId, deckQueue, dueTodayCount, endOfLocalDay, gameKeyOf, localDay, mergeDeckBackup,
  mergeIntoDeck, positionKey, practiceStreak, ratingForOutcome, readDeckCard, readPracticeDays, withPracticeDay,
  MAX_REMOVED_CARDS, readRemovedCards, withRemovedCard,
  type DeckCard, type DeckSchedule, type ReviewForDeck,
} from './mistakeDeck'

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
const AFTER_E4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1'
const AFTER_E5 = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2'
const FENS = [START, AFTER_E4, AFTER_E5]
const NOON = new Date(2026, 11, 11, 12, 0).getTime()

function row(ply: number, overrides: Partial<ReviewRow>): ReviewRow {
  return {
    ply, moveNumber: Math.ceil(ply / 2), sideToMove: ply % 2 === 1 ? 'w' : 'b', san: 'x', uci: 'a2a3',
    quality: 'good', phase: 'opening', confidence: 'standard', ...overrides,
  }
}

function review(rows: ReviewRow[], overrides: Partial<ReviewForDeck> = {}): ReviewForDeck {
  return {
    rows, notes: new Map(), fenAt: ply => FENS[ply], sides: ['w', 'b'], title: 'A – B', depth: 14,
    gameKey: 'game-1', now: NOON, ...overrides,
  }
}

function card(id: string, overrides: Partial<DeckCard> = {}): DeckCard {
  return {
    id, fen: START, side: 'w', playedUci: 'a2a3', playedSan: 'a3', bestUci: 'e2e4', bestSan: 'e4', label: 'mistake',
    depth: 14, title: 'A – B', moveLabel: '1. a3', games: ['game-1'], addedAt: 0, schedule: null, introducedOn: null,
    ...overrides,
  }
}

function scheduled(due: number, state: DeckSchedule['state'] = 2, lastReview = due - 86_400_000): DeckSchedule {
  return { due, stability: 3, difficulty: 5, elapsedDays: 1, scheduledDays: 3, learningSteps: 0, reps: 2, lapses: 0, state, lastReview }
}

describe('cards from a finished review', () => {
  it('takes mistakes, blunders and misses that have a better move, from the position before them', () => {
    const notes = new Map<number, CoachNote>([[2, 'miss']])
    const cards = cardsFromReview(review([
      row(1, { quality: 'blunder', san: 'a3', uci: 'a2a3', bestMove: 'e2e4', bestMoveSan: 'e4' }),
      row(2, { quality: 'inaccuracy', san: 'h6', uci: 'h7h6', bestMove: 'e7e5', bestMoveSan: 'e5' }),
    ], { notes }))
    expect(cards.map(card => [card.label, card.fen, card.playedSan, card.bestSan, card.moveLabel, card.side])).toEqual([
      ['blunder', START, 'a3', 'e4', '1. a3', 'w'],
      ['miss', AFTER_E4, 'h6', 'e5', '1... h6', 'b'],
    ])
    expect(cards[0]).toMatchObject({ depth: 14, title: 'A – B', games: ['game-1'], schedule: null, introducedOn: null, addedAt: NOON })
  })

  it('leaves out inaccuracies, good moves, the engine’s own move and readings that are not verdicts', () => {
    const cards = cardsFromReview(review([
      row(1, { quality: 'inaccuracy', bestMove: 'e2e4' }),
      row(2, { quality: 'mistake', uci: 'e7e5', bestMove: 'e7e5' }),
      row(3, { quality: 'blunder', confidence: 'pending', bestMove: 'e2e4' }),
      row(3, { quality: 'blunder', confidence: 'shallow', bestMove: 'e2e4' }),
      row(1, { quality: 'mistake' }),
    ]))
    expect(cards).toEqual([])
  })

  it('takes only your side when the review knows it', () => {
    const rows = [
      row(1, { quality: 'blunder', bestMove: 'e2e4' }),
      row(2, { quality: 'blunder', uci: 'h7h6', bestMove: 'e7e5' }),
    ]
    expect(cardsFromReview(review(rows, { sides: ['b'] })).map(card => card.side)).toEqual(['b'])
    expect(cardsFromReview(review(rows, { sides: ['w', 'b'] }))).toHaveLength(2)
  })

  it('names a card by its position and move, whatever the move counters', () => {
    const later = AFTER_E5.replace(/0 2$/, '4 9')
    expect(positionKey(later)).toBe(positionKey(AFTER_E5))
    expect(deckCardId(later, 'G1F3')).toBe(deckCardId(AFTER_E5, 'g1f3'))
    expect(deckCardId(AFTER_E5, 'g1f3')).not.toBe(deckCardId(AFTER_E5, 'b1c3'))
  })
})

describe('adding to the deck', () => {
  it('adds new cards and counts a mistake made again in another game on the same card', () => {
    const learned = card('a', { schedule: scheduled(NOON) })
    const merge = mergeIntoDeck([learned], [card('a', { games: ['game-2'] }), card('b')])
    expect(merge).toMatchObject({ added: 1, repeated: 1 })
    const again = merge.cards.find(found => found.id === 'a')!
    expect(again.games).toEqual(['game-1', 'game-2'])
    // The card keeps what it has learned.
    expect(again.schedule).toBe(learned.schedule)
  })

  it('does not count the same game twice when its review is saved again', () => {
    const merge = mergeIntoDeck([card('a')], [card('a')])
    expect(merge).toMatchObject({ added: 0, repeated: 0 })
    expect(merge.cards[0].games).toEqual(['game-1'])
  })

  it('past the cap drops the cards learned longest ago, never one being learned or not yet asked', () => {
    const existing = [
      card('old', { schedule: scheduled(NOON, 2, 1) }),
      card('recent', { schedule: scheduled(NOON, 2, 5) }),
      card('learning', { schedule: scheduled(NOON, 1, 0) }),
      card('unseen'),
    ]
    const merge = mergeIntoDeck(existing, [card('new')], { cap: 4 })
    expect(merge.cards.map(found => found.id).sort()).toEqual(['learning', 'new', 'recent', 'unseen'])
  })

  it('leaves out a card the reader removed, even when another game plays it again', () => {
    const merge = mergeIntoDeck([card('kept')], [card('gone', { games: ['game-3'] }), card('fresh')], { removed: ['gone'] })
    expect(merge.cards.map(found => found.id).sort()).toEqual(['fresh', 'kept'])
    expect(merge).toMatchObject({ added: 1, repeated: 0 })
  })
})

describe('what to practise today', () => {
  it('asks cards due at any time today, learning steps first, then the most overdue', () => {
    const lateToday = endOfLocalDay(NOON) - 60_000
    const cards = [
      card('tomorrow', { schedule: scheduled(endOfLocalDay(NOON) + 1000) }),
      card('later today', { schedule: scheduled(lateToday) }),
      card('overdue', { schedule: scheduled(NOON - 5 * 86_400_000) }),
      card('relearning', { schedule: scheduled(NOON + 60_000, 3) }),
    ]
    expect(deckQueue(cards, NOON).due.map(found => found.id)).toEqual(['relearning', 'overdue', 'later today'])
  })

  it('introduces at most eight new cards a day, counting those already introduced today', () => {
    const unseen = Array.from({ length: 12 }, (_, index) => card(`n${index}`, { addedAt: index }))
    expect(deckQueue(unseen, NOON)).toMatchObject({ waiting: 4 })
    expect(deckQueue(unseen, NOON).fresh).toHaveLength(8)
    const introduced = Array.from({ length: 3 }, (_, index) => card(`i${index}`, { introducedOn: localDay(NOON), schedule: scheduled(NOON + 86_400_000 * 3) }))
    const queue = deckQueue([...unseen, ...introduced], NOON)
    expect(queue.fresh).toHaveLength(5)
    expect(queue.waiting).toBe(7)
    expect(dueTodayCount(queue)).toBe(5)
    // Yesterday's introductions do not count against today.
    const yesterday = introduced.map(found => ({ ...found, introducedOn: localDay(NOON - 86_400_000) }))
    expect(deckQueue([...unseen, ...yesterday], NOON).fresh).toHaveLength(8)
  })

  it('introduces blunders before misses before mistakes, then repeated ones, then the oldest', () => {
    const cards = [
      card('mistake', { label: 'mistake', addedAt: 1 }),
      card('miss', { label: 'miss', addedAt: 2 }),
      card('blunder late', { label: 'blunder', addedAt: 9 }),
      card('blunder twice', { label: 'blunder', addedAt: 10, games: ['g1', 'g2'] }),
      card('blunder early', { label: 'blunder', addedAt: 3 }),
    ]
    expect(deckQueue(cards, NOON).fresh.map(found => found.id))
      .toEqual(['blunder twice', 'blunder early', 'blunder late', 'miss', 'mistake'])
  })
})

describe('grading and the streak', () => {
  it('turns how the card went into a rating, with no buttons to press', () => {
    expect(ratingForOutcome('first-try')).toBe(3)
    expect(ratingForOutcome('after-retry')).toBe(2)
    expect(ratingForOutcome('shown')).toBe(1)
  })

  it('counts days in a row, forgiving one missed day', () => {
    const day = (offset: number) => localDay(NOON + offset * 86_400_000)
    expect(practiceStreak([], NOON)).toBe(0)
    expect(practiceStreak([day(0)], NOON)).toBe(1)
    expect(practiceStreak([day(-2), day(-1), day(0)], NOON)).toBe(3)
    // Monday, Wednesday, Thursday: the missed Tuesday is forgiven.
    expect(practiceStreak([day(-3), day(-1), day(0)], NOON)).toBe(3)
    // Two missed days in a row end it.
    expect(practiceStreak([day(-4), day(-1), day(0)], NOON)).toBe(2)
    // Still alive the day after a practice, and the day after that.
    expect(practiceStreak([day(-2), day(-1)], NOON)).toBe(2)
    expect(practiceStreak([day(-3), day(-2)], NOON)).toBe(2)
    expect(practiceStreak([day(-4), day(-3)], NOON)).toBe(0)
  })

  it('keeps each day once, in order, and only so many', () => {
    const day = (offset: number) => localDay(NOON + offset * 86_400_000)
    expect(withPracticeDay([day(-1), day(0)], NOON)).toEqual([day(-1), day(0)])
    expect(withPracticeDay([day(-2)], NOON)).toEqual([day(-2), day(0)])
    expect(withPracticeDay([day(-3), day(-2), day(-1)], NOON, 2)).toEqual([day(-1), day(0)])
  })

  it('uses the reader’s own calendar day', () => {
    const lateEvening = new Date(2026, 11, 11, 23, 59).getTime()
    expect(localDay(lateEvening)).toBe('2026-12-11')
    expect(localDay(lateEvening + 120_000)).toBe('2026-12-12')
    expect(endOfLocalDay(lateEvening)).toBe(new Date(2026, 11, 12).getTime())
  })
})

describe('naming a game', () => {
  it('is short, stable and different for different games', () => {
    const long = JSON.stringify([START, ...Array.from({ length: 2048 }, () => 'e2e4')])
    expect(gameKeyOf(long)).toBe(gameKeyOf(long))
    expect(gameKeyOf(long).length).toBeLessThanOrEqual(11)
    expect(gameKeyOf(long)).not.toBe(gameKeyOf(long.replace(/e2e4"]$/, 'd2d4"]')))
  })
})

describe('reading a stored card', () => {
  it('reads back what was stored, and recomputes the id from the position', () => {
    const stored = card('stale id', { fen: AFTER_E5, playedUci: 'g1f3', schedule: scheduled(NOON), introducedOn: '2026-12-10' })
    expect(readDeckCard(JSON.parse(JSON.stringify(stored)))).toEqual({ ...stored, id: deckCardId(AFTER_E5, 'g1f3') })
  })

  it('refuses anything malformed', () => {
    const good = card('x')
    for (const bad of [
      null, 'card', [],
      { ...good, fen: 'not a fen' },
      { ...good, playedUci: 'e2-e4' },
      { ...good, bestUci: 'z9z9' },
      { ...good, side: 'white' },
      { ...good, label: 'inaccuracy' },
      { ...good, depth: 0 },
      { ...good, games: [] },
      { ...good, games: ['x'.repeat(65)] },
      { ...good, introducedOn: 'yesterday' },
      { ...good, schedule: { ...scheduled(NOON), state: 4 } },
      { ...good, schedule: { ...scheduled(NOON), stability: -1 } },
      { ...good, schedule: { ...scheduled(NOON), due: 'soon' } },
    ]) expect(readDeckCard(bad), JSON.stringify(bad)).toBeNull()
  })

  it('keeps only well-formed practice days, once each, in order', () => {
    expect(readPracticeDays(['2026-12-02', 'bad', 3, '2026-12-01', '2026-12-02'])).toEqual(['2026-12-01', '2026-12-02'])
    expect(readPracticeDays('2026-12-01')).toEqual([])
  })
})

describe('restoring a backup’s deck', () => {
  it('adds cards it lacks, keeps the more recently practised copy of one it has, and joins the days', () => {
    const id = deckCardId(START, 'a2a3')
    const mine = card(id, { schedule: scheduled(NOON, 2, 100), games: ['g1'] })
    const theirsOlder = { ...mine, schedule: scheduled(NOON, 2, 50), games: ['g2'] }
    const theirsNew = card(deckCardId(AFTER_E4, 'h7h6'), { fen: AFTER_E4, playedUci: 'h7h6', side: 'b' })
    const merged = mergeDeckBackup({ cards: [mine], days: ['2026-12-01'], removed: [] }, JSON.parse(JSON.stringify({
      cards: [theirsOlder, theirsNew, { nonsense: true }], days: ['2026-12-02', 'bad'],
    })))
    expect(merged.restored).toBe(1)
    const a = merged.cards.find(found => found.id === id)!
    expect(a.schedule!.lastReview).toBe(100)
    expect(a.games).toEqual(['g1', 'g2'])
    expect(merged.days).toEqual(['2026-12-01', '2026-12-02'])
    const newer = { ...mine, schedule: scheduled(NOON, 2, 500) }
    expect(mergeDeckBackup({ cards: [mine], days: [], removed: [] }, { cards: [newer] }).cards[0].schedule!.lastReview).toBe(500)
  })

  it('keeps a card removed on either side removed', () => {
    const here = card(deckCardId(START, 'a2a3'))
    const there = card(deckCardId(AFTER_E4, 'h7h6'), { fen: AFTER_E4, playedUci: 'h7h6', side: 'b' })
    const removedThere = mergeDeckBackup({ cards: [here], days: [], removed: [] }, JSON.parse(JSON.stringify({
      cards: [there], removed: [here.id, 7, 'no-bar'],
    })))
    expect(removedThere.cards.map(found => found.id)).toEqual([there.id])
    expect(removedThere.removed).toEqual([here.id])
    const removedHere = mergeDeckBackup({ cards: [], days: [], removed: [there.id] }, JSON.parse(JSON.stringify({ cards: [there] })))
    expect(removedHere).toMatchObject({ cards: [], restored: 0, removed: [there.id] })
  })

  it('ignores a backup with no deck', () => {
    const current = { cards: [card('a')], days: [], removed: [] }
    expect(mergeDeckBackup(current, undefined)).toEqual({ ...current, restored: 0 })
  })
})

describe('removed cards', () => {
  it('keeps the newest removals, once each, and only well-formed ids', () => {
    expect(readRemovedCards(['a|e2e4', 'a|e2e4', '', 3, 'b|d2d4', 'x'.repeat(200) + '|a'])).toEqual(['a|e2e4', 'b|d2d4'])
    expect(readRemovedCards('a|e2e4')).toEqual([])
    expect(withRemovedCard(['a|e2e4', 'b|d2d4'], 'a|e2e4')).toEqual(['b|d2d4', 'a|e2e4'])
    const many = Array.from({ length: MAX_REMOVED_CARDS }, (_, index) => `p${index}|e2e4`)
    const next = withRemovedCard(many, 'new|e2e4')
    expect(next).toHaveLength(MAX_REMOVED_CARDS)
    expect(next[0]).toBe('p1|e2e4')
    expect(next.at(-1)).toBe('new|e2e4')
  })
})

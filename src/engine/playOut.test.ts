import { Chess, DEFAULT_POSITION } from 'chess.js'
import { describe, expect, it, vi } from 'vitest'
import { finishPlayOut, practiseCard, scheduleOnce } from './deckScheduler'
import {
  deckCardId, gameKeyOf, localDay, mergeDeckBackup, NEW_CARDS_PER_DAY, readDeckCard,
  type DeckCard, type PlayOutResult,
} from './mistakeDeck'
import { attachSource, batchMoves, followUp, SAMPLE, searchPosition, selectExercises, validExercise, type Exercise } from './playOut'
import { explainLine } from './practiceExplanation'
import type { SavedReviewSummary } from './savedReviews'

const now = new Date(2026, 11, 12, 12).getTime()
const record: PlayOutResult = { version: 1, day: localDay(now), first: 'first-try', uci: 'e3c2' }
const empty = { cards: [], days: [], removed: [] }
const example: DeckCard = { ...SAMPLE.card, id: deckCardId(SAMPLE.card.fen, 'e3g2'), games: ['game'] }

function position(root: string, moves: string[] = []): Exercise {
  const board = new Chess(root)
  for (const move of moves) board.move(move)
  return {
    scheduled: false,
    card: { ...example, fen: board.fen(), side: board.turn(), context: { root, moves, ply: moves.length + 1 } },
  }
}

function engine(...answers: string[]) {
  return { best: vi.fn(async () => answers.shift() ?? null), dispose: vi.fn() }
}

describe('two decisions', () => {
  it('can demonstrate a legal knight fork offline, and only describes a verified capture', async () => {
    const judge = engine()
    const branch = await followUp(SAMPLE, example.bestUci, judge)
    expect(judge.best).not.toHaveBeenCalled()
    expect(branch).toMatchObject({ next: { reply: 'd4c4', expected: 'c2e1' } })
    expect(explainLine(example.fen, ['e3c2', 'd4c4', 'c2e1']).squares).toEqual(['c2', 'd4', 'e1'])
    expect(explainLine(example.fen, ['e3c2', 'd4c4', 'c2d4']).text).not.toContain('rook')
  })

  it('searches the position actually reached after an accepted alternative', async () => {
    const judge = engine('c7c5', 'g1f3')
    const e = position(DEFAULT_POSITION)
    const result = await followUp(e, 'e2e4', judge)
    expect(judge.best).toHaveBeenNthCalledWith(1, searchPosition(e.card, ['e2e4']))
    expect(judge.best).toHaveBeenNthCalledWith(2, searchPosition(e.card, ['e2e4', 'c7c5']))
    expect(result).toMatchObject({ next: { reply: 'c7c5', expected: 'g1f3' } })
  })

  it('keeps enough history to detect threefold repetition', async () => {
    const loop = ['g1f3', 'g8f6', 'f3g1', 'f6g8']
    const e = position(DEFAULT_POSITION, [...loop, ...loop.slice(0, 2)])
    const judge = engine('f6g8')
    expect(await followUp(e, 'f3g1', judge)).toEqual({ end: 'The game is drawn.', moves: ['f3g1', 'f6g8'] })
    expect(judge.best).toHaveBeenCalledOnce()
  })

  it('ends on mate and demonstrates the only legal continuation without a second question', async () => {
    const mate = position(DEFAULT_POSITION, ['f2f3', 'e7e5', 'g2g4'])
    const judge = engine('f2f1')
    expect(await followUp(mate, 'd8h4', judge)).toEqual({ end: 'Checkmate.', moves: ['d8h4'] })
    expect(judge.best).not.toHaveBeenCalled()
    const forced = position('8/8/8/8/8/2k5/5r2/K7 w - - 0 1')
    expect(await followUp(forced, 'a1b1', judge)).toMatchObject({ moves: ['a1b1', 'f2f1', 'b1a2'] })
    expect(judge.best).toHaveBeenCalledOnce()
  })

  it('handles special moves without inventing a target square', async () => {
    const e = position('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1')
    expect(await followUp(e, 'e1g1', engine('e8c8', 'f1f7'))).toMatchObject({ next: { reply: 'e8c8', expected: 'f1f7' } })
    const ep = position(DEFAULT_POSITION, ['e2e4', 'a7a6', 'e4e5', 'd7d5'])
    expect(explainLine(ep.card.fen, ['e5d6']).text).toContain('en passant')
    const promote = position('8/1P6/8/k7/8/8/8/7K w - - 0 1')
    expect(await followUp(promote, 'b7b8n', engine())).toMatchObject({ end: 'The game is drawn.' })
  })

  it('falls back on missing history, illegal replies, missing scores and illegal answers', async () => {
    const e = { card: example, scheduled: true }
    for (const judge of [engine(), engine('a1a2'), engine('d4c4'), engine('d4c4', 'h8h1')]) {
      expect(await followUp(e, 'e3c2', judge)).toMatchObject({ moves: ['e3c2'] })
    }
    const judge = engine()
    expect(await followUp({ ...e, card: { ...example, context: undefined } }, 'e3c2', judge)).toMatchObject({ moves: ['e3c2'] })
    expect(judge.best).not.toHaveBeenCalled()
  })

  it('stops a wedged worker after three seconds including startup', async () => {
    vi.useFakeTimers()
    try {
      const judge = { best: () => new Promise<null>(() => {}), dispose: vi.fn() }
      const result = followUp({ card: example, scheduled: true }, 'e3c2', judge)
      await vi.advanceTimersByTimeAsync(3000)
      expect(await result).toMatchObject({ moves: ['e3c2'] })
      expect(judge.dispose).toHaveBeenCalledOnce()
    } finally { vi.useRealTimers() }
  })
})

describe('practice selection and persistence', () => {
  it('recovers an older card from its saved game and tolerates a deleted source', () => {
    const lineKey = JSON.stringify([example.fen, 'e3g2', 'e1a1'])
    const review = { lineKey, id: 'source' } as SavedReviewSummary
    const old = { ...example, games: [gameKeyOf(lineKey)], context: undefined }
    const exercise = { card: old, scheduled: true }
    const recovered = attachSource(exercise, [review])
    expect(recovered.source).toEqual({ id: 'source', ply: 1 })
    expect(recovered.card.context?.reply).toBe('e1a1')
    expect(validExercise(recovered)).toBe(true)
    expect(attachSource(recovered, []).source).toBeUndefined()
    expect(validExercise(attachSource(exercise, []))).toBe(true)
    expect(validExercise({ ...exercise, card: { ...old, side: 'w' } })).toBe(false)
    expect(validExercise({ ...exercise, card: { ...old, bestUci: 'a1a2' } })).toBe(false)
  })

  it('joins the completed batch by saved run and selected side, even when queue IDs include game tags', () => {
    const saved = { id: 'saved', lineKey: 'game' } as SavedReviewSummary
    const item = { id: 'tagged-id', reviewId: 'saved', title: 'Game', state: 'done' as const, pgn: '', sides: ['b' as const] }
    const cards = [{ ...example, games: [gameKeyOf(saved.lineKey)] }]
    expect(batchMoves([item], cards, [saved])).toEqual([{ id: example.id, reviewId: 'saved' }])
    expect(batchMoves([item], cards, [])).toEqual([])
    expect(batchMoves([{ ...item, sides: ['w'] }], cards, [saved])).toEqual([])
    expect(batchMoves([{ ...item, state: 'failed' }], cards, [saved])).toEqual([])
  })

  it('gives three different games priority and avoids adjacent and repeated positions', () => {
    const other = (game: string, move: string, ply: number) => {
      const board = new Chess()
      board.move(move)
      return { ...example, games: [game], fen: board.fen(), id: move, context: { ...example.context!, ply } }
    }
    const pending = practiseCard(example, 'shown', now - 86400000)
    const adjacent = other('game', 'a4', 76)
    const cards = [adjacent, other('game', 'b4', 100), other('two', 'c4', 5), other('three', 'd4', 4), pending]
    expect(selectExercises(cards, now).map(e => e.card.games[0])).toEqual(['game', 'two', 'three'])
    expect(selectExercises([pending, adjacent, { ...example, id: 'duplicate' }], now)).toHaveLength(1)
  })

  it('keeps the global allowance across filters and marks deliberate replays unscored', () => {
    const spent = Array.from({ length: NEW_CARDS_PER_DAY }, (_, i) => practiseCard({ ...example, id: String(i) }, 'shown', now))
    const cards = [...spent, example]
    expect(selectExercises(cards, now)).toHaveLength(0)
    const filter = [{ id: example.id, reviewId: 'selected', ply: 74 }]
    expect(selectExercises(cards, now, filter)).toMatchObject([{ scheduled: false, source: { id: 'selected', ply: 74 } }])
    expect(scheduleOnce({ ...empty, cards }, example, 'shown', now)).toBeNull()
  })

  it('resumes the first decision and updates FSRS exactly once across replays, tab races and removal', () => {
    const first = scheduleOnce({ ...empty, cards: [example] }, example, 'first-try', now, record)!
    const card = first.put![0]!
    const current = { ...empty, cards: [card] }
    expect(card.schedule?.reps).toBe(1)
    expect(selectExercises([card], now)).toMatchObject([{ resume: true }])
    expect(scheduleOnce(current, example, 'shown', now + 1)).toBeNull()
    expect(finishPlayOut(empty, card.id, now, 'shown')).toBeNull()
    expect(finishPlayOut(current, card.id, now + 1, 'shown')).toBeNull()
    const done = finishPlayOut(current, card.id, now, 'after-retry')!.put![0]!
    expect(done.schedule).toEqual(card.schedule)
    expect(done.playOut?.second).toBe('after-retry')
    expect(selectExercises([done], now)).toEqual([])
    expect(finishPlayOut({ ...empty, cards: [done] }, card.id, now, 'shown')).toBeNull()
    expect(mergeDeckBackup(current, { cards: [done] }).cards[0]?.playOut?.second).toBe('after-retry')
    expect(mergeDeckBackup({ ...empty, removed: [card.id] }, current).cards).toHaveLength(0)
  })

  it('ignores malformed extra data without discarding a legacy card', () => {
    const card = readDeckCard({ ...example, playOut: { ...record, version: 2 }, context: { moves: ['bad'] } })
    expect(card?.id).toBe(example.id)
    expect(card?.playOut).toBeUndefined()
    expect(card?.context).toBeUndefined()
  })
})

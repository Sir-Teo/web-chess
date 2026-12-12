import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { lowClockThresholdMs, readInsightGame, sideOf, summarizeInsights, type InsightGame } from './insights'
import { openingKey, type OpeningInfo } from './openingTable'
import { parsePgnMoveTree } from './pgn'
import { mainLineNodes } from './reviewedGame'
import { game, savedReviewOf as saved } from './savedReviewFixture'

const TABLE: Record<string, OpeningInfo> = (() => {
  const board = new Chess()
  const table: Record<string, OpeningInfo> = {}
  for (const [san, info] of [['e4', null], ['e5', null], ['Nf3', null], ['Nc6', null], ['Bb5', { eco: 'C60', name: 'Ruy Lopez' }], ['a6', { eco: 'C70', name: 'Ruy Lopez: Morphy Defense' }]] as const) {
    board.move(san)
    if (info) table[openingKey(board.fen())] = info
  }
  return table
})()

describe('whose game it is', () => {
  it('finds your side by name, accents and all, and leaves out games that are not, or are both', () => {
    expect(sideOf({ White: 'Ann', Black: 'Bob' }, ['ann'])).toEqual({ kind: 'yours', side: 'w' })
    expect(sideOf({ White: 'Ann', Black: 'José' }, ['josé'])).toEqual({ kind: 'yours', side: 'b' })
    expect(sideOf({ White: 'Ann', Black: 'José' }, ['Jose'])).toEqual({ kind: 'not-yours' })
    expect(sideOf({ White: 'Ann', Black: 'Ann' }, ['Ann'])).toEqual({ kind: 'both' })
    expect(sideOf({ White: '?', Black: 'Bob' }, ['?'])).toEqual({ kind: 'not-yours' })
  })

  it('calls under a tenth of a bullet clock, or half a minute of a long one, little time', () => {
    expect(lowClockThresholdMs(60_000)).toBe(10_000)
    expect(lowClockThresholdMs(180_000)).toBe(27_000)
    expect(lowClockThresholdMs(600_000)).toBe(30_000)
  })
})

describe('one reviewed game, read for Insights', () => {
  it('reads your costly moves, the clock you had, your result and the opening', async () => {
    const review = await saved(game('Ann', 'Bob', '0-1', 'https://lichess.org/a1'), 'r1')
    const read = readInsightGame(review, ['Ann'], TABLE)!
    expect(read).toMatchObject({ reviewId: 'r1', side: 'w', result: 'loss', title: 'Ann vs Bob · 2026.12.03', playedOn: '2026.12.03' })
    expect(read.opening).toEqual({ eco: 'C70', name: 'Ruy Lopez: Morphy Defense', family: 'Ruy Lopez' })
    const lurch = read.costly.find(move => move.ply === 13)
    expect(lurch).toMatchObject({ moveLabel: '7. Bb3', lowClock: true })
    expect(['mistake', 'blunder']).toContain(lurch?.label)
    expect(lurch?.fen).toBe(mainLineNodes(parsePgnMoveTree(review.pgn))[12]!.fen)
    // White's clock is known before moves 2 to 8; the last two of those were under 27 seconds.
    expect(read.clock).toEqual({ moves: 7, lowMoves: 2 })
    expect(read.moves).toBe(10)
    expect(Object.values(read.phases).reduce((sum, phase) => sum + phase!.moves, 0)).toBe(10)
    // The first moves are in the book, which the table says.
    expect(read.costly.every(move => move.ply > 6)).toBe(true)
  })

  it('reads the same game from Black’s side, and leaves out a game that is not yours', async () => {
    const review = await saved(game('Ann', 'Bob', '0-1', 'https://lichess.org/a2'), 'r2')
    const black = readInsightGame(review, ['bob'], null)!
    expect(black).toMatchObject({ side: 'b', result: 'win', opening: null })
    expect(black.costly.some(move => move.ply === 13)).toBe(false)
    expect(readInsightGame(review, ['Carol'], null)).toBeNull()
  })
})

describe('Insights over several games', () => {
  it('finds a position you went wrong in twice, your record, openings, weakest phase and the clock', async () => {
    const games: InsightGame[] = []
    games.push(readInsightGame(await saved(game('Ann', 'Bob', '0-1', 'https://lichess.org/b1'), 'g1'), ['Ann'], TABLE)!)
    games.push(readInsightGame(await saved(game('Ann', 'Carol', '1/2-1/2', 'https://lichess.org/b22', '2026.12.04'), 'g2'), ['Ann'], TABLE)!)
    games.push(readInsightGame(await saved(game('Dave', 'Ann', '0-1', 'https://lichess.org/b333', '2026.12.05'), 'g3'), ['Ann'], TABLE)!)
    const insights = summarizeInsights(games, 4)
    expect(insights).toMatchObject({ games: 3, notYours: 4, record: { win: 1, draw: 1, loss: 1 } })
    expect(insights.openings).toHaveLength(1)
    expect(insights.openings[0]).toMatchObject({ family: 'Ruy Lopez', eco: 'C70', games: 3, score: 0.5 })
    // Newest first, so the drill-down opens the latest time.
    expect(insights.openings[0]!.list).toEqual([
      { reviewId: 'g3', title: 'Dave vs Ann · 2026.12.05', result: 'win' },
      { reviewId: 'g2', title: 'Ann vs Carol · 2026.12.04', result: 'draw' },
      { reviewId: 'g1', title: 'Ann vs Bob · 2026.12.03', result: 'loss' },
    ])

    const repeat = insights.repeats.find(entry => entry.moves.some(move => move.ply === 13))!
    expect(repeat.games).toBe(2)
    expect(repeat.moves.map(move => move.reviewId)).toEqual(['g2', 'g1'])
    expect(repeat.moves[0]).toMatchObject({ moveLabel: '7. Bb3', title: 'Ann vs Carol · 2026.12.04' })

    expect(insights.phases.length).toBeGreaterThan(0)
    expect(insights.phases.reduce((sum, phase) => sum + phase.moves, 0)).toBe(30)
    expect(insights.clock).toMatchObject({ games: 3 })
    expect(insights.clock!.lowCostly).toBeGreaterThanOrEqual(2)
  })

  it('weighs each phase by your moves in it, names the weakest, and splits costly moves by the clock', () => {
    type Move = InsightGame['costly'][number]
    const move = (ply: number, label: Move['label'], lowClock?: boolean, phase: Move['phase'] = 'endgame'): Move => ({
      ply, fen: `fen${ply} w - - 0 1`, label, moveLabel: `${ply}.`, phase, ...(lowClock === undefined ? {} : { lowClock }),
    })
    const base = { title: 't', side: 'w' as const, result: null, opening: null, accuracy: 80, moves: 40, playedOn: '' }
    const games: InsightGame[] = [
      { ...base, reviewId: 'a', finishedAt: 1, clock: { moves: 30, lowMoves: 5 },
        phases: { opening: { accuracy: 90, moves: 10, costly: 0 }, endgame: { accuracy: 60, moves: 30, costly: 3 } },
        costly: [move(41, 'blunder', true), move(43, 'mistake', true), move(45, 'inaccuracy', false)] },
      { ...base, reviewId: 'b', finishedAt: 2, clock: null,
        phases: { opening: { accuracy: 70, moves: 10, costly: 1 }, endgame: { accuracy: 90, moves: 10, costly: 0 } },
        costly: [move(9, 'inaccuracy', undefined, 'opening')] },
    ]
    const insights = summarizeInsights(games)
    expect(insights.phases.map(phase => [phase.phase, phase.games, phase.moves, phase.costly])).toEqual([['opening', 2, 20, 1], ['endgame', 2, 40, 3]])
    expect(insights.phases[0]!.accuracy).toBe(80)
    expect(insights.phases[1]!.accuracy).toBe(67.5)
    expect(insights.weakest).toBe('endgame')
    // The worst first; among equals, the newest game first.
    expect(insights.phases[1]!.examples.map(move => [move.reviewId, move.label])).toEqual([['a', 'blunder'], ['a', 'mistake'], ['a', 'inaccuracy']])
    expect(insights.phases[0]!.examples).toEqual([{ reviewId: 'b', title: 't', ply: 9, moveLabel: '9.', label: 'inaccuracy' }])
    // Only the game with clocks counts, and a move without a clock reading is in neither half.
    expect(insights.clock).toEqual({ games: 1, lowMoves: 5, lowCostly: 2, otherMoves: 25, otherCostly: 1 })
    // One phase to compare is no comparison.
    expect(summarizeInsights([games[1]!].map(game => ({ ...game, phases: { opening: game.phases.opening } }))).weakest).toBeNull()
  })

  it('puts the newest game played first, whenever it was reviewed, and undated games last', () => {
    const at = (reviewId: string, playedOn: string, finishedAt: number): InsightGame => ({
      reviewId, title: reviewId, side: 'w', result: 'loss', opening: { eco: 'C41', name: 'Philidor Defense', family: 'Philidor Defense' },
      accuracy: 70, moves: 10, phases: {}, costly: [], clock: null, playedOn, finishedAt,
    })
    // Reviewed newest game first, as the background list does.
    const insights = summarizeInsights([
      at('dec4', '2026.12.04', 1), at('dec3-evening', '2026.12.03 20:00:00', 2), at('dec3-morning', '2026.12.03 09:00:00', 3),
      at('undated-later', '', 5), at('undated', '', 4),
    ])
    expect(insights.openings[0]!.list.map(game => game.reviewId)).toEqual(['dec4', 'dec3-evening', 'dec3-morning', 'undated-later', 'undated'])
  })

  it('says nothing it cannot back: no games, no weakest phase, no clock', () => {
    expect(summarizeInsights([])).toEqual({
      games: 0, notYours: 0, record: { win: 0, draw: 0, loss: 0 }, accuracy: null, phases: [], weakest: null,
      openings: [], repeats: [], clock: null,
    })
  })
})

it('does not rank two phases displaying the same accuracy', () => {
  const game: InsightGame = {
    reviewId: 'tie', title: '', side: 'w', result: null, opening: null, accuracy: 74,
    moves: 100, costly: [], clock: null, playedOn: '', finishedAt: 1,
    phases: { middleGame: { accuracy: 74.012, moves: 50, costly: 5 }, endgame: { accuracy: 73.983, moves: 50, costly: 6 } },
  }
  expect(summarizeInsights([game]).weakest).toBeNull()
})

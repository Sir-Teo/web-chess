import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ReviewRow } from '../engine/analysis'
import { deckQueue, type DeckCard } from '../engine/mistakeDeck'
import { chanceOf, mistakeText, shareText, trickCandidates } from './humanInsights'
import { humanInstalled, predictHuman } from './humanModel'
import { drawMove, gameFens, humanOpponentMove } from './humanOpponent'
import { parseHumanSettings, readHumanSettings } from './humanSettings'
import { mistakeLikelihood } from './mistakeLikelihood'

vi.mock('./humanModel', () => ({ humanInstalled: vi.fn(), predictHuman: vi.fn() }))
vi.mock('./humanSettings', async original => ({
  ...await original<typeof import('./humanSettings')>(), readHumanSettings: vi.fn(),
}))

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
const MOVES = [{ uci: 'e2e4', chance: 0.6 }, { uci: 'd2d4', chance: 0.3 }, { uci: 'g2g4', chance: 0.1 }]

beforeEach(() => {
  vi.mocked(humanInstalled).mockResolvedValue(true)
  vi.mocked(predictHuman).mockResolvedValue(MOVES)
  vi.mocked(readHumanSettings).mockReturnValue({ level: 1300, opponent: true })
})

describe('the opponent that plays like a person', () => {
  it('draws moves as often as the model expects them, and the likelier ones more often when sharper', () => {
    const count = (sharpness: number) => {
      let habits = 0
      for (let step = 0; step < 1000; step += 1) if (drawMove(MOVES, sharpness, () => (step + 0.5) / 1000) === 'e2e4') habits += 1
      return habits
    }
    expect(count(1)).toBe(600)
    expect(count(2)).toBeGreaterThan(750)
    expect(drawMove([], 1)).toBeNull()
  })

  it('gives the model the game so far, and the position alone when the history does not play', () => {
    const after = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1'
    expect(gameFens(after, { rootFen: START, moves: ['e2e4'] })).toEqual([START, after])
    expect(gameFens(after, { rootFen: START, moves: ['e2e5'] })).toEqual([after])
  })

  it('leaves the move to Stockfish when off, not installed, failing or late', async () => {
    expect(await humanOpponentMove(START, 0, undefined, 200)).toMatch(/^(e2e4|d2d4|g2g4)$/)
    vi.mocked(predictHuman).mockReturnValueOnce(new Promise(() => {}))
    expect(await humanOpponentMove(START, 0, undefined, 0)).toBeNull()
    vi.mocked(predictHuman).mockRejectedValueOnce(new Error('damaged'))
    expect(await humanOpponentMove(START, 1, undefined, 200)).toBeNull()
    vi.mocked(humanInstalled).mockResolvedValueOnce(false)
    expect(await humanOpponentMove(START, 1, undefined, 200)).toBeNull()
    vi.mocked(readHumanSettings).mockReturnValue({ level: 1300, opponent: false })
    expect(await humanOpponentMove(START, 1, undefined, 200)).toBeNull()
  })
})

describe('what the model adds to a review', () => {
  const row = (ply: number, quality: string, confidence = 'standard') =>
    ({ ply, quality, confidence, uci: 'e2e4', san: 'e4' }) as unknown as ReviewRow

  it('takes a sound move answered by a serious mistake as possibly tricky, when both were searched', () => {
    const plies = (rows: ReviewRow[]) => trickCandidates(rows).map(trick => trick.row.ply)
    expect(plies([row(1, 'best'), row(2, 'blunder'), row(3, 'good'), row(4, 'inaccuracy')])).toEqual([1])
    expect(plies([row(1, 'inaccuracy'), row(2, 'mistake')])).toEqual([])
    expect(plies([row(1, 'best', 'low'), row(2, 'mistake')])).toEqual([])
  })

  it('says how many would play it, in round numbers and as an estimate', () => {
    expect(mistakeText(MOVES, 'e2e4', 'd2d4', 1500))
      .toBe('About 60% of players rated 1500 would play this and about 30% would find the best move, by Maia’s estimate.')
    expect(mistakeText(MOVES, 'a2a3', undefined, 1100)).toBe('Fewer than 1% of players rated 1100 would play this, by Maia’s estimate.')
    expect(shareText(0.004)).toBe('fewer than 1%')
    expect(chanceOf(MOVES, undefined)).toBe(0)
  })
})

describe('the order of new mistakes', () => {
  const card = (id: string, playedUci: string, label: DeckCard['label'], loss?: number) => ({
    id, fen: START, playedUci, label, games: [], addedAt: 0, schedule: null, introducedOn: null,
    context: loss === undefined ? undefined : { root: START, moves: [], ply: 1, loss },
  }) as unknown as DeckCard
  const deck = [card('slip', 'g2g4', 'blunder', 40), card('habit', 'e2e4', 'mistake', 15), card('rare', 'a2a3', 'blunder', 60)]

  it('puts what players at the level do most, and pay most for, first', async () => {
    const likelihood = await mistakeLikelihood(deck)
    expect(likelihood).toEqual(new Map([['slip', 0.1], ['habit', 0.6], ['rare', 0]]))
    expect(deckQueue(deck, 0, 8, likelihood).fresh.map(({ id }) => id)).toEqual(['habit', 'slip', 'rare'])
    expect(deckQueue(deck, 0).fresh.map(({ id }) => id)).toEqual(['slip', 'rare', 'habit'])
  })

  it('keeps the usual order without the model', async () => {
    vi.mocked(predictHuman).mockRejectedValueOnce(new Error('damaged'))
    expect(await mistakeLikelihood(deck)).toBeUndefined()
    vi.mocked(humanInstalled).mockResolvedValueOnce(false)
    expect(await mistakeLikelihood(deck)).toBeUndefined()
  })
})

it('reads damaged settings as the defaults', () => {
  for (const text of [null, '', '{', 'null', '{"level":1234,"opponent":"yes"}']) {
    expect(parseHumanSettings(text)).toEqual({ level: 1500, opponent: false })
  }
  expect(parseHumanSettings('{"level":1900,"opponent":true}')).toEqual({ level: 1900, opponent: true })
})

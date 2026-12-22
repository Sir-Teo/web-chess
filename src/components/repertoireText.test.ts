import { describe, expect, it } from 'vitest'
import type { RepertoirePosition } from '../engine/repertoire'
import type { OpeningReport } from '../engine/repertoireReview'
import { anyOf, gamesAddedText, openingReportText, scoreText, yourMoveText } from './repertoireText'

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
const position = (extra: Partial<RepertoirePosition>): RepertoirePosition => ({
  id: 'w|x', side: 'w', fen: START, ply: 0, path: [], yours: true, games: 10, left: 0, leftAt: null,
  choice: { uci: 'e2e4', san: 'e4', origin: 'games' },
  moves: [{ uci: 'e2e4', san: 'e4', fenAfter: '', games: 8, wins: 4, draws: 2, losses: 2, book: false, accepted: true, costly: false }], ...extra,
})
const report = (kind: OpeningReport['departure']['kind'], extra: Partial<OpeningReport> = {}): OpeningReport => ({
  side: 'w', games: 9, left: 1, asked: true, ...extra,
  departure: { kind, ply: 5, fen: START.replace('0 1', '0 3'), playedUci: 'd2d4', playedSan: 'd4', expected: ['Bc4', 'Bb5'] },
})

describe('what is said about your openings', () => {
  it('says how sure your move is, and where it comes from', () => {
    expect(yourMoveText(position({}))).toBe('You play e4 here most: 8 of 10 games.')
    expect(yourMoveText(position({ games: 8 }))).toBe('You play e4 here every time: 8 games.')
    expect(yourMoveText(position({ left: 2, choice: { uci: 'd2d4', san: 'd4', origin: 'chosen' } })))
      .toBe('d4 is your move here, by your choice. You played something else in 2 of 10 games.')
    expect(yourMoveText(position({ choice: null, games: 1 }))).toContain('once')
    expect(yourMoveText(position({ choice: null, games: 0 }))).toBe('You have no move here yet.')
  })

  it('names who left first', () => {
    expect(openingReportText(report('you'))).toEqual({ title: 'You left your repertoire with 3. d4.', detail: 'Your move here is Bc4 or Bb5.' })
    expect(openingReportText(report('you', { left: 3 })).detail).toContain('left it here in 3 of 9 games')
    expect(openingReportText(report('they')).title).toBe('Your opponent left first, with 3. d4.')
    expect(openingReportText(report('end')).title).toBe('You played your repertoire to its end, move 3.')
    expect(openingReportText(report('inside')).title).toBe('You stayed in your repertoire.')
  })

  it('counts what was added and what was left out', () => {
    expect(gamesAddedText({ added: 200, known: 0, notYours: 0, unread: 0 })).toBe('Added 200 games.')
    expect(gamesAddedText({ added: 0, known: 1, notYours: 2, unread: 1 }))
      .toBe('No new games. 1 game was already in your repertoire; 2 games without your name were left out; 1 game from another start or variant was left out.')
    expect(anyOf(['a', 'b', 'c'])).toBe('a, b or c')
    expect(scoreText({ wins: 4, draws: 2, losses: 2 })).toBe('scored 63%')
    expect(scoreText({ wins: 0, draws: 0, losses: 0 })).toBeNull()
  })
})

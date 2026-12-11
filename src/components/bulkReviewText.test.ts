import { describe, expect, it } from 'vitest'
import { planBulkQueue } from '../engine/bulkReview'
import { startedText } from './bulkReviewText'

const game = (black: string, moves = '1. e4 e5 2. Nf3 Nc6 *') => `[White "Ann"]\n[Black "${black}"]\n\n${moves}`

const started = (pgns: string[], room: number, reviewed: string[] = []) => ({
  ...planBulkQueue({ pgns, source: 'lichess', name: 'ann', depth: 12, now: 1, id: 'q', reviewed: new Set(reviewed) }),
  room,
})

describe('what starting a list says', () => {
  it('counts the games to review', () => {
    expect(startedText(started([game('Bob'), game('Carol')], 200))).toBe('2 games to review.')
    expect(startedText(started([game('Bob')], 200))).toBe('1 game to review.')
  })

  it('says what it left out and why', () => {
    const repeat = started([game('Bob'), game('Bob')], 200)
    expect(startedText(repeat)).toBe('1 game to review. 1 repeat left out.')
    const many = started(Array.from({ length: 52 }, (_, index) => game(`P${index}`)), 200)
    expect(startedText(many)).toBe('50 games to review. Only the first 50 games are taken.')
  })

  it('warns when saved reviews will fill before the list ends', () => {
    expect(startedText(started([game('Bob'), game('Carol')], 1)))
      .toBe('2 games to review. Saved reviews has room for 1 more review; the list pauses when it is full.')
    expect(startedText(started([game('Bob')], 0)))
      .toBe('1 game to review. Saved reviews is full: delete some saved reviews, then resume.')
  })

  it('says when there is nothing new', () => {
    const key = JSON.stringify(['rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', 'e2e4', 'e7e5', 'g1f3', 'b8c6'])
    expect(startedText(started([game('Bob')], 200, [key]))).toBe('Nothing new to review. 1 game was already reviewed.')
  })
})

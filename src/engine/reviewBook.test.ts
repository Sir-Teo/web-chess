import { describe, expect, it } from 'vitest'
import {
  REVIEW_BOOK_VISIBLE_LIMIT,
  describeReviewBook,
  reviewBookAwaitsToken,
  reviewBookRowReading,
  summarizeReviewBook,
  type ReviewBookRow,
  type ReviewBookStatus,
} from './reviewBook'

const row = (ply: number, status: ReviewBookStatus, extra: Partial<ReviewBookRow> = {}): ReviewBookRow => ({
  ply,
  sideToMove: ply % 2 === 1 ? 'w' : 'b',
  san: `m${ply}`,
  uci: `u${ply}`,
  status,
  ...extra,
})

describe('summarizeReviewBook', () => {
  it('counts each status and finds the first novelty', () => {
    const rows = [
      row(1, 'in-book', { popularityPct: 40 }),
      row(2, 'in-book', { popularityPct: 12.5 }),
      row(3, 'out-of-book', { popularityPct: 0 }),
      row(4, 'after-novelty'),
      row(5, 'after-novelty'),
      row(6, 'loading'),
      row(7, 'error'),
      row(8, 'auth-required'),
      row(9, 'unknown'),
    ]
    expect(summarizeReviewBook(rows)).toEqual({
      inBook: 2,
      outOfBook: 1,
      loading: 1,
      afterNovelty: 2,
      authRequired: 1,
      failed: 1,
      firstOutOfBook: rows[2],
    })
  })

  it('has no novelty for a line still in book', () => {
    expect(summarizeReviewBook([row(1, 'in-book')]).firstOutOfBook).toBeNull()
    expect(summarizeReviewBook([])).toMatchObject({ inBook: 0, outOfBook: 0, firstOutOfBook: null })
  })
})

describe('reviewBookAwaitsToken', () => {
  it('is true only when every listed row waits for a token', () => {
    expect(reviewBookAwaitsToken([])).toBe(false)
    expect(reviewBookAwaitsToken([row(1, 'auth-required'), row(2, 'auth-required')])).toBe(true)
    expect(reviewBookAwaitsToken([row(1, 'auth-required'), row(2, 'in-book')])).toBe(false)
  })

  it('looks only at the rows the card lists', () => {
    const rows = Array.from({ length: REVIEW_BOOK_VISIBLE_LIMIT }, (_, index) => row(index + 1, 'auth-required'))
    expect(reviewBookAwaitsToken([...rows, row(REVIEW_BOOK_VISIBLE_LIMIT + 1, 'in-book')])).toBe(true)
  })
})

describe('reviewBookRowReading', () => {
  it('says what each status means', () => {
    expect(reviewBookRowReading(row(1, 'in-book', { popularityPct: 12.345 }))).toBe('12.3%')
    expect(reviewBookRowReading(row(1, 'in-book'))).toBe('n/a')
    expect(reviewBookRowReading(row(1, 'out-of-book', { popularityPct: 0 }))).toBe('Novelty')
    expect(reviewBookRowReading(row(1, 'loading'))).toBe('...')
    expect(reviewBookRowReading(row(1, 'auth-required'))).toBe('Token')
    expect(reviewBookRowReading(row(1, 'error'))).toBe('Error')
    expect(reviewBookRowReading(row(1, 'after-novelty'))).toBe('After novelty')
    expect(reviewBookRowReading(row(1, 'unknown'))).toBe('n/a')
  })
})

describe('describeReviewBook', () => {
  it('names only the counts that are not zero beyond in and out of book', () => {
    const summary = summarizeReviewBook([row(1, 'in-book'), row(2, 'out-of-book')])
    expect(describeReviewBook(2, summary)).toBe('First 2 plies · In book 1 · Out of book 1')
    expect(describeReviewBook(1, summarizeReviewBook([row(1, 'in-book')]))).toBe('First 1 ply · In book 1 · Out of book 0')
  })

  it('adds what is still checking, after the novelty, missing a token or failed', () => {
    const summary = summarizeReviewBook([
      row(1, 'loading'), row(2, 'after-novelty'), row(3, 'auth-required'), row(4, 'error'),
    ])
    expect(describeReviewBook(4, summary)).toBe(
      'First 4 plies · In book 0 · Out of book 0 · checking 1 · after novelty 1 · token needed · book unavailable',
    )
  })
})

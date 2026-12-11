import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { ReviewBookCard } from './ReviewBookCard'
import { REVIEW_BOOK_VISIBLE_LIMIT, type ReviewBookRow, type ReviewBookStatus } from '../engine/reviewBook'

const row = (ply: number, status: ReviewBookStatus, extra: Partial<ReviewBookRow> = {}): ReviewBookRow => ({
  ply, sideToMove: ply % 2 === 1 ? 'w' : 'b', san: `m${ply}`, uci: `u${ply}`, status, ...extra,
})

function render(rows: ReviewBookRow[], error: string | null = null) {
  return renderToStaticMarkup(
    <ReviewBookCard rows={rows} prefixLength={rows.length} error={error} onOpenOpeningIntel={() => {}} />,
  ).replaceAll('<!-- -->', '')
}

describe('ReviewBookCard', () => {
  it('names the first novelty and lists each ply with its reading', () => {
    const html = render([row(1, 'in-book', { popularityPct: 55 }), row(2, 'out-of-book', { popularityPct: 0 }), row(3, 'after-novelty')])
    expect(html).toContain('First 3 plies · In book 1 · Out of book 1 · after novelty 1')
    expect(html).toContain('First novelty: ply 2 (m2)')
    expect(html.match(/class="review-book-row [\w-]+"><span>#\d+<\/span><strong>\w+<\/strong><span>[^<]+<\/span>/g)).toEqual([
      'class="review-book-row in-book"><span>#1</span><strong>m1</strong><span>55.0%</span>',
      'class="review-book-row out-of-book"><span>#2</span><strong>m2</strong><span>Novelty</span>',
      'class="review-book-row after-novelty"><span>#3</span><strong>m3</strong><span>After novelty</span>',
    ])
  })

  it('lists at most the visible limit', () => {
    const rows = Array.from({ length: REVIEW_BOOK_VISIBLE_LIMIT + 3 }, (_, index) => row(index + 1, 'in-book', { popularityPct: 10 }))
    expect(render(rows).match(/class="review-book-row /g)).toHaveLength(REVIEW_BOOK_VISIBLE_LIMIT)
  })

  it('asks for a token once, and leaves out a list that would say Token on every line', () => {
    const html = render([row(1, 'auth-required'), row(2, 'auth-required')])
    expect(html).toContain('token needed')
    expect(html).toContain('Open Opening Intel')
    expect(html).not.toContain('review-book-list')
  })

  it('shows the lookup error only when a row failed', () => {
    expect(render([row(1, 'error')], 'Explorer is rate limited')).toContain('Book lookup: Explorer is rate limited')
    expect(render([row(1, 'loading')], 'Explorer is rate limited')).not.toContain('Book lookup')
  })
})

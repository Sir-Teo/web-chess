import { useMemo } from 'react'
import {
  REVIEW_BOOK_VISIBLE_LIMIT,
  describeReviewBook,
  reviewBookAwaitsToken,
  reviewBookRowReading,
  summarizeReviewBook,
  type ReviewBookRow,
} from '../engine/reviewBook'
import { IconBarChart, IconSearch } from './icons'

type Props = {
  /** The rows of the side the review is filtered to. */
  rows: readonly ReviewBookRow[]
  /** How many plies of the line were looked up. */
  prefixLength: number
  error: string | null
  onOpenOpeningIntel: () => void
}

/**
 * Where the reviewed line left the opening book (`reviewBook.ts`).
 *
 * Pro view only, like Opening Intel and Cloud Eval on the Analyze tab, and for
 * the same reason: it is a Lichess explorer panel that needs a personal API
 * token, and Coach view never offers the token field.
 */
export function ReviewBookCard({ rows, prefixLength, error, onOpenOpeningIntel }: Props) {
  const summary = useMemo(() => summarizeReviewBook(rows), [rows])
  return (
    <div className="opening-intel-card review-book-card">
      <h3><span className="section-icon"><IconSearch /></span> Book vs Engine</h3>
      <p className="panel-copy small command-summary">{describeReviewBook(prefixLength, summary)}</p>
      {error && summary.failed > 0 && (
        <p className="panel-copy small error-copy">Book lookup: {error}</p>
      )}
      {summary.firstOutOfBook && (
        <p className="panel-copy small">
          First novelty: ply {summary.firstOutOfBook.ply} ({summary.firstOutOfBook.san})
        </p>
      )}
      {summary.authRequired > 0 && (
        <>
          <p className="panel-copy small warning-copy">
            Add a session-only Lichess token in Pro Opening Intel to compare the line against cloud book stats.
          </p>
          <button type="button" className="review-book-token-btn" onClick={onOpenOpeningIntel}>
            <span className="btn-icon"><IconBarChart /></span>
            Open Opening Intel
          </button>
        </>
      )}
      {!reviewBookAwaitsToken(rows) && (
        <div className="review-book-list">
          {rows.slice(0, REVIEW_BOOK_VISIBLE_LIMIT).map(row => (
            <div key={`${row.ply}-${row.uci}`} className={`review-book-row ${row.status}`}>
              <span>#{row.ply}</span>
              <strong>{row.san}</strong>
              <span>{reviewBookRowReading(row)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

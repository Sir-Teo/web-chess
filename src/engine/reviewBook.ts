/**
 * The Review tab's "Book vs Engine" card: where the reviewed line left the
 * opening book, read from the explorer answers already cached for its first
 * plies (`App.tsx` builds the rows; `ReviewBookCard.tsx` shows them).
 */

export type ReviewBookStatus =
  | 'in-book'
  | 'out-of-book'
  | 'after-novelty'
  | 'loading'
  | 'auth-required'
  | 'error'
  | 'unknown'

export type ReviewBookRow = {
  ply: number
  sideToMove: 'w' | 'b'
  san: string
  uci: string
  status: ReviewBookStatus
  games?: number
  popularityPct?: number
}

export type ReviewBookSummary = {
  inBook: number
  outOfBook: number
  loading: number
  afterNovelty: number
  authRequired: number
  failed: number
  firstOutOfBook: ReviewBookRow | null
}

/** How many plies the card lists; the summary line counts all of them. */
export const REVIEW_BOOK_VISIBLE_LIMIT = 14

export function summarizeReviewBook(rows: readonly ReviewBookRow[]): ReviewBookSummary {
  const count = (status: ReviewBookStatus) => rows.filter(row => row.status === status).length
  return {
    inBook: count('in-book'),
    outOfBook: count('out-of-book'),
    loading: count('loading'),
    afterNovelty: count('after-novelty'),
    authRequired: count('auth-required'),
    failed: count('error'),
    firstOutOfBook: rows.find(row => row.status === 'out-of-book') ?? null,
  }
}

/**
 * Whether every listed row is waiting for a token. The list then says "Token"
 * on every line, after the summary, the explanation and the button have each
 * said it once, so the card leaves it out.
 */
export function reviewBookAwaitsToken(rows: readonly ReviewBookRow[]): boolean {
  return rows.length > 0
    && rows.slice(0, REVIEW_BOOK_VISIBLE_LIMIT).every(row => row.status === 'auth-required')
}

/** What a listed row says in its last column. */
export function reviewBookRowReading(row: ReviewBookRow): string {
  switch (row.status) {
    case 'in-book': return typeof row.popularityPct === 'number' ? `${row.popularityPct.toFixed(1)}%` : 'n/a'
    case 'out-of-book': return 'Novelty'
    case 'loading': return '...'
    case 'auth-required': return 'Token'
    case 'error': return 'Error'
    case 'after-novelty': return 'After novelty'
    case 'unknown': return 'n/a'
  }
}

/** The card's one-line summary, after "First N plies". */
export function describeReviewBook(prefixLength: number, summary: ReviewBookSummary): string {
  return `First ${prefixLength} ${prefixLength === 1 ? 'ply' : 'plies'} · In book ${summary.inBook} · Out of book ${summary.outOfBook}`
    + (summary.loading > 0 ? ` · checking ${summary.loading}` : '')
    + (summary.afterNovelty > 0 ? ` · after novelty ${summary.afterNovelty}` : '')
    + (summary.authRequired > 0 ? ' · token needed' : '')
    + (summary.failed > 0 ? ' · book unavailable' : '')
}

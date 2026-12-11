import { rankCriticalMoments, type ReviewRow } from './analysis'
import type { CoachNote } from './coachNotes'
import { isReviewFault } from './reviewNavigation'

/**
 * A finished review's key moments, grouped the way a reader asks about them.
 *
 * The review used to end on the game's final position with "Review Game"
 * still the first button and the costly moves in a list below the fold, so
 * the one thing a review is for -- going back to the moves that mattered --
 * was the last thing on the screen. Chess.com and Duolingo build the end of a
 * lesson around its key moments; this is the same idea with published rules:
 *
 * - **Costly moves**: the inaccuracies, mistakes and blunders, costliest
 *   first -- what Critical Moments listed. Not "mistakes", which is the name
 *   of one of the three grades it adds up, printed on a chip just above.
 * - **Missed chances**: a fault straight after the opponent's mistake or
 *   blunder, which let the chance go. Coach view's "Miss" (`coachNotes.ts`).
 * - **Good moves**: Brilliant and Great, in the order they were played.
 *
 * A moment is in one group only: a missed chance is not also listed as a
 * costly move. Stepping walks all of them in the order they were played.
 */

export type KeyMomentGroup = 'costly' | 'missed' | 'good'

export const KEY_MOMENT_GROUP_LABELS: Record<KeyMomentGroup, { one: string; many: string }> = {
  costly: { one: 'costly move', many: 'costly moves' },
  missed: { one: 'missed chance', many: 'missed chances' },
  good: { one: 'good move', many: 'good moves' },
}

export type KeyMoments = Record<KeyMomentGroup, ReviewRow[]> & {
  /** Every key moment, in the order played: what Next and Previous walk. */
  all: ReviewRow[]
  /** The faults with an engine move to find instead, in the order played: what practice asks. */
  practicable: ReviewRow[]
  /** Every moment in each group, not only the listed ones. */
  counts: Record<KeyMomentGroup, number>
}

/** How many rows each group lists. Stepping still reaches every one. */
export const KEY_MOMENTS_LISTED = 5

export function keyMoments(rows: ReviewRow[], notes: ReadonlyMap<number, CoachNote>, listed = KEY_MOMENTS_LISTED): KeyMoments {
  const faults = rows.filter(isReviewFault)
  const missed = faults.filter(row => notes.get(row.ply) === 'miss')
  const costly = faults.filter(row => notes.get(row.ply) !== 'miss')
  const good = rows.filter(row => {
    const note = notes.get(row.ply)
    return note === 'brilliant' || note === 'great'
  })
  const all = [...faults, ...good].sort((a, b) => a.ply - b.ply)
  return {
    costly: rankCriticalMoments(costly, listed),
    missed: rankCriticalMoments(missed, listed),
    good: good.slice(0, listed),
    all,
    practicable: faults.filter(row => Boolean(row.bestMove) && row.bestMove !== row.uci),
    counts: { costly: costly.length, missed: missed.length, good: good.length },
  }
}

/** "2 costly moves · 1 missed chance", naming only the groups that have any, or null for none. */
export function describeKeyMoments(moments: KeyMoments): string | null {
  const said = (['costly', 'missed', 'good'] as const)
    .filter(group => moments.counts[group] > 0)
    .map(group => {
      const count = moments.counts[group]
      return `${count} ${count === 1 ? KEY_MOMENT_GROUP_LABELS[group].one : KEY_MOMENT_GROUP_LABELS[group].many}`
    })
  return said.length ? said.join(' · ') : null
}

/**
 * Where "Next key moment" goes from the board's position.
 *
 * `boardNodeIndex` counts from the line's root, and a moment at ply *p* is
 * stood on at index *p - 1*, the position the move was played from -- as
 * `reviewNavigation.ts` does. Past the last moment, which is where a review
 * leaves the board, the answer is the first one, and `first` says so: the
 * button then reads "First key moment" rather than wrapping without a word.
 */
export function nextKeyMoment(all: ReviewRow[], boardNodeIndex: number): { row: ReviewRow; first: boolean } | null {
  if (!all.length) return null
  const next = all.find(row => row.ply - 1 > boardNodeIndex)
  return next ? { row: next, first: false } : { row: all[0]!, first: true }
}

/** The moment before the board's position; nothing wraps backwards. */
export function previousKeyMoment(all: ReviewRow[], boardNodeIndex: number): ReviewRow | null {
  for (let index = all.length - 1; index >= 0; index -= 1) {
    if (all[index]!.ply - 1 < boardNodeIndex) return all[index]!
  }
  return null
}

/** "3 of 7" when the board stands on a moment, else null. */
export function keyMomentPosition(all: ReviewRow[], boardNodeIndex: number): { index: number; total: number } | null {
  const at = all.findIndex(row => row.ply - 1 === boardNodeIndex)
  return at < 0 ? null : { index: at + 1, total: all.length }
}

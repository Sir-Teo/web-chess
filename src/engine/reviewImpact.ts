/**
 * The per-move impact text in the review list — "Lost 1.20", "No loss".
 *
 * Pure formatting, so it lives here with a test rather than in App.tsx.
 */

import { MAX_REPORTED_CENTIPAWN_LOSS, reportedCentipawnLoss, type ReviewRow } from './analysis'

/** Below this, in either direction, the move is not worth calling a change. */
const NEUTRAL_BAND_CP = 10

export function reviewImpactLabel(deltaCp: number | undefined): string {
  if (typeof deltaCp !== 'number' || !Number.isFinite(deltaCp)) return 'Queued'
  if (deltaCp >= NEUTRAL_BAND_CP) {
    // Bounded the same way the loss is: a mate sentinel would otherwise read as
    // a gain of ninety pawns.
    const gain = Math.min(MAX_REPORTED_CENTIPAWN_LOSS, deltaCp)
    return `Gain +${(gain / 100).toFixed(2)}${gain < deltaCp ? '+' : ''}`
  }
  if (deltaCp >= -NEUTRAL_BAND_CP) return 'No loss'
  const loss = reportedCentipawnLoss(deltaCp)
  // The trailing "+" says the real figure is off this scale, which is what a
  // forced mate is — rather than quietly showing a bound as though measured.
  return `Lost ${(loss / 100).toFixed(2)}${loss < -deltaCp ? '+' : ''}`
}

/**
 * What a move of the review cost. A move that lets the opponent mate has no
 * cost in pawns: "Lost 10.00+" beside "Inaccuracy" read as a wrong grade, when
 * the game was already lost and the mate is the news.
 */
export function moveImpactLabel(row: Pick<ReviewRow, 'deltaCp' | 'allowsMateIn'>): string {
  return row.allowsMateIn ? `Allows mate in ${row.allowsMateIn}` : reviewImpactLabel(row.deltaCp)
}

/** Below this chance of winning, in percent, the game was already going the other way. */
const LOSING_WIN_PERCENT = 15

/**
 * Said beside the grade of such a move, because the grade alone looks wrong:
 * grades measure the winning chances a move gave up, and there were few left.
 */
export function alreadyLosing(row: Pick<ReviewRow, 'allowsMateIn' | 'quality' | 'winPercentBefore'>): boolean {
  return Boolean(row.allowsMateIn) && row.quality !== 'blunder'
    && row.winPercentBefore !== undefined && row.winPercentBefore < LOSING_WIN_PERCENT
}

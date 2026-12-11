import type { AccuracySummary } from './analysis'

/**
 * Sentences for the Review tab's figures (`ReviewReport.tsx`), kept apart from
 * the component so they can be tested without rendering it.
 */

/**
 * What the accuracy figures still wait for, or nothing once they are final.
 * Before anything is scored, "still need deeper evaluation" would describe a
 * review that has not begun.
 */
export function pendingAccuracyNote(accuracy: Pick<AccuracySummary, 'pendingMoves' | 'evaluatedMoves'>, busy: boolean): string | null {
  const pending = accuracy.pendingMoves
  if (pending <= 0) return null
  if (accuracy.evaluatedMoves === 0 && !busy) {
    return `Review Game scores ${pending === 1 ? 'this move' : `these ${pending} moves`}.`
  }
  return `${pending} move${pending === 1 ? '' : 's'} still need${pending === 1 ? 's' : ''} deeper evaluation before accuracy is final.`
}

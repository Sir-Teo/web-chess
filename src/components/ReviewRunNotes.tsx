import { useMemo } from 'react'
import { MIN_REVIEW_GRADING_DEPTH, type EvalSnapshot } from '../engine/analysis'
import { evaluationSourceLabel } from '../engine/evaluationSource'
import { formatReviewSearch, summarizeReviewSearch } from '../engine/reviewSearchSummary'
import type { ReviewSnapshot } from '../engine/reviewSession'

type Props = {
  /** The finished or stopped review of the line on screen, if there is one. */
  report: Pick<ReviewSnapshot, 'complete' | 'reused' | 'settings'> | null
  busy: boolean
  pro: boolean
  /** The reviewed line, and the readings the report is scored from. */
  positions: ReadonlyArray<{ fen: string }>
  readings: ReadonlyMap<string, EvalSnapshot>
  /** Whether some rows were read too shallow to grade. */
  shallow: boolean
  deepenDisabled: boolean
  onDeepen: () => void
  /** Whether the reviewed line is a variation rather than the game. */
  variation: boolean
}

/**
 * What the Review tab says about the run itself: whether it finished, what
 * its searches reached, which engines scored it, and what to do when the
 * readings are too shallow to grade.
 */
export function ReviewRunNotes({ report, busy, pro, positions, readings, shallow, deepenDisabled, onDeepen, variation }: Props) {
  const shown = report !== null && !busy
  const sourceLabels = useMemo(() => pro
    ? [...new Set(positions.flatMap(node => {
        const reading = readings.get(node.fen)
        return reading ? [evaluationSourceLabel(reading)] : []
      }))]
    : [], [positions, pro, readings])
  const search = useMemo(
    () => pro && shown ? summarizeReviewSearch(positions.map(node => readings.get(node.fen))) : null,
    [positions, pro, readings, shown],
  )
  return (
    <>
      {shown && (
        <p className="panel-copy small" data-testid="review-run-summary">
          {report.complete ? 'Completed review' : 'Partial review'}
          {pro && ` · Target depth ${report.settings.depth} · ${report.reused} positions reused`}
          {!report.complete && '. Run Review Game to finish the remaining positions.'}
        </p>
      )}
      {/* What the searches reached, which the target alone does not say: the
          same target stops at different depths on different devices, and the
          builds use different nets. */}
      {search && (
        <p className="panel-copy small" data-testid="review-search-summary">
          {formatReviewSearch(search)}
        </p>
      )}
      {shown && shallow && (
        <div className="review-depth-guidance">
          <p className="panel-copy small" data-testid="review-depth-guidance">
            Scores are available. Some readings are too shallow for move grades and accuracy.
            {' '}Review at depth {MIN_REVIEW_GRADING_DEPTH} or higher to grade those moves.
          </p>
          <div className="review-report-actions">
            <button type="button" disabled={deepenDisabled} onClick={onDeepen}>
              Deepen review
            </button>
          </div>
        </div>
      )}
      {sourceLabels.length > 0 && (
        <p className="panel-copy small evaluation-source" data-testid="review-engine-source">
          {sourceLabels.length > 1 ? 'Mixed evaluation sources: ' : 'Evaluation source: '}
          {sourceLabels.join('; ')}.
        </p>
      )}
      {/* The reviewed line is the branch on the board, and when that is not the
          main line the reader has to be told -- the accuracy, the critical
          moments and the graphs are all about a line the game does not
          contain. */}
      {variation && (
        <p className="panel-copy small warning-copy" role="status">
          Reviewing the variation you are standing in, not the game's main line.
          Promote it in the move list below to make it the game.
        </p>
      )}
    </>
  )
}

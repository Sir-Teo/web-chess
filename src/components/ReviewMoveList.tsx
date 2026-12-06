import { memo, useEffect, useRef } from 'react'
import type { ReviewRow } from '../engine/analysis'
import type { GameNode } from '../hooks/useGameTree'
import { REVIEW_LABELS, reviewConfidenceLabel } from '../engine/reviewLabels'
import { reviewImpactLabel } from '../engine/reviewImpact'
import { describeClockTime, formatClockTime } from '../engine/chessClock'
import { scrollWithinContainer } from './scrollWithinContainer'
import { COACH_NOTE_LABELS, type CoachNote } from '../engine/coachNotes'

type ReviewMoveListProps = {
  rows: ReviewRow[]
  nodes: GameNode[]
  currentNodeId: string
  showEngineDetail: boolean
  hideBestMoves?: boolean
  /** Coach view's Brilliant, Great and Miss, by ply; absent in Pro view. */
  coachNotes?: ReadonlyMap<number, CoachNote> | null
  onSelectNode: (node: GameNode) => void
}

export const ReviewMoveList = memo(function ReviewMoveList({ rows, nodes, currentNodeId, showEngineDetail, hideBestMoves = false, coachNotes = null, onSelectNode }: ReviewMoveListProps) {
  const listRef = useRef<HTMLOListElement>(null)
  const visibleNodeIds = rows.map(row => nodes[row.ply]?.id ?? `ply-${row.ply}`).join('|')
  useEffect(() => {
    const list = listRef.current
    if (!list) return
    const selected = list.querySelector<HTMLElement>('[aria-current="true"]')
    if (!selected) {
      list.scrollTop = 0
      return
    }
    scrollWithinContainer(list, selected)
    // A changed filter reveals the selected move or starts at the first result.
    // New readings for the same moves must retain manual list scrolling.
  }, [currentNodeId, visibleNodeIds])

  return (
    <ol className="moves-list review-move-list" ref={listRef}>
      {rows.map(row => {
        const node = nodes[row.ply]
        const movePrefix = row.sideToMove === 'w' ? `${row.moveNumber}.` : `${row.moveNumber}...`
        const isCurrentReviewMove = node?.id === currentNodeId
        const qualityLabel = REVIEW_LABELS[row.quality]
        const impactLabel = reviewImpactLabel(row.deltaCp)
        const confidenceLabel = reviewConfidenceLabel(row.confidence, row.evalDepth)
        // Only from a search deep enough to grade the move. A row that is
        // still Pending because its reading came from the 70ms import sweep
        // was printing that sweep's choice as "Best e4" beside 1. d4 -- a
        // recommendation from evidence the review itself refuses to grade on.
        const backedByReview = row.confidence === 'standard' || row.confidence === 'deep'
        const bestMoveHint = backedByReview && row.bestMove && row.bestMove !== row.uci
          ? `Best ${row.bestMoveSan ?? row.bestMove}`
          : null
        const visibleBestMoveHint = hideBestMoves ? null : bestMoveHint
        // What the mover had left when they played it, where the game carries
        // it. Half the blunders in a real game are explained by this number and
        // by nothing in the evaluation.
        const clockLabel = typeof node?.clockMs === 'number' ? formatClockTime(node.clockMs) : null
        const coachNote = coachNotes?.get(row.ply)
        const ariaDetails = [
          qualityLabel,
          coachNote ? COACH_NOTE_LABELS[coachNote] : null,
          impactLabel,
          confidenceLabel,
          visibleBestMoveHint,
          clockLabel ? `${describeClockTime(node!.clockMs!)} left` : null,
        ].filter(Boolean).join(', ')

        return (
          <li key={`${row.ply}-${row.uci}`} className={`quality-${row.quality}`}>
            <button
              type="button"
              className={`review-move-row ${showEngineDetail ? '' : 'compact'} ${isCurrentReviewMove ? 'active' : ''}`}
              disabled={!node}
              aria-current={isCurrentReviewMove ? 'true' : undefined}
              aria-label={`Go to ${movePrefix} ${row.san}: ${ariaDetails}`}
              onClick={() => {
                if (node) onSelectNode(node)
              }}
            >
              <span className="move-index">{movePrefix}</span>
              <strong>{row.san}</strong>
              {showEngineDetail && <span className="move-uci">{row.uci}</span>}
              <span className="move-best">{visibleBestMoveHint ?? ''}</span>
              <span className="move-impact">{impactLabel}</span>
              {clockLabel && <span className="move-clock" aria-hidden="true">{clockLabel}</span>}
              {showEngineDetail && (
                <span className={`move-confidence confidence-${row.confidence}`}>
                  {confidenceLabel}
                </span>
              )}
              <span className="move-quality">
                {qualityLabel}
                {coachNote && <span className={`coach-note coach-note-${coachNote}`}>{COACH_NOTE_LABELS[coachNote]}</span>}
              </span>
            </button>
          </li>
        )
      })}
    </ol>
  )
})

import { memo, useEffect, useRef } from 'react'
import type { ReviewRow } from '../engine/analysis'
import type { GameNode } from '../hooks/useGameTree'
import { REVIEW_LABELS, reviewConfidenceLabel } from '../engine/reviewLabels'
import { reviewImpactLabel } from '../engine/reviewImpact'
import { describeClockTime, formatClockTime } from '../engine/chessClock'
import { scrollWithinContainer } from './scrollWithinContainer'
import { COACH_NOTE_LABELS, type CoachNote } from '../engine/coachNotes'

/** A comma for a screen reader, between the parts of a row's name. */
const PAUSE = <span className="visually-hidden">, </span>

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
        // Only from a search deep enough to grade the move. A row still
        // Pending on the 70ms import sweep must not recommend a move from
        // evidence the review itself refuses to grade on.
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

        return (
          <li key={`${row.ply}-${row.uci}`} className={`quality-${row.quality}`}>
            {/* Named by what it shows, in the order a listener wants it:
                the move, its grade, what it cost, how deep it was read, the
                better move and the clock. The grid places every part, so
                this order is not the layout's. The pauses and the verb are
                heard only; the clock is heard in words. */}
            <button
              type="button"
              className={`review-move-row ${showEngineDetail ? '' : 'compact'} ${isCurrentReviewMove ? 'active' : ''}`}
              disabled={!node}
              aria-current={isCurrentReviewMove ? 'true' : undefined}
              onClick={() => {
                if (node) onSelectNode(node)
              }}
            >
              <span className="visually-hidden">Go to </span>
              <span className="move-index">{movePrefix}</span>{' '}
              <strong>{row.san}</strong>
              {showEngineDetail && <span className="move-uci" aria-hidden="true">{row.uci}</span>}
              {PAUSE}
              <span className="move-quality">
                {qualityLabel}
                {coachNote && <>{PAUSE}<span className={`coach-note coach-note-${coachNote}`}>{COACH_NOTE_LABELS[coachNote]}</span></>}
              </span>
              {PAUSE}
              <span className="move-impact">{impactLabel}</span>
              {PAUSE}
              <span className={showEngineDetail ? `move-confidence confidence-${row.confidence}` : 'visually-hidden'}>
                {confidenceLabel}
              </span>
              {visibleBestMoveHint && PAUSE}
              <span className="move-best">{visibleBestMoveHint ?? ''}</span>
              {clockLabel && (
                <>
                  {PAUSE}
                  <span className="move-clock" aria-hidden="true">{clockLabel}</span>
                  <span className="visually-hidden">{describeClockTime(node!.clockMs!)} left</span>
                </>
              )}
            </button>
          </li>
        )
      })}
    </ol>
  )
})

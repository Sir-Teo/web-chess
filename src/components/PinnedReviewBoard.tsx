import { memo, type Ref } from 'react'
import type { PieceCode } from '../engine/pieceSets'
import { pieceImage, type PieceArt } from './pieceArt'
import { lastMoveSquareStyle } from '../engine/boardMarks'
import { piecesFromFen } from '../engine/fenPieces'
import type { BoardTheme } from '../engine/boardThemes'
import { REVIEW_LABELS } from '../engine/reviewLabels'
import type { ReviewLabel } from '../engine/analysis'
import './PinnedReviewBoard.css'

type Props = {
  fen: string
  orientation: 'white' | 'black'
  lastMove: { from: string; to: string } | null
  theme: BoardTheme
  /** The chosen piece set; the board's own when null or absent. */
  pieceArt?: PieceArt | null
  /** The move that led here, as the move list prints it ("17. Rd8#"). */
  moveLabel: string | null
  quality: ReviewLabel | null
  /** The costly move played from here, when the next move is one. */
  nextMoveLabel?: string | null
  nextQuality?: ReviewLabel | null
  /** Whether it rides at the top of the scroller; the caller measures room. */
  sticky?: boolean
  /** Hide pieces when Blindfold mode is on so the preview does not leak the position. */
  blindfold?: boolean
  ref?: Ref<HTMLDivElement>
}

const FILES = 'abcdefgh'
const LAST_MOVE = lastMoveSquareStyle()

/**
 * The position under review, kept in sight on a phone.
 *
 * On a phone the panel sits under the board in one scrolling column, and the
 * review is long enough that the board Next moves is off screen. This band
 * rides at the top of the Review tab, sticky, with the same position small and
 * the move that led to it.
 *
 * It is a picture, not a second board: hidden from assistive technology, which
 * has the real board and the move list, and with nothing to press. The squares
 * carry no ids, so nothing that finds the board by square finds this one.
 */
function CaptionRow({ label, quality, prefix, className }: {
  label: string | null
  quality: ReviewLabel | null
  prefix?: string
  className?: string
}) {
  const graded = quality && quality !== 'pending' ? quality : null
  return (
    <p className={className} hidden={!label}>
      <span className="pinned-review-move">
        {prefix && <span>{prefix} </span>}
        <strong>{label}</strong>
      </span>
      {graded
        ? <span className={`board-quality-pill quality-${graded}`}>{REVIEW_LABELS[graded]}</span>
        : <span className="board-quality-pill" hidden />}
    </p>
  )
}

export const PinnedReviewBoard = memo(function PinnedReviewBoard({
  fen, orientation, lastMove, theme, pieceArt = null, moveLabel, quality, nextMoveLabel = null, nextQuality = null, sticky = true, blindfold = false, ref,
}: Props) {
  const pieces = piecesFromFen(fen)
  const ranks = orientation === 'white' ? [8, 7, 6, 5, 4, 3, 2, 1] : [1, 2, 3, 4, 5, 6, 7, 8]
  const files = orientation === 'white' ? [...FILES] : [...FILES].reverse()
  return (
    <div
      ref={ref}
      className={`pinned-review-board${sticky ? ' is-sticky' : ''}`}
      data-testid="pinned-review-board"
      aria-hidden="true"
    >
      <div className="pinned-review-grid">
        {ranks.flatMap(rank => files.map(file => {
          const square = `${file}${rank}`
          // a1 is dark: file index plus rank is odd on the dark squares.
          const dark = (FILES.indexOf(file) + rank) % 2 === 1
          const piece = pieces[square]
          const moved = lastMove && (lastMove.from === square || lastMove.to === square)
          return (
            <span
              key={square}
              className="pinned-review-square"
              style={{ backgroundColor: dark ? theme.dark : theme.light, ...(moved ? LAST_MOVE : {}) }}
            >
              {!blindfold && piece && pieceImage(pieceArt, piece as PieceCode)}
            </span>
          )
        }))}
      </div>
      {/* Both rows are always laid out, empty ones hidden, so the band is the
          same height on every move: a band that grew by a line when a pill
          wrapped moved everything under it while the reader stepped. */}
      <div className="pinned-review-caption">
        <CaptionRow label={moveLabel} quality={quality} />
        <CaptionRow label={nextMoveLabel} quality={nextQuality} prefix="Next" className="pinned-review-next" />
      </div>
    </div>
  )
})

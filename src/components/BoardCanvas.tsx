import { memo } from 'react'
import type { Move, Square } from 'chess.js'
import { moveHintStyle, type BoardTheme } from '../engine/boardThemes'
import { CHECK_SQUARE_STYLE, MARK_COLORS, checkedKingSquare, lastMoveSquareStyle, selectedSquareStyle, squareMarkStyle, type SquareMarks } from '../engine/boardMarks'
import { piecesFromFen } from '../engine/fenPieces'
import type { Premove } from '../engine/premove'
import { Board, type BoardProps } from './Board'

const PREMOVE_STYLE = {
  boxShadow: `inset 0 0 0 4px ${MARK_COLORS.primary}`,
  backgroundColor: 'rgba(59, 130, 246, 0.28)',
}
const PREVIEW_STYLE = {
  boxShadow: 'inset 0 0 0 3px rgba(63, 185, 80, 0.85)',
  backgroundColor: 'rgba(63, 185, 80, 0.22)',
}
const LAST_MOVE_STYLE = lastMoveSquareStyle()
const SELECTED_STYLE = selectedSquareStyle()

type Props = Required<Pick<BoardProps,
  'position' | 'orientation' | 'arrows' | 'allowDrawingArrows' | 'allowDragging'
  | 'onPieceDrop' | 'onSquareClick' | 'onSquareMouseDown' | 'onSquareMouseUp'>>
  & Pick<BoardProps, 'pieces'> & {
    width: number
    notationFontSize: string
    theme: BoardTheme
    previewMove: string | undefined
    lastMove: Move | null
    premove: Premove | null
    markedSquares: SquareMarks
    selectedSquare: Square | null
    legalTargets: Square[]
    /** False under the blindfold, where the ring would say where the king stands. */
    showCheck: boolean
    reduceMotion: boolean
  }

/** The game's board. Only its own changes render it, not the rest of the app's. */
export const BoardCanvas = memo(function BoardCanvas({
  position, width, notationFontSize, theme, previewMove, lastMove, premove, markedSquares, selectedSquare,
  legalTargets, showCheck, reduceMotion, ...board
}: Props) {
  const pieces = legalTargets.length ? piecesFromFen(position) : {}
  const checkSquare = showCheck ? checkedKingSquare(position) : null
  return (
    <Board
      {...board}
      position={position}
      theme={theme}
      slideMs={reduceMotion ? 0 : 300}
      squareStyles={previewMove ? {
        [previewMove.slice(0, 2)]: PREVIEW_STYLE,
        [previewMove.slice(2, 4)]: PREVIEW_STYLE,
      } : {
        // Played move, premove, marks, selection and legal targets retain
        // their existing order, so the most immediate interaction wins.
        ...(lastMove ? { [lastMove.from]: LAST_MOVE_STYLE, [lastMove.to]: LAST_MOVE_STYLE } : {}),
        ...(checkSquare ? { [checkSquare]: CHECK_SQUARE_STYLE } : {}),
        ...(premove ? { [premove.from]: PREMOVE_STYLE, [premove.to]: PREMOVE_STYLE } : {}),
        ...Object.fromEntries(Object.entries(markedSquares).map(([square, color]) => [square, squareMarkStyle(color)])),
        ...(selectedSquare ? { [selectedSquare]: SELECTED_STYLE } : {}),
        ...Object.fromEntries(legalTargets.map(square => [square, moveHintStyle(theme, Boolean(pieces[square]))])),
      }}
      style={{
        '--board-coordinate-size': notationFontSize,
        width,
        maxWidth: '100%',
        borderRadius: 6,
        boxShadow: '0 0 0 1px var(--border-default)',
      } as BoardProps['style']}
    />
  )
}, (previous, next) => {
  // Engine telemetry makes a fresh arrow list even when its geometry and
  // colors stay identical. Compare those values; compare every other prop,
  // including every callback, by identity so input cannot keep an old handler.
  const keys = Object.keys(previous) as Array<keyof Props>
  return keys.length === Object.keys(next).length && keys.every(key => {
    if (key !== 'arrows') return Object.is(previous[key], next[key])
    return previous.arrows.length === next.arrows.length && previous.arrows.every((arrow, index) => {
      const other = next.arrows[index]
      return arrow.startSquare === other.startSquare && arrow.endSquare === other.endSquare && arrow.color === other.color
    })
  })
})

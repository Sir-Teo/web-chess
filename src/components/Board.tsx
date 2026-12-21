import {
  memo, useCallback, useLayoutEffect, useMemo, useRef, useState,
  type CSSProperties, type KeyboardEvent, type MouseEvent, type PointerEvent, type TouchEvent,
} from 'react'
import type { Square } from 'chess.js'
import {
  ARROW_SQUARE, ARROW_VIEW, arrowPath, isLightSquare, movedPieces, squareCell, squaresAsDrawn, takenPieces,
  type BoardOrientation, type PieceMove,
} from '../engine/boardGeometry'
import { markColorForModifiers } from '../engine/boardMarks'
import { notationHalo, type BoardTheme } from '../engine/boardThemes'
import { piecesFromFen } from '../engine/fenPieces'
import type { PieceCode } from '../engine/pieceSets'
import { squareAtPoint, type DrawnArrow } from '../engine/touchDraw'
import { STANDARD_PIECES, type PieceImages } from './standardPieces'
import './Board.css'

/** A finger can drift this far, in pixels, before a press on a piece is a drag. */
const DRAG_DISTANCE = 8

export type BoardProps = {
  /** Names the board's elements: `<id>-board`, `<id>-square-e4`. */
  id?: string
  /** A FEN; only its pieces are read. */
  position: string
  orientation?: BoardOrientation
  theme: BoardTheme
  /** The chosen piece set; the standard one when absent. */
  pieces?: PieceImages
  /** How a square is marked, painted under its piece. */
  squareStyles?: Readonly<Record<string, CSSProperties>>
  arrows?: readonly DrawnArrow[]
  allowDragging?: boolean
  /** Whether a drag with the right button draws an arrow. */
  allowDrawingArrows?: boolean
  /** How long a piece slides to its square, in milliseconds; 0 to place it at once. */
  slideMs?: number
  style?: CSSProperties
  /** Whether the drop is the move the next position shows, which then does not slide again. */
  onPieceDrop?: (from: Square, to: Square, piece: PieceCode) => boolean
  onSquareClick?: (square: Square) => void
  onSquareMouseDown?: (square: Square, event: MouseEvent) => void
  onSquareMouseUp?: (square: Square, event: MouseEvent) => void
}

type SquareProps = {
  boardId: string
  square: string
  /** The coordinates in this square's corners, on the near rank and the left file. */
  file: string | null
  rank: string | null
  piece: string | undefined
  taken: string | undefined
  images: PieceImages
  mark: CSSProperties | undefined
  over: boolean
  lifted: boolean
  disabled: boolean
}

const BoardSquare = memo(function BoardSquare({
  boardId, square, file, rank, piece, taken, images, mark, over, lifted, disabled,
}: SquareProps) {
  return (
    <div
      id={`${boardId}-square-${square}`}
      className={`board-square ${isLightSquare(square) ? 'light' : 'dark'}${over ? ' over' : ''}`}
      data-square={square}
      data-column={square[0]}
      data-row={square[1]}
    >
      {file && <span className="board-coordinate file">{file}</span>}
      {rank && <span className="board-coordinate rank">{rank}</span>}
      <div className="board-mark" style={mark}>
        {taken && <div className="board-taken" aria-hidden="true">{images[taken as PieceCode]}</div>}
        {piece && (
          // A different piece is a different control: focus does not pass to it.
          <div
            key={piece}
            className={`board-piece${lifted ? ' lifted' : ''}`}
            data-piece={piece}
            role="button"
            tabIndex={0}
            aria-disabled={disabled}
          >
            {images[piece as PieceCode]}
          </div>
        )}
      </div>
    </div>
  )
})

const BoardArrows = memo(function BoardArrows({ boardId, arrows, drawing, orientation }: {
  boardId: string
  arrows: readonly DrawnArrow[]
  drawing: DrawnArrow | null
  orientation: BoardOrientation
}) {
  const all = drawing ? [...arrows, drawing] : arrows
  return (
    <svg className="board-arrows" viewBox={`0 0 ${ARROW_VIEW} ${ARROW_VIEW}`}>
      {all.map((arrow, index) => {
        const { startSquare, endSquare, color } = arrow
        const active = arrow === drawing
        const shared = !active && all.some(other => other.endSquare === endSquare && other.startSquare !== startSquare)
        const head = `${boardId}-arrowhead-${index}-${startSquare}-${endSquare}`
        return (
          <g key={`${startSquare}-${endSquare}${active ? '-active' : ''}`}>
            <marker id={head} markerWidth="2" markerHeight="2.5" refX="1.25" refY="1.25" orient="auto">
              <polygon points="0.3 0, 2 1.25, 0.3 2.5" fill={color} />
            </marker>
            <path
              d={arrowPath(startSquare, endSquare, orientation, shared)}
              fill="none"
              opacity={active ? 0.5 : 0.65}
              stroke={color}
              strokeWidth={ARROW_SQUARE / 7 * (active ? 0.9 : 1)}
              markerEnd={`url(#${head})`}
            />
          </g>
        )
      })}
    </svg>
  )
})

/** What changed when the board was last given a position. */
type Change = { placement: string; orientation: BoardOrientation; moves: PieceMove[]; taken: Record<string, string> }

function squareOf(target: EventTarget): Square | null {
  return target instanceof Element
    ? (target.closest<HTMLElement>('[data-square]')?.dataset.square as Square | undefined) ?? null
    : null
}

const NO_MARKS: Readonly<Record<string, CSSProperties>> = {}
const NO_ARROWS: readonly DrawnArrow[] = []

/**
 * A chessboard: 64 squares, the pieces on them, and the gestures.
 *
 * It takes a new position at once and slides the pieces in from where they
 * were, so the page never holds the old position while a move is animated.
 * The slide and the piece under the pointer change nothing but a transform,
 * and a move renders only the squares it touched.
 *
 * Events are handled on the grid, and each square is found from its target.
 * The names screen readers hear are written by `boardAccessibilitySync.ts`.
 */
export function Board({
  id = 'chessboard', position, orientation = 'white', theme, pieces: images = STANDARD_PIECES,
  squareStyles = NO_MARKS, arrows = NO_ARROWS, allowDragging = true, allowDrawingArrows = false, slideMs = 300, style,
  onPieceDrop, onSquareClick, onSquareMouseDown, onSquareMouseUp,
}: BoardProps) {
  const placement = position.split(' ')[0]
  const pieces = useMemo(() => piecesFromFen(placement), [placement])
  const squares = useMemo(() => squaresAsDrawn(orientation), [orientation])

  const [lifted, setLifted] = useState<{ square: string; size: number } | null>(null)
  const [over, setOver] = useState<string | null>(null)
  const [dropped, setDropped] = useState<PieceMove | null>(null)
  const [drawn, setDrawn] = useState(NO_ARROWS)
  const [drawing, setDrawing] = useState<DrawnArrow | null>(null)
  const [change, setChange] = useState<Change>({ placement, orientation, moves: [], taken: {} })

  if (change.placement !== placement || change.orientation !== orientation) {
    const before = piecesFromFen(change.placement)
    const moves = slideMs && change.orientation === orientation
      ? movedPieces(before, pieces).filter(move => move.from !== dropped?.from || move.to !== dropped.to)
      : []
    setChange({ placement, orientation, moves, taken: moves.length ? takenPieces(before, pieces, moves) : {} })
    setDropped(null)
    if (change.placement !== placement) {
      setDrawn(NO_ARROWS)
      setDrawing(null)
    }
  }

  const grid = useRef<HTMLDivElement>(null)
  const dragged = useRef<HTMLDivElement>(null)
  /** Where the lifted piece is drawn, before there is an element to move. */
  const dragTransform = useRef('')
  const endDrag = useRef<(() => void) | null>(null)
  /** The square a finger went down on, until it drags or scrolls. */
  const tapped = useRef<string | null>(null)
  // The gesture outlives renders, and must end by the handlers of the last one.
  const latest = useRef({ orientation, onPieceDrop })
  useLayoutEffect(() => { latest.current = { orientation, onPieceDrop } }, [orientation, onPieceDrop])
  useLayoutEffect(() => () => endDrag.current?.(), [])

  useLayoutEffect(() => {
    if (!change.moves.length || !grid.current) return
    const pieceOn = (square: string) => grid.current?.querySelector<HTMLElement>(`[data-square="${square}"] [data-piece]`)
    const timing = { duration: slideMs, easing: 'ease' }
    for (const { from, to } of change.moves) {
      const element = pieceOn(to)
      if (!element?.animate) continue
      const start = squareCell(from, change.orientation)
      const end = squareCell(to, change.orientation)
      const slide = element.animate([
        { transform: `translate(${(start.column - end.column) * 100}%, ${(start.row - end.row) * 100}%)` },
        { transform: 'none' },
      ], timing)
      element.classList.add('moving')
      slide.onfinish = slide.oncancel = () => element.classList.remove('moving')
    }
    const taken = [...grid.current.querySelectorAll<HTMLElement>('.board-taken')]
    if (!taken.length) return
    const shown = taken.map(element => element.animate?.([{ opacity: 1 }, { opacity: 1 }], timing))
    const clear = () => setChange(current => current === change ? { ...current, moves: [], taken: {} } : current)
    if (shown[0]) shown[0].onfinish = clear
    else clear()
    // Only a new change slides; the duration is read when it does.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [change])

  const lift = (event: PointerEvent<HTMLDivElement>) => {
    const control = (event.target as Element).closest<HTMLElement>('[data-piece]')
    const from = squareOf(event.target)
    if (!allowDragging || !control || !from || event.button !== 0 || !event.isPrimary) return
    endDrag.current?.()
    const { pointerId, pointerType, clientX: startX, clientY: startY } = event
    const board = event.currentTarget
    const piece = control.dataset.piece as PieceCode
    const size = control.getBoundingClientRect().width
    const listeners = new AbortController()
    let dragging = false

    const squareUnder = (at: globalThis.PointerEvent) => (
      squareAtPoint({ x: at.clientX, y: at.clientY }, board.getBoundingClientRect(), latest.current.orientation) as Square | null
    )
    const finish = () => {
      listeners.abort()
      endDrag.current = null
      if (!dragging) return
      setLifted(null)
      setOver(null)
      // The release also clicks, when the piece is put back where it was.
      const swallow = (click: Event) => { click.stopPropagation(); click.preventDefault() }
      document.addEventListener('click', swallow, { capture: true, once: true })
      setTimeout(() => document.removeEventListener('click', swallow, { capture: true }), 50)
    }
    endDrag.current = finish

    const listen = <K extends keyof WindowEventMap>(type: K, listener: (event: WindowEventMap[K]) => void) => (
      window.addEventListener(type, listener, { signal: listeners.signal })
    )
    listen('pointermove', move => {
      if (move.pointerId !== pointerId) return
      if (!dragging) {
        if (Math.hypot(move.clientX - startX, move.clientY - startY) < DRAG_DISTANCE) return
        dragging = true
        tapped.current = null
        setLifted({ square: from, size })
      }
      dragTransform.current = `translate(${move.clientX - size / 2}px, ${move.clientY - size / 2}px) scale(1.2)`
      if (dragged.current) dragged.current.style.transform = dragTransform.current
      setOver(squareUnder(move))
    })
    listen('pointerup', up => {
      if (up.pointerId !== pointerId) return
      const to = dragging ? squareUnder(up) : null
      finish()
      if (to && latest.current.onPieceDrop?.(from, to, piece)) setDropped({ from, to })
    })
    listen('pointercancel', cancel => { if (cancel.pointerId === pointerId) finish() })
    listen('keydown', key => { if (key.key === 'Escape') finish() })
    listen('resize', finish)
    // A right click puts the piece back. A finger held still asks for the menu too.
    if (pointerType === 'mouse') listen('contextmenu', finish)
  }

  const placeDragged = useCallback((element: HTMLDivElement | null) => {
    dragged.current = element
    if (element) element.style.transform = dragTransform.current
  }, [])

  const mouseDown = (event: MouseEvent) => {
    const square = squareOf(event.target)
    if (!square) return
    if (event.button === 0) {
      setDrawn(NO_ARROWS)
      setDrawing(null)
    } else if (event.button === 2 && allowDrawingArrows) {
      setDrawing({ startSquare: square, endSquare: square, color: markColorForModifiers(event) })
    }
    onSquareMouseDown?.(square, event)
  }

  const mouseOver = (event: MouseEvent) => {
    if (!drawing) return
    const square = squareOf(event.target)
    if (event.buttons !== 2) setDrawing(null)
    else if (square) setDrawing({ ...drawing, endSquare: square, color: markColorForModifiers(event) })
  }

  const mouseUp = (event: MouseEvent) => {
    const square = squareOf(event.target)
    if (event.button === 2 && drawing) {
      setDrawing(null)
      const from = drawing.startSquare
      if (square && square !== from && !arrows.some(arrow => arrow.startSquare === from && arrow.endSquare === square)) {
        // The same arrow again takes it away.
        const others = drawn.filter(arrow => arrow.startSquare !== from || arrow.endSquare !== square)
        setDrawn(others.length < drawn.length
          ? others
          : [...drawn, { startSquare: from, endSquare: square, color: markColorForModifiers(event) }])
      }
    }
    if (square) onSquareMouseUp?.(square, event)
  }

  // A tap is answered as the finger leaves, wherever in the square it does:
  // the browser gives no click for one held long enough to ask for a menu.
  const touchEnd = (event: TouchEvent<HTMLDivElement>) => {
    const from = tapped.current
    tapped.current = null
    event.preventDefault()
    const { clientX: x, clientY: y } = event.changedTouches[0]
    const square = squareAtPoint({ x, y }, event.currentTarget.getBoundingClientRect(), orientation)
    if (square && square === from) onSquareClick?.(square as Square)
  }

  const keyDown = (event: KeyboardEvent) => {
    if ((event.key !== 'Enter' && event.key !== ' ') || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
    const control = (event.target as Element).closest('[role="button"]')
    const square = control && squareOf(control)
    if (!square) return
    event.preventDefault()
    onSquareClick?.(square)
  }

  const arrow = drawing && drawing.startSquare !== drawing.endSquare ? drawing : null
  const allArrows = useMemo(() => (drawn.length ? [...arrows, ...drawn] : arrows), [arrows, drawn])
  const near = orientation === 'white' ? '1' : '8'
  const left = orientation === 'white' ? 'a' : 'h'

  return (
    <>
      <div
        ref={grid}
        id={`${id}-board`}
        className={`board-grid${allowDragging ? ' draggable' : ''}`}
        style={{
          '--board-light': theme.light,
          '--board-dark': theme.dark,
          '--board-ink': theme.ink,
          '--board-light-halo': notationHalo(theme.light),
          '--board-dark-halo': notationHalo(theme.dark),
          ...style,
        } as CSSProperties}
        onPointerDown={lift}
        onClick={event => {
          const square = squareOf(event.target)
          if (square) onSquareClick?.(square)
        }}
        onMouseDown={mouseDown}
        onMouseOver={mouseOver}
        onMouseUp={mouseUp}
        onContextMenu={event => event.preventDefault()}
        onTouchStart={event => { tapped.current = squareOf(event.target) }}
        onTouchEnd={touchEnd}
        onTouchCancel={() => { tapped.current = null }}
        onKeyDown={keyDown}
      >
        {squares.map(square => (
          <BoardSquare
            key={square}
            boardId={id}
            square={square}
            file={square[1] === near ? square[0] : null}
            rank={square[0] === left ? square[1] : null}
            piece={pieces[square]}
            taken={change.taken[square]}
            images={images}
            mark={squareStyles[square]}
            over={over === square}
            lifted={lifted?.square === square}
            disabled={!allowDragging}
          />
        ))}
        <BoardArrows boardId={id} arrows={allArrows} drawing={arrow} orientation={orientation} />
      </div>
      {lifted && pieces[lifted.square] && (
        <div
          ref={placeDragged}
          className="board-drag"
          data-piece={pieces[lifted.square]}
          aria-hidden="true"
          style={{ width: lifted.size, height: lifted.size }}
        >
          {images[pieces[lifted.square] as PieceCode]}
        </div>
      )}
    </>
  )
}

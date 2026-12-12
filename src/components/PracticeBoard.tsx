import { Chess, type Square } from 'chess.js'
import { useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { Chessboard, type PieceRenderObject } from 'react-chessboard'
import { syncRenderedBoardAccessibility } from './boardAccessibilitySync'
import { boardKeyboardDestination, isBoardSquare } from '../engine/boardAccessibility'
import type { BoardTheme } from '../engine/boardThemes'
import { attemptFromText, type DeckAttempt } from '../engine/deckSession'

export type PracticeArt = { theme: BoardTheme; pieces?: PieceRenderObject }

type Props = PracticeArt & {
  position: string
  side: 'w' | 'b'
  enabled: boolean
  highlighted: string[]
  onMove: (move: DeckAttempt | null) => void
  hideField?: boolean
}

/** Both practice modes use a private board. No main-tree navigation, hints,
 * premoves or auto-promotion to the answer's piece. */
export function PracticeBoard({ position, side, theme, pieces, enabled, highlighted, onMove, hideField }: Props) {
  const typedId = useId()
  const helpId = useId()
  const board = useRef<HTMLDivElement>(null)
  const [typed, setTyped] = useState('')
  const [selected, setSelected] = useState<Square | null>(null)
  const [promotion, setPromotion] = useState<string | null>(null)
  const game = useMemo(() => new Chess(position), [position])
  const canMove = enabled && !promotion
  useLayoutEffect(() => {
    const container = board.current
    if (!container) return
    const from = canMove ? selected : null
    const targets = from ? game.moves({ square: from, verbose: true }).map(move => move.to) : []
    const sync = () => syncRenderedBoardAccessibility(game, from, targets, false, {
      boardId: 'deck-board', keyboardHelpId: helpId,
    })
    sync()
    // Drag handles are replaced after the board animates a piece.
    const observer = new MutationObserver(sync)
    observer.observe(container, { subtree: true, childList: true })
    return () => observer.disconnect()
  }, [game, selected, canMove, helpId])
  const squareStyles: Record<string, CSSProperties> = {}
  for (const square of highlighted) squareStyles[square] = { background: 'var(--deck-move-highlight)' }
  if (selected && canMove) squareStyles[selected] = { boxShadow: 'inset 0 0 0 3px var(--accent)' }

  const submit = (input: string) => {
    if (!enabled) return
    setPromotion(null)
    setTyped('')
    setSelected(null)
    onMove(attemptFromText(position, input))
  }
  const play = (from: string, to: string) => {
    if (!canMove) return false
    if (game.get(from as Square)?.type === 'p' && /[18]$/.test(to)
      && game.moves({ square: from as Square, verbose: true }).some(move => move.to === to && move.promotion)) {
      setPromotion(from + to)
      return true
    }
    if (!attemptFromText(position, from + to)) return false
    submit(from + to)
    return true
  }

  const chooseSquare = (square: string) => {
    if (!canMove || !isBoardSquare(square) || (selected && selected !== square && play(selected, square))) return
    setSelected(previous => previous === square ? null : square)
  }

  const navigate = (event: KeyboardEvent<HTMLDivElement>) => {
    const square = (event.target as HTMLElement).closest<HTMLElement>('[data-square]')?.dataset.square
    if (!square || !isBoardSquare(square)) return
    const next = boardKeyboardDestination(square, event.key, side === 'w' ? 'white' : 'black')
    if (!next && event.key !== 'Enter' && event.key !== ' ') return
    event.preventDefault()
    event.stopPropagation()
    if (!next) { chooseSquare(square); return }
    const target = document.getElementById(`deck-board-square-${next}`)
    if (!target) return
    const control = target.querySelector<HTMLElement>('[role="button"]') ?? target
    if (!control.hasAttribute('tabindex')) control.tabIndex = -1
    control.focus()
  }

  return <>
    <span className="visually-hidden" id={helpId}>Use arrow keys to explore. Press Enter or Space to select a square.</span>
    <div className="deck-board" data-testid="deck-board" ref={board} role="group" aria-label="Practice board"
      onKeyDownCapture={navigate}>
      <Chessboard options={{
        id: 'deck-board', position, boardOrientation: side === 'w' ? 'white' : 'black',
        allowDragging: canMove, allowDrawingArrows: false, animationDurationInMs: 150,
        showAnimations: !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
        ...(pieces ? { pieces } : {}),
        darkSquareStyle: { backgroundColor: theme.dark }, lightSquareStyle: { backgroundColor: theme.light },
        squareStyles,
        onPieceDrop: ({ sourceSquare, targetSquare }) => {
          if (targetSquare && canMove && !play(sourceSquare, targetSquare)) onMove(null)
          return false
        },
        onSquareClick: ({ square }) => chooseSquare(square),
      }} />
    </div>
    {promotion && enabled && <div className="deck-typed" role="group" aria-label="Promote pawn">
      {['Queen', 'Rook', 'Bishop', 'Knight'].map((name, i) => <button type="button" key={name} className="btn-cancel"
        onClick={() => submit(promotion + 'qrbn'[i])}>{name}</button>)}
      <button type="button" className="btn-cancel" onClick={() => setPromotion(null)}>Cancel</button>
    </div>}
    {!hideField && <form className="deck-typed" onSubmit={e => { e.preventDefault(); if (canMove) submit(typed) }}>
      <label htmlFor={typedId}>Or type it</label>
      <input id={typedId} value={typed} onChange={e => setTyped(e.target.value)} placeholder="Nf3"
        autoComplete="off" autoCapitalize="off" spellCheck={false} disabled={!canMove} />
      <button type="submit" className="btn-cancel deck-try" disabled={!canMove || !typed.trim()}>Try</button>
    </form>}
  </>
}

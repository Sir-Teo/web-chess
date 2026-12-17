import { Chess, type Square } from 'chess.js'
import { useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { Chessboard, type PieceRenderObject } from 'react-chessboard'
import { syncRenderedBoardAccessibility } from './boardAccessibilitySync'
import { boardKeyboardDestination, isBoardSquare } from '../engine/boardAccessibility'
import { notationHalo, type BoardTheme } from '../engine/boardThemes'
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

function squareControl(square: Square) {
  const wrapper = document.getElementById(`deck-board-square-${square}`)
  return wrapper?.querySelector<HTMLElement>('[role="button"]') ?? wrapper
}

/** Both practice modes use a private board. No main-tree navigation, hints,
 * premoves or auto-promotion to the answer's piece. */
export function PracticeBoard({ position, side, theme, pieces, enabled, highlighted, onMove, hideField }: Props) {
  const typedId = useId()
  const helpId = useId()
  const board = useRef<HTMLDivElement>(null)
  const cursor = useRef<Square | null>(null)
  const promotionChoices = useRef<HTMLDivElement>(null)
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
    // A single Tab stop starts on the player's king, never on a hint.
    // Leave every square reachable with the arrow keys. The drag library
    // otherwise puts every piece in the Tab order and repeats its help.
    const sync = () => {
      syncRenderedBoardAccessibility(game, from, targets, false, { boardId: 'deck-board' })
      cursor.current ??= game.findPiece({ type: 'k', color: side })[0] ?? 'a1'
      const current = squareControl(cursor.current)
      for (const control of container.querySelectorAll<HTMLElement>('[role="button"], [tabindex="0"]')) {
        control.tabIndex = -1
        control.removeAttribute('aria-roledescription')
        control.removeAttribute('aria-describedby')
      }
      if (current) {
        current.tabIndex = 0
        if (cursor.current === game.findPiece({ type: 'k', color: side })[0]) current.setAttribute('aria-describedby', helpId)
      }
    }
    sync()
    // Drag handles are replaced after the board animates a piece.
    const observer = new MutationObserver(sync)
    observer.observe(container, { subtree: true, childList: true })
    return () => observer.disconnect()
  }, [game, selected, canMove, side, helpId])

  useLayoutEffect(() => {
    if (promotion && enabled) promotionChoices.current?.querySelector('button')?.focus()
  }, [promotion, enabled])

  const cancelPromotion = () => {
    setPromotion(null)
    if (cursor.current) squareControl(cursor.current)?.focus()
  }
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
    const control = squareControl(next)
    if (!control) return
    if (!control.hasAttribute('tabindex')) control.tabIndex = -1
    control.focus()
  }

  return <>
    <span className="visually-hidden" id={helpId}>
      Use arrow keys to explore. {canMove && 'Press Enter or Space to select a square. Tab to type a move.'}
    </span>
    <div className="deck-board" data-testid="deck-board" ref={board} role="group" aria-label="Practice board"
      aria-describedby={helpId} onKeyDownCapture={navigate}
      onFocusCapture={event => {
        const square = event.target.closest<HTMLElement>('[data-square]')?.dataset.square
        if (!square || !isBoardSquare(square)) return
        for (const previous of event.currentTarget.querySelectorAll<HTMLElement>('[tabindex="0"]')) previous.tabIndex = -1
        cursor.current = square
        event.target.tabIndex = 0
      }}>
      <Chessboard options={{
        id: 'deck-board', position, boardOrientation: side === 'w' ? 'white' : 'black',
        allowDragging: canMove, allowDrawingArrows: false, animationDurationInMs: 150,
        showAnimations: !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
        ...(pieces ? { pieces } : {}),
        darkSquareStyle: { backgroundColor: theme.dark }, lightSquareStyle: { backgroundColor: theme.light },
        darkSquareNotationStyle: { color: theme.ink, textShadow: notationHalo(theme.dark) },
        lightSquareNotationStyle: { color: theme.ink, textShadow: notationHalo(theme.light) },
        squareStyles,
        onPieceDrop: ({ sourceSquare, targetSquare }) => {
          if (targetSquare && canMove && !play(sourceSquare, targetSquare)) onMove(null)
          return false
        },
        onSquareClick: ({ square }) => chooseSquare(square),
      }} />
    </div>
    {promotion && enabled && <div className="deck-typed" role="group" ref={promotionChoices} aria-label="Promote pawn"
      onKeyDown={event => {
        if (event.key === 'Escape' && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.nativeEvent.isComposing) {
          event.preventDefault()
          event.stopPropagation()
          cancelPromotion()
        }
      }}>
      {['Queen', 'Rook', 'Bishop', 'Knight'].map((name, i) => <button type="button" key={name} className="btn-cancel"
        onClick={() => submit(promotion + 'qrbn'[i])}>{name}</button>)}
      <button type="button" className="btn-cancel" onClick={cancelPromotion}>Cancel</button>
    </div>}
    {!hideField && <form className="deck-typed" onSubmit={e => { e.preventDefault(); if (canMove) submit(typed) }}>
      <label htmlFor={typedId}>Or type it</label>
      <input id={typedId} value={typed} onChange={e => setTyped(e.target.value)} placeholder="e.g. Nf3"
        autoComplete="off" autoCapitalize="off" spellCheck={false} disabled={!canMove} />
      <button type="submit" className="btn-cancel deck-try" disabled={!canMove || !typed.trim()}>Try</button>
    </form>}
  </>
}

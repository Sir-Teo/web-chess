import type { Square } from 'chess.js'
import { BOARD_SQUARES, describeBoardSquare, type BoardPieceReader } from '../engine/boardAccessibility'

/**
 * This runs over all 64 squares at every move and selection, and an attribute write
 * costs style invalidation and an accessibility update even when the value is
 * the one already there. Almost every square is unchanged.
 */
function writeAttribute(element: Element, name: string, value: string) {
  if (element.getAttribute(name) !== value) element.setAttribute(name, value)
}

/**
 * Write each square's description onto a rendered board, for the reader who
 * hears it. Called after the board has drawn the position; what it writes
 * depends on the game around the board, which `Board.tsx` knows nothing of.
 */
export function syncRenderedBoardAccessibility(
  chess: BoardPieceReader,
  selectedSquare: Square | null,
  legalTargets: Square[],
  blindfold = false,
  { keyboardHelpId, premove = false, queuedPremove = null, boardId = 'chessboard' }: {
    boardId?: string
    keyboardHelpId?: string
    premove?: boolean
    queuedPremove?: { from: Square; to: Square } | null
  } = {},
): void {
  const legalTargetSet = new Set(legalTargets)

  for (const square of BOARD_SQUARES) {
    const squareEl = document.getElementById(`${boardId}-square-${square}`)
    if (!squareEl) continue

    const label = describeBoardSquare(chess, square, { selectedSquare, legalTargets, premove, queuedPremove })
    /*
     * The name and the tooltip are the same string everywhere except under a
     * blindfold, where they must not be.
     *
     * `title` is not an accessibility affordance; it is a box the browser
     * draws under the pointer, so while the pieces are drawn transparent a
     * whole label would name the piece under the mouse.
     *
     * The accessible name is deliberately left whole. A blindfold is a thing
     * the reader chooses, and enforcing it through the accessibility tree
     * would take the board away from someone who did not choose it.
     */
    const shown = blindfold
      ? describeBoardSquare(chess, square, { selectedSquare, legalTargets, premove, queuedPremove, hidePiece: true })
      : label
    writeAttribute(squareEl, 'title', shown)
    const controls = [...squareEl.querySelectorAll<HTMLElement>('button, [role="button"]')]

    for (const interactiveEl of controls) {
      writeAttribute(interactiveEl, 'aria-label', label)
      writeAttribute(interactiveEl, 'title', shown)
      if (keyboardHelpId) writeAttribute(interactiveEl, 'aria-describedby', keyboardHelpId)
    }

    const ownsTarget = squareEl.getAttribute('data-webchess-a11y-target') === 'true'
    const ownsDescription = squareEl.getAttribute('data-webchess-a11y-description') === 'true'
    const ownRole = squareEl.getAttribute('role')
    const suppliedControl = squareEl.tagName === 'BUTTON' || (ownRole === 'button' && !ownsTarget)
    const shouldExposeEmptyTarget = controls.length === 0 && !suppliedControl
      && Boolean(selectedSquare) && (legalTargetSet.has(square) || (premove && selectedSquare !== square))

    // An image is a passive square description, never a wrapper around a
    // piece button: the image role would hide that interactive descendant.
    if (ownsDescription && (controls.length > 0 || shouldExposeEmptyTarget || ownRole !== 'img')) {
      if (ownRole === 'img') squareEl.removeAttribute('role')
      squareEl.removeAttribute('data-webchess-a11y-description')
    }
    if (shouldExposeEmptyTarget) {
      writeAttribute(squareEl, 'role', 'button')
      writeAttribute(squareEl, 'tabindex', '0')
      writeAttribute(squareEl, 'data-webchess-a11y-target', 'true')
    } else {
      if (ownsTarget) {
        if (squareEl.getAttribute('role') === 'button') squareEl.removeAttribute('role')
        if (squareEl.getAttribute('tabindex') === '0') squareEl.removeAttribute('tabindex')
        squareEl.removeAttribute('data-webchess-a11y-target')
      }
      if (controls.length === 0 && !suppliedControl && !squareEl.getAttribute('role')) {
        writeAttribute(squareEl, 'role', 'img')
        writeAttribute(squareEl, 'data-webchess-a11y-description', 'true')
      }
    }

    if (keyboardHelpId) {
      if (suppliedControl || shouldExposeEmptyTarget) writeAttribute(squareEl, 'aria-describedby', keyboardHelpId)
      else if (squareEl.getAttribute('aria-describedby') === keyboardHelpId) squareEl.removeAttribute('aria-describedby')
    }

    const role = squareEl.getAttribute('role')
    if (suppliedControl || (role && !['none', 'presentation', 'generic'].includes(role))) {
      writeAttribute(squareEl, 'aria-label', label)
    } else {
      // Generic wrappers cannot be named. Their piece button already carries
      // the description, without duplicating it in the accessibility tree.
      squareEl.removeAttribute('aria-label')
    }
  }
}

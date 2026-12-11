import { Chess, type Square } from 'chess.js'
import type { DeckCard, DeckOutcome } from './mistakeDeck'

/** A move tried on a card: what it is, and the position it leads to. */
export type DeckAttempt = { uci: string; san: string; fenAfter: string }

function tryMove(fen: string, move: string | { from: string; to: string; promotion?: string }): DeckAttempt | null {
  try {
    const chess = new Chess(fen)
    const played = chess.move(move)
    return { uci: `${played.from}${played.to}${played.promotion ?? ''}`, san: played.san, fenAfter: chess.fen() }
  } catch {
    return null
  }
}

/**
 * A move dragged or clicked on the board. A pawn reaching the last rank
 * becomes the piece the answer promotes to when it is the answer's move, and
 * a queen otherwise: the deck asks for the idea, not for a promotion dialog.
 */
export function attemptFromSquares(card: Pick<DeckCard, 'fen' | 'bestUci'>, from: string, to: string): DeckAttempt | null {
  const promotion = card.bestUci.slice(0, 4) === `${from}${to}` && card.bestUci.length === 5 ? card.bestUci[4] : 'q'
  const chess = new Chess(card.fen)
  const piece = chess.get(from as Square)
  const promotes = piece?.type === 'p' && (to[1] === '8' || to[1] === '1')
  return tryMove(card.fen, { from, to, ...(promotes ? { promotion } : {}) })
}

/** A move typed as SAN ("Nf3", "exd5", "O-O") or as UCI ("g1f3"). */
export function attemptFromText(fen: string, text: string): DeckAttempt | null {
  const typed = text.trim()
  if (!typed) return null
  if (/^[a-h][1-8][a-h][1-8][qrbn]?$/i.test(typed)) {
    const uci = typed.toLowerCase()
    return tryMove(fen, { from: uci.slice(0, 2), to: uci.slice(2, 4), ...(uci[4] ? { promotion: uci[4] } : {}) })
  }
  return tryMove(fen, typed.replace(/0/g, 'O'))
}

/**
 * What can be said about an attempt without asking the engine: the answer
 * itself, the move from the game again, or something the judge must weigh.
 */
export function immediateVerdict(card: Pick<DeckCard, 'bestUci' | 'playedUci'>, uci: string): 'correct' | 'played' | 'judge' {
  const move = uci.toLowerCase()
  if (move === card.bestUci.toLowerCase()) return 'correct'
  if (move === card.playedUci.toLowerCase()) return 'played'
  return 'judge'
}

/** How a card went, from how it was answered. */
export function outcomeOf(answer: { solved: boolean; wrongTries: number }): DeckOutcome {
  if (!answer.solved) return 'shown'
  return answer.wrongTries === 0 ? 'first-try' : 'after-retry'
}

/** The words for the label a card came from. */
export const DECK_LABEL_WORDS: Record<DeckCard['label'], string> = {
  blunder: 'a blunder',
  mistake: 'a mistake',
  miss: 'a missed chance',
}

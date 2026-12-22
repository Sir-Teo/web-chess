import { Chess } from 'chess.js'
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
export function immediateVerdict(
  card: Pick<DeckCard, 'bestUci' | 'playedUci' | 'opening'>, uci: string,
): 'correct' | 'played' | 'other' | 'judge' {
  const move = uci.toLowerCase()
  if (move === card.bestUci.toLowerCase()) return 'correct'
  // A repertoire is what you decided to play: another good move is not it, so the engine has no say.
  if (card.opening) return card.opening.also.includes(move) ? 'correct' : move === card.playedUci.toLowerCase() ? 'played' : 'other'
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
  opening: 'away from your repertoire',
}

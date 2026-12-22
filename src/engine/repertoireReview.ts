import { DEFAULT_POSITION } from 'chess.js'
import { loadDeck, updateDeck, type StoredDeck } from './deckStorage'
import {
  buildRepertoire, correctionsFromDeck, departureOf, mergeRepertoire, newestLines, positionAt, repertoireLine, repertoireLineKey,
  type Departure, type RepertoireData, type Side,
} from './repertoire'
import { positionKey } from './mistakeDeck'
import { syncOpeningCards } from './repertoireCards'
import { loadRepertoire, updateRepertoire } from './repertoireStorage'

/** The repertoire's part in a finished review, and in a backup. */

/** Add a reviewed game's opening, and put where it left your repertoire in the queue. Null when it is not one side's game. */
export async function trackReviewedGame(game: {
  rootFen: string | undefined
  moves: readonly string[]
  sides: ReadonlyArray<Side>
  headers: Readonly<Record<string, string>>
  title: string
}, now: number): Promise<{ deck: StoredDeck; data: RepertoireData } | null> {
  const [side] = game.sides
  if (!side || game.sides.length !== 1 || game.rootFen !== DEFAULT_POSITION) return null
  const line = repertoireLine({ side, moves: game.moves, headers: game.headers, title: game.title, addedAt: now, reviewed: true })
  if (!line) return null
  const data = await updateRepertoire(current => {
    const known = current.lines.find(item => item.key === line.key)
    // Reviewing the same game again is not leaving the repertoire again.
    if (known?.reviewed) return null
    return { lines: newestLines([...current.lines.filter(item => item !== known), line]) }
  })
  return { data, deck: await syncWith(data, now) }
}

export function syncWith(data: RepertoireData, now: number): Promise<StoredDeck> {
  return updateDeck(deck => syncOpeningCards(deck, buildRepertoire(data, correctionsFromDeck(deck.cards)), now))
}

export type OpeningReport = {
  side: Side
  departure: Departure
  /** Your games in the position where you left, this one included, and those that left there. */
  games: number
  left: number
  /** The daily queue will ask for the move that was left. */
  asked: boolean
}

/**
 * Where a reviewed game left your repertoire, read against your other games:
 * a game cannot be the evidence for its own moves. Null when the game was
 * never added, or none of your other games began like it.
 */
export async function openingReport(moves: readonly string[], headers: Readonly<Record<string, string>>): Promise<OpeningReport | null> {
  const [data, deck] = await Promise.all([loadRepertoire(), loadDeck()])
  return readOpeningReport(data, deck, moves, headers)
}

export function readOpeningReport(
  data: RepertoireData, deck: Pick<StoredDeck, 'cards'>, moves: readonly string[], headers: Readonly<Record<string, string>>,
): OpeningReport | null {
  const corrections = correctionsFromDeck(deck.cards)
  for (const side of ['w', 'b'] as const) {
    const key = repertoireLineKey(side, headers, moves)
    if (!data.lines.some(line => line.key === key)) continue
    const others = buildRepertoire({ ...data, lines: data.lines.filter(line => line.key !== key) }, corrections)
    const departure = departureOf(others, side, moves)
    if (departure.ply === 0) return null
    const position = positionAt(others, side, departure.fen)
    const here = departure.kind === 'you' ? 1 : 0
    return { side, departure, games: (position?.games ?? 0) + 1, left: (position?.left ?? 0) + here,
      asked: deck.cards.some(card => card.side === side && positionKey(card.fen) === positionKey(departure.fen)) }
  }
  return null
}

/** Merge the repertoire a library backup carried. */
export async function restoreRepertoire(value: unknown, now: number): Promise<{ data: RepertoireData; deck: StoredDeck; restored: number }> {
  let restored = 0
  const data = await updateRepertoire(current => {
    const { restored: count, ...merged } = mergeRepertoire(current, value)
    restored = count
    return count ? merged : null
  })
  return { data, restored, deck: await syncWith(data, now) }
}

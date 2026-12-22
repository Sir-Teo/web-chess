import { loadDeck, updateDeck, type StoredDeck } from './deckStorage'
import { sideOf } from './insights'
import { openingCardId } from './mistakeDeck'
import { bulkGameTitle } from './bulkReview'
import { readPgnHeaderSection } from './pgnHeaders'
import {
  buildRepertoire, correctionsFromDeck, fenAlong, newestLines, repertoireId, repertoireLine, MAX_BOOK_LINES,
  type Repertoire, type RepertoireData, type RepertoireLine, type Side,
} from './repertoire'
import { syncOpeningCards } from './repertoireCards'
import { bookLinesFromPgn, openingMoves } from './repertoirePgn'
import { loadRepertoire, updateRepertoire, type RepertoireChange } from './repertoireStorage'

/** What the repertoire dialog asks for: every change is saved, and the daily queue follows it. */

export type RepertoireState = { data: RepertoireData; repertoire: Repertoire; deck: StoredDeck }

async function withDeck(data: RepertoireData, now: number): Promise<RepertoireState> {
  let repertoire: Repertoire | null = null
  const deck = await updateDeck(current => {
    repertoire = buildRepertoire(data, correctionsFromDeck(current.cards))
    return syncOpeningCards(current, repertoire, now)
  })
  return { data, repertoire: repertoire!, deck }
}

export async function openRepertoire(): Promise<RepertoireState> {
  const [data, deck] = await Promise.all([loadRepertoire(), loadDeck()])
  return { data, repertoire: buildRepertoire(data, correctionsFromDeck(deck.cards)), deck }
}

async function change(make: (data: RepertoireData) => RepertoireChange | null, now: number): Promise<RepertoireState> {
  return withDeck(await updateRepertoire(make), now)
}

/** Whose moves in a batch of games are yours: the player with one of these names, or one side of all of them. */
export type GamesOwner = { names: readonly string[] } | { side: Side }

export type GamesAdded = {
  added: number
  /** Already in the repertoire. */
  known: number
  /** Neither player, or both, had one of the names. */
  notYours: number
  /** Variants, games from a set position, and text that is not a game. */
  unread: number
}

/** Games between two breaths of the page: a few milliseconds each at the most. */
const GAMES_PER_SLICE = 10

/**
 * Add a batch of your games. Only how each began is read, and nothing is
 * searched, so two hundred take a moment.
 */
export async function addGames(
  pgns: readonly string[], owner: GamesOwner,
  { signal, onProgress, now = Date.now() }: { signal?: AbortSignal; onProgress?: (done: number) => void; now?: number } = {},
): Promise<{ state: RepertoireState; result: GamesAdded }> {
  const result: GamesAdded = { added: 0, known: 0, notYours: 0, unread: 0 }
  const lines: RepertoireLine[] = []
  for (const [index, pgn] of pgns.entries()) {
    if (index > 0 && index % GAMES_PER_SLICE === 0) {
      onProgress?.(index)
      await new Promise(resolve => setTimeout(resolve, 0))
      signal?.throwIfAborted()
    }
    const { headers, end } = readPgnHeaderSection(pgn)
    let side: Side
    if ('side' in owner) side = owner.side
    else {
      const whose = sideOf(headers, owner.names)
      if (whose.kind !== 'yours') { result.notYours += 1; continue }
      side = whose.side
    }
    const moves = openingMoves(pgn, headers, end)
    const line = moves && repertoireLine({ side, moves, headers, title: bulkGameTitle(headers, index), addedAt: now })
    if (line) lines.push(line)
    else result.unread += 1
  }
  const state = await change(data => {
    const known = new Set(data.lines.map(line => line.key))
    const fresh = lines.filter(line => {
      if (known.has(line.key)) { result.known += 1; return false }
      known.add(line.key)
      return true
    })
    result.added = fresh.length
    return fresh.length ? { lines: newestLines([...data.lines, ...fresh]) } : null
  }, now)
  return { state, result }
}

/** Add the lines of a PGN, variations and all, as moves you mean to play. */
export async function addBook(
  text: string, side: Side, now = Date.now(),
): Promise<{ state: RepertoireState; added: number; known: number; skipped: number }> {
  const { lines, skipped } = bookLinesFromPgn(text, side, now)
  let added = 0
  const state = await change(data => {
    const known = new Set(data.book.map(line => line.key))
    const fresh = lines.filter(line => !known.has(line.key) && known.add(line.key))
    if (data.book.length + fresh.length > MAX_BOOK_LINES) throw new Error(`A repertoire holds ${MAX_BOOK_LINES} added lines. Remove some, or import a smaller file.`)
    added = fresh.length
    return fresh.length ? { book: [...data.book, ...fresh] } : null
  }, now)
  return { state, added, known: lines.length - added, skipped }
}

/** Say which move is yours in the position a path leads to; null takes the position out of your repertoire. */
export async function chooseMove(side: Side, path: readonly string[], uci: string | null, now = Date.now()): Promise<RepertoireState> {
  const fen = fenAlong(path)
  const id = repertoireId(side, fen)
  const data = await updateRepertoire(current => ({
    choices: [...current.choices.filter(choice => choice.id !== id), { id, uci, updatedAt: now, ...(path.length ? { path: [...path] } : {}) }],
  }))
  // Choosing a move is asking to learn it, even where its card was once removed.
  const cardId = openingCardId(side, fen)
  if (uci) await updateDeck(deck => deck.removed.includes(cardId) ? { removed: deck.removed.filter(known => known !== cardId) } : null)
  return withDeck(data, now)
}

/** Back to what your games say: forget the choice made in a position. */
export function forgetChoice(side: Side, path: readonly string[], now = Date.now()): Promise<RepertoireState> {
  const id = repertoireId(side, fenAlong(path))
  return change(data => ({ choices: data.choices.filter(choice => choice.id !== id) }), now)
}

/** Everything of one side: its games, its added lines and its choices. */
export function clearSide(side: Side, now = Date.now()): Promise<RepertoireState> {
  return change(data => ({
    lines: data.lines.filter(line => line.side !== side),
    book: data.book.filter(line => line.side !== side),
    choices: data.choices.filter(choice => !choice.id.startsWith(`${side}|`)),
  }), now)
}

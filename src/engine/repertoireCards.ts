import type { DeckChange, StoredDeck } from './deckStorage'
import { byOpeningPriority, openingCardId, positionKey, type DeckCard } from './mistakeDeck'
import { numberedMove, pathText, type Repertoire, type RepertoirePosition } from './repertoire'

/**
 * The repertoire's moves in the daily queue. One deck and one schedule for
 * both kinds of card, so there is one place to practise and one number due.
 */

/** The openings worth asking at once; the least played wait until there is room. */
export const MAX_OPENING_CARDS = 400

/** Played this often and never anything else, a move is known. */
const KNOWN_AFTER = 3

/**
 * Whether a position is worth asking about: you have played something else
 * there, or you put the move there yourself and your games do not show yet
 * that you know it.
 */
function worthAsking(position: RepertoirePosition): boolean {
  if (!position.choice) return false
  if (position.left > 0) return true
  return (position.choice.origin === 'chosen' || position.choice.origin === 'book') && position.games < KNOWN_AFTER
}

function openingCard(position: RepertoirePosition, now: number): DeckCard {
  const choice = position.choice!
  const slip = position.moves.find(move => !move.accepted && move.games > 0)
  const played = slip ?? choice
  return {
    opening: {
      path: pathText(position.path), games: position.games, left: position.left, leftAt: position.leftAt,
      also: position.moves.filter(move => move.accepted && move.uci !== choice.uci).map(move => move.uci).slice(0, 8),
    },
    id: openingCardId(position.side, position.fen), fen: position.fen, side: position.side,
    playedUci: played.uci, playedSan: played.san, bestUci: choice.uci, bestSan: choice.san,
    label: 'opening', depth: 16, title: '', moveLabel: numberedMove(position.fen, played.san),
    games: ['repertoire'], addedAt: now, schedule: null, introducedOn: null,
  }
}

/** Bring the deck's opening cards in line with the repertoire; null when they already are. */
export function syncOpeningCards(deck: StoredDeck, repertoire: Repertoire, now: number): DeckChange | null {
  const removed = new Set(deck.removed)
  // A mistake card already asks for this move in this position.
  const asked = new Set(deck.cards.filter(card => !card.opening).map(card => `${positionKey(card.fen)}|${card.bestUci}`))
  const wanted = new Map([...repertoire.positions.values()]
    .filter(position => worthAsking(position)
      && !removed.has(openingCardId(position.side, position.fen))
      && !asked.has(`${positionKey(position.fen)}|${position.choice!.uci}`))
    .map(position => openingCard(position, now))
    .sort(byOpeningPriority)
    .slice(0, MAX_OPENING_CARDS)
    .map(card => [card.id, card]))
  const put: DeckCard[] = []
  const remove: string[] = []
  for (const known of deck.cards) {
    if (!known.opening) continue
    const card = wanted.get(known.id)
    if (!card) { remove.push(known.id); continue }
    wanted.delete(known.id)
    const next: DeckCard = known.bestUci !== card.bestUci
      // A new answer is a new thing to learn. The day it was first asked stands: it had its place that day.
      ? { ...card, addedAt: known.addedAt, introducedOn: known.introducedOn }
      : { ...card, addedAt: known.addedAt, introducedOn: known.introducedOn, schedule: known.schedule }
    // Left again in a game since it was last answered: ask tomorrow, whatever the schedule had planned.
    const leftSince = card.opening!.leftAt !== null && card.opening!.leftAt > (known.schedule?.lastReview ?? Infinity)
    if (next.schedule && leftSince && next.schedule.due > now) next.schedule = { ...next.schedule, due: now }
    if (JSON.stringify(next) !== JSON.stringify(known)) put.push(next)
  }
  put.push(...wanted.values())
  return put.length || remove.length ? { put, remove } : null
}

import type { GamesAdded } from '../engine/repertoireActions'
import type { OpeningReport } from '../engine/repertoireReview'
import { numberedMove, positionAt, type Repertoire, type RepertoirePosition, type Side } from '../engine/repertoire'
import { plural } from './countText'

/** Sentences about your repertoire, shared by its dialog, a review and Insights. */

/** "Bc4", "Bc4 or Bb5", "Bc4, Bb5 or d4". */
export function anyOf(moves: readonly string[]): string {
  return moves.length < 2 ? moves[0] ?? '' : `${moves.slice(0, -1).join(', ')} or ${moves.at(-1)}`
}

export function gamesAddedText({ added, known, notYours, unread }: GamesAdded): string {
  const left = [
    known > 0 && `${plural(known, 'game')} ${known === 1 ? 'was' : 'were'} already in your repertoire`,
    notYours > 0 && `${plural(notYours, 'game')} without your name ${notYours === 1 ? 'was' : 'were'} left out`,
    unread > 0 && `${plural(unread, 'game')} from another start or variant ${unread === 1 ? 'was' : 'were'} left out`,
  ].filter(Boolean)
  const first = added ? `Added ${plural(added, 'game')}.` : 'No new games.'
  return left.length ? `${first} ${left.join('; ')}.` : first
}

/** What the position says about your move there. */
export function yourMoveText(position: RepertoirePosition): string {
  const { choice, games, left } = position
  if (!choice) {
    if (games === 0) return 'You have no move here yet.'
    return games === 1 ? 'You have been here once, so no move is yours yet.' : `You have been here in ${games} games without settling on a move.`
  }
  const other = left > 0 ? ` You played something else in ${left} of ${plural(games, 'game')}.` : ''
  if (choice.origin === 'chosen') return `${choice.san} is your move here, by your choice.${other}`
  if (choice.origin === 'book') return `${choice.san} is your move here, from a line you added.${other}`
  if (choice.origin === 'engine') return `A review found ${choice.san} better than what you have played here.${other}`
  const played = position.moves.find(move => move.uci === choice.uci)?.games ?? 0
  return played === games ? `You play ${choice.san} here every time: ${plural(games, 'game')}.` : `You play ${choice.san} here most: ${played} of ${plural(games, 'game')}.`
}

export function scoreText(move: { wins: number; draws: number; losses: number }): string | null {
  const known = move.wins + move.draws + move.losses
  return known ? `scored ${Math.round((move.wins + move.draws / 2) / known * 100)}%` : null
}

/** Where a reviewed game left your repertoire, and who left first. */
export function openingReportText({ departure, games, left }: OpeningReport): { title: string; detail: string } {
  const played = numberedMove(departure.fen, departure.playedSan)
  if (departure.kind === 'you') {
    return {
      title: `You left your repertoire with ${played}.`,
      detail: `Your move here is ${anyOf(departure.expected)}.${left > 1 ? ` You have left it here in ${left} of ${plural(games, 'game')}.` : ''}`,
    }
  }
  if (departure.kind === 'they') {
    return {
      title: `Your opponent left first, with ${played}.`,
      detail: `You have a move ready against ${anyOf(departure.expected)}, but not against this.`,
    }
  }
  return departure.kind === 'inside'
    ? { title: 'You stayed in your repertoire.', detail: 'Every opening move you made is one of yours.' }
    : { title: `You played your repertoire to its end, move ${Math.ceil(departure.ply / 2)}.`, detail: 'Your other games stop agreeing there.' }
}

export function sideName(side: Side): 'White' | 'Black' {
  return side === 'w' ? 'White' : 'Black'
}

/** The position your last move came from, when that move is not one of your repertoire's there. */
export function strayMove(repertoire: Repertoire, side: Side, fenBefore: string | undefined, uci: string | undefined): { position: RepertoirePosition | undefined } | null {
  if (!fenBefore || !uci || fenBefore.split(' ')[1] !== side) return null
  const position = positionAt(repertoire, side, fenBefore)
  return position?.moves.some(move => move.uci === uci && move.accepted) ? null : { position }
}

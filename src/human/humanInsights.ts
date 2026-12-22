import type { ReviewLabel, ReviewRow } from '../engine/analysis'
import type { HumanMove } from './humanNet'

/**
 * What the human model adds to a finished review: how many players at the
 * reader's level would have gone wrong in the same place, and which of the
 * good moves were tricky to answer. Published in the app and in
 * docs/grading.md, like every other note.
 */

/** Tricky: at least this share of players at the reader's level would have made the opponent's mistake. */
export const TRICKY_MIN_CHANCE = 0.3

const SOUND: ReadonlySet<ReviewLabel> = new Set(['book', 'best', 'excellent', 'good'])
const SERIOUS: ReadonlySet<ReviewLabel> = new Set(['mistake', 'blunder'])
const backed = (row: ReviewRow | undefined): row is ReviewRow =>
  Boolean(row && (row.confidence === 'standard' || row.confidence === 'deep'))

export type Trick = { row: ReviewRow; mistake: ReviewRow }

/** Sound moves the opponent answered with a mistake or a blunder: the ones that may have been tricky. */
export function trickCandidates(rows: readonly ReviewRow[]): Trick[] {
  const byPly = new Map(rows.map(row => [row.ply, row]))
  return rows.flatMap(row => {
    const mistake = byPly.get(row.ply + 1)
    return backed(row) && SOUND.has(row.quality) && backed(mistake) && SERIOUS.has(mistake.quality) ? [{ row, mistake }] : []
  })
}

export const chanceOf = (moves: readonly HumanMove[], uci: string | undefined): number =>
  moves.find(move => move.uci === uci)?.chance ?? 0

/** A share a reader can take in. The model is not good to a tenth of a percent, so neither is the text. */
export function shareText(chance: number): string {
  if (chance < 0.01) return 'fewer than 1%'
  return `about ${Math.round(chance * 100)}%`
}

export const sentence = (text: string) => text[0]!.toUpperCase() + text.slice(1)

/** "About 61% of players rated 1500 would play this and about 12% would find the best move, by Maia's estimate." */
export function mistakeText(moves: readonly HumanMove[], played: string, best: string | undefined, level: number): string {
  const share = shareText(chanceOf(moves, played))
  const found = best && best !== played ? ` and ${shareText(chanceOf(moves, best))} would find the best move` : ''
  return `${sentence(share)} of players rated ${level} would play this${found}, by Maia’s estimate.`
}

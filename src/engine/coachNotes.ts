import { Chess, type Square } from 'chess.js'
import type { ReviewLabel, ReviewRow } from './analysis'

/**
 * Coach view's notes on a reviewed move: Brilliant, Great and Miss.
 *
 * Readers arrive from Chess.com expecting these words, and the review found
 * their absence was the most common complaint about free reviewers. Chess.com
 * does not publish exactly how it assigns them; these are published, in the
 * app and in docs/grading.md, and simple enough to check by hand. They are a
 * note *beside* the grade, never instead of it: the seven grades, the counts
 * and the accuracy are the same in either view, and Pro view shows no notes.
 *
 * - **Brilliant**: the engine's own move (graded Best), which offers material:
 *   the opponent can take at least two points more than the move itself took
 *   (a knight for a pawn, the exchange), counted one capture deep, and the
 *   mover is still at least even afterwards.
 * - **Great**: the engine's own move, straight after the opponent's mistake or
 *   blunder: the reply that punishes it.
 * - **Miss**: an inaccuracy or worse, straight after the opponent's mistake or
 *   blunder: the chance the opponent gave was let go.
 *
 * Every note needs a full review search behind both moves it reads, so the
 * 70 ms import sweep never awards one.
 */
export type CoachNote = 'brilliant' | 'great' | 'miss'

export const COACH_NOTE_LABELS: Record<CoachNote, string> = {
  brilliant: 'Brilliant',
  great: 'Great',
  miss: 'Miss',
}

/** Points per piece, the count every beginner's book uses. */
const PIECE_POINTS: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }

/** A sacrifice must offer at least this many points net: a minor for a pawn, or the exchange. */
export const BRILLIANT_MIN_OFFER = 2

/** The mover's winning chances after a brilliant move, in percent: at least even. */
export const BRILLIANT_MIN_WIN_PERCENT_AFTER = 50

const FAULTS: ReadonlySet<ReviewLabel> = new Set(['inaccuracy', 'mistake', 'blunder'])
const SERIOUS_FAULTS: ReadonlySet<ReviewLabel> = new Set(['mistake', 'blunder'])

const backed = (row: ReviewRow | undefined): row is ReviewRow =>
  Boolean(row && (row.confidence === 'standard' || row.confidence === 'deep'))

/**
 * Rows are rebuilt on every flush of a running review, and each Best row
 * would replay its position through chess.js again; positions do not change,
 * so their answers are kept. Bounded, oldest out first.
 */
const CACHE_LIMIT = 2048
const offerCache = new Map<string, number>()
const capturedCache = new Map<string, number>()

function remember(cache: Map<string, number>, key: string, compute: () => number): number {
  const known = cache.get(key)
  if (known !== undefined) return known
  const value = compute()
  cache.set(key, value)
  if (cache.size > CACHE_LIMIT) {
    const oldest = cache.keys().next().value
    if (oldest !== undefined) cache.delete(oldest)
  }
  return value
}

/**
 * How many points the move just played offers the opponent, net of what it
 * took itself: the best single capture the opponent has, counting a recapture
 * on the same square, minus the value of anything the move captured.
 * Zero or less is not an offer. A position that is already over offers nothing.
 */
export function materialOffered(fenAfter: string, capturedByMove: number): number {
  return remember(offerCache, fenAfter, () => bestCapture(fenAfter)) - capturedByMove
}

function bestCapture(fenAfter: string): number {
  let chess: Chess
  try {
    chess = new Chess(fenAfter)
  } catch {
    return 0
  }
  if (chess.isGameOver()) return 0
  const mover = chess.turn() === 'w' ? 'b' : 'w'
  let best = 0
  for (const move of chess.moves({ verbose: true })) {
    if (!move.captured) continue
    const taken = PIECE_POINTS[move.captured] ?? 0
    // Would the mover win the capturing piece back on that square?
    chess.move(move)
    const recaptured = chess.isAttacked(move.to as Square, mover)
    chess.undo()
    const gain = taken - (recaptured ? PIECE_POINTS[move.piece] ?? 0 : 0)
    if (gain > best) best = gain
  }
  return best
}

function capturedPoints(fenBefore: string | undefined, uci: string): number {
  if (!fenBefore) return 0
  return remember(capturedCache, `${fenBefore}|${uci}`, () => readCapture(fenBefore, uci))
}

function readCapture(fenBefore: string, uci: string): number {
  try {
    const chess = new Chess(fenBefore)
    const move = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
    return move?.captured ? PIECE_POINTS[move.captured] ?? 0 : 0
  } catch {
    return 0
  }
}

/** The mover's winning chances after the move, where the row carries both halves. */
function moverWinPercentAfter(row: ReviewRow): number | null {
  if (typeof row.winPercentBefore !== 'number' || typeof row.winPercentLoss !== 'number') return null
  return row.winPercentBefore - row.winPercentLoss
}

/**
 * The notes for a reviewed line, by ply. `fenAt(ply)` is the position after
 * that ply, `fenAt(0)` the start; the same indexing as the review's nodes.
 */
export function coachNotes(rows: ReviewRow[], fenAt: (ply: number) => string | undefined): Map<number, CoachNote> {
  const notes = new Map<number, CoachNote>()
  const byPly = new Map(rows.map(row => [row.ply, row]))
  for (const row of rows) {
    if (!backed(row)) continue
    const previous = byPly.get(row.ply - 1)
    const punishable = backed(previous) && SERIOUS_FAULTS.has(previous.quality)
    if (row.quality === 'best') {
      const after = moverWinPercentAfter(row)
      const fenAfter = fenAt(row.ply)
      if (after !== null && after >= BRILLIANT_MIN_WIN_PERCENT_AFTER && fenAfter
        && materialOffered(fenAfter, capturedPoints(fenAt(row.ply - 1), row.uci)) >= BRILLIANT_MIN_OFFER) {
        notes.set(row.ply, 'brilliant')
      } else if (punishable) {
        notes.set(row.ply, 'great')
      }
    } else if (punishable && FAULTS.has(row.quality)) {
      notes.set(row.ply, 'miss')
    }
  }
  return notes
}

/** How many of each note a line has, for the review's summary. */
export function countCoachNotes(notes: Map<number, CoachNote>): Record<CoachNote, number> {
  const counts: Record<CoachNote, number> = { brilliant: 0, great: 0, miss: 0 }
  for (const note of notes.values()) counts[note] += 1
  return counts
}

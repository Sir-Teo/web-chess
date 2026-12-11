import { Chess, type Move, type Square } from 'chess.js'
import type { ReviewLabel, ReviewRow } from './analysis'

/**
 * Coach view's notes on a reviewed move: Brilliant, Great and Miss.
 *
 * Readers arrive from Chess.com expecting these words. Chess.com does not
 * publish exactly how it assigns them; these are published, in the
 * app and in docs/grading.md, and simple enough to check by hand. They are a
 * note *beside* the grade, never instead of it: the seven grades, the counts
 * and the accuracy are the same in either view, and Pro view shows no notes.
 *
 * - **Brilliant**: the engine's own move (graded Best), which offers material:
 *   the opponent can take at least two points more than the move itself took
 *   (a knight for a pawn, the exchange), counted one capture deep, and the
 *   mover is still at least even afterwards. Only what the move newly
 *   offers counts: a piece that was already hanging before it is not
 *   offered by it, and a pawn that has just promoted is still worth a pawn.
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
export const PIECE_POINTS: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }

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
 * How many points the move `uci`, played from `fenBefore`, newly offers the
 * opponent, net of what it took itself. Zero or less is not an offer, and
 * neither is anything in a finished game or a position that cannot be read.
 *
 * For each of the mover's pieces, the opponent's best single capture of it
 * (less the capturing piece, if the mover can take back on that square) is
 * compared with what the opponent could already have won from that piece
 * had the mover passed instead. The move offers the largest increase. So a
 * king stepping out of a fork that was winning a rook anyway offers nothing,
 * where counting every capture after the move called it a rook sacrifice.
 *
 * A piece that has just promoted counts as the pawn it was a move ago: losing
 * the new queen gives up a pawn, not nine points, so `e8=Q Rxe8 Rxe8`, which
 * wins a rook for a pawn, is not a sacrifice.
 */
export function materialOffered(fenBefore: string, uci: string): number {
  return remember(offerCache, `${fenBefore}|${uci}`, () => readOffer(fenBefore, uci))
}

function readOffer(fenBefore: string, uci: string): number {
  let chess: Chess
  let played: Move
  try {
    chess = new Chess(fenBefore)
    played = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
  } catch {
    return 0
  }
  if (chess.isGameOver()) return 0
  const after = capturesBySquare(chess, played.promotion ? played.to : null)
  const before = capturesBySquare(passed(fenBefore), null)
  // The moving piece is on another square now; what it risked before, it
  // risked on the square it left.
  const risked = (square: string) => before.get(square === played.to ? played.from : square) ?? 0
  let offered = 0
  for (const [square, gain] of after) offered = Math.max(offered, gain - risked(square))
  return offered - (played.captured ? PIECE_POINTS[played.captured] ?? 0 : 0)
}

/** The position before the move with the opponent to move, as though the mover had passed. */
function passed(fen: string): Chess | null {
  const fields = fen.split(' ')
  if (fields.length < 4) return null
  fields[1] = fields[1] === 'w' ? 'b' : 'w'
  // An en passant square belongs to the side that was to move.
  fields[3] = '-'
  try {
    return new Chess(fields.join(' '))
  } catch {
    return null
  }
}

/**
 * For each of the mover's pieces the side to move can capture: its best gain
 * on that square, by one capture and the mover's recapture. `promotedOn` is a
 * square whose piece counts as a pawn.
 */
function capturesBySquare(chess: Chess | null, promotedOn: string | null): Map<string, number> {
  const gains = new Map<string, number>()
  if (!chess) return gains
  const mover = chess.turn() === 'w' ? 'b' : 'w'
  let moves: Move[]
  try {
    moves = chess.moves({ verbose: true })
  } catch {
    return gains
  }
  for (const move of moves) {
    // En passant takes a pawn off another square than it lands on, and a
    // pawn is never a two-point offer on its own.
    if (!move.captured || move.flags.includes('e')) continue
    const taken = move.to === promotedOn ? PIECE_POINTS.p : PIECE_POINTS[move.captured] ?? 0
    // Would the mover win the capturing piece back on that square?
    chess.move(move)
    const recaptured = chess.isAttacked(move.to as Square, mover)
    chess.undo()
    const gain = taken - (recaptured ? PIECE_POINTS[move.piece] ?? 0 : 0)
    if (gain > (gains.get(move.to) ?? 0)) gains.set(move.to, gain)
  }
  return gains
}

/**
 * The mover's winning chances after the move. The measured reading where the
 * row has it: a Best row's loss is set to zero, so before-less-loss would be
 * the reading from *before* the move.
 */
function moverWinPercentAfter(row: ReviewRow): number | null {
  if (typeof row.winPercentAfter === 'number') return row.winPercentAfter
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
      const fenBefore = fenAt(row.ply - 1)
      if (after !== null && after >= BRILLIANT_MIN_WIN_PERCENT_AFTER && fenBefore
        && materialOffered(fenBefore, row.uci) >= BRILLIANT_MIN_OFFER) {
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

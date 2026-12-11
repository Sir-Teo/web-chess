import { Chess, type Move, type Square } from 'chess.js'
import { pvLineMoves, type PvMove, type ReviewRow } from './analysis'
import { materialOffered, PIECE_POINTS } from './coachNotes'

/**
 * Why a mistake or a blunder was one, in a sentence built from engine facts.
 *
 * Chess.com charges for its explanations, and free-form text from a language
 * model gets 9-22% of its claims wrong (arXiv 2608.04240). So there is no
 * free-form text here: a few templates, each filled from the two readings that
 * graded the move and checked against them, and each citing a line from those
 * readings that can be played through on the board. A template whose facts are
 * not all there is skipped, never guessed at.
 *
 * In order, the first that applies:
 *
 * - **Missed mate**: the reading before the move had mate for the mover, and
 *   the one after it no longer does. Cites the mate.
 * - **Allows mate**: the reading after the move has mate against the mover,
 *   who was not already being mated. Cites the mate.
 * - **Leaves a piece hanging**: the move offers at least two points net
 *   (`materialOffered`, the rule Brilliant uses) and the engine's reply takes
 *   a piece. Cites the reply.
 * - **Missed a win of material**: the engine's move was a capture that nets at
 *   least two points, by the same count -- the piece taken, less the taker if
 *   it can be taken back. Cites the engine's move.
 * - **The refutation**: otherwise, the engine's reply and what it leaves, read
 *   off the score. Cites the reply.
 *
 * A move into stalemate is said as such; with no reply to cite, the last
 * resort is the engine's own move.
 */

export type WhyKind = 'missed-mate' | 'allows-mate' | 'hangs' | 'missed-win' | 'stalemate' | 'refutation' | 'instead'

/** A reading, as much of one as a why-line needs. Side-to-move point of view, as the engine reports it. */
export type WhyReading = {
  cp: number
  mate?: number
  bestMove?: string
  /** The start of the engine's line, as UCI; its first move is `bestMove`. */
  line?: readonly string[]
}

export type WhyLine = {
  kind: WhyKind
  /** The sentence, without the line or a closing stop: "This leaves the knight on f6 to be taken". */
  text: string
  /**
   * A line from the position before the move is the engine's own move, which
   * Coach view keeps out of sight until it has been practised. This is the
   * sentence with no move in it, for a reader who is still to find one: "The
   * knight on d5 could have been won". Only on a line from `before`: the
   * sentence of a line from `after` names no move.
   */
  hint?: string
  /** Where the line starts: the position the move was played from, or the one it left. */
  from: 'before' | 'after'
  fen: string
  /** The line, replayed and named. At least one move. */
  steps: readonly PvMove[]
}

/** How many plies a cited line runs to, mates aside. Long enough to show the point, short enough to read. */
export const WHY_LINE_PLIES = 4

/** Mates are cited whole up to this many moves; a longer one is cited to here. */
const MATE_LINE_PLIES_LIMIT = 9

/**
 * The opponent's score after the reply, in centipawns, from which "better",
 * "clearly better" and "winning" are read. The same steps the review's own
 * impact labels and most engines' summaries use: half a pawn, a pawn and a
 * half, three pawns.
 */
export const WHY_BETTER_CP = 50
export const WHY_CLEARLY_BETTER_CP = 150
export const WHY_WINNING_CP = 300

/** Net points a capture has to win, or a move has to offer, to be called winning or hanging material. */
export const WHY_MATERIAL_POINTS = 2

const PIECE_NAMES: Record<string, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }
const COLOR_NAMES = { w: 'White', b: 'Black' } as const

const FAULTS = new Set(['mistake', 'blunder'])

/** The rows that get a why-line: every mistake and blunder. */
export function needsWhyLine(row: ReviewRow): boolean {
  return FAULTS.has(row.quality)
}

/** The engine's line from a reading, checked: it starts with the reading's best move, and is legal from `fen`. */
function readingSteps(fen: string, reading: WhyReading | undefined, plies: number): readonly PvMove[] {
  if (!reading?.bestMove) return []
  const line = reading.line?.length && reading.line[0] === reading.bestMove ? reading.line : [reading.bestMove]
  return pvLineMoves(fen, [...line], plies)
}

function play(fen: string, uci: string): { chess: Chess; move: Move } | null {
  try {
    const chess = new Chess(fen)
    const move = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
    return move ? { chess, move } : null
  } catch {
    return null
  }
}

const matePlies = (mate: number) => Math.min(MATE_LINE_PLIES_LIMIT, mate * 2 - 1)

/**
 * The why-line for a mistake or blunder, or null when the readings do not say
 * enough to cite a line. `before` is the reading of `fenBefore`, with the
 * mover to move; `after` is the reading of `fenAfter`, with the opponent to
 * move.
 */
export function explainFault(
  row: ReviewRow,
  fenBefore: string,
  fenAfter: string,
  before: WhyReading | undefined,
  after: WhyReading | undefined,
): WhyLine | null {
  if (!needsWhyLine(row)) return null
  const mover = row.sideToMove
  const opponent = mover === 'w' ? 'b' : 'w'

  // Missed mate: mate was there for the mover, and the move let it go.
  if (before?.mate !== undefined && before.mate > 0 && row.uci !== before.bestMove
    && !(after?.mate !== undefined && after.mate < 0)) {
    const steps = readingSteps(fenBefore, before, matePlies(before.mate))
    if (steps.length) {
      const text = `Mate in ${before.mate} was there`
      return { kind: 'missed-mate', text, hint: text, from: 'before', fen: fenBefore, steps }
    }
  }

  // Allows mate: the opponent mates now, and the mover was not already lost to one.
  if (after?.mate !== undefined && after.mate > 0 && !(before?.mate !== undefined && before.mate < 0)) {
    const steps = readingSteps(fenAfter, after, matePlies(after.mate))
    if (steps.length) return { kind: 'allows-mate', text: `This allows mate in ${after.mate}`, from: 'after', fen: fenAfter, steps }
  }

  const replySteps = readingSteps(fenAfter, after, WHY_LINE_PLIES)
  const reply = replySteps[0]

  // A piece left to be taken: the move offers material, and the reply takes a piece.
  if (reply?.captured && reply.captured !== 'p' && reply.captured !== 'k'
    && materialOffered(fenBefore, row.uci) >= WHY_MATERIAL_POINTS) {
    const taken = play(fenAfter, reply.uci)
    if (taken && !taken.move.flags.includes('e')) {
      return {
        kind: 'hangs',
        text: `This leaves the ${PIECE_NAMES[reply.captured]} on ${taken.move.to} to be taken`,
        from: 'after',
        fen: fenAfter,
        steps: replySteps,
      }
    }
  }

  // Material the engine's move would have won.
  const bestSteps = readingSteps(fenBefore, before, WHY_LINE_PLIES)
  const best = bestSteps[0]
  if (best?.captured && best.uci !== row.uci) {
    const won = captureGain(fenBefore, best.uci)
    const playedTook = play(fenBefore, row.uci)?.move.captured
    if (won && won.gain >= WHY_MATERIAL_POINTS && (PIECE_POINTS[playedTook ?? ''] ?? 0) < won.taken) {
      const captured = PIECE_NAMES[won.capturedPiece]
      const text = won.recaptured
        ? `${best.numbered} would have won a ${captured} for a ${PIECE_NAMES[won.capturingPiece]}`
        : `${best.numbered} would have won the ${captured} on ${won.square}`
      const hint = won.recaptured
        ? `A ${captured} could have been won for a ${PIECE_NAMES[won.capturingPiece]}`
        : `The ${captured} on ${won.square} could have been won`
      return { kind: 'missed-win', text, hint, from: 'before', fen: fenBefore, steps: bestSteps }
    }
  }

  const left = play(fenBefore, row.uci)
  if (left?.chess.isStalemate()) {
    if (bestSteps.length) {
      const text = 'This is stalemate, and the game is drawn'
      return { kind: 'stalemate', text, hint: text, from: 'before', fen: fenBefore, steps: bestSteps }
    }
  }

  // The refutation, and what it leaves, by the score after the move.
  if (reply && after && after.mate === undefined) {
    const lead = after.cp
    const name = COLOR_NAMES[opponent]
    const text = lead >= WHY_WINNING_CP ? `The reply leaves ${name} winning`
      : lead >= WHY_CLEARLY_BETTER_CP ? `The reply leaves ${name} clearly better`
        : lead >= WHY_BETTER_CP ? `The reply leaves ${name} better`
          : lead > -WHY_BETTER_CP ? 'The reply brings the game level'
            : `The reply takes back much of ${COLOR_NAMES[mover]}'s advantage`
    return { kind: 'refutation', text, from: 'after', fen: fenAfter, steps: replySteps }
  }

  if (best) return { kind: 'instead', text: `${best.numbered} was the move`, hint: 'There was a better move', from: 'before', fen: fenBefore, steps: bestSteps }
  return null
}

/**
 * What a capture from `fen` nets: the piece taken, less the taker if the other
 * side can take back on that square. Null for a move that is not a capture, or
 * an en passant one, which is a pawn.
 */
function captureGain(fen: string, uci: string): {
  gain: number; taken: number; square: string; capturedPiece: string; capturingPiece: string; recaptured: boolean
} | null {
  const played = play(fen, uci)
  const captured = played?.move.captured
  if (!played || !captured || played.move.flags.includes('e')) return null
  const { chess, move } = played
  const taken = PIECE_POINTS[captured] ?? 0
  const recaptured = chess.isAttacked(move.to as Square, chess.turn())
  // A piece that has just promoted would be lost as the pawn it was.
  const risked = move.promotion ? PIECE_POINTS.p : PIECE_POINTS[move.piece] ?? 0
  return {
    gain: taken - (recaptured ? risked : 0),
    taken,
    square: move.to,
    capturedPiece: captured,
    capturingPiece: move.promotion ? 'p' : move.piece,
    recaptured,
  }
}

/** A line as it is printed: "15. Nxd5 Kd7", the number left off a Black move that follows its White one. */
export function printedLine(steps: readonly PvMove[]): string {
  return steps.map(step => (step.prefix ? `${step.prefix} ${step.san}` : step.san)).join(' ')
}

/** The whole sentence, line included: "This leaves the knight on f6 to be taken: 15... Bxf6 16. gxf6." */
export function describeWhyLine(why: WhyLine): string {
  return `${why.text}: ${printedLine(why.steps)}.`
}

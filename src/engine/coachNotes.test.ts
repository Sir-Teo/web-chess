import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import type { ReviewRow } from './analysis'
import { coachNotes, countCoachNotes, materialOffered } from './coachNotes'

// Morphy v. the Duke and the Count, Paris 1858: the positions around two
// famous moves.
const BEFORE_NXB5 = 'rn2kb1r/p3qppp/2p2n2/1p2p1B1/2B1P3/1QN5/PPP2PPP/R3K2R w KQkq - 0 10'
const BEFORE_QB8 = '4kb1r/p2n1ppp/4q3/4p1B1/4P3/1Q6/PPP2PPP/2KR4 w k - 0 16'
const AFTER_QB8 = '1Q2kb1r/p2n1ppp/4q3/4p1B1/4P3/8/PPP2PPP/2KR4 b k - 1 16'

/** The position before the 1-based `ply` of the Opera game. */
const OPERA = '1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7 14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0'
function operaBefore(ply: number): string {
  const game = new Chess()
  game.loadPgn(OPERA)
  const replay = new Chess()
  for (const move of game.history().slice(0, ply - 1)) replay.move(move)
  return replay.fen()
}

describe('materialOffered', () => {
  it('counts a queen left to a knight as nine points offered', () => {
    expect(materialOffered(BEFORE_QB8, 'b3b8')).toBe(9)
  })

  it('nets out a recapture and what the move itself took', () => {
    // cxb5 wins the knight, but Qxb5 wins the pawn back: 3 - 1, less the pawn
    // Nxb5 took. One point is not a sacrifice by this count.
    expect(materialOffered(BEFORE_NXB5, 'c3b5')).toBe(1)
    // Rxd7 took a knight; Rxd7 back is answered by Bxd7+, so nothing is offered.
    expect(new Chess(operaBefore(25)).move('Rxd7').lan).toBe('d1d7')
    expect(materialOffered(operaBefore(25), 'd1d7')).toBeLessThan(2)
  })

  it('counts a bishop given for the h-pawn, the Greek gift, as two points', () => {
    // 1.Bxh7+ Kxh7: the bishop was safe on d3, and the move took a pawn.
    const greekGift = 'rnbq1rk1/pppn1ppp/4p3/3pP3/1b1P4/2NB1N2/PPP2PPP/R1BQK2R w KQ - 4 7'
    expect(new Chess(greekGift).move('Bxh7+')).toBeTruthy()
    expect(materialOffered(greekGift, 'd3h7')).toBe(2)
  })

  // A rook that was lost to the fork either way is not offered by the king
  // move that answers the check. Counting every capture after the move called
  // it a five-point sacrifice.
  it('offers nothing that was already hanging before the move', () => {
    const forked = '4k3/8/8/8/8/8/2n5/R3K3 w - - 0 1'
    expect(materialOffered(forked, 'e1e2')).toBe(0)
  })

  // e8=Q Rxe8 Rxe8 wins a rook for a pawn. Valuing the new queen at nine
  // made the promotion a four-point sacrifice.
  it('counts a piece that has just promoted as the pawn it was', () => {
    const promotion = 'r5k1/4P3/8/8/8/8/8/4R1K1 w - - 0 1'
    expect(materialOffered(promotion, 'e7e8q')).toBe(0)
    // Promoting where the new queen is simply taken gives up a pawn.
    const unprotected = 'r5k1/4P3/8/8/8/8/8/6K1 w - - 0 1'
    expect(materialOffered(unprotected, 'e7e8q')).toBe(1)
  })

  it('offers nothing in a finished game or an unreadable position', () => {
    expect(materialOffered('4kb1r/p2n1ppp/4q3/4p1B1/4P3/8/PPP2PPP/1Q1R2K1 w k - 1 17', 'd1d8')).toBe(0)
    expect(materialOffered('not a fen', 'e2e4')).toBe(0)
    expect(materialOffered(BEFORE_QB8, 'e2e5')).toBe(0)
  })
})

const row = (ply: number, quality: ReviewRow['quality'], extra: Partial<ReviewRow> = {}): ReviewRow => ({
  ply,
  moveNumber: Math.ceil(ply / 2),
  sideToMove: ply % 2 === 1 ? 'w' : 'b',
  san: `m${ply}`,
  uci: 'a2a3',
  quality,
  phase: 'middleGame',
  confidence: 'standard',
  winPercentBefore: 60,
  winPercentLoss: 0,
  ...extra,
})

describe('coachNotes', () => {
  it('calls Qb8+ brilliant: the engine’s move, a queen offered, and the mover still winning', () => {
    const rows = [row(31, 'best', { uci: 'b3b8', winPercentBefore: 99, winPercentLoss: 0 })]
    const fens: Record<number, string> = { 30: BEFORE_QB8, 31: AFTER_QB8 }
    expect(coachNotes(rows, ply => fens[ply]).get(31)).toBe('brilliant')
  })

  it('does not call a sacrifice brilliant when it was not the engine’s move, or left the mover worse', () => {
    const fens: Record<number, string> = { 30: BEFORE_QB8, 31: AFTER_QB8 }
    expect(coachNotes([row(31, 'excellent', { uci: 'b3b8', winPercentLoss: 1 })], ply => fens[ply]).size).toBe(0)
    expect(coachNotes([row(31, 'best', { uci: 'b3b8', winPercentBefore: 45, winPercentLoss: 0 })], ply => fens[ply]).size).toBe(0)
    // Without both halves of the winning chances there is nothing to check against.
    expect(coachNotes([row(31, 'best', { uci: 'b3b8', winPercentBefore: undefined })], ply => fens[ply]).size).toBe(0)
  })

  // A Best row's loss is zero by rule, so before-less-loss is the reading
  // from before the move; the measured reading after it is what says whether
  // the mover is still at least even.
  it('judges "still at least even" by the reading after the move', () => {
    const fens: Record<number, string> = { 30: BEFORE_QB8, 31: AFTER_QB8 }
    expect(coachNotes([row(31, 'best', { uci: 'b3b8', winPercentBefore: 99, winPercentAfter: 42 })], ply => fens[ply]).size).toBe(0)
    expect(coachNotes([row(31, 'best', { uci: 'b3b8', winPercentBefore: 45, winPercentAfter: 58 })], ply => fens[ply]).get(31)).toBe('brilliant')
  })

  it('does not call Nxb5 brilliant: by a one-capture count it offers a single point', () => {
    const fens: Record<number, string> = { 18: BEFORE_NXB5 }
    expect(coachNotes([row(19, 'best', { uci: 'c3b5' })], ply => fens[ply]).size).toBe(0)
  })

  it('calls the engine’s move after a mistake great, and a fault after one a miss', () => {
    const rows = [
      row(1, 'good'), row(2, 'mistake'), row(3, 'best'),
      row(4, 'blunder'), row(5, 'inaccuracy'),
      row(6, 'inaccuracy'), row(7, 'best'),
      row(8, 'mistake'), row(9, 'excellent'),
    ]
    const notes = coachNotes(rows, () => undefined)
    expect([...notes.entries()]).toEqual([[3, 'great'], [5, 'miss']])
    expect(countCoachNotes(notes)).toEqual({ brilliant: 0, great: 1, miss: 1 })
  })

  it('awards nothing from a shallow or pending reading on either move', () => {
    expect(coachNotes([row(2, 'mistake', { confidence: 'shallow' }), row(3, 'best')], () => undefined).size).toBe(0)
    expect(coachNotes([row(2, 'mistake'), row(3, 'best', { confidence: 'pending' })], () => undefined).size).toBe(0)
    expect(coachNotes([row(2, 'blunder'), row(3, 'blunder', { confidence: 'shallow' })], () => undefined).size).toBe(0)
  })

  it('prefers brilliant to great when a sacrifice also punishes a mistake', () => {
    const rows = [row(30, 'blunder'), row(31, 'best', { uci: 'b3b8', winPercentBefore: 99 })]
    const fens: Record<number, string> = { 30: BEFORE_QB8, 31: AFTER_QB8 }
    expect(coachNotes(rows, ply => fens[ply]).get(31)).toBe('brilliant')
  })
})

import { describe, expect, it } from 'vitest'
import type { ReviewRow } from './analysis'
import { coachNotes, countCoachNotes, materialOffered } from './coachNotes'

// Morphy v. the Duke and the Count, Paris 1858: the positions around two
// famous moves.
const BEFORE_NXB5 = 'rn2kb1r/p3qppp/2p2n2/1p2p1B1/2B1P3/1QN5/PPP2PPP/R3K2R w KQkq - 0 10'
const AFTER_NXB5 = 'rn2kb1r/p3qppp/2p2n2/1N2p1B1/2B1P3/1Q6/PPP2PPP/R3K2R b KQkq - 0 10'
const BEFORE_QB8 = '4kb1r/p2n1ppp/4q3/4p1B1/4P3/1Q6/PPP2PPP/2KR4 w k - 0 16'
const AFTER_QB8 = '1Q2kb1r/p2n1ppp/4q3/4p1B1/4P3/8/PPP2PPP/2KR4 b k - 1 16'
const AFTER_RXD7 = '3rkb1r/p2Rqppp/5n2/1B2p1B1/4P3/1Q6/PPP2PPP/2K4R b k - 0 13'
const MATE = '3Rkb1r/p4ppp/4q3/4p1B1/4P3/8/PPP2PPP/2K5 b k - 1 17'

describe('materialOffered', () => {
  it('counts a queen left to a knight as nine points offered', () => {
    expect(materialOffered(AFTER_QB8, 0)).toBe(9)
  })

  it('nets out a recapture and what the move itself took', () => {
    // cxb5 wins the knight, but Qxb5 wins the pawn back: 3 - 1, less the pawn
    // Nxb5 took. One point is not a sacrifice by this count.
    expect(materialOffered(AFTER_NXB5, 1)).toBe(1)
    // Rxd7 took a knight; Rxd7 back is answered by Bxd7+, so nothing is offered.
    expect(materialOffered(AFTER_RXD7, 3)).toBeLessThan(2)
  })

  it('offers nothing in a finished game or an unreadable position', () => {
    expect(materialOffered(MATE, 0)).toBe(0)
    expect(materialOffered('not a fen', 0)).toBe(0)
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

  it('does not call Nxb5 brilliant: by a one-capture count it offers a single point', () => {
    const fens: Record<number, string> = { 18: BEFORE_NXB5, 19: AFTER_NXB5 }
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

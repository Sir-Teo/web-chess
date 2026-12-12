import { DEFAULT_POSITION } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { describePracticeLine, explainLine } from './practiceExplanation'

describe('the line and the position that supports the explanation', () => {
  it('reads checks, castling and underpromotion in words, without guessing at bad moves', () => {
    expect(describePracticeLine('5k2/5ppp/pp6/8/1P1K1P2/4n1P1/7P/4R3 b - - 0 37', ['e3c2', 'd4c4', 'c2e1']))
      .toEqual(['Black. Knight to c2, check.', 'White. King to c4.', 'Black. Knight takes e1.'])
    expect(describePracticeLine('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1', ['e1c1'])).toEqual(['White. Castles queenside.'])
    expect(describePracticeLine('8/1P6/8/k7/8/8/8/7K w - - 0 1', ['b7b8n'])).toEqual(['White. Pawn to b8, promotes to knight.'])
    expect(describePracticeLine(DEFAULT_POSITION, ['e2e5'])).toEqual([])
  })

  it('shows a recapture before the recapturing piece moves, including check', () => {
    const fen = '4rr1k/ppqn2p1/2pb2p1/6B1/2BP4/4Q2P/PPP3P1/3RR1K1 w - - 1 22'
    expect(explainLine(fen, ['e3e8', 'f8e8', 'e1e8'])).toEqual({
      text: 'Rxe8 takes your queen on e8. The rook from e1 recaptures with check.',
      squares: ['e1', 'e8'], index: 1,
    })
  })

  it('does not mistake a double attack on the last move for the opening fork', () => {
    const fen = 'r1b1qrk1/pppn1ppp/3p4/4n1B1/4PR2/1BN5/PPPQ2PP/4R1K1 w - - 8 15'
    expect(explainLine(fen, ['c3d5', 'd7c5', 'd5c7'])).toEqual({
      text: 'The knight on c7 attacks the queen on e8 and the rook on a8.',
      squares: ['c7', 'e8', 'a8'], index: 2,
    })
  })

  it('finds a discovered attack through the vacated square', () => {
    const fen = 'r2qr3/pbpn2kN/1pn3p1/3p4/3P4/P1N1P2Q/1P3KP1/R6R b - - 1 19'
    expect(explainLine(fen, ['d8e7', 'h3h6', 'g7g8'])).toEqual({
      text: 'Kg8 clears g7. The queen on e7 now attacks the knight on h7.',
      squares: ['e7', 'g7', 'h7'], index: 2,
    })
  })

  it('opens on the attack, including one in the starting position', () => {
    const bishop = 'rnbq1rk1/pp2bppp/2pp1n2/4p3/2B1P3/2NP1N1P/PPP2PP1/R1BQK2R w KQ - 0 7'
    expect(explainLine(bishop, ['a2a4', 'd6d5', 'c4a2'])).toMatchObject({ index: 1, squares: ['d5', 'c4', 'a2'] })
    const rook = '5rk1/1p1bbp1p/p2ppp1Q/8/4P3/P1q4P/B1P2PP1/R4RK1 w - - 0 17'
    expect(explainLine(rook, ['a1b1', 'c3c8', 'f1e1'])).toMatchObject({ index: -1, squares: ['c3', 'a1', 'b1'] })
  })

  it('leaves a quiet line unlabeled and identifies both castling pieces', () => {
    const quiet = explainLine(DEFAULT_POSITION, ['e2e4', 'e7e5', 'g1f3'])
    expect(quiet.squares).toEqual([])
    const fen = 'r1b1k2r/pp3ppp/2qbp3/8/2pP2P1/2B5/PPP2PP1/RN1QR1K1 b kq - 3 14'
    expect(explainLine(fen, ['e8g8', 'b1d2', 'b7b5'])).toMatchObject({ index: 0, squares: ['g8', 'f8'] })
  })
})

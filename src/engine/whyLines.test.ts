import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import type { ReviewLabel, ReviewRow } from './analysis'
import { describeWhyLine, explainFault, needsWhyLine, type WhyReading } from './whyLines'

/** A graded row for the move `uci` from `fen`, and the position it leaves. */
function fault(fen: string, uci: string, quality: ReviewLabel = 'blunder'): { row: ReviewRow; after: string } {
  const chess = new Chess(fen)
  const sideToMove = chess.turn()
  const moveNumber = chess.moveNumber()
  const move = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
  return {
    row: {
      ply: 1, moveNumber, sideToMove, san: move.san, uci, quality,
      phase: 'middleGame', confidence: 'standard', deltaCp: 300,
    },
    after: chess.fen(),
  }
}

function why(fen: string, uci: string, before: WhyReading | undefined, after: WhyReading | undefined, quality?: ReviewLabel) {
  const { row, after: fenAfter } = fault(fen, uci, quality)
  return explainFault(row, fen, fenAfter, before, after)
}

describe('explainFault', () => {
  it('says a mate was missed, and cites it', () => {
    const line = why('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', 'g1f2',
      { cp: 0, mate: 1, bestMove: 'a1a8', line: ['a1a8'] }, { cp: 0, bestMove: 'g8f8' })
    expect(line?.kind).toBe('missed-mate')
    expect(line && describeWhyLine(line)).toBe('Mate in 1 was there: 1. Ra8#.')
    expect(line?.from).toBe('before')
    expect(line?.hint).toBe('Mate in 1 was there')
  })

  it('does not call a slower mate a missed one', () => {
    const line = why('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', 'g1f2',
      { cp: 0, mate: 1, bestMove: 'a1a8' }, { cp: 0, mate: -2, bestMove: 'g8f8' })
    expect(line?.kind).not.toBe('missed-mate')
  })

  it('says a move allows mate, and cites the mate', () => {
    const line = why('r5k1/5ppp/8/8/8/8/1P3PPP/6K1 w - - 0 1', 'b2b3',
      { cp: -500, bestMove: 'h2h3' }, { cp: 0, mate: 1, bestMove: 'a8a1', line: ['a8a1'] })
    expect(line?.kind).toBe('allows-mate')
    expect(line && describeWhyLine(line)).toBe('This allows mate in 1: 1... Ra1#.')
    expect(line?.from).toBe('after')
  })

  it('does not blame a move for a mate that was already coming', () => {
    const line = why('r5k1/5ppp/8/8/8/8/1P3PPP/6K1 w - - 0 1', 'b2b3',
      { cp: 0, mate: -2, bestMove: 'h2h3' }, { cp: 0, mate: 1, bestMove: 'a8a1' })
    expect(line?.kind).not.toBe('allows-mate')
  })

  it('names the piece a move leaves to be taken', () => {
    const line = why('4k3/8/7p/8/8/5N2/8/4K3 w - - 0 1', 'f3g5',
      { cp: 0, bestMove: 'e1e2' }, { cp: 300, bestMove: 'h6g5', line: ['h6g5', 'e1e2'] })
    expect(line?.kind).toBe('hangs')
    expect(line && describeWhyLine(line)).toBe('This leaves the knight on g5 to be taken: 1... hxg5 2. Ke2.')
  })

  it('does not call a defended piece hanging', () => {
    // The knight on g5 is defended by the h4 pawn: hxg5 hxg5 is a trade.
    const line = why('4k3/8/7p/8/8/5N1P/8/4K3 w - - 0 1', 'h3h4', { cp: 0, bestMove: 'e1e2' }, { cp: 60, bestMove: 'e8e7' })
    expect(line?.kind).toBe('refutation')
  })

  it('says what the engine move would have won: a piece left loose', () => {
    const line = why('4k3/8/8/3q4/8/2N5/P7/4K3 w - - 0 1', 'a2a3',
      { cp: 900, bestMove: 'c3d5', line: ['c3d5', 'e8d7'] }, { cp: -20, bestMove: 'd5e5' }, 'mistake')
    expect(line?.kind).toBe('missed-win')
    expect(line && describeWhyLine(line)).toBe('1. Nxd5 would have won the queen on d5: 1. Nxd5 Kd7.')
    expect(line?.hint).toBe('The queen on d5 could have been won')
  })

  it('says what the engine move would have won: the exchange, net of the recapture', () => {
    const line = why('4k3/8/8/1p6/2r5/8/8/4KB2 w - - 0 1', 'e1d2',
      { cp: 200, bestMove: 'f1c4', line: ['f1c4', 'b5c4'] }, { cp: 0, bestMove: 'e8e7' })
    expect(line?.kind).toBe('missed-win')
    expect(line && describeWhyLine(line)).toBe('1. Bxc4 would have won a rook for a bishop: 1. Bxc4 bxc4.')
    expect(line?.hint).toBe('A rook could have been won for a bishop')
  })

  it('does not call a capture that loses its taker a win', () => {
    // Bxd5 exd5 is a knight for a bishop: nothing won.
    const line = why('4k3/8/4p3/3n4/8/8/8/4KB2 w - - 0 1', 'e1d2',
      { cp: 0, bestMove: 'f1c4' }, { cp: 0, bestMove: 'e8e7' })
    expect(line?.kind).toBe('refutation')
  })

  it('reads the refutation off the score after the move', () => {
    const start = new Chess().fen()
    const cases: Array<[number, string]> = [
      [400, 'The reply leaves Black winning'],
      [180, 'The reply leaves Black clearly better'],
      [80, 'The reply leaves Black better'],
      [10, 'The reply brings the game level'],
      [-200, "The reply takes back much of White's advantage"],
    ]
    for (const [cp, text] of cases) {
      const line = why(start, 'f2f3', { cp: 30, bestMove: 'e2e4' }, { cp, bestMove: 'e7e5', line: ['e7e5', 'g1h3'] }, 'mistake')
      expect(line?.kind).toBe('refutation')
      expect(line?.text).toBe(text)
      expect(line?.steps.map(step => step.numbered)).toEqual(['1... e5', '2. Nh3'])
    }
  })

  it('says a stalemate is one', () => {
    const line = why('7k/8/6K1/8/8/8/8/5Q2 w - - 0 1', 'f1f7', { cp: 900, bestMove: 'f1f8' }, undefined)
    expect(line?.kind).toBe('stalemate')
    expect(line && describeWhyLine(line)).toBe('This is stalemate, and the game is drawn: 1. Qf8#.')
  })

  it('falls back to the engine move when there is no reply to cite', () => {
    const line = why(new Chess().fen(), 'f2f3', { cp: 30, bestMove: 'e2e4' }, undefined, 'mistake')
    expect(line && describeWhyLine(line)).toBe('1. e4 was the move: 1. e4.')
    expect(line?.hint).toBe('There was a better move')
  })

  it('ignores a stored line that does not start with the best move', () => {
    const line = why(new Chess().fen(), 'f2f3', { cp: 30, bestMove: 'e2e4' },
      { cp: 180, bestMove: 'e7e5', line: ['d7d5', 'g1f3'] }, 'mistake')
    expect(line?.steps.map(step => step.uci)).toEqual(['e7e5'])
  })

  it('stops a line at its first illegal move', () => {
    const line = why(new Chess().fen(), 'f2f3', { cp: 30, bestMove: 'e2e4' },
      { cp: 180, bestMove: 'e7e5', line: ['e7e5', 'a1a8', 'g1f3'] }, 'mistake')
    expect(line?.steps.map(step => step.uci)).toEqual(['e7e5'])
  })

  it('gives a line from before the move, and only one, a hint that names no move', () => {
    const start = new Chess().fen()
    const lines = [
      why('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', 'g1f2', { cp: 0, mate: 1, bestMove: 'a1a8' }, { cp: 0, bestMove: 'g8f8' }),
      why('4k3/8/8/3q4/8/2N5/P7/4K3 w - - 0 1', 'a2a3', { cp: 900, bestMove: 'c3d5' }, { cp: -20, bestMove: 'd5e5' }),
      why('7k/8/6K1/8/8/8/8/5Q2 w - - 0 1', 'f1f7', { cp: 900, bestMove: 'f1f8' }, undefined),
      why(start, 'f2f3', { cp: 30, bestMove: 'e2e4' }, undefined, 'mistake'),
      why(start, 'f2f3', { cp: 30, bestMove: 'e2e4' }, { cp: 180, bestMove: 'e7e5' }, 'mistake'),
      why('4k3/8/7p/8/8/5N2/8/4K3 w - - 0 1', 'f3g5', { cp: 0, bestMove: 'e1e2' }, { cp: 300, bestMove: 'h6g5' }),
      why('r5k1/5ppp/8/8/8/8/1P3PPP/6K1 w - - 0 1', 'b2b3', { cp: -500, bestMove: 'h2h3' }, { cp: 0, mate: 1, bestMove: 'a8a1' }),
    ]
    for (const line of lines) {
      expect(line).not.toBeNull()
      if (line!.from === 'after') {
        expect(line!.hint).toBeUndefined()
        continue
      }
      expect(line!.hint).toBeTruthy()
      for (const step of line!.steps) expect(line!.hint).not.toContain(step.san)
    }
    expect(lines.map(line => line!.from)).toEqual(['before', 'before', 'before', 'before', 'after', 'after', 'after'])
  })

  it('explains mistakes and blunders only, and nothing it cannot cite', () => {
    expect(needsWhyLine(fault(new Chess().fen(), 'f2f3', 'inaccuracy').row)).toBe(false)
    expect(why(new Chess().fen(), 'f2f3', { cp: 30, bestMove: 'e2e4' }, { cp: 180, bestMove: 'e7e5' }, 'inaccuracy')).toBeNull()
    expect(why(new Chess().fen(), 'f2f3', undefined, undefined, 'mistake')).toBeNull()
  })
})

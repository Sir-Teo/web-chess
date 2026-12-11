import { describe, expect, it } from 'vitest'
import { attemptFromSquares, attemptFromText, immediateVerdict, outcomeOf } from './deckSession'

const AFTER_E5 = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2'
const PROMOTE = '8/1P6/8/k7/8/8/8/7K w - - 0 1'

describe('a move tried on a card', () => {
  it('reads a move from the board, with its SAN and the position after', () => {
    expect(attemptFromSquares({ fen: AFTER_E5, bestUci: 'g1f3' }, 'g1', 'f3')).toEqual({
      uci: 'g1f3', san: 'Nf3', fenAfter: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2',
    })
    expect(attemptFromSquares({ fen: AFTER_E5, bestUci: 'g1f3' }, 'g1', 'g4')).toBeNull()
  })

  it('promotes to the answer’s piece when it is the answer’s move, and to a queen otherwise', () => {
    expect(attemptFromSquares({ fen: PROMOTE, bestUci: 'b7b8n' }, 'b7', 'b8')?.uci).toBe('b7b8n')
    expect(attemptFromSquares({ fen: PROMOTE, bestUci: 'h1g2' }, 'b7', 'b8')?.uci).toBe('b7b8q')
  })

  it('reads a typed move as SAN or UCI, and castling with zeros', () => {
    expect(attemptFromText(AFTER_E5, ' Nf3 ')?.uci).toBe('g1f3')
    expect(attemptFromText(AFTER_E5, 'G1F3')?.san).toBe('Nf3')
    expect(attemptFromText(PROMOTE, 'b8=N')?.uci).toBe('b7b8n')
    expect(attemptFromText(PROMOTE, 'b7b8r')?.san).toBe('b8=R')
    const castle = 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1'
    expect(attemptFromText(castle, '0-0')?.uci).toBe('e1g1')
    expect(attemptFromText(AFTER_E5, 'Nf6')).toBeNull()
    expect(attemptFromText(AFTER_E5, '')).toBeNull()
  })
})

describe('judging a card', () => {
  const card = { bestUci: 'g1f3', playedUci: 'd1h5' }

  it('knows the answer and the move from the game without the engine', () => {
    expect(immediateVerdict(card, 'G1F3')).toBe('correct')
    expect(immediateVerdict(card, 'd1h5')).toBe('played')
    expect(immediateVerdict(card, 'b1c3')).toBe('judge')
  })

  it('calls an answer shown, found at once, or found after a wrong try', () => {
    expect(outcomeOf({ solved: true, wrongTries: 0 })).toBe('first-try')
    expect(outcomeOf({ solved: true, wrongTries: 2 })).toBe('after-retry')
    expect(outcomeOf({ solved: false, wrongTries: 0 })).toBe('shown')
  })
})

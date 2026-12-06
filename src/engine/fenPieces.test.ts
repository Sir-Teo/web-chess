import { describe, expect, it } from 'vitest'
import { piecesFromFen } from './fenPieces'

describe('piecesFromFen', () => {
  it('places every piece of the starting position', () => {
    const pieces = piecesFromFen('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1')
    expect(Object.keys(pieces)).toHaveLength(32)
    expect(pieces.e1).toBe('wK')
    expect(pieces.d8).toBe('bQ')
    expect(pieces.a2).toBe('wP')
    expect(pieces.e4).toBeUndefined()
  })

  it('reads empty-square counts mid-rank', () => {
    expect(piecesFromFen('8/8/8/4k3/8/8/4K3/4R3 w - - 0 1')).toEqual({ e5: 'bK', e2: 'wK', e1: 'wR' })
  })

  it('returns nothing for a board field that is not eight ranks', () => {
    expect(piecesFromFen('8/8/8 w - - 0 1')).toEqual({})
    expect(piecesFromFen('')).toEqual({})
  })
})

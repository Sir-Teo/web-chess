import { describe, expect, it } from 'vitest'
import { Chess } from 'chess.js'
import { arrowPath, isLightSquare, movedPieces, squareCell, squaresAsDrawn, takenPieces } from './boardGeometry'
import { piecesFromFen } from './fenPieces'

function moved(fen: string, san: string) {
  const game = new Chess(fen)
  const move = game.move(san)
  const before = piecesFromFen(move.before)
  const after = piecesFromFen(move.after)
  const forward = movedPieces(before, after)
  return { forward, back: movedPieces(after, before), taken: takenPieces(before, after, forward) }
}

describe('the board as drawn', () => {
  it('starts in the corner nearest the reader’s left at the far side', () => {
    expect(squaresAsDrawn('white').slice(0, 2)).toEqual(['a8', 'b8'])
    expect(squaresAsDrawn('white')[63]).toBe('h1')
    expect(squaresAsDrawn('black')[0]).toBe('h1')
    for (const orientation of ['white', 'black'] as const) {
      squaresAsDrawn(orientation).forEach((square, index) => {
        const { column, row } = squareCell(square, orientation)
        expect(row * 8 + column, square).toBe(index)
      })
    }
  })

  it('puts a light square on the right of each player', () => {
    expect([isLightSquare('h1'), isLightSquare('a8'), isLightSquare('a1'), isLightSquare('h8')]).toEqual([true, true, false, false])
    expect(squaresAsDrawn('white').filter(isLightSquare)).toHaveLength(32)
  })
})

describe('which pieces slide', () => {
  it('follows a move and its takeback', () => {
    const { forward, back, taken } = moved('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', 'Nf3')
    expect(forward).toEqual([{ from: 'g1', to: 'f3' }])
    expect(back).toEqual([{ from: 'f3', to: 'g1' }])
    expect(taken).toEqual({})
  })

  it('tells two alike pieces apart by how they move', () => {
    expect(moved('4k3/8/8/8/8/8/4K3/R6R w - - 0 1', 'Rad1').forward).toEqual([{ from: 'a1', to: 'd1' }])
    expect(moved('4k3/8/8/3N4/8/8/8/1N2K3 w - - 0 1', 'Nbc3').forward).toEqual([{ from: 'b1', to: 'c3' }])
  })

  it('moves both pieces when castling', () => {
    expect(moved('4k3/8/8/8/8/8/8/4K2R w K - 0 1', 'O-O').forward).toEqual(expect.arrayContaining([
      { from: 'e1', to: 'g1' }, { from: 'h1', to: 'f1' },
    ]))
  })

  it('keeps what was taken, en passant too', () => {
    expect(moved('4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1', 'exd5').taken).toEqual({ d5: 'bP' })
    expect(moved('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 2', 'exd6')).toMatchObject({ forward: [{ from: 'e5', to: 'd6' }], taken: { d5: 'bP' } })
  })

  it('slides a promotion in both directions, for both sides', () => {
    expect(moved('4k3/P7/8/8/8/8/8/4K3 w - - 0 1', 'a8=Q')).toMatchObject({
      forward: [{ from: 'a7', to: 'a8' }], back: [{ from: 'a8', to: 'a7' }], taken: {},
    })
    expect(moved('4k3/8/8/8/8/8/p7/1R2K3 b - - 0 1', 'axb1=N')).toMatchObject({ forward: [{ from: 'a2', to: 'b1' }], taken: { b1: 'wR' } })
  })

  it('slides nothing when nothing explains the change', () => {
    expect(movedPieces({ e4: 'wP' }, { a1: 'bK' })).toEqual([])
    expect(movedPieces({ e4: 'wP' }, { e4: 'wP' })).toEqual([])
  })
})

describe('arrows', () => {
  it('runs between two squares, clear of both centres', () => {
    expect(arrowPath('e2', 'e4', 'white')).toBe('M1152,1582 L1152,1184')
    expect(arrowPath('e2', 'e4', 'black')).toBe('M896,466 L896,864')
    // Another arrow on the same target stops sooner.
    expect(arrowPath('e2', 'e4', 'white', true)).toBe('M1152,1582 L1152,1216')
  })

  it('turns a corner for a knight, the long way first', () => {
    expect(arrowPath('g1', 'f3', 'white')).toBe('M1664,1838 L1664,1408 L1440,1408')
    expect(arrowPath('b1', 'd2', 'white')).toBe('M466,1920 L896,1920 L896,1696')
  })
})

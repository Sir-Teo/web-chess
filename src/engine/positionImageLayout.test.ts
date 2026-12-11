import { describe, expect, it } from 'vitest'
import { positionImageFileName, positionImageLayout } from './positionImageLayout'

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
const AFTER_E4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1'

describe('positionImageLayout', () => {
  it('puts a8 top-left and h1 bottom-right from White, with a1 dark', () => {
    const { squares } = positionImageLayout(START, 'white')
    expect(squares).toHaveLength(64)
    expect(squares[0]).toMatchObject({ square: 'a8', column: 0, row: 0, light: true, piece: 'bR' })
    expect(squares[63]).toMatchObject({ square: 'h1', column: 7, row: 7, light: true, piece: 'wR' })
    expect(squares.find(square => square.square === 'a1')).toMatchObject({ light: false, piece: 'wR', column: 0, row: 7 })
    expect(squares.find(square => square.square === 'e1')?.piece).toBe('wK')
    expect(squares.find(square => square.square === 'd8')?.piece).toBe('bQ')
    expect(squares.filter(square => square.piece)).toHaveLength(32)
  })

  it('turns the board round from Black', () => {
    const { squares } = positionImageLayout(START, 'black')
    expect(squares[0]).toMatchObject({ square: 'h1', piece: 'wR' })
    expect(squares[63]).toMatchObject({ square: 'a8', piece: 'bR' })
    expect(squares.find(square => square.square === 'e1')).toMatchObject({ column: 3, row: 0 })
  })

  it('marks both squares of the last move', () => {
    const { squares } = positionImageLayout(AFTER_E4, 'white', { from: 'e2', to: 'e4' })
    expect(squares.filter(square => square.lastMove).map(square => square.square).sort()).toEqual(['e2', 'e4'])
    expect(squares.find(square => square.square === 'e4')?.piece).toBe('wP')
    expect(squares.find(square => square.square === 'e2')?.piece).toBeNull()
  })

  it('writes the files along the bottom and the ranks down the left, as seen', () => {
    const white = positionImageLayout(START, 'white').coordinates
    expect(white.filter(label => label.corner === 'bottom-right').map(label => label.label).join('')).toBe('abcdefgh')
    expect(white.filter(label => label.corner === 'top-left').map(label => label.label).join('')).toBe('87654321')
    const black = positionImageLayout(START, 'black').coordinates
    expect(black.filter(label => label.corner === 'bottom-right').map(label => label.label).join('')).toBe('hgfedcba')
    expect(black.filter(label => label.corner === 'top-left').map(label => label.label).join('')).toBe('12345678')
    expect(white.find(label => label.label === 'a')?.onLight).toBe(false)
  })

  it('refuses a placement it cannot read', () => {
    expect(() => positionImageLayout('8/8/8 w - - 0 1', 'white')).toThrow()
    expect(() => positionImageLayout('rnbqkbnr/pppppppp/9/8/8/8/PPPPPPPP/RNBQKBNR w - - 0 1', 'white')).toThrow()
    expect(() => positionImageLayout('rnbqkbnr/ppppxppp/8/8/8/8/PPPPPPPP/RNBQKBNR w - - 0 1', 'white')).toThrow()
  })
})

describe('positionImageFileName', () => {
  it('names the move and the side to move', () => {
    expect(positionImageFileName(START)).toBe('position-move-1-white-to-move.png')
    expect(positionImageFileName(AFTER_E4)).toBe('position-move-1-black-to-move.png')
    expect(positionImageFileName('8/8/8/8/8/8/8/K6k w - - 3 41')).toBe('position-move-41-white-to-move.png')
    expect(positionImageFileName('8/8/8/8/8/8/8/K6k w')).toBe('position-move-1-white-to-move.png')
  })
})

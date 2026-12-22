import { describe, expect, it } from 'vitest'
import { alreadyLosing, moveImpactLabel, reviewImpactLabel } from './reviewImpact'
import { Chess } from 'chess.js'
import { buildReviewRows, MAX_REPORTED_CENTIPAWN_LOSS, type EvalSnapshot } from './analysis'

describe('the per-move impact label', () => {
  it('says nothing is known until the move has been evaluated', () => {
    expect(reviewImpactLabel(undefined)).toBe('Queued')
    expect(reviewImpactLabel(Number.NaN)).toBe('Queued')
  })

  it('treats a small swing either way as no loss', () => {
    expect(reviewImpactLabel(0)).toBe('No loss')
    expect(reviewImpactLabel(9)).toBe('No loss')
    expect(reviewImpactLabel(-10)).toBe('No loss')
  })

  it('reports an ordinary loss in pawns', () => {
    expect(reviewImpactLabel(-120)).toBe('Lost 1.20')
    expect(reviewImpactLabel(-45)).toBe('Lost 0.45')
  })

  it('reports a gain', () => {
    expect(reviewImpactLabel(18)).toBe('Gain +0.18')
  })

  it('marks a loss that ran past the bound, rather than showing the bound alone', () => {
    // A mate sentinel produces a delta of tens of pawns; the figure shown is
    // bounded, and the "+" says the real one is off this scale.
    expect(reviewImpactLabel(-9500)).toBe(`Lost ${(MAX_REPORTED_CENTIPAWN_LOSS / 100).toFixed(2)}+`)
  })

  it('marks an off-scale gain the same way', () => {
    expect(reviewImpactLabel(9500)).toBe(`Gain +${(MAX_REPORTED_CENTIPAWN_LOSS / 100).toFixed(2)}+`)
  })

  it('does not mark a loss that sits exactly at the bound', () => {
    // Nothing was truncated here, so nothing should suggest it was.
    expect(reviewImpactLabel(-MAX_REPORTED_CENTIPAWN_LOSS)).toBe('Lost 10.00')
  })
})

describe('a move that lets the opponent mate', () => {
  /** 1. f3 e5 2. g4, read with `before` ahead of 2. g4 and mate for Black after it. */
  const rowFor = (before: Partial<EvalSnapshot>, mate = 1) => {
    const game = new Chess()
    for (const move of ['f3', 'e5']) game.move(move)
    const beforeFen = game.fen()
    game.move('g4')
    const rows = buildReviewRows(game.history({ verbose: true }), new Map<string, EvalSnapshot>([
      [beforeFen, { depth: 18, bestMove: 'd2d4', ...before } as EvalSnapshot],
      [game.fen(), { depth: 18, mate } as EvalSnapshot],
    ]))
    return rows[2]!
  }

  it('says so instead of a cost in pawns', () => {
    const row = rowFor({ cp: -120 })
    expect(moveImpactLabel(row)).toBe('Allows mate in 1')
    expect(alreadyLosing(row)).toBe(false)
  })

  it('explains a mild grade by the game already being lost', () => {
    const row = rowFor({ cp: -600 })
    expect(row.quality).toBe('inaccuracy')
    expect(alreadyLosing(row)).toBe(true)
  })

  it('is not said of a side that was already being mated, or when the mate is its own', () => {
    expect(rowFor({ mate: -3 }).allowsMateIn).toBeUndefined()
    expect(rowFor({ cp: 200 }, -4).allowsMateIn).toBeUndefined()
    expect(moveImpactLabel({ deltaCp: -120 })).toBe('Lost 1.20')
  })
})

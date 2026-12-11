import { describe, expect, it } from 'vitest'
import type { ReviewLabel, ReviewRow } from './analysis'
import type { CoachNote } from './coachNotes'
import { describeKeyMoments, keyMomentPosition, keyMoments, nextKeyMoment, previousKeyMoment } from './keyMoments'

const row = (ply: number, quality: ReviewLabel, winPercentLoss = 0, bestMove = 'e2e4'): ReviewRow => ({
  ply,
  moveNumber: Math.ceil(ply / 2),
  sideToMove: ply % 2 === 1 ? 'w' : 'b',
  san: `m${ply}`,
  uci: `u${ply}`,
  quality,
  bestMove,
  deltaCp: -winPercentLoss * 10,
  winPercentLoss,
  phase: 'middleGame',
  confidence: 'standard',
})

// 4 mistake by Black, 5 the reply that let it go (Miss), 9 a Great reply,
// 12 a blunder, 14 Brilliant.
const rows = [
  row(1, 'book'), row(2, 'best'), row(3, 'good'), row(4, 'mistake', 14), row(5, 'inaccuracy', 6),
  row(6, 'best'), row(7, 'excellent'), row(8, 'blunder', 30), row(9, 'best'), row(10, 'good'),
  row(11, 'best'), row(12, 'blunder', 40), row(13, 'good'), row(14, 'best'),
]
const notes = new Map<number, CoachNote>([[5, 'miss'], [9, 'great'], [14, 'brilliant']])

describe('keyMoments', () => {
  const moments = keyMoments(rows, notes)

  it('puts each moment in one group: missed chances are not also costly moves', () => {
    expect(moments.costly.map(r => r.ply)).toEqual([12, 8, 4]) // costliest first
    expect(moments.missed.map(r => r.ply)).toEqual([5])
    expect(moments.good.map(r => r.ply)).toEqual([9, 14]) // in the order played
    expect(moments.counts).toEqual({ costly: 3, missed: 1, good: 2 })
  })

  it('walks every moment in the order played, and practises only faults with a move to find', () => {
    expect(moments.all.map(r => r.ply)).toEqual([4, 5, 8, 9, 12, 14])
    expect(moments.practicable.map(r => r.ply)).toEqual([4, 5, 8, 12])
    const noBest = keyMoments([row(4, 'mistake', 14, 'u4'), row(6, 'blunder', 30, '')], new Map())
    expect(noBest.practicable).toEqual([])
  })

  it('lists five per group but counts every one', () => {
    const many = Array.from({ length: 8 }, (_, index) => row(index * 2 + 1, 'mistake', index + 5))
    const listed = keyMoments(many, new Map())
    expect(listed.costly).toHaveLength(5)
    expect(listed.counts.costly).toBe(8)
    expect(listed.all).toHaveLength(8)
    expect(describeKeyMoments(listed)).toBe('8 costly moves')
  })

  it('says the counts in words, singular where there is one, and nothing for a clean game', () => {
    expect(describeKeyMoments(moments)).toBe('3 costly moves · 1 missed chance · 2 good moves')
    expect(describeKeyMoments(keyMoments([row(1, 'best'), row(2, 'good')], new Map()))).toBeNull()
  })
})

describe('stepping through key moments', () => {
  const { all } = keyMoments(rows, notes)

  it('lands on the position each move was played from', () => {
    expect(nextKeyMoment(all, 0)).toEqual({ row: all[0], first: false })
    expect(nextKeyMoment(all, 3)?.row.ply).toBe(5) // standing on ply 4's moment, next is ply 5's
    expect(previousKeyMoment(all, 4)?.ply).toBe(4)
    expect(previousKeyMoment(all, 3)).toBeNull()
  })

  it('offers the first moment from the end of the game, where a review leaves the board, and says so', () => {
    expect(nextKeyMoment(all, 14)).toEqual({ row: all[0], first: true })
    expect(nextKeyMoment([], 14)).toBeNull()
  })

  it('says where the board is among the moments', () => {
    expect(keyMomentPosition(all, 7)).toEqual({ index: 3, total: 6 })
    expect(keyMomentPosition(all, 6)).toBeNull()
  })
})

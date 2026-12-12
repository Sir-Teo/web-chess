import { describe, expect, it } from 'vitest'
import { summarizeInsights, type Insights } from '../engine/insights'
import { clockText, leftOutText, openingRecordText, recordText, weakestText } from './insightsText'

const clock = (lowMoves: number, lowCostly: number, otherMoves: number, otherCostly: number): Insights['clock'] =>
  ({ games: 4, lowMoves, lowCostly, otherMoves, otherCostly })

describe('what Insights says', () => {
  it('counts a record in words', () => {
    expect(recordText({ win: 1, draw: 0, loss: 2 })).toBe('1 win, 0 draws, 2 losses')
  })

  it('names the weakest phase against the best, or says nothing with one phase', () => {
    const insights: Insights = {
      ...summarizeInsights([]),
      weakest: 'endgame',
      phases: [
        { phase: 'opening', games: 3, moves: 30, accuracy: 91.24, costly: 1, examples: [] },
        { phase: 'middleGame', games: 3, moves: 60, accuracy: 80, costly: 4, examples: [] },
        { phase: 'endgame', games: 2, moves: 20, accuracy: 62.06, costly: 5, examples: [] },
      ],
    }
    expect(weakestText(insights)).toBe('Your lowest accuracy was in your endgames (62.1), compared with 91.2 in your openings.')
    expect(weakestText({ ...insights, weakest: null })).toBeNull()
  })

  it('reads an opening’s games as a record', () => {
    expect(openingRecordText({
      family: 'Ruy Lopez', eco: 'C70', games: 3, score: 0.5, accuracy: 80,
      list: [{ reviewId: 'a', title: 'a', result: 'win' }, { reviewId: 'b', title: 'b', result: null }, { reviewId: 'c', title: 'c', result: 'loss' }],
    })).toBe('1 win, 0 draws, 1 loss')
  })

  it('compares the clock only with enough moves either side, and says which way it points', () => {
    expect(clockText(null)).toBeNull()
    expect(clockText(clock(0, 0, 80, 4))).toEqual({ low: null, spare: '4 costly moves in 80 moves (5%)', verdict: 'You never ran short of time in these games.' })
    // Five moves short of time: shown, not judged.
    expect(clockText(clock(5, 3, 80, 4))?.verdict).toBeNull()
    expect(clockText(clock(12, 6, 80, 8))).toEqual({
      low: '6 costly moves in 12 moves (50%)',
      spare: '8 costly moves in 80 moves (10%)',
      verdict: 'Short of time, you make a costly move 5 times as often. Saving time early may matter more than any one opening.',
    })
    expect(clockText(clock(12, 3, 80, 0))?.verdict).toBe('Your costly moves in these games all came short of time.')
    expect(clockText(clock(12, 1, 80, 10))?.verdict).toBe('Running short of time is not where your costly moves come from.')
    // Worse short of time, but not twice as bad: no verdict either way.
    expect(clockText(clock(20, 3, 80, 8))?.verdict).toBeNull()
  })

  it('says why reviews are left out', () => {
    expect(leftOutText(0, 0)).toEqual([])
    expect(leftOutText(1, 2)).toEqual([
      '1 saved review is not counted: neither player is one of your names.',
      '2 saved reviews could not be read.',
    ])
  })
})

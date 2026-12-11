import { describe, expect, it } from 'vitest'
import { pendingAccuracyNote } from './reviewReport'

describe('pendingAccuracyNote', () => {
  it('says nothing once every move is scored', () => {
    expect(pendingAccuracyNote({ pendingMoves: 0, evaluatedMoves: 12 }, false)).toBeNull()
    expect(pendingAccuracyNote({ pendingMoves: 0, evaluatedMoves: 0 }, true)).toBeNull()
  })

  it('offers Review Game before anything is scored', () => {
    expect(pendingAccuracyNote({ pendingMoves: 1, evaluatedMoves: 0 }, false)).toBe('Review Game scores this move.')
    expect(pendingAccuracyNote({ pendingMoves: 7, evaluatedMoves: 0 }, false)).toBe('Review Game scores these 7 moves.')
  })

  it('counts what still needs a deeper reading once a review is under way or partly done', () => {
    expect(pendingAccuracyNote({ pendingMoves: 1, evaluatedMoves: 4 }, false))
      .toBe('1 move still needs deeper evaluation before accuracy is final.')
    expect(pendingAccuracyNote({ pendingMoves: 3, evaluatedMoves: 0 }, true))
      .toBe('3 moves still need deeper evaluation before accuracy is final.')
  })
})

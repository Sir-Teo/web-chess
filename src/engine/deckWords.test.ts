import { describe, expect, it } from 'vitest'
import { deckAdditionText } from './deckWords'

describe('what a review put in the deck', () => {
  it('counts new positions and ones missed before in another game', () => {
    expect(deckAdditionText(1, 0, 1)).toBe('1 position from this game went to your mistake deck.')
    expect(deckAdditionText(3, 1, 4)).toBe(
      '3 positions from this game went to your mistake deck. One you had already missed in another game; it now counts both.')
    expect(deckAdditionText(0, 2, 2)).toBe('2 you had already missed in other games; they now count both.')
  })

  it('says so when there was nothing to add, or nothing new', () => {
    expect(deckAdditionText(0, 0, 0)).toMatch(/^None of your moves/)
    expect(deckAdditionText(0, 0, 3)).toBe('Your costly moves from this game are already in your mistake deck.')
  })
})

import { describe, expect, it } from 'vitest'
import { AUTOMATIC_SEARCH_CAP_MS, REVIEW_SEARCH_CAP_MS, withSearchCap } from './searchCaps'
import { buildGoCommand } from './uci'

describe('withSearchCap', () => {
  it('adds a movetime ceiling to a depth or node target', () => {
    expect(withSearchCap({ depth: 16 }, 10_000)).toEqual({ depth: 16, movetime: 10_000 })
    expect(withSearchCap({ nodes: 500_000 }, 10_000)).toEqual({ nodes: 500_000, movetime: 10_000 })
    expect(withSearchCap({}, 2_500.9)).toEqual({ movetime: 2_500 })
  })

  it('leaves searches that something else already ends', () => {
    expect(withSearchCap({ movetime: 70 }, 10_000)).toEqual({ movetime: 70 })
    expect(withSearchCap({ infinite: true }, 10_000)).toEqual({ infinite: true })
    expect(withSearchCap({ depth: 16, ponder: true }, 10_000)).toEqual({ depth: 16, ponder: true })
    expect(withSearchCap({ mate: 5 }, 10_000)).toEqual({ mate: 5 })
    expect(withSearchCap({ depth: 20, wtime: 60_000, btime: 60_000 }, 10_000)).toEqual({ depth: 20, wtime: 60_000, btime: 60_000 })
  })

  it('ignores a cap that is not a positive number', () => {
    expect(withSearchCap({ depth: 16 }, 0)).toEqual({ depth: 16 })
    expect(withSearchCap({ depth: 16 }, Number.NaN)).toEqual({ depth: 16 })
  })

  it('reaches the engine as one go command carrying both limits', () => {
    expect(buildGoCommand('review', withSearchCap({ depth: 16 }, REVIEW_SEARCH_CAP_MS))).toBe('go depth 16 movetime 10000')
    expect(buildGoCommand('custom', withSearchCap({ depth: 18 }, AUTOMATIC_SEARCH_CAP_MS))).toBe('go depth 18 movetime 30000')
  })
})

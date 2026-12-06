import { describe, expect, it } from 'vitest'
import type { EvalSnapshot } from './analysis'
import localStockfishBuild from './localStockfishBuild.json'
import { formatReviewSearch, summarizeReviewSearch } from './reviewSearchSummary'

const lite = { profile: 'lite-single-local', version: localStockfishBuild.version, name: 'Stockfish 19 Lite' }
const full = { profile: 'full-single-cdn', version: localStockfishBuild.version, name: 'Stockfish 19' }
const snapshot = (depth: number, nodes: number | undefined, engine = lite): EvalSnapshot =>
  ({ cp: 20, depth, nodes, engine } as EvalSnapshot)

describe('summarizeReviewSearch', () => {
  it('reports the depths reached, the nodes and the lite network', () => {
    const summary = summarizeReviewSearch([snapshot(14, 1_000_000), snapshot(22, 9_000_000), snapshot(18, 2_400_000), undefined])
    expect(summary).toEqual({
      positions: 3, minDepth: 14, medianDepth: 18, maxDepth: 22, nodes: 12_400_000,
      net: (localStockfishBuild as { liteNet?: string }).liteNet ?? null,
    })
    expect(formatReviewSearch(summary!)).toMatch(/^Depth 14–22, median 18 · 12\.4M nodes over 3 positions( · Net nn-[0-9a-f]+)?$/)
  })

  it('claims no network when any position came from a build that does not name one', () => {
    expect(summarizeReviewSearch([snapshot(16, 10, lite), snapshot(16, 10, full)])?.net).toBeNull()
    expect(summarizeReviewSearch([snapshot(16, 10, { ...lite, version: '18.0.0' })])?.net).toBeNull()
  })

  it('leaves out a node count it cannot total', () => {
    const summary = summarizeReviewSearch([snapshot(16, 500), snapshot(16, undefined, full)])!
    expect(summary.nodes).toBeNull()
    expect(formatReviewSearch(summary)).toBe('Depth 16 · over 2 positions')
  })

  it('has nothing to say before any position is searched', () => {
    expect(summarizeReviewSearch([undefined, { cp: 10 } as EvalSnapshot])).toBeNull()
  })

  it('rounds an even median and keeps small counts exact', () => {
    const summary = summarizeReviewSearch([snapshot(10, 400, full), snapshot(13, 500, full)])!
    expect(summary.medianDepth).toBe(12)
    expect(formatReviewSearch(summary)).toBe('Depth 10–13, median 12 · 900 nodes over 2 positions')
  })
})

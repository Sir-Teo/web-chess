import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { ReviewRunNotes } from './ReviewRunNotes'
import { MIN_REVIEW_GRADING_DEPTH, type EvalSnapshot } from '../engine/analysis'

const engine = { profile: 'lite-multi', version: '19', name: 'Stockfish 19' }
const positions = [{ fen: 'a' }, { fen: 'b' }, { fen: 'c' }]
const readings = new Map<string, EvalSnapshot>([
  ['a', { cp: 20, depth: 18, nodes: 1000, engine }],
  ['b', { cp: 30, depth: 22, nodes: 2000, engine }],
  ['c', { cp: 25, depth: 20, nodes: 3000, engine }],
])
const report = { complete: true, reused: 1, settings: { engine, depth: 20, hashMb: 64, showWdl: true } }

function render(overrides: Partial<Parameters<typeof ReviewRunNotes>[0]> = {}) {
  return renderToStaticMarkup(
    <ReviewRunNotes
      report={report}
      busy={false}
      pro={false}
      positions={positions}
      readings={readings}
      shallow={false}
      deepenDisabled={false}
      onDeepen={() => {}}
      variation={false}
      {...overrides}
    />,
  ).replaceAll('<!-- -->', '')
}

describe('ReviewRunNotes', () => {
  it('says nothing about a run while it runs or before there is one', () => {
    expect(render({ busy: true })).not.toContain('review-run-summary')
    expect(render({ report: null })).not.toContain('review-run-summary')
    expect(render({ report: null, shallow: true })).not.toContain('Deepen review')
  })

  it('says whether the review finished, with its settings in Pro view', () => {
    expect(render()).toContain('data-testid="review-run-summary">Completed review</p>')
    expect(render({ report: { ...report, complete: false } }))
      .toContain('>Partial review. Run Review Game to finish the remaining positions.</p>')
    expect(render({ pro: true })).toContain('>Completed review · Target depth 20 · 1 positions reused</p>')
  })

  it('reports what the searches reached in Pro view only', () => {
    expect(render()).not.toContain('review-search-summary')
    expect(render({ pro: true })).toMatch(/data-testid="review-search-summary">Depth 18–22, median 20 · 6\.0k nodes over 3 positions/)
  })

  it('names the engines in Pro view, and says when they differ', () => {
    expect(render()).not.toContain('review-engine-source')
    expect(render({ pro: true })).toContain('>Evaluation source: ')
    const mixed = new Map(readings)
    mixed.set('c', { cp: 25, depth: 20, purpose: 'cloud-eval' })
    expect(render({ pro: true, readings: mixed })).toContain('>Mixed evaluation sources: ')
  })

  it('offers to deepen a review whose readings are too shallow to grade', () => {
    expect(render()).not.toContain('Deepen review')
    const html = render({ shallow: true })
    expect(html).toContain(`Review at depth ${MIN_REVIEW_GRADING_DEPTH} or higher to grade those moves.`)
    expect(html).toContain('<button type="button">Deepen review</button>')
    expect(render({ shallow: true, deepenDisabled: true })).toContain('<button type="button" disabled="">Deepen review</button>')
  })

  it('warns when the reviewed line is a variation', () => {
    expect(render()).not.toContain('warning-copy')
    expect(render({ variation: true, report: null })).toContain('Reviewing the variation you are standing in')
  })
})

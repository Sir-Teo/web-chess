import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { ReviewReport } from './ReviewReport'
import type { AccuracySummary, ReviewLabel } from '../engine/analysis'

const accuracy: AccuracySummary = {
  overall: 81.25,
  white: 90,
  black: 72.5,
  averageCentipawnLoss: 34,
  whiteAverageCentipawnLoss: 20,
  blackAverageCentipawnLoss: 48,
  evaluatedMoves: 10,
  pendingMoves: 0,
}

const grades: Record<ReviewLabel, number> = {
  book: 2, best: 3, excellent: 1, good: 1, inaccuracy: 1, mistake: 1, blunder: 1, pending: 0,
}

/** The markup with React's text separators taken out, so adjacent text reads as written. */
function render(overrides: Partial<Parameters<typeof ReviewReport>[0]> = {}) {
  return renderToStaticMarkup(
    <ReviewReport
      sideFilter="both"
      onSideFilter={() => {}}
      sideRows={[]}
      phaseFilter="all"
      onPhaseFilter={() => {}}
      reportedCount={10}
      accuracy={accuracy}
      grades={grades}
      coachNoteCounts={null}
      narrativeTags={[]}
      pro={false}
      busy={false}
      {...overrides}
    />,
  ).replaceAll('<!-- -->', '')
}

describe('ReviewReport', () => {
  it('marks the chosen side and shows each accuracy figure', () => {
    const html = render({ sideFilter: 'white' })
    expect(html.match(/aria-pressed="(true|false)">(\w+)</g)).toEqual([
      'aria-pressed="false">Both<', 'aria-pressed="true">White<', 'aria-pressed="false">Black<',
    ])
    expect(html).toContain('<span>Overall</span><strong>81.3</strong>')
    expect(html).toContain('<span>White</span><strong>90.0</strong>')
    expect(html).toContain('<span>Black</span><strong>72.5</strong>')
    expect(html).toContain('<span>Evaluated</span><strong>10/10</strong>')
  })

  it('adds average centipawn loss in Pro view only', () => {
    expect(render()).not.toContain('ACPL')
    expect(render({ pro: true })).toContain('<span>ACPL</span><strong>34</strong>')
  })

  it('counts every grade, in ladder order', () => {
    const chips = render().match(/<span class="chip-\w+">[^<]*<\/span>/g)
    expect(chips).toEqual([
      '<span class="chip-book">Book 2</span>',
      '<span class="chip-best">Best 3</span>',
      '<span class="chip-excellent">Excellent 1</span>',
      '<span class="chip-good">Good 1</span>',
      '<span class="chip-inaccuracy">Inaccuracy 1</span>',
      '<span class="chip-mistake">Mistake 1</span>',
      '<span class="chip-blunder">Blunder 1</span>',
      '<span class="chip-pending">Pending 0</span>',
    ])
  })

  it('lists only the Coach notes that occur', () => {
    expect(render()).not.toContain('review-coach-notes')
    expect(render({ coachNoteCounts: { brilliant: 0, great: 0, miss: 0 } })).not.toContain('review-coach-notes')
    const html = render({ coachNoteCounts: { brilliant: 0, great: 2, miss: 1 } })
    expect(html.match(/class="coach-note coach-note-\w+"/g)).toEqual([
      'class="coach-note coach-note-great"', 'class="coach-note coach-note-miss"',
    ])
  })

  it('says what the figures still wait for', () => {
    expect(render()).not.toContain('command-summary')
    expect(render({ accuracy: { ...accuracy, pendingMoves: 2, evaluatedMoves: 0 } }))
      .toContain('<p class="panel-copy small command-summary">Review Game scores these 2 moves.</p>')
  })

  it('writes the story tags down for touch screens as well as in their titles', () => {
    expect(render()).not.toContain('Game summary')
    const html = render({
      narrativeTags: [{ id: 'wire', label: 'Wire-to-wire', tone: 'good', title: 'White led from the opening on.' }],
    })
    expect(html).toMatch(/aria-label="Game summary"><span class="[^"]+" title="White led from the opening on\.">Wire-to-wire<\/span>/)
    expect(html).toContain('<p class="review-chip-notes pointer-coarse-only">White led from the opening on.</p>')
  })
})

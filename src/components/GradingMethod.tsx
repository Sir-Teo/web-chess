import { memo } from 'react'
import { GRADING_LADDER, MIN_REVIEW_GRADING_DEPTH } from '../engine/analysis'
import { BRILLIANT_MIN_OFFER, BRILLIANT_MIN_WIN_PERCENT_AFTER } from '../engine/coachNotes'
import { TRICKY_MIN_CHANCE } from '../human/humanInsights'
import { REVIEW_LABELS } from '../engine/reviewLabels'
import './GradingMethod.css'

const percent = (value: number) => `${value.toFixed(1)}%`

type Term = [term: string, description: string]

/** One `div` per term: a list may group its terms in divs, but all or none. */
function Terms({ items }: { items: Term[] }) {
  return (
    <dl className="grading-ladder">
      {items.map(([term, description]) => (
        <div key={term}>
          <dt>{term}</dt>
          <dd>{description}</dd>
        </div>
      ))}
    </dl>
  )
}

const GRADES: Term[] = [
  [REVIEW_LABELS.book, 'A sound move while the position is still in the opening table.'],
  [REVIEW_LABELS.best, 'The engine’s own move.'],
  ...GRADING_LADDER.map((rung): Term => [
    REVIEW_LABELS[rung.label],
    `Gives up at most ${rung.maxCpLoss} centipawns or ${percent(rung.maxWinPercentLoss)} winning chances.`,
  ]),
  [REVIEW_LABELS.blunder, 'Gives up more than that.'],
  [REVIEW_LABELS.pending, `Not yet searched to depth ${MIN_REVIEW_GRADING_DEPTH}. The quick pass when a game is imported fills the graph but never grades a move.`],
]

const NOTES: Term[] = [
  ['Brilliant', `The engine’s own move, newly offering at least ${BRILLIANT_MIN_OFFER} points of material (pawn 1, knight and bishop 3, rook 5, queen 9), counted one capture deep, with the mover still at ${BRILLIANT_MIN_WIN_PERCENT_AFTER}% winning chances or better after it. A piece already hanging is not offered, and a pawn that has just promoted counts as a pawn.`],
  ['Great', 'The engine’s own move straight after the opponent’s mistake or blunder.'],
  ['Miss', 'An inaccuracy or worse straight after the opponent’s mistake or blunder.'],
]

/**
 * "How moves are graded", under the review's counts.
 *
 * A grade nobody can explain is worth little, so the method is published
 * beside the grades, with the thresholds read from the code that applies
 * them. docs/grading.md says the same at more length.
 */
export const GradingMethod = memo(function GradingMethod() {
  return (
    <details className="grading-method" data-testid="grading-method">
      <summary>How moves are graded</summary>
      <p>
        Each move is compared with the engine&rsquo;s best move from the same position, in two
        readings: centipawns, and winning chances on Lichess&rsquo;s published curve. The milder
        reading sets the grade, so a slip in a game that is already decided is not called a blunder.
      </p>
      <Terms items={GRADES} />
      <p>
        <strong>Accuracy</strong> scores each move from 0 to 100 by the winning chances it gave up,
        with Lichess&rsquo;s formula. The game&rsquo;s figure weights moves by how sharp the position
        was and averages that with their harmonic mean, so one disaster is not hidden by fifty quiet
        moves.
      </p>
      <p><strong>Coach notes</strong> appear beside the grade in Coach view only, and change no count:</p>
      <Terms items={NOTES} />
      <p>
        <strong>Tricky moves</strong> are listed only with the optional human model installed: sound moves
        the opponent answered with a mistake or blunder that at least {TRICKY_MIN_CHANCE * 100}% of players at
        your chosen rating would also have made, as Maia estimates it.
      </p>
    </details>
  )
})

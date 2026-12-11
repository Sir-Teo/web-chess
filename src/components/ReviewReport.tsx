import type { AccuracySummary, ReviewLabel, ReviewPhaseFilter, ReviewRow, ReviewSideFilter } from '../engine/analysis'
import { COACH_NOTE_LABELS, type CoachNote } from '../engine/coachNotes'
import { narrativeTagToneClass, type NarrativeTag } from '../engine/narrativeTags'
import { formatAccuracyValue, formatCentipawnLossValue } from '../engine/panelReadings'
import { pendingAccuracyNote } from '../engine/reviewReport'
import { GradingMethod } from './GradingMethod'
import { PhaseAccuracy } from './PhaseAccuracy'

const SIDE_FILTERS: Array<{ id: ReviewSideFilter; label: string }> = [
  { id: 'both', label: 'Both' },
  { id: 'white', label: 'White' },
  { id: 'black', label: 'Black' },
]

/** The grade chips, in the order of the ladder from book to pending. */
const GRADE_CHIPS: Array<{ label: ReviewLabel; text: string }> = [
  { label: 'book', text: 'Book' },
  { label: 'best', text: 'Best' },
  { label: 'excellent', text: 'Excellent' },
  { label: 'good', text: 'Good' },
  { label: 'inaccuracy', text: 'Inaccuracy' },
  { label: 'mistake', text: 'Mistake' },
  { label: 'blunder', text: 'Blunder' },
  { label: 'pending', text: 'Pending' },
]

type Props = {
  sideFilter: ReviewSideFilter
  onSideFilter: (side: ReviewSideFilter) => void
  /** The rows of the chosen side, before the phase filter (for the phase bars). */
  sideRows: ReviewRow[]
  phaseFilter: ReviewPhaseFilter
  onPhaseFilter: (phase: ReviewPhaseFilter) => void
  /** How many rows the side and phase filters leave. */
  reportedCount: number
  accuracy: AccuracySummary
  grades: Record<ReviewLabel, number>
  /** Coach view's note counts over the reported rows; null in Pro view. */
  coachNoteCounts: Record<CoachNote, number> | null
  narrativeTags: NarrativeTag[]
  pro: boolean
  busy: boolean
}

/**
 * The Review tab's figures for the line: the side filter, accuracy overall
 * and by phase, the grade counts, Coach notes and the game's story tags.
 */
export function ReviewReport({
  sideFilter, onSideFilter, sideRows, phaseFilter, onPhaseFilter, reportedCount,
  accuracy, grades, coachNoteCounts, narrativeTags, pro, busy,
}: Props) {
  const pendingNote = pendingAccuracyNote(accuracy, busy)
  const notes = coachNoteCounts
    ? (Object.keys(COACH_NOTE_LABELS) as CoachNote[]).filter(note => coachNoteCounts[note] > 0)
    : []
  return (
    <>
      <div className="review-filter-row" role="group" aria-label="Review side filter">
        {SIDE_FILTERS.map(filter => (
          <button
            key={filter.id}
            type="button"
            className={`mode-pill ${sideFilter === filter.id ? 'active' : ''}`}
            aria-pressed={sideFilter === filter.id}
            onClick={() => onSideFilter(filter.id)}
          >
            {filter.label}
          </button>
        ))}
      </div>
      <div className="accuracy-summary" role="group" aria-label="Accuracy summary">
        <div>
          <span>Overall</span>
          <strong>{formatAccuracyValue(accuracy.overall)}</strong>
        </div>
        <div>
          <span>White</span>
          <strong>{formatAccuracyValue(accuracy.white)}</strong>
        </div>
        <div>
          <span>Black</span>
          <strong>{formatAccuracyValue(accuracy.black)}</strong>
        </div>
        {/* Average centipawn loss is a number you have to already know to
            read, and the three accuracy percentages beside it say the same
            thing in a scale a beginner has. Same split Analyze already makes
            with MultiPV and WDL. */}
        {pro && (
          <div>
            <span>ACPL</span>
            <strong>{formatCentipawnLossValue(accuracy.averageCentipawnLoss)}</strong>
          </div>
        )}
        <div>
          <span>Evaluated</span>
          <strong>{accuracy.evaluatedMoves}/{reportedCount}</strong>
        </div>
      </div>
      <PhaseAccuracy
        rows={sideRows}
        formatAccuracy={formatAccuracyValue}
        selected={phaseFilter}
        onSelect={onPhaseFilter}
      />
      {pendingNote && <p className="panel-copy small command-summary">{pendingNote}</p>}
      <div className="review-chips">
        {GRADE_CHIPS.map(chip => (
          <span key={chip.label} className={`chip-${chip.label}`}>{chip.text} {grades[chip.label]}</span>
        ))}
      </div>
      {coachNoteCounts && notes.length > 0 && (
        <p className="review-coach-notes" data-testid="review-coach-notes">
          <span>Coach notes</span>
          {notes.map(note => (
            <span key={note} className={`coach-note coach-note-${note}`}>
              {COACH_NOTE_LABELS[note]} {coachNoteCounts[note]}
            </span>
          ))}
        </p>
      )}
      <GradingMethod />
      {narrativeTags.length > 0 && (
        <div className="review-chips" role="group" aria-label="Game summary">
          {narrativeTags.map(tag => (
            <span key={tag.id} className={narrativeTagToneClass(tag.tone)} title={tag.title}>
              {tag.label}
            </span>
          ))}
        </div>
      )}
      {/* The sentence behind the label, where there is no hover to reveal it.
          "Wire-to-wire" and "Missed win" are the review's headline and they are
          jargon; the sentence in the tooltip is the story, and it names the
          side -- "White led from the opening on" -- which the label never does.
          A `title` is nothing at all on a touch screen, so on one the sentence
          is simply written down, the same fine/coarse pair the board's
          gestures already use. */}
      {narrativeTags.length > 0 && (
        <p className="review-chip-notes pointer-coarse-only">
          {narrativeTags.map(tag => tag.title).join(' ')}
        </p>
      )}
    </>
  )
}

import { useId, type Ref } from 'react'
import type { ReviewRow } from '../engine/analysis'
import {
    KEY_MOMENT_GROUP_LABELS,
    describeKeyMoments,
    keyMomentPosition,
    nextKeyMoment,
    previousKeyMoment,
    type KeyMomentGroup,
    type KeyMoments as KeyMomentsData,
} from '../engine/keyMoments'
import { COACH_NOTE_LABELS, type CoachNote } from '../engine/coachNotes'
import { REVIEW_LABELS } from '../engine/reviewLabels'
import { reviewImpactLabel } from '../engine/reviewImpact'
import { IconAlert, IconChevronLeft, IconChevronRight, IconPlay } from './icons'

/**
 * The top of a finished review: what happened, and the way back to it.
 *
 * "Next key moment" is the first thing to press, and from the end of the game
 * -- where a review leaves the board -- it reads "First key moment". The
 * moments below it are grouped as costly moves, missed chances and good moves,
 * each one press from the board; "Practice these N moments" asks the costly
 * ones and the missed ones in turn. See `keyMoments.ts` for the rules.
 */

type Props = {
    moments: KeyMomentsData
    /** Where the board stands, counted from the reviewed line's root. */
    boardNodeIndex: number
    /** Whether a row's position is still in the reviewed line. */
    reachable: (row: ReviewRow) => boolean
    experience: 'beginner' | 'pro'
    /**
     * Coach view's notes, printed beside the grade so a row says why it is a
     * good move or a missed chance; null in Pro view, which prints none.
     */
    notes: ReadonlyMap<number, CoachNote> | null
    /** Coach view keeps the engine's move out of sight until it is practised. */
    hideAnswers: boolean
    emptyCopy: string
    /** A row of the list: the position before that move. */
    onGoTo: (row: ReviewRow) => void
    /** Next or Previous: the same, and it ends any practice question, as stepping does. */
    onStep: (row: ReviewRow) => void
    /** The row's own action: practice the position (Coach) or try the engine's move (Pro). */
    onRowAction: (row: ReviewRow) => void
    onPractice: () => void
    ref?: Ref<HTMLElement>
}

const GROUP_HEADINGS: Record<KeyMomentGroup, string> = {
    costly: 'Costly moves',
    missed: 'Missed chances',
    good: 'Good moves',
}

const movePrefix = (row: ReviewRow) => (row.sideToMove === 'w' ? `${row.moveNumber}.` : `${row.moveNumber}...`)
const moveName = (row: ReviewRow) => `${movePrefix(row)} ${row.san}`

export function KeyMoments({
    moments, boardNodeIndex, reachable, experience, notes, hideAnswers, emptyCopy, onGoTo, onStep, onRowAction, onPractice, ref,
}: Props) {
    const headingId = useId()
    const summary = describeKeyMoments(moments)
    const next = nextKeyMoment(moments.all, boardNodeIndex)
    const previous = previousKeyMoment(moments.all, boardNodeIndex)
    const position = keyMomentPosition(moments.all, boardNodeIndex)
    const practicable = moments.practicable.length

    const row = (moment: ReviewRow, group: KeyMomentGroup) => {
        const bestLabel = moment.bestMoveSan ?? moment.bestMove
        const bestHint = moment.bestMove && moment.bestMove !== moment.uci ? `Best ${bestLabel}` : null
        const note = notes?.get(moment.ply)
        return (
            <div
                key={`${moment.ply}-${moment.uci}`}
                className={`critical-moment-row quality-${moment.quality}`}
                role="group"
                aria-label={`Key moment before ${moveName(moment)}`}
            >
                <button
                    type="button"
                    className="critical-moment-main"
                    disabled={!reachable(moment)}
                    aria-label={`Review position before ${moveName(moment)}`}
                    title={hideAnswers ? undefined : bestHint ?? undefined}
                    onClick={() => onGoTo(moment)}
                >
                    <span className="critical-moment-move">
                        <strong>{moveName(moment)}</strong>
                        <span>{REVIEW_LABELS[moment.quality]}{note && ` · ${COACH_NOTE_LABELS[note]}`}</span>
                    </span>
                    {group !== 'good' && (
                        <span className="critical-moment-impact">{reviewImpactLabel(moment.deltaCp)}</span>
                    )}
                    {group !== 'good' && bestHint && !hideAnswers && (
                        <span className="critical-moment-best">{bestHint}</span>
                    )}
                </button>
                {group !== 'good' && bestHint && reachable(moment) && (
                    <button
                        type="button"
                        className="critical-moment-best-action"
                        aria-label={experience === 'beginner'
                            ? `Practice the position before ${moveName(moment)}`
                            : `Try best move ${bestLabel} before ${moveName(moment)}`}
                        title={experience === 'beginner' ? 'Hide the answer and retry this position' : `Try ${bestLabel}`}
                        onClick={() => onRowAction(moment)}
                    >
                        <IconPlay aria-hidden="true" />
                        {experience === 'beginner' ? 'Practice' : 'Try best'}
                    </button>
                )}
            </div>
        )
    }

    return (
        <section ref={ref} className="critical-moments-card key-moments-card" aria-labelledby={headingId} data-testid="key-moments">
            <h3 id={headingId}><span className="section-icon"><IconAlert /></span> Key moments</h3>
            {summary
                ? <p className="key-moments-summary" data-testid="key-moments-summary">{summary}</p>
                : <p className="panel-copy small">{emptyCopy}</p>}
            {next && (
                <div className="key-moments-actions" role="group" aria-label="Step through the key moments">
                    <button
                        type="button"
                        className="btn-primary key-moment-next"
                        onClick={() => onStep(next.row)}
                        disabled={!reachable(next.row)}
                        aria-label={`${next.first ? 'First' : 'Next'} key moment, ${moveName(next.row)}`}
                    >
                        {next.first ? 'First key moment' : 'Next key moment'} <IconChevronRight aria-hidden="true" />
                    </button>
                    <button
                        type="button"
                        className="key-moment-previous"
                        onClick={() => previous && onStep(previous)}
                        disabled={!previous || !reachable(previous)}
                        aria-label={previous ? `Previous key moment, ${moveName(previous)}` : 'Previous key moment unavailable. None before this position.'}
                    >
                        <IconChevronLeft aria-hidden="true" /> Previous
                    </button>
                    {position && <span className="key-moment-count">Key moment {position.index} of {position.total}</span>}
                </div>
            )}
            {practicable > 0 && (
                <button type="button" className="key-moments-practice" onClick={onPractice}>
                    <IconPlay aria-hidden="true" /> Practice {practicable === 1 ? 'this moment' : `these ${practicable} moments`}
                </button>
            )}
            {(['costly', 'missed', 'good'] as const).filter(group => moments[group].length > 0).map(group => (
                <div key={group} className={`key-moment-group key-moment-group-${group}`} role="group" aria-label={GROUP_HEADINGS[group]}>
                    <h4>
                        {GROUP_HEADINGS[group]}
                        {moments.counts[group] > moments[group].length && (
                            <span> · {moments[group].length} of {moments.counts[group]} {KEY_MOMENT_GROUP_LABELS[group].many}</span>
                        )}
                    </h4>
                    <div className="critical-moment-list">
                        {moments[group].map(moment => row(moment, group))}
                    </div>
                </div>
            ))}
        </section>
    )
}

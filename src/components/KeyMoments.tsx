import { lazy, Suspense, useId, useMemo, type Ref } from 'react'
import type { PvMove, ReviewRow } from '../engine/analysis'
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
import { formatAccuracyValue } from '../engine/panelReadings'
import { REVIEW_LABELS } from '../engine/reviewLabels'
import { alreadyLosing, moveImpactLabel } from '../engine/reviewImpact'
import { explainFault, needsWhyLine, type WhyLine, type WhyReading } from '../engine/whyLines'
import type HumanInsightsPart from './HumanInsights'
import { IconAlert, IconChevronLeft, IconChevronRight, IconPlay, IconShare } from './icons'

/** With the human model and its download. An extra: a review whose extra will not load is still a review. */
const HumanInsights = lazy<typeof HumanInsightsPart>(() => import('./HumanInsights').catch(() => ({ default: () => <></> })))

/**
 * The top of a finished review: what happened, and the way back to it.
 *
 * "Next key moment" is the first thing to press, and from the end of the game
 * -- where a review leaves the board -- it reads "First key moment". The
 * moments below it are grouped as costly moves, missed chances and good moves,
 * each one press from the board; "Practice these N moments" asks the costly
 * ones and the missed ones in turn. See `keyMoments.ts` for the rules.
 *
 * Standing at a mistake or a blunder, the card says why it was one, with a
 * line to play through (`whyLines.ts`).
 */

type Props = {
    moments: KeyMomentsData
    /** Every row of the reviewed line, whatever the report is filtered to. */
    rows: readonly ReviewRow[]
    /** Of the whole reviewed line, whatever the report below is filtered to. */
    accuracy: { white: number | null; black: number | null }
    /** Whose moves are the reader's, when that is known. */
    readerSide?: 'w' | 'b' | null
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
    onPlayOut?: (row: ReviewRow) => void
    /**
     * The reviewed line's positions, from its root, and the report's readings
     * by position: what a why-line is read off (`whyLines.ts`).
     */
    positions: ReadonlyArray<{ fen: string }>
    readings: ReadonlyMap<string, WhyReading>
    /** Point at or focus a move of a why-line: show where it lands. */
    onWhyPreview: (row: ReviewRow, why: WhyLine, step: PvMove) => void
    onWhyPreviewEnd: () => void
    /** Click a move of a why-line: walk the line onto the board, up to that move. */
    onWhyPlay: (row: ReviewRow, why: WhyLine, step: PvMove) => void
    /** Send the review to another app; absent where the browser has no share sheet. */
    onShare?: () => void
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
    moments, rows, accuracy, readerSide, boardNodeIndex, reachable, experience, notes, hideAnswers, emptyCopy, onGoTo, onStep, onRowAction, onPractice, onPlayOut,
    positions, readings, onWhyPreview, onWhyPreviewEnd, onWhyPlay, onShare, ref,
}: Props) {
    const headingId = useId()
    const summary = describeKeyMoments(moments)
    const next = nextKeyMoment(moments.all, boardNodeIndex)
    const previous = previousKeyMoment(moments.all, boardNodeIndex)
    const position = keyMomentPosition(moments.all, boardNodeIndex)
    const practicable = moments.practicable.length
    const chosen = moments.practicable.find(m => m.ply - 1 === boardNodeIndex)
        ?? moments.practicable.find(m => m.ply === boardNodeIndex) ?? moments.practicable[0]
    // The faults the board stands at, before the move or just after it: the
    // one Next lands on, and the one a row of the move list goes to. Both,
    // where one fault answers another. Only these are explained.
    const explained = useMemo(() => moments.all.flatMap(moment => {
        if (!needsWhyLine(moment) || (moment.ply - 1 !== boardNodeIndex && moment.ply !== boardNodeIndex)) return []
        const before = positions[moment.ply - 1]
        const after = positions[moment.ply]
        if (!before || !after) return []
        const why = explainFault(moment, before.fen, after.fen, readings.get(before.fen), readings.get(after.fen))
        return why ? [{ moment, why }] : []
    }), [boardNodeIndex, moments.all, positions, readings])
    const explainedMoments = useMemo(() => explained.map(({ moment }) => moment), [explained])
    // Where a practice question is asked: the position before each fault with
    // an engine move to find. A line that starts there plays that move, so
    // while the answers are kept back it is kept back too -- the engine's own
    // move from before a fault, and the reply to a blunder that the next move
    // missed, which is the same move.
    const questions = new Set(moments.practicable.map(moment => moment.ply - 1))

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
                {/* Named by what it shows, after a verb that only a screen
                    reader hears: the grade, the cost and the best move are
                    as much the row's label as the move is. (The spaces keep
                    the words apart when read; grids lay out none.) */}
                <button
                    type="button"
                    className="critical-moment-main"
                    aria-current={moment.ply - 1 === boardNodeIndex ? 'step' : undefined}
                    disabled={!reachable(moment)}
                    title={hideAnswers ? undefined : bestHint ?? undefined}
                    onClick={() => onGoTo(moment)}
                >
                    <span className="visually-hidden">Review position before </span>
                    <span className="critical-moment-move">
                        <strong>{moveName(moment)}</strong>{' '}
                        <span>{REVIEW_LABELS[moment.quality]}{alreadyLosing(moment) && ' · already losing'}{note && ` · ${COACH_NOTE_LABELS[note]}`}</span>
                    </span>
                    {group !== 'good' && (
                        <>{' '}<span className="critical-moment-impact">{moveImpactLabel(moment)}</span></>
                    )}
                    {group !== 'good' && bestHint && !hideAnswers && (
                        <>{' '}<span className="critical-moment-best">{bestHint}</span></>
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
            <div className="key-moments-heading">
                <h3 id={headingId}><span className="section-icon"><IconAlert /></span> Key moments</h3>
                {(accuracy.white !== null || accuracy.black !== null) && (
                    <p className="key-moments-accuracy" data-testid="headline-accuracy">
                        Accuracy
                        <span>White{readerSide === 'w' && ' (you)'} <strong>{formatAccuracyValue(accuracy.white)}</strong></span>
                        <span>Black{readerSide === 'b' && ' (you)'} <strong>{formatAccuracyValue(accuracy.black)}</strong></span>
                    </p>
                )}
            </div>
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
            {/* Polite, so stepping to a moment reads out why it was one. */}
            <div className="why-lines" aria-live="polite" data-testid="why-lines">
                {explained.map(({ moment, why }) => {
                    const note = notes?.get(moment.ply)
                    const hidden = hideAnswers && questions.has(why.from === 'before' ? moment.ply - 1 : moment.ply)
                    return (
                        <div key={`${moment.ply}-${moment.uci}`} className={`why-line why-line-${why.kind} quality-${moment.quality}`} data-testid="why-line">
                            <p className="why-line-text">
                                <strong>{moveName(moment)} · {REVIEW_LABELS[moment.quality]}{note && ` · ${COACH_NOTE_LABELS[note]}`}.</strong>{' '}
                                {hidden ? `${why.hint ?? why.text}.` : `${why.text}:`}
                            </p>
                            {!hidden && (
                                <p className="pv-moves why-line-moves">
                                    {why.steps.map(step => (
                                        <button
                                            key={`${step.index}-${step.uci}`}
                                            type="button"
                                            className="pv-move"
                                            onClick={() => onWhyPlay(moment, why, step)}
                                            onMouseEnter={() => onWhyPreview(moment, why, step)}
                                            onMouseLeave={onWhyPreviewEnd}
                                            onFocus={() => onWhyPreview(moment, why, step)}
                                            onBlur={onWhyPreviewEnd}
                                            title={`Point at ${step.san} to see the position; click to play the line on the board`}
                                            aria-label={`Play this line up to ${step.numbered}`}
                                        >
                                            {step.prefix && <span className="pv-move-number">{step.prefix}</span>}
                                            {step.san}
                                        </button>
                                    ))}
                                </p>
                            )}
                        </div>
                    )
                })}
            </div>
            <Suspense fallback={null}>
                <HumanInsights rows={rows} mistakes={explainedMoments} positions={positions} moveName={moveName}
                    reachable={reachable} onGoTo={onGoTo} />
            </Suspense>
            {practicable > 0 && (
                <button type="button" className="key-moments-practice" onClick={onPractice}>
                    <IconPlay aria-hidden="true" /> Practice {practicable === 1 ? 'this moment' : `these ${practicable} moments`}
                </button>
            )}
            {onPlayOut && chosen && (
                <button type="button" className="key-moments-practice key-moment-followup" onClick={() => onPlayOut(chosen)}>
                    <IconChevronRight aria-hidden="true" /> Play it out · before {moveName(chosen)}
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
            {onShare && (
                <button type="button" className="key-moments-share" onClick={onShare}>
                    <IconShare aria-hidden="true" /> Share review
                </button>
            )}
        </section>
    )
}

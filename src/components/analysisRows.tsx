import { uciToSan } from '../engine/analysis'
import { drillProgress, expectedDrillMove } from '../engine/lineDrill'
import type { DrillState } from '../hooks/useLineDrill'
import type { PracticeRun, ReviewPracticeState } from '../hooks/useReviewPractice'
import { IconSearch, IconStop, IconSwords } from './icons'

/*
 * The rows the Analyze and Review tabs share, and what the board's strip says
 * while an exercise is running. One chunk, fetched with whichever tab opens
 * first (`analysisRowsChunk.ts`), so none of them waits on its own.
 */

/**
 * The Coach/Pro switch, on both tabs it governs.
 *
 * It only ever rendered on Analyze, and it decides what Review shows too --
 * the engine columns in the move list, the ACPL tile, the Book vs Engine
 * card. So a reader on Review could see the pro detail appear and disappear
 * with no control in front of them to explain it.
 */
export function ExperienceToggle({ value, onChange }: {
  value: 'beginner' | 'pro'
  onChange: (value: 'beginner' | 'pro') => void
}) {
  return (
    <div className="analysis-experience-toggle" role="group" aria-label="Analysis experience">
      {([
        { id: 'beginner', label: 'Coach' },
        { id: 'pro', label: 'Pro' },
      ] as const).map(option => (
        <button
          key={option.id}
          type="button"
          className={`mode-pill ${value === option.id ? 'active' : ''}`}
          aria-pressed={value === option.id}
          onClick={() => onChange(option.id)}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}

/**
 * The switch behind `continuousAnalysis`, drawn under the Coach/Pro toggle
 * on both analysis tabs and only in Pro, for the reason given there.
 */
export function KeepSearchingSwitch({ checked, onChange }: { checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label
      className="switch-control keep-searching-switch"
      title="Search the position until the board moves, instead of stopping at the depth slider. Stop still stops it, and a hidden tab pauses it."
    >
      <input
        type="checkbox"
        checked={checked}
        onChange={event => onChange(event.target.checked)}
        data-testid="keep-searching"
      />
      <span>Keep searching until the board moves</span>
    </label>
  )
}

/** What a running drill has to say, for the card and for the strip. */
function describeDrill(drill: DrillState, fen: string, canReturn: boolean) {
  const { done, total } = drillProgress(drill.line, drill.ply)
  const finished = done >= total
  const awayFromLine = !finished && drill.expectedFen !== fen
  const expected = expectedDrillMove(drill.line, drill.ply)
  const answerSan = drill.revealed && expected ? uciToSan(drill.expectedFen, expected) ?? expected : null
  const progress = finished
    ? `Line complete — ${total} ${total === 1 ? 'move' : 'moves'} practised.`
    : awayFromLine
      ? `Paused at move ${done + 1} of ${total} — the board has moved off the line.`
      : `Playing ${drill.line.side === 'white' ? 'White' : 'Black'} · move ${done + 1} of ${total}`
  const detail = awayFromLine
    ? canReturn
      ? 'Return to the question you left, or restart from the beginning.'
      : 'That question is no longer in this study. Restart to practise the line again.'
    : !finished && answerSan
      ? drill.misses > 0 ? `Not the line. It plays ${answerSan}.` : `The line plays ${answerSan}.`
      : !finished && drill.misses > 0 ? 'Not the line. Try again.' : null
  // Every rejected answer needs a fresh live update, including attempts
  // after the hint has already been revealed and its wording stays the same.
  const attempt = !finished && !awayFromLine && drill.misses > 0 ? `Attempt ${drill.misses}.` : null
  const spoken = `Drill. ${[progress, ...(detail ? [detail] : []), ...(attempt ? [attempt] : [])]
    .map(text => text.endsWith('.') ? text : `${text}.`).join(' ')}`
  return { done, total, finished, awayFromLine, answerSan, progress, detail, spoken }
}

type DrillCardProps = {
  drill: DrillState
  fen: string
  canReturn: boolean
  onReveal: () => void
  onReturn: () => void
  onRestart: () => void
  onEnd: () => void
}

export function DrillCard({ drill, fen, canReturn, onReveal, onReturn, onRestart, onEnd }: DrillCardProps) {
  const { finished, awayFromLine, progress, detail } = describeDrill(drill, fen, canReturn)
  return (
    <section className="panel-card drill-card" aria-label="Line drill">
      <h3><span className="section-icon"><IconSwords /></span> Drill</h3>
      {/* The board strip owns automatic announcements. Keep this detail
          readable without repeating the same live result from two places. */}
      <div className="drill-feedback" role="status" aria-live="off" aria-atomic="true">
        <p className="drill-progress">{progress}</p>
        {detail && <p className="drill-miss panel-copy small">{detail}</p>}
      </div>
      <div className="inline-actions">
        {!finished && !awayFromLine && !drill.revealed && (
          <button type="button" className="btn-cancel" onClick={onReveal}>
            Show move
          </button>
        )}
        {awayFromLine && <button type="button" className="btn-cancel" onClick={onReturn}
          onFocus={event => {
            const button = event.currentTarget
            requestAnimationFrame(() => {
              // Nested native focus scrolling can leave part of this action
              // above the viewport. Correct only the control still focused.
              if (document.activeElement !== button) return
              const bounds = button.getBoundingClientRect()
              if (bounds.top < 0 || bounds.bottom > window.innerHeight) {
                button.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' })
              }
            })
          }}
          disabled={!canReturn} title={canReturn ? 'Continue without resetting your progress.' : 'Restart to practise this line again.'}>
          Return to drill
        </button>}
        <button type="button" className="btn-cancel" onClick={onRestart}>
          Restart
        </button>
        <button type="button" className="btn-cancel" onClick={onEnd}>
          {finished ? 'Done' : 'Stop drilling'}
        </button>
      </div>
    </section>
  )
}

/**
 * What the strip says while a drill is running, from the same three numbers
 * the card reads. Short, because the strip is a row of pills and this one
 * has to fit beside the turn: the card below carries the whole sentence and
 * the buttons.
 *
 * On a phone the card is below the fold, so the verdict goes here, where the
 * moves are made -- the same slot the review's practice uses.
 */
export function DrillStrip({ drill, fen, canReturn }: { drill: DrillState; fen: string; canReturn: boolean }) {
  const { done, total, finished, awayFromLine, answerSan, spoken } = describeDrill(drill, fen, canReturn)
  const missed = drill.misses > 0
  const [tone, label] = finished ? ['correct', 'Drill · done']
    : awayFromLine ? ['away', `Drill · paused ${done + 1}/${total}`]
      : answerSan ? [missed ? 'retry' : 'ready', `Answer ${answerSan} · ${done + 1}/${total}`]
        : missed ? ['retry', `Not the line · ${done + 1}/${total}`]
          : ['ready', `Drill · ${done + 1}/${total}`]
  return (
    <span className={`board-meta-drill ${tone}`} role="status" aria-live="polite" aria-atomic="true" aria-label={spoken}>
      {label}
    </span>
  )
}

export function PlayFromHereRow({ reason, onPlay }: { reason: string | null; onPlay: () => void }) {
  return (
    <div className="inline-actions play-from-here-row">
      <button
        type="button"
        className="play-from-here-btn"
        onClick={onPlay}
        disabled={Boolean(reason)}
        title={reason ?? 'Take the move against the engine from this position'}
        aria-label={reason ? `Play from here unavailable. ${reason}` : 'Play from here against the engine'}
      >
        <IconSwords /> Play from here
      </button>
    </div>
  )
}

/** Per side, because a repertoire is: the same line is one thing to know as White and another as Black. */
export function DrillRow({ whiteReason, blackReason, onStart }: {
  whiteReason: string | null
  blackReason: string | null
  onStart: (side: 'white' | 'black') => void
}) {
  return (
    <div className="inline-actions drill-row">
      <span className="drill-row-label">Drill this line</span>
      {([['white', 'White', whiteReason], ['black', 'Black', blackReason]] as const).map(([side, name, reason]) => (
        <button
          key={side}
          type="button"
          className="drill-btn"
          onClick={() => onStart(side)}
          disabled={Boolean(reason)}
          title={reason ?? `Play this line from memory as ${name}`}
          aria-label={reason ? `Drill as ${name} unavailable. ${reason}` : `Drill this line as ${name}`}
        >
          {name}
        </button>
      ))}
    </div>
  )
}

export function ReviewGameButtonRow({ busy, finished, reason, label, text, onStop, onStart }: {
  busy: boolean
  finished: boolean
  reason: string | null
  label: string
  text: string
  onStop: () => void
  onStart: () => void
}) {
  return (
    <div className={`inline-actions ${finished ? 'review-rerun-row' : ''}`}>
      <button
        type="button"
        className={`batch-review-btn ${busy ? 'btn-primary' : ''} ${finished ? 'quiet' : ''}`}
        onClick={busy ? onStop : onStart}
        disabled={Boolean(reason)}
        title={reason ?? (finished
          ? 'Search again anything missing, at the current depth and engine; readings this review already has are kept.'
          : undefined)}
        aria-label={label}
        onKeyDown={event => { if (event.key === 'Enter' && event.repeat) event.preventDefault() }}
      >
        {busy ? <IconStop /> : <IconSearch />} {text}
      </button>
    </div>
  )
}

/** What the practice question says: aloud, and in the strip. */
function describePractice(practice: ReviewPracticeState, awaitingAnswer: boolean): { spoken: string; shown: string } {
  const { status, solvedSan, expectedSan, attempts, lastCheck, moveLabel, checking } = practice
  if (status === 'correct') {
    return solvedSan
      ? { spoken: `Correct. ${solvedSan} is as good as the engine's move, ${expectedSan}.`, shown: `Correct · ${solvedSan} · engine ${expectedSan}` }
      : { spoken: `Correct. The best move was ${expectedSan}.`, shown: `Correct · ${expectedSan}` }
  }
  if (status === 'checking' && checking) {
    return { spoken: `Checking ${checking.move.san} against the engine's move.`, shown: `Checking ${checking.move.san}…` }
  }
  if (!awaitingAnswer) {
    return {
      spoken: status === 'retry'
        ? `Try again. The best move is ${expectedSan}. Attempt ${attempts}.`
        : `The best move is ${expectedSan}. Play it on the board.`,
      shown: `Answer · ${expectedSan}`,
    }
  }
  if (status === 'retry') {
    return lastCheck?.kind === 'unknown'
      ? {
        spoken: `${lastCheck.san} could not be checked, so it does not count. The position was reset; try again.`,
        shown: 'Couldn’t check · try again',
      }
      : { spoken: `Not quite. The position was reset; try another move. Attempt ${attempts}.`, shown: 'Not quite · try again' }
  }
  return { spoken: `Practice the position before ${moveLabel}. Find a better move.`, shown: `Practice · improve on ${moveLabel}` }
}

export function PracticeStrip({ practice, awaitingAnswer, run, onReveal, onNext, onExit }: {
  practice: ReviewPracticeState
  awaitingAnswer: boolean
  run: PracticeRun | null
  onReveal: () => void
  onNext: () => void
  onExit: () => void
}) {
  const { spoken, shown } = describePractice(practice, awaitingAnswer)
  const checking = practice.status === 'checking'
  return (
    <div className={`board-meta-practice ${practice.status}`} data-review-practice>
      {run && (
        <span className="practice-run-count" aria-label={`Moment ${run.at + 1} of ${run.plies.length}`}>
          {run.at + 1}/{run.plies.length}
        </span>
      )}
      <span role="status" aria-live="polite" aria-label={spoken}>{shown}</span>
      {awaitingAnswer && !checking && (
        <button type="button" onClick={onReveal}>
          Show<span className="practice-wide"> move</span>
        </button>
      )}
      {/* A run of the review's moments: on to the next once this
          one is answered, solved or shown. */}
      {run && !awaitingAnswer && !checking && run.at < run.plies.length - 1 && (
        <button type="button" className="practice-run-next" onClick={onNext}
          aria-label={`Next moment, ${run.at + 2} of ${run.plies.length}`}>
          Next<span className="practice-wide"> moment</span> · {run.at + 2}/{run.plies.length}
        </button>
      )}
      <button type="button" onClick={onExit}>
        {practice.status === 'correct' ? 'Done' : 'Exit'}
      </button>
    </div>
  )
}

import { useEffect, useId, useRef, useState } from 'react'
import { pvLineMoves } from '../engine/analysis'
import { attemptFromText } from '../engine/deckSession'
import { loadDeck, type StoredDeck } from '../engine/deckStorage'
import { localDay, type PlayOutResult } from '../engine/mistakeDeck'
import {
  attachSource, fromMoment, SAMPLE, selectExercises, validExercise,
  type Exercise, type PlayOutRequest,
} from '../engine/playOut'
import { describePracticeLine, explainLine } from '../engine/practiceExplanation'
import { listSavedReviews } from '../engine/savedReviewStorage'
import { useModalFocus } from '../hooks/useModalFocus'
import { usePlayOut, type ExerciseResult } from '../hooks/usePlayOut'
import { IconPlay } from './icons'
import { PracticeBoard, type PracticeArt } from './PracticeBoard'
import './NewGameDialog.css'
import './DeckDialog.css'
import './PlayOutDialog.css'

type Props = PracticeArt & {
  request: PlayOutRequest
  onClose: () => void
  onChanged: (deck: StoredDeck) => void
  onOpenGame: (id: string, ply?: number) => Promise<void>
  onQuick: () => void
  onImport: () => void
}

async function prepare(request: PlayOutRequest) {
  if (request.kind === 'sample') return { exercises: [SAMPLE], today: [] }
  if (request.kind === 'review') {
    const exercise = fromMoment(request)
    return { exercises: exercise && validExercise(exercise) ? [exercise] : [], today: [] }
  }
  const [{ cards }, reviews] = await Promise.all([loadDeck(), listSavedReviews().catch(() => [])])
  const now = Date.now()
  const today = cards.flatMap(card => card.playOut?.day === localDay(now) && card.playOut.second ? [card.playOut] : [])
  const exercises = selectExercises(cards, now, request.kind === 'focus' ? request.moves : undefined)
    .map(exercise => attachSource(exercise, reviews)).filter(validExercise)
  return { exercises, today }
}

const outcomeText = { 'first-try': 'First try', 'after-retry': 'With help or retry', shown: 'Shown', skipped: 'Not asked' }

function Results({ results }: { results: Array<ExerciseResult | PlayOutResult> }) {
  return <div className="play-out-results">
    {(['first', 'second'] as const).map(key => {
      const answers = results.map(r => r[key]).filter(value => value && value !== 'skipped')
      const count = (kind: string) => answers.filter(answer => answer === kind).length
      return <div key={key}>
        <strong>{key === 'first' ? 'First move' : 'Follow-up'}</strong>
        <p>{answers.length ? `${count('first-try')} of ${answers.length} first try` : 'None asked'}</p>
        {count('after-retry') > 0 && <p>{count('after-retry')} with help or retry</p>}
        {count('shown') > 0 && <p>{count('shown')} shown</p>}
      </div>
    })}
  </div>
}

export function PlayOutDialog(props: Props) {
  const { request, onClose, onQuick, onImport } = props
  const title = useId()
  const panel = useRef<HTMLDivElement>(null)
  const [session, setSession] = useState<Awaited<ReturnType<typeof prepare>> | null>(null)
  const doneRef = useRef<HTMLDivElement>(null)
  const [error, setError] = useState('')
  const [results, setResults] = useState<ExerciseResult[]>([])
  const [retry, setRetry] = useState<Exercise | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [original, setOriginal] = useState<ExerciseResult | null>(null)
  useModalFocus(true, panel, onClose)
  useEffect(() => {
    let cancelled = false
    prepare(request).then(next => {
      if (!cancelled) setSession(next)
    }, () => {
      if (!cancelled) setError('Could not read your deck. You can still try the example.')
    })
    return () => { cancelled = true }
  }, [request])

  const exercises = session?.exercises ?? []
  const at = results.length
  const exercise = retry ?? exercises[at]
  const label = request.kind === 'focus' ? request.title : 'Your games'
  const finished = !exercise && results.length > 0
  useEffect(() => { if (finished) doneRef.current?.focus() }, [finished])
  const summary = finished ? results : (session?.today ?? [])
  return <div className="dialog-backdrop" onClick={onClose}>
    <div className="dialog-panel deck-dialog play-out-dialog" ref={panel} role="dialog" aria-modal="true"
      aria-labelledby={title} onClick={e => e.stopPropagation()}>
      <header className="dialog-header">
        <span className="dialog-icon"><IconPlay /></span>
        <div className="deck-heading">
          <h2 id={title}>Play it out</h2>
          <p className="deck-progress">{exercise?.sample ? 'Example · Unscored' : exercise
            ? `${label} · ${at + 1} of ${exercises.length}${exercise.resume ? ' · Resuming' : exercise.scheduled ? '' : ' · Unscored'}`
            : finished ? 'Session complete' : 'Practise your next two moves'}</p>
        </div>
      </header>
      {exercise ? <Question key={`${at}-${attempt}`} {...props} exercise={exercise}
        last={at + 1 >= exercises.length} onRetry={result => {
          setOriginal(original ?? result)
          setAttempt(attempt + 1)
          setRetry({ ...exercise, scheduled: false, resume: false })
        }} onNext={result => {
          setResults([...results, original ?? result])
          setOriginal(null)
          setRetry(null)
        }} /> : <>
        <div className="dialog-body deck-done" role="status" ref={doneRef} tabIndex={-1}>
          {error ? <p>{error}</p> : !session ? <p>Preparing positions…</p> : <>
            <p>{finished ? 'Here’s how you did.' : request.kind === 'focus' || request.kind === 'review'
              ? 'No playable positions remain in this selection.' : 'No positions due. Review a game or try the example.'}</p>
            {summary.length > 0 && <>
              {!finished && <p>Today’s practice</p>}
              <Results results={summary} />
            </>}
            {finished && exercises.some(item => item.scheduled) && <p className="deck-done-detail">Only the first decision sets each card’s next practice date.</p>}
          </>}
        </div>
        <footer className="dialog-actions deck-actions">
          {!finished && (session || error) && <button type="button" className="btn-cancel" onClick={() => { setError(''); setSession({ exercises: [SAMPLE], today: [] }) }}>Try example</button>}
          {finished && <button type="button" className="btn-cancel" onClick={onQuick}>Quick deck</button>}
          <button type="button" className="btn-cancel" onClick={onImport}>Review games</button>
          <button type="button" className="btn-start" onClick={onClose}>Close</button>
        </footer>
      </>}
    </div>
  </div>
}

type QuestionProps = Props & {
  exercise: Exercise
  last: boolean
  onNext: (result: ExerciseResult) => void
  onRetry: (result: ExerciseResult) => void
}

function Question({ exercise, theme, pieces, onClose, onOpenGame, onChanged, onNext, onRetry, last }: QuestionProps) {
  const { card, source } = exercise
  const { step, position, expected, answer, message, busy, warning, hint } = usePlayOut(exercise, onChanged)
  const [view, setView] = useState<{ line: number; index: number } | null>(null)
  const [sourceError, setSourceError] = useState(false)
  const prompt = useRef<HTMLDivElement>(null)
  // Focus restores the keyboard position. A persistent live region carries
  // updates even when the screen reader restores focus silently after the
  // old move field disappears, or when a reply arrives without a focus change.
  useEffect(() => { prompt.current?.focus() }, [step.kind])
  const done = step.kind === 'done' ? step : null
  const why = done ? explainLine(card.fen, done.moves) : null
  const game = [card.playedUci, ...(card.context?.reply ? [card.context.reply] : [])]
  const moves = done ? done.moves : step.kind === 'second' ? [step.first, step.next.reply]
    : step.kind === 'reply' ? [step.first] : []
  const lines = [pvLineMoves(card.fen, moves), pvLineMoves(card.fen, game)]
  const active = view ?? { line: 0, index: why?.index ?? moves.length - 1 }
  const shown = lines[active.line]?.[active.index]
  const squares = active.index === why?.index && active.line === 0 && why.squares.length ? why.squares
    : shown ? [shown.uci.slice(0, 2), shown.uci.slice(2, 4)] : []
  const side = card.side === 'w' ? 'White' : 'Black'
  const status = step.kind === 'reply' ? '' : busy || message
  const spoken = step.kind === 'second' || step.kind === 'reply' ? describePracticeLine(card.fen, moves).join(' ') : ''
  const announcement = done ? `${done.end ?? 'Compare the lines.'} ${why?.text} First move. ${outcomeText[done.result.first]}. Follow-up. ${outcomeText[done.result.second]}.`
    : step.kind === 'second' ? `${spoken} ${side} to move. What comes next?`
      : step.kind === 'reply' ? `${spoken} Checking the reply.` : `${side} to move. Find a better move.`
  const comparison = done && view && (shown
    ? `${view.line ? 'Game' : 'Practice'}. ${describePracticeLine(card.fen, view.line ? game : moves)[view.index]}`
    : `Start position. ${side} to move.`)
  return <>
    <div className="dialog-body">
      <div className="deck-card">
        <span role="status" aria-atomic="true" className="visually-hidden">{step.kind !== 'first' && announcement}</span>
        <div ref={prompt} tabIndex={-1} className="deck-prompt" role="group"
          aria-label={step.kind === 'first' ? announcement : done ? 'Comparison' : step.kind === 'reply' ? 'Reply' : 'Follow-up'}>
          <span aria-hidden="true">{done ? <><strong>{done.end ?? 'Compare the lines.'}</strong> {why?.text}</>
            : step.kind === 'reply' ? <><strong>{lines[0]?.[0]?.numbered}</strong> · Checking the reply…</>
            : step.kind === 'second' ? <><strong>{lines[0]!.map(m => m.numbered).join(' ')}</strong> · {side} to move. What comes next?</>
              : <><strong>{side} to move.</strong> Find a better move.</>}</span>
        </div>
        <PracticeBoard key={step.kind} position={done || step.kind === 'reply' ? shown?.fenAfter ?? card.fen : position.fen}
          side={card.side} theme={theme} pieces={pieces} enabled={!done && !busy}
          highlighted={squares} onMove={answer} hideField={Boolean(done)} />
        {done ? <>
          <span className="visually-hidden" role="status">{comparison}</span>
          <div className="play-out-lines">
            {lines.map((line, i) => <div key={i}>
              <strong>{i ? 'Game' : 'Practice'}</strong>
              {line.map((move, index) => <button key={index} type="button" aria-pressed={active.line === i && active.index === index}
                onClick={() => setView({ line: i, index })}>{move.numbered}</button>)}
            </div>)}
            <div>
              <button type="button" aria-pressed={active.index === -1} onClick={() => setView({ line: 0, index: -1 })}>Start position</button>
              {source && <button type="button" onClick={() => onOpenGame(source.id, source.ply).catch(() => setSourceError(true))}>Open game</button>}
            </div>
          </div>
          <p className="deck-status">{card.title} · {card.moveLabel}
            {card.context?.loss !== undefined && <> · Winning chances fell by {card.context.loss.toFixed(1)} percentage points</>}
            <br />First move · {outcomeText[done.result.first]}<br />Follow-up · {outcomeText[done.result.second]}</p>
          {sourceError && <p role="alert">That saved review is no longer available.</p>}
        </> : <p className="deck-status">
          <span role="status">{status}</span>
          {!status && (step.kind === 'second' ? 'Finish the idea.' : step.kind === 'first' ? 'Choose a piece or enter a move.' : '')}
        </p>}
        {warning && <p role="alert" className="deck-error">{warning}</p>}
      </div>
    </div>
    <footer className="dialog-actions deck-actions">
      <button type="button" className="btn-cancel" onClick={onClose}>Close</button>
      <span className="deck-actions-spacer" />
      {done ? <>
        <button type="button" className="btn-cancel" onClick={() => onRetry(done.result)}>Retry unscored</button>
        <button type="button" className="btn-start" onClick={() => onNext(done.result)}>{last ? 'Finish' : 'Next'}</button>
      </> : <>
        <button type="button" className="btn-cancel" disabled={Boolean(busy)} onClick={hint}>Hint</button>
        <button type="button" className="btn-cancel" disabled={Boolean(busy)}
          onClick={() => void answer(attemptFromText(position.fen, expected), true)}>Show answer</button>
      </>}
    </footer>
  </>
}

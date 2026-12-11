import { useCallback, useEffect, useId, useMemo, useRef, useState, type CSSProperties, type FormEvent } from 'react'
import { Chessboard, type PieceRenderObject } from 'react-chessboard'
import type { BoardTheme } from '../engine/boardThemes'
import { practiseCard } from '../engine/deckScheduler'
import {
  DECK_LABEL_WORDS, attemptFromSquares, attemptFromText, immediateVerdict, outcomeOf, type DeckAttempt,
} from '../engine/deckSession'
import { updateDeck, type DeckChange, type StoredDeck } from '../engine/deckStorage'
import {
  NEW_CARDS_PER_DAY, deckQueue, practiceStreak, withPracticeDay, withRemovedCard, type DeckCard,
} from '../engine/mistakeDeck'
import { createPracticeJudge, type PracticeJudge } from '../engine/practiceJudge'
import type { EngineProfile } from '../engine/profiles'
import { useModalFocus } from '../hooks/useModalFocus'
import { IconRefresh } from './icons'
import './NewGameDialog.css'
import './DeckDialog.css'

type Props = {
  open: boolean
  onClose: () => void
  /** The engine that judges a move other than the answer. */
  profile: EngineProfile
  theme: BoardTheme
  pieces?: PieceRenderObject
  /** Called after every change to the deck, so the first screen's count follows. */
  onChanged: (deck: StoredDeck) => void
}

type Answer = {
  /** Wrong moves tried so far. */
  wrongTries: number
  status: 'ready' | 'checking' | 'retry' | 'solved' | 'shown'
  /** The move on the board while it is judged, or the one that solved it, or the answer shown. */
  shown: DeckAttempt | null
  message: string
}

const READY: Answer = { wrongTries: 0, status: 'ready', shown: null, message: '' }

/** What the judge made of a move that was not the answer. */
const REJECTED_WORDS: Record<'good' | 'inaccuracy' | 'mistake' | 'blunder', string> = {
  good: 'playable, but not as good as the answer',
  inaccuracy: 'an inaccuracy here',
  mistake: 'a mistake here',
  blunder: 'a blunder here',
}

function plural(count: number, one: string, many = `${one}s`) {
  return `${count} ${count === 1 ? one : many}`
}

function errorText(reason: unknown, fallback: string) {
  return reason instanceof Error && reason.message ? reason.message : fallback
}

/**
 * The mistake deck: today's cards, one at a time, on a board of their own.
 *
 * Its own board rather than the main one, which holds the reader's game: a
 * card is a position from some other game, and practising it must not cost
 * the game on the board. The answer is the engine's move or any move the
 * review would grade Excellent, judged by the same search practice uses.
 * Nothing is self-graded: found at once, found after a wrong try, or shown.
 * A card whose answer was shown comes back once at the end of the session,
 * which is the moment it is most worth a second look.
 */
export function DeckDialog({ open, onClose, profile, theme, pieces, onChanged }: Props) {
  const panelRef = useRef<HTMLDivElement>(null)
  const promptRef = useRef<HTMLParagraphElement>(null)
  const doneRef = useRef<HTMLDivElement>(null)
  const titleId = useId()
  const typedId = useId()
  const statusId = useId()
  const [deck, setDeck] = useState<StoredDeck | null>(null)
  /** When the deck was last read or written: what "today" and the streak are counted from. */
  const [readAt, setReadAt] = useState(0)
  const [error, setError] = useState<string | null>(null)
  /** Today's cards by id, fixed when the dialog opens so a card answered is not asked twice. */
  const [session, setSession] = useState<string[]>([])
  /** Cards shown once this session, asked again at its end. */
  const [reasked, setReasked] = useState<ReadonlySet<string>>(new Set())
  const [practised, setPractised] = useState(0)
  const [at, setAt] = useState(0)
  const [answer, setAnswer] = useState<Answer>(READY)
  const [typed, setTyped] = useState('')
  const [selected, setSelected] = useState<string | null>(null)
  const judgeRef = useRef<PracticeJudge | null>(null)
  const generationRef = useRef(0)

  useModalFocus(open, panelRef, onClose)

  const write = useCallback(async (change: (deck: StoredDeck) => DeckChange | null) => {
    try {
      const next = await updateDeck(change)
      setDeck(next)
      setReadAt(Date.now())
      onChanged(next)
      setError(null)
      return next
    } catch (reason) {
      setError(errorText(reason, 'The deck could not be saved.'))
      return null
    }
  }, [onChanged])

  useEffect(() => {
    if (!open) return
    const generation = ++generationRef.current
    setDeck(null)
    setError(null)
    setAnswer(READY)
    setAt(0)
    setPractised(0)
    setReasked(new Set())
    setTyped('')
    setSelected(null)
    updateDeck(() => null).then(loaded => {
      if (generation !== generationRef.current) return
      const now = Date.now()
      const queue = deckQueue(loaded.cards, now)
      setDeck(loaded)
      setReadAt(now)
      setSession([...queue.due, ...queue.fresh].map(card => card.id))
    }, reason => {
      if (generation !== generationRef.current) return
      setError(errorText(reason, 'The deck could not be opened.'))
    })
    return () => {
      generationRef.current += 1
      judgeRef.current?.dispose()
      judgeRef.current = null
    }
  }, [open])

  const byId = useMemo(() => new Map((deck?.cards ?? []).map(card => [card.id, card])), [deck])
  const card: DeckCard | undefined = byId.get(session[at] ?? '')
  const remaining = session.slice(at).filter(id => byId.has(id)).length
  const streak = deck ? practiceStreak(deck.days, readAt) : 0
  const resolved = answer.status === 'solved' || answer.status === 'shown'

  // Each new card is announced by moving to its prompt, which a screen reader
  // reads, and which opens no keyboard on a phone the way the move field would.
  // Once per card, not per write: an answer's write must leave focus on Next.
  const cardId = card?.id
  const deckLoaded = deck !== null
  const focusedForRef = useRef<string | null>(null)
  useEffect(() => {
    if (!open || !deckLoaded) {
      focusedForRef.current = null
      return
    }
    const key = cardId ? `${at}|${cardId}` : 'done'
    if (focusedForRef.current === key) return
    focusedForRef.current = key
    if (cardId) promptRef.current?.focus({ preventScroll: true })
    else doneRef.current?.querySelector<HTMLElement>('button')?.focus()
  }, [at, cardId, deckLoaded, open])

  // Booted while the reader looks at the first card, so the first judgement does not wait for it.
  useEffect(() => {
    if (!open || !cardId) return
    judgeRef.current ??= createPracticeJudge(profile)
    judgeRef.current.warm()
  }, [cardId, open, profile])

  /**
   * Record how a card went. The session moves on at once -- the count and a
   * shown card's place at the end change with the answer, not when the write
   * lands -- and a failed write says so, leaving the card due as it was.
   */
  const resolve = useCallback(async (target: DeckCard, solved: boolean, wrongTries: number) => {
    const now = Date.now()
    const outcome = outcomeOf({ solved, wrongTries })
    setPractised(count => count + 1)
    if (outcome === 'shown' && !reasked.has(target.id)) {
      setReasked(previous => new Set([...previous, target.id]))
      setSession(ids => [...ids, target.id])
    }
    await write(current => ({
      put: [practiseCard(current.cards.find(found => found.id === target.id) ?? target, outcome, now)],
      days: withPracticeDay(current.days, now),
    }))
  }, [reasked, write])

  const attempt = useCallback(async (move: DeckAttempt | null) => {
    if (!card || resolved || answer.status === 'checking') return
    setSelected(null)
    if (!move) {
      setAnswer(previous => ({ ...previous, message: 'That move is not legal here.' }))
      return
    }
    const verdict = immediateVerdict(card, move.uci)
    if (verdict === 'correct') {
      setAnswer(previous => ({ ...previous, status: 'solved', shown: move, message: `Correct: ${move.san}.` }))
      await resolve(card, true, answer.wrongTries)
      return
    }
    if (verdict === 'played') {
      setAnswer(previous => ({
        ...previous, wrongTries: previous.wrongTries + 1, status: 'retry', shown: null,
        message: `${move.san} is the move from the game. Look for a better one.`,
      }))
      return
    }
    const generation = generationRef.current
    setAnswer(previous => ({ ...previous, status: 'checking', shown: move, message: `Checking ${move.san}…` }))
    judgeRef.current ??= createPracticeJudge(profile)
    const judged = await judgeRef.current.judge({ fen: card.fen, expectedUci: card.bestUci, attemptUci: move.uci, depth: card.depth })
    if (generation !== generationRef.current) return
    if (judged.kind === 'accepted') {
      setAnswer(previous => ({ ...previous, status: 'solved', message: `Correct: ${move.san} is as good as ${card.bestSan}.` }))
      await resolve(card, true, answer.wrongTries)
      return
    }
    setAnswer(previous => ({
      ...previous,
      wrongTries: judged.kind === 'rejected' ? previous.wrongTries + 1 : previous.wrongTries,
      status: 'retry',
      shown: null,
      message: judged.kind === 'rejected'
        ? `${move.san} is ${REJECTED_WORDS[judged.quality]}. Try again.`
        : `${move.san} could not be checked. Try again, or show the answer.`,
    }))
  }, [answer.status, answer.wrongTries, card, profile, resolve, resolved])

  const showAnswer = useCallback(async () => {
    if (!card || resolved || answer.status === 'checking') return
    const move = attemptFromText(card.fen, card.bestUci)
    setSelected(null)
    setAnswer(previous => ({ ...previous, status: 'shown', shown: move, message: `The move was ${card.bestSan}.` }))
    await resolve(card, false, answer.wrongTries)
  }, [answer.status, answer.wrongTries, card, resolve, resolved])

  const next = useCallback(() => {
    setAt(index => index + 1)
    setAnswer(READY)
    setTyped('')
    setSelected(null)
  }, [])

  /** "Do not ask me this again": the card goes, stays gone, and the next one takes its place. */
  const remove = useCallback(async () => {
    if (!card || answer.status === 'checking') return
    const id = card.id
    const removed = await write(current => ({ remove: [id], removed: withRemovedCard(current.removed, id) }))
    if (!removed) return
    setSession(ids => [...ids.slice(0, at).filter(known => known !== id), ...ids.slice(at).filter(known => known !== id)])
    setAnswer(READY)
    setTyped('')
    setSelected(null)
  }, [answer.status, at, card, write])

  const submitTyped = (event: FormEvent) => {
    event.preventDefault()
    if (!card) return
    void attempt(attemptFromText(card.fen, typed))
    setTyped('')
  }

  if (!open) return null

  const position = answer.shown?.fenAfter ?? card?.fen
  const canMove = Boolean(card) && !resolved && answer.status !== 'checking'
  const sideName = card?.side === 'w' ? 'White' : 'Black'
  const total = deck?.cards.length ?? 0
  const waiting = deck ? deckQueue(deck.cards, readAt).waiting : 0
  const highlighted = answer.shown ? [answer.shown.uci.slice(0, 2), answer.shown.uci.slice(2, 4)] : []
  const squareStyles: Record<string, CSSProperties> = {}
  for (const square of highlighted) squareStyles[square] = { background: 'var(--deck-move-highlight)' }
  if (selected) squareStyles[selected] = { ...squareStyles[selected], boxShadow: 'inset 0 0 0 3px var(--accent)' }

  return (
    <div className="dialog-backdrop" onClick={onClose}>
      <div
        ref={panelRef}
        className="dialog-panel deck-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={event => event.stopPropagation()}
      >
        <header className="dialog-header">
          <span className="dialog-icon"><IconRefresh /></span>
          <div className="deck-heading">
            <h2 id={titleId}>Your mistakes</h2>
            {deck && (
              <p className="deck-progress">
                {card ? `${plural(remaining, 'card')} left today` : 'Done for today'}
                {streak > 1 && ` · ${streak} days in a row`}
              </p>
            )}
          </div>
        </header>
        <div className="dialog-body">
          {error && <p className="deck-error" role="alert">{error}</p>}
          {!deck && !error && <p className="deck-loading" role="status">Opening your deck…</p>}
          {deck && !card && (
            <div className="deck-done" ref={doneRef} role="status">
              {total === 0 ? (
                <p>
                  Your deck is empty. When you review a game, your mistakes, blunders and missed chances from it come
                  here, to be asked again until the better move comes without thinking.
                </p>
              ) : (
                <>
                  <p>
                    {practised > 0 ? `You practised ${plural(practised, 'card')}. ` : ''}
                    Nothing more is due today.
                    {streak > 1 ? ` That is ${streak} days in a row.` : ''}
                  </p>
                  <p className="deck-done-detail">
                    {plural(total, 'card')} in your deck.
                    {waiting > 0 && ` ${plural(waiting, 'new card')} ${waiting === 1 ? 'waits' : 'wait'} for the coming days, ${NEW_CARDS_PER_DAY} a day.`}
                  </p>
                </>
              )}
              <button type="button" className="btn-cancel" onClick={onClose}>Close</button>
            </div>
          )}
          {card && position && (
            <div className="deck-card">
              <p className="deck-prompt" ref={promptRef} tabIndex={-1}>
                <strong>{sideName} to move.</strong>{' '}
                In {card.title || 'a reviewed game'}, {card.moveLabel} was {DECK_LABEL_WORDS[card.label]}
                {card.games.length > 1 ? `, played in ${card.games.length} games` : ''}. Find a better move.
              </p>
              <div className="deck-board" data-testid="deck-board">
                <Chessboard options={{
                  id: 'deck-board',
                  position,
                  boardOrientation: card.side === 'w' ? 'white' : 'black',
                  allowDragging: canMove,
                  allowDrawingArrows: false,
                  animationDurationInMs: 150,
                  ...(pieces ? { pieces } : {}),
                  darkSquareStyle: { backgroundColor: theme.dark },
                  lightSquareStyle: { backgroundColor: theme.light },
                  squareStyles,
                  onPieceDrop: ({ sourceSquare, targetSquare }) => {
                    if (!canMove || !targetSquare) return false
                    void attempt(attemptFromSquares(card, sourceSquare, targetSquare))
                    return false
                  },
                  onSquareClick: ({ square }) => {
                    if (!canMove) return
                    if (selected && selected !== square) {
                      const move = attemptFromSquares(card, selected, square)
                      if (move) {
                        void attempt(move)
                        return
                      }
                    }
                    setSelected(previous => previous === square ? null : square)
                  },
                }} />
              </div>
              <form className="deck-typed" onSubmit={submitTyped}>
                <label htmlFor={typedId}>Or type it</label>
                <input
                  id={typedId}
                  value={typed}
                  onChange={event => setTyped(event.target.value)}
                  placeholder="Nf3"
                  autoComplete="off"
                  autoCapitalize="off"
                  spellCheck={false}
                  disabled={!canMove}
                />
                <button type="submit" className="btn-cancel deck-try" disabled={!canMove || !typed.trim()}>Try</button>
              </form>
              <p id={statusId} className={`deck-status deck-status-${answer.status}`} role="status" aria-live="polite">
                {answer.message}
              </p>
            </div>
          )}
        </div>
        {card && (
          <footer className="dialog-actions deck-actions">
            <button type="button" className="deck-remove" onClick={() => void remove()} disabled={answer.status === 'checking'}
              title="Never ask this position again">
              Remove from deck
            </button>
            <span className="deck-actions-spacer" />
            <button type="button" className="btn-cancel" onClick={onClose}>Close</button>
            {resolved ? (
              // Mounted when the card is answered, so focus lands on the way on.
              <button type="button" className="btn-primary deck-next" onClick={next} autoFocus aria-describedby={statusId}>
                {remaining > 1 ? 'Next card' : 'Finish'}
              </button>
            ) : (
              <button type="button" className="btn-cancel deck-show" onClick={() => void showAnswer()} disabled={answer.status === 'checking'}>
                Show answer
              </button>
            )}
          </footer>
        )}
      </div>
    </div>
  )
}

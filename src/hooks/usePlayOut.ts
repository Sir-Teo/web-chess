import { useCallback, useEffect, useRef, useState } from 'react'
import { finishPlayOut, scheduleOnce } from '../engine/deckScheduler'
import { outcomeOf, type DeckAttempt } from '../engine/deckSession'
import { updateDeck, type DeckChange, type StoredDeck } from '../engine/deckStorage'
import { localDay, type DeckOutcome, type PlayOutResult } from '../engine/mistakeDeck'
import { followUp, searchPosition, type Continuation, type Exercise } from '../engine/playOut'
import { createPracticeJudge, type PracticeJudge } from '../engine/practiceJudge'
import { profileById } from '../engine/profiles'

export type ExerciseResult = { first: DeckOutcome; second: NonNullable<PlayOutResult['second']> }
type Step =
  | { kind: 'first' }
  | { kind: 'reply'; first: string }
  | { kind: 'second'; first: string; outcome: DeckOutcome; next: Continuation }
  | { kind: 'done'; moves: string[]; result: ExerciseResult; end?: string }

const local = profileById('lite-single-local')

/** One mounted question owns one judge, one scheduling token and both
 * decisions. Unmount invalidates outstanding engine and persistence replies. */
export function usePlayOut(exercise: Exercise, onChanged: (deck: StoredDeck) => void) {
  const { card, scheduled, resume } = exercise
  const [step, setStep] = useState<Step>({ kind: 'first' })
  const [busy, setBusy] = useState('')
  const [message, setMessage] = useState('')
  const [warning, setWarning] = useState('')
  const [assisted, setAssisted] = useState(false)
  const active = useRef<PracticeJudge | null>(null)
  const locked = useRef(false)
  const started = useRef<number | null>(resume ? card.schedule?.lastReview ?? null : null)
  const expected = step.kind === 'first' ? card.bestUci : step.kind === 'second' ? step.next.expected : ''
  const position = step.kind === 'second' ? step.next.position : searchPosition(card)

  const persist = useCallback(async (change: (deck: StoredDeck) => DeckChange | null, judge: PracticeJudge) => {
    let written = false
    try {
      const deck = await updateDeck(current => {
        const changes = change(current)
        written = Boolean(changes)
        return changes
      })
      onChanged(deck)
      if (active.current !== judge) return false
      if (!written) setWarning('Your deck changed. This try is unscored.')
      return written
    } catch {
      if (active.current === judge) setWarning('Could not save practice on this device. You can keep playing.')
      return false
    }
  }, [onChanged])

  const recordSecond = useCallback(async (second: ExerciseResult['second'], judge: PracticeJudge) => {
    const token = started.current
    if (scheduled && token !== null) {
      await persist(current => finishPlayOut(current, card.id, token, second), judge)
    }
  }, [card.id, persist, scheduled])

  const continueLine = useCallback(async (first: string, outcome: DeckOutcome, judge: PracticeJudge) => {
    setStep({ kind: 'reply', first })
    setBusy('Checking the reply…')
    const branch = await followUp(exercise, first, judge)
    if (active.current !== judge) return
    if ('next' in branch) {
      setStep({ kind: 'second', first, outcome, next: branch.next })
    } else {
      await recordSecond('skipped', judge)
      if (active.current !== judge) return
      setStep({ kind: 'done', moves: branch.moves, result: { first: outcome, second: 'skipped' }, end: branch.end })
    }
    setBusy('')
    setAssisted(false)
    locked.current = false
  }, [exercise, recordSecond])

  useEffect(() => {
    const judge = createPracticeJudge(local, { capMs: 1250, graceMs: 150 })
    active.current = judge
    judge.warm()
    if (resume && card.playOut) {
      locked.current = true
      void continueLine(card.playOut.uci, card.playOut.first, judge)
    }
    return () => {
      active.current = null
      judge.dispose()
    }
  }, [resume, card, continueLine])

  const answer = async (move: DeckAttempt | null, show = false) => {
    const judge = active.current
    if (!judge || locked.current || step.kind === 'done' || step.kind === 'reply') return
    if (!move) { setMessage('That move is not legal here.'); return }
    locked.current = true
    setMessage('')
    if (move.uci !== expected) {
      setBusy('Checking your move…')
      const verdict = step.kind === 'first' && move.uci === card.playedUci
        ? { kind: 'played' } : await judge.judge({ ...position, expectedUci: expected, attemptUci: move.uci, confirmClose: true })
      if (active.current !== judge) return
      if (verdict.kind !== 'accepted') {
        setBusy('')
        locked.current = false
        if (verdict.kind === 'unknown') {
          setMessage('Could not verify that move. Try again or show the answer. No penalty.')
        } else {
          setAssisted(true)
          setMessage(verdict.kind === 'played' ? 'That was the game move. Look for a better one.' : `Look for a stronger move than ${move.san}.`)
        }
        return
      }
    }
    const outcome = outcomeOf({ solved: !show, wrongTries: assisted ? 1 : 0 })
    setBusy('Saving your answer…')
    if (step.kind === 'first') {
      if (scheduled) {
        const now = Date.now()
        const record: PlayOutResult = { version: 1, day: localDay(now), first: outcome, uci: move.uci }
        const saved = await persist(current => scheduleOnce(current, card, outcome, now, record), judge)
        if (active.current !== judge) return
        if (saved) started.current = now
      }
      await continueLine(move.uci, outcome, judge)
    } else {
      await recordSecond(outcome, judge)
      if (active.current !== judge) return
      setStep({ kind: 'done', moves: [step.first, step.next.reply, move.uci], result: { first: step.outcome, second: outcome } })
      setBusy('')
    }
  }
  const hint = () => {
    if (locked.current) return
    setAssisted(true)
    setMessage(`Look at the piece on ${expected.slice(0, 2)}.`)
  }
  return { step, position, busy, message, warning, expected, answer, hint }
}

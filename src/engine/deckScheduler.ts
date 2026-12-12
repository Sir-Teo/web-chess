import { createEmptyCard, fsrs, generatorParameters, type Card, type Grade } from 'ts-fsrs'
import type { StoredDeck, DeckChange } from './deckStorage'
import { NEW_CARDS_PER_DAY, withPracticeDay, endOfLocalDay, type PlayOutResult, localDay, ratingForOutcome, type DeckCard, type DeckOutcome, type DeckSchedule } from './mistakeDeck'

/**
 * When to ask a card again: FSRS (ts-fsrs, MIT), with its published default
 * parameters and fuzz, so cards learned together do not all fall due on the
 * same morning. Loaded with the deck, not at startup.
 *
 * Whole days only: short-term steps would bring a card back ten minutes
 * after it was answered, so "Nothing more is due today" would stop being
 * true while the reader read it. The second look a missed card needs is the
 * dialog's own -- a card whose answer was shown is asked again at the end of
 * the session -- and FSRS then sees it tomorrow.
 */
const scheduler = fsrs(generatorParameters({ enable_fuzz: true, enable_short_term: false }))

function toCard(schedule: DeckSchedule): Card {
  return {
    due: new Date(schedule.due),
    stability: schedule.stability,
    difficulty: schedule.difficulty,
    elapsed_days: schedule.elapsedDays,
    scheduled_days: schedule.scheduledDays,
    learning_steps: schedule.learningSteps,
    reps: schedule.reps,
    lapses: schedule.lapses,
    state: schedule.state,
    last_review: schedule.lastReview === null ? undefined : new Date(schedule.lastReview),
  }
}

function fromCard(card: Card): DeckSchedule {
  return {
    due: card.due.getTime(),
    stability: card.stability,
    difficulty: card.difficulty,
    elapsedDays: card.elapsed_days,
    scheduledDays: card.scheduled_days,
    learningSteps: card.learning_steps,
    reps: card.reps,
    lapses: card.lapses,
    state: card.state as DeckSchedule['state'],
    lastReview: card.last_review ? card.last_review.getTime() : null,
  }
}

/** The card after one practice, with its next due time. */
export function practiseCard(card: DeckCard, outcome: DeckOutcome, now: number): DeckCard {
  const current = card.schedule ? toCard(card.schedule) : createEmptyCard(new Date(now))
  const { card: next } = scheduler.next(current, new Date(now), ratingForOutcome(outcome) as Grade)
  return { ...card, schedule: fromCard(next), introducedOn: card.introducedOn ?? localDay(now) }
}

/** Test the current record inside updateDeck's transaction. Another tab may
 * already have answered, removed the card or spent the last new-card slot. */
export function scheduleOnce(
  current: StoredDeck, target: DeckCard, outcome: DeckOutcome, now: number, playOut?: PlayOutResult,
): DeckChange | null {
  const card = current.cards.find(item => item.id === target.id)
  if (!card || current.removed.includes(target.id) || card.schedule?.lastReview !== target.schedule?.lastReview) return null
  if (card.schedule && card.schedule.due >= endOfLocalDay(now)) return null
  if (!card.schedule && current.cards.filter(item => item.introducedOn === localDay(now)).length >= NEW_CARDS_PER_DAY) return null
  const next = practiseCard(card, outcome, now)
  if (playOut) next.playOut = playOut
  return { put: [next], days: withPracticeDay(current.days, now) }
}

/** Only the matching pending attempt can acquire a follow-up. It never
 * touches FSRS and cannot put a deleted card back. */
export function finishPlayOut(
  current: StoredDeck, id: string, started: number, second: NonNullable<PlayOutResult['second']>,
): DeckChange | null {
  const card = current.cards.find(item => item.id === id)
  if (!card?.playOut || current.removed.includes(id) || card.playOut.second || card.schedule?.lastReview !== started) return null
  return { put: [{ ...card, playOut: { ...card.playOut, second } }] }
}

import { createEmptyCard, fsrs, generatorParameters, type Card, type Grade } from 'ts-fsrs'
import { localDay, ratingForOutcome, type DeckCard, type DeckOutcome, type DeckSchedule } from './mistakeDeck'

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

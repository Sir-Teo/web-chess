import type { ReviewRow } from './analysis'
import type { CoachNote } from './coachNotes'

/**
 * The mistake deck: the positions where you went wrong, asked again on a
 * schedule until you find the better move without thinking about it.
 *
 * A card is the position before a mistake, a blunder or a miss, with the
 * engine's move as the answer; any move the review would grade Excellent is
 * accepted too (`practiceJudge.ts`). Cards come from every finished review
 * with no step of their own, and the same mistake in another game makes the
 * card count that game rather than a second card. When to ask again is FSRS
 * (`deckScheduler.ts`); this module is everything around it, and has no
 * opinion on intervals.
 *
 * "Today" is the reader's own calendar day, so a card due at 09:00 is due all
 * day rather than from 09:00, and a streak ends at their midnight, not UTC's.
 */

export type DeckLabel = 'blunder' | 'mistake' | 'miss' | 'opening'

/**
 * What an opening card is about (`repertoireCards.ts`): a position of your
 * repertoire, whose answer is the move you chose rather than the engine's.
 */
export type OpeningCard = {
  /** The moves that lead there, as "1. e4 c5 2. Nf3". */
  path: string
  /** Your games that reached it, and those in which you played something else. */
  games: number
  left: number
  /** When a reviewed game last did, or null. */
  leftAt: number | null
  /** Other moves of your repertoire here, as good an answer. */
  also: string[]
}

/** FSRS's memory state, stored as plain numbers. `null` on a card never asked. */
export type DeckSchedule = {
  due: number
  stability: number
  difficulty: number
  elapsedDays: number
  scheduledDays: number
  learningSteps: number
  reps: number
  lapses: number
  /** FSRS's state: 0 new, 1 learning, 2 review, 3 relearning. */
  state: 0 | 1 | 2 | 3
  lastReview: number | null
}

/** Optional in older backups. A reversible prefix is enough to count repetitions. */
export type CardContext = { root: string; moves: string[]; ply: number; reply?: string; loss?: number }
export type PlayOutResult = {
  version: 1
  day: string
  first: DeckOutcome
  uci: string
  second?: DeckOutcome | 'skipped'
}

export type DeckCard = {
  /** Present exactly when the label is `opening`. */
  opening?: OpeningCard
  context?: CardContext
  playOut?: PlayOutResult
  /** The position (without move counters) and the move played in it. */
  id: string
  /** The position before the move, as a full FEN. */
  fen: string
  side: 'w' | 'b'
  /** An opening card you have never left has the answer itself here. */
  playedUci: string
  playedSan: string
  bestUci: string
  bestSan: string
  label: DeckLabel
  /** The review's depth, which judging another answer searches to. */
  depth: number
  /** Where it was first seen: the game's title and the move, as "17... Rd8". */
  title: string
  moveLabel: string
  /** The games it was played in, by their review line key, newest last. */
  games: string[]
  addedAt: number
  schedule: DeckSchedule | null
  /** The reader's day it was first asked; what the daily cap on new cards counts. */
  introducedOn: string | null
}

/** New cards a day, so a bad week of games does not become a wall of homework. */
export const NEW_CARDS_PER_DAY = 8
/** Enough for years of reviewed games; the oldest learned cards make room. */
export const MAX_DECK_CARDS = 2000
const MAX_GAMES_PER_CARD = 20

const LABEL_ORDER: Record<DeckLabel, number> = { blunder: 0, miss: 1, mistake: 2, opening: 3 }

/** The reader's calendar day for a time, as YYYY-MM-DD. */
export function localDay(time: number): string {
  const date = new Date(time)
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** The first moment of the reader's next day: anything due before it is due today. */
export function endOfLocalDay(time: number): number {
  const date = new Date(time)
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1).getTime()
}

/** The position a card is about, without the move counters that differ between games. */
export function positionKey(fen: string): string {
  return fen.trim().split(/\s+/).slice(0, 4).join(' ')
}

export function deckCardId(fen: string, playedUci: string): string {
  return `${positionKey(fen)}|${playedUci.toLowerCase()}`
}

/** One opening card for a position and side, whichever move is the answer. */
export function openingCardId(side: 'w' | 'b', fen: string): string {
  return `open:${side}|${positionKey(fen)}`
}

/**
 * A short, stable name for a game from its review line key, which can run to
 * kilobytes: a card lists every game it was played in. 53-bit cyrb53, which is
 * plenty to tell one reader's games apart and is not a security measure.
 */
export function gameKeyOf(lineKey: string): string {
  let h1 = 0xdeadbeef
  let h2 = 0x41c6ce57
  for (let index = 0; index < lineKey.length; index += 1) {
    const code = lineKey.charCodeAt(index)
    h1 = Math.imul(h1 ^ code, 2654435761)
    h2 = Math.imul(h2 ^ code, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36)
}

export type ReviewForDeck = {
  rows: readonly ReviewRow[]
  notes: ReadonlyMap<number, CoachNote>
  /** The position before ply `n` is `fenAt(n - 1)`; `fenAt(0)` is the start. */
  fenAt: (ply: number) => string | undefined
  /** The sides whose moves are yours; both when the review cannot tell. */
  sides: ReadonlyArray<'w' | 'b'>
  title: string
  depth: number
  /** Identifies the game (`gameKeyOf`), so saving its review twice does not count it twice. */
  gameKey: string
  now: number
}

export function cardContext(
  row: ReviewRow, rows: readonly ReviewRow[], fenAt: ReviewForDeck['fenAt'],
): CardContext | undefined {
  const end = row.ply - 1
  let start = end
  while (start > 0 && fenAt(start)?.split(' ')[4] !== '0') start--
  const root = fenAt(start)
  const moves = rows.slice(start, end).map(item => item.uci)
  if (!root || moves.length !== end - start || moves.length > 150 || rows[end]?.ply !== row.ply) return
  return { root, moves, ply: row.ply, reply: rows[row.ply]?.uci, loss: row.winPercentLoss }
}

/**
 * The cards a finished review adds: your mistakes, blunders and misses that
 * have an engine move to find instead. A pending or shallow reading is not
 * a verdict, so it adds nothing.
 */
export function cardsFromReview(review: ReviewForDeck): DeckCard[] {
  const cards: DeckCard[] = []
  for (const row of review.rows) {
    if (!review.sides.includes(row.sideToMove)) continue
    if (row.confidence === 'pending' || row.confidence === 'shallow') continue
    const miss = review.notes.get(row.ply) === 'miss'
    const label: DeckLabel | null = miss ? 'miss' : row.quality === 'blunder' || row.quality === 'mistake' ? row.quality : null
    if (!label || !row.bestMove || row.bestMove === row.uci) continue
    const fen = review.fenAt(row.ply - 1)
    if (!fen) continue
    cards.push({
      id: deckCardId(fen, row.uci),
      context: cardContext(row, review.rows, review.fenAt),
      fen,
      side: row.sideToMove,
      playedUci: row.uci,
      playedSan: row.san,
      bestUci: row.bestMove,
      bestSan: row.bestMoveSan ?? row.bestMove,
      label,
      depth: review.depth,
      title: review.title,
      moveLabel: `${row.moveNumber}${row.sideToMove === 'w' ? '.' : '...'} ${row.san}`,
      games: [review.gameKey],
      addedAt: review.now,
      schedule: null,
      introducedOn: null,
    })
  }
  return cards
}

export type DeckMerge = {
  cards: DeckCard[]
  /** Cards that were not in the deck. */
  added: number
  /** Cards already in the deck that this game played again. */
  repeated: number
}

/**
 * Add a review's cards. A card already in the deck keeps its schedule and
 * gains the game, once; a mistake made in a second game is the same card,
 * not another. A card the reader removed stays removed. Past the cap, the
 * cards learned longest ago make room, never a card still being learned or
 * not yet asked.
 */
export function mergeIntoDeck(
  existing: readonly DeckCard[],
  incoming: readonly DeckCard[],
  options: { removed?: readonly string[]; cap?: number } = {},
): DeckMerge {
  const cap = options.cap ?? MAX_DECK_CARDS
  const removed = new Set(options.removed)
  const byId = new Map(existing.map(card => [card.id, card]))
  let added = 0
  let repeated = 0
  for (const card of incoming) {
    if (removed.has(card.id)) continue
    const known = byId.get(card.id)
    if (!known) {
      byId.set(card.id, card)
      added += 1
      continue
    }
    const fresh = card.games.filter(game => !known.games.includes(game))
    if (fresh.length === 0) continue
    repeated += 1
    byId.set(card.id, { ...known, games: [...known.games, ...fresh].slice(-MAX_GAMES_PER_CARD) })
  }
  let cards = [...byId.values()]
  if (cards.length > cap) {
    const removable = cards
      .filter(card => card.schedule?.state === 2)
      .sort((a, b) => (a.schedule!.lastReview ?? 0) - (b.schedule!.lastReview ?? 0))
    const drop = new Set(removable.slice(0, cards.length - cap).map(card => card.id))
    cards = cards.filter(card => !drop.has(card.id))
  }
  return { cards, added, repeated }
}

export type DeckQueue = {
  /** Cards asked before, due today: learning steps first, then the most overdue. */
  due: DeckCard[]
  /**
   * Never-asked cards allowed today: opening moves and mistakes by turns, so
   * that neither holds up the other. Mistakes go blunders first, then misses;
   * openings go latest left first, then the most played.
   */
  fresh: DeckCard[]
  /** Never-asked cards waiting for a later day. */
  waiting: number
}

/** Openings left in a reviewed game, the latest first; then left at all; then the most played. */
export function byOpeningPriority(a: { opening?: OpeningCard }, b: { opening?: OpeningCard }): number {
  const x = a.opening!, y = b.opening!
  return (y.leftAt ?? 0) - (x.leftAt ?? 0) || Number(y.left > 0) - Number(x.left > 0) || y.games - x.games
}

/** Winning chances a mistake is taken to cost when its review did not record them. */
const USUAL_LOSS: Record<DeckLabel, number> = { blunder: 25, miss: 15, mistake: 15, opening: 0 }

/**
 * What a new mistake costs a player at the reader's level, on average: how
 * likely they are to make it, times what it loses. The likelihood is the
 * human model's; a blunder nobody repeats comes after a habit.
 */
const expectedLoss = (card: DeckCard, likelihood: ReadonlyMap<string, number>) =>
  (likelihood.get(card.id) ?? 0) * (card.context?.loss ?? USUAL_LOSS[card.label])

/**
 * What to practise today. With `likelihood`, how likely players at the
 * reader's level are to make each mistake, by card, new mistakes come in the
 * order of what they cost; without it, by their label.
 */
export function deckQueue(
  cards: readonly DeckCard[], now: number, newPerDay = NEW_CARDS_PER_DAY, likelihood?: ReadonlyMap<string, number>,
): DeckQueue {
  const today = localDay(now)
  const dueBy = endOfLocalDay(now)
  const due = cards
    .filter(card => card.schedule && card.schedule.due < dueBy)
    .sort((a, b) => {
      const learning = (card: DeckCard) => card.schedule!.state === 1 || card.schedule!.state === 3 ? 0 : 1
      return learning(a) - learning(b) || a.schedule!.due - b.schedule!.due
    })
  const introducedToday = cards.filter(card => card.introducedOn === today).length
  const mistakes = cards
    .filter(card => !card.schedule && !card.opening)
    .sort((a, b) => (likelihood ? expectedLoss(b, likelihood) - expectedLoss(a, likelihood) : 0)
      || LABEL_ORDER[a.label] - LABEL_ORDER[b.label] || b.games.length - a.games.length || a.addedAt - b.addedAt)
  const openings = cards.filter(card => !card.schedule && card.opening).sort(byOpeningPriority)
  const unseen: DeckCard[] = []
  for (let index = 0; index < Math.max(mistakes.length, openings.length); index += 1) {
    if (openings[index]) unseen.push(openings[index]!)
    if (mistakes[index]) unseen.push(mistakes[index]!)
  }
  const room = Math.max(0, newPerDay - introducedToday)
  return { due, fresh: unseen.slice(0, room), waiting: Math.max(0, unseen.length - room) }
}

export function dueTodayCount(queue: DeckQueue): number {
  return queue.due.length + queue.fresh.length
}

/** How a card went, which is all the reader is asked: no self-grading buttons. */
export type DeckOutcome = 'first-try' | 'after-retry' | 'shown'

/**
 * FSRS's rating for an outcome: 1 Again, 3 Good, 2 Hard. Found at once is
 * Good, not Easy -- one right answer is not proof it is easy -- found after a
 * wrong try or a hint is Hard, and an answer shown is Again.
 */
export function ratingForOutcome(outcome: DeckOutcome): 1 | 2 | 3 {
  return outcome === 'first-try' ? 3 : outcome === 'after-retry' ? 2 : 1
}

/**
 * Days in a row with some practice, forgiving one missed day: practising on
 * Monday and Wednesday keeps the streak, which counts the two days practised.
 * It is still alive the day after a practice, before that day's practice.
 */
export function practiceStreak(days: readonly string[], now: number): number {
  const practised = [...new Set(days)].sort().reverse()
  if (practised.length === 0) return 0
  const dayNumber = (day: string) => {
    const [year, month, date] = day.split('-').map(Number)
    return Math.round(Date.UTC(year, month - 1, date) / 86_400_000)
  }
  const today = dayNumber(localDay(now))
  // A missed day is forgiven, so the streak lives until two whole days pass.
  if (today - dayNumber(practised[0]) > 2) return 0
  let streak = 1
  for (let index = 1; index < practised.length; index += 1) {
    if (dayNumber(practised[index - 1]) - dayNumber(practised[index]) > 2) break
    streak += 1
  }
  return streak
}

/** Keep about a year and a bit of practice days: enough for any streak anyone will have. */
export function withPracticeDay(days: readonly string[], now: number, keep = 400): string[] {
  const today = localDay(now)
  return [...new Set([...days, today])].sort().slice(-keep)
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

const isText = (value: unknown, max = 400): value is string => typeof value === 'string' && value.length > 0 && value.length <= max
const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value)
const UCI = /^[a-h][1-8][a-h][1-8][qrbn]?$/
const DAY = /^\d{4}-\d{2}-\d{2}$/

function readSchedule(value: unknown): DeckSchedule | null | undefined {
  if (value === null) return null
  if (!isObject(value)) return undefined
  const numbers = ['due', 'stability', 'difficulty', 'elapsedDays', 'scheduledDays', 'learningSteps', 'reps', 'lapses'] as const
  if (!numbers.every(key => isNumber(value[key]) && (value[key] as number) >= 0)) return undefined
  if (value.state !== 0 && value.state !== 1 && value.state !== 2 && value.state !== 3) return undefined
  if (value.lastReview !== null && !isNumber(value.lastReview)) return undefined
  return {
    due: value.due as number, stability: value.stability as number, difficulty: value.difficulty as number,
    elapsedDays: value.elapsedDays as number, scheduledDays: value.scheduledDays as number,
    learningSteps: value.learningSteps as number, reps: value.reps as number, lapses: value.lapses as number,
    state: value.state, lastReview: value.lastReview as number | null,
  }
}

function readContext(value: unknown): CardContext | undefined {
  if (!isObject(value) || !isText(value.root, 120) || !Array.isArray(value.moves) || value.moves.length > 150
    || !value.moves.every(move => isText(move, 5) && UCI.test(move))
    || !isNumber(value.ply) || !Number.isInteger(value.ply) || value.ply < 1) return
  return {
    root: value.root, moves: value.moves, ply: value.ply,
    reply: isText(value.reply, 5) && UCI.test(value.reply) ? value.reply : undefined,
    loss: isNumber(value.loss) && value.loss >= 0 && value.loss <= 100 ? value.loss : undefined,
  }
}

function readPlayOut(value: unknown): PlayOutResult | undefined {
  const outcome = (v: unknown): v is DeckOutcome => v === 'first-try' || v === 'after-retry' || v === 'shown'
  if (!isObject(value) || value.version !== 1 || !isText(value.day, 10) || !DAY.test(value.day)
    || !isText(value.uci, 5) || !UCI.test(value.uci) || !outcome(value.first)
    || (value.second !== undefined && value.second !== 'skipped' && !outcome(value.second))) return
  return { version: 1, day: value.day, first: value.first, uci: value.uci, second: value.second }
}

function readOpening(value: unknown): OpeningCard | null {
  if (!isObject(value) || typeof value.path !== 'string' || value.path.length > 600) return null
  if (!isNumber(value.games) || value.games < 0 || !isNumber(value.left) || value.left < 0) return null
  return {
    path: value.path, games: value.games, left: value.left, leftAt: isNumber(value.leftAt) ? value.leftAt : null,
    also: Array.isArray(value.also) ? value.also.filter((move): move is string => isText(move, 5) && UCI.test(move)).slice(0, 8) : [],
  }
}

/** A card read back from storage or a backup file, or null when it is not one. */
export function readDeckCard(value: unknown): DeckCard | null {
  if (!isObject(value)) return null
  const { fen, playedUci, bestUci } = value
  if (!isText(fen, 120) || fen.trim().split(/\s+/).length < 4) return null
  if (!isText(playedUci, 5) || !UCI.test(playedUci) || !isText(bestUci, 5) || !UCI.test(bestUci)) return null
  if (value.side !== 'w' && value.side !== 'b') return null
  if (value.label !== 'blunder' && value.label !== 'mistake' && value.label !== 'miss' && value.label !== 'opening') return null
  const opening = value.label === 'opening' ? readOpening(value.opening) : undefined
  if (opening === null) return null
  if (!isText(value.playedSan, 16) || !isText(value.bestSan, 16) || !isText(value.moveLabel, 32)) return null
  if (typeof value.title !== 'string' || value.title.length > 400) return null
  if (!isNumber(value.depth) || value.depth < 1 || value.depth > 128 || !isNumber(value.addedAt)) return null
  if (!Array.isArray(value.games) || value.games.length === 0 || !value.games.every(game => isText(game, 64))) return null
  const schedule = readSchedule(value.schedule)
  if (schedule === undefined) return null
  if (value.introducedOn !== null && !(typeof value.introducedOn === 'string' && DAY.test(value.introducedOn))) return null
  return {
    ...(opening ? { opening } : {}),
    context: readContext(value.context), playOut: readPlayOut(value.playOut),
    id: opening ? openingCardId(value.side, fen) : deckCardId(fen, playedUci), fen, side: value.side, playedUci, playedSan: value.playedSan,
    bestUci, bestSan: value.bestSan, label: value.label, depth: value.depth, title: value.title,
    moveLabel: value.moveLabel, games: (value.games as string[]).slice(-MAX_GAMES_PER_CARD), addedAt: value.addedAt,
    schedule, introducedOn: value.introducedOn as string | null,
  }
}

/** The practice days of a stored or restored deck, keeping only well-formed ones. */
export function readPracticeDays(value: unknown): string[] {
  return Array.isArray(value) ? [...new Set(value.filter((day): day is string => typeof day === 'string' && DAY.test(day)))].sort() : []
}

/**
 * Cards the reader removed, by id, so that reviewing the game again or
 * restoring an older backup does not bring them back. Newest last.
 */
export const MAX_REMOVED_CARDS = 2000

export function readRemovedCards(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  const ids = value.filter((id): id is string => typeof id === 'string' && id.length > 0 && id.length <= 140 && id.includes('|'))
  return [...new Set(ids)].slice(-MAX_REMOVED_CARDS)
}

export function withRemovedCard(removed: readonly string[], id: string): string[] {
  return [...removed.filter(known => known !== id), id].slice(-MAX_REMOVED_CARDS)
}

/** The deck as it goes into a library backup. */
export type DeckBackup = {
  cards: DeckCard[]
  days: string[]
  removed: string[]
  /** The repertoire its opening cards come from; read by `mergeRepertoire`. */
  repertoire?: unknown
}

/**
 * A backup's deck merged into this one. A card in both keeps whichever was
 * practised more recently, with the games of both; practice days and removed
 * cards are joined, and a card removed on either side stays removed.
 */
export function mergeDeckBackup(current: DeckBackup, value: unknown): DeckBackup & { restored: number } {
  if (!isObject(value)) return { ...current, restored: 0 }
  const removedList = [...new Set([...current.removed, ...readRemovedCards(value.removed)])].slice(-MAX_REMOVED_CARDS)
  const removed = new Set(removedList)
  const incoming = Array.isArray(value.cards) ? value.cards.map(readDeckCard).filter((card): card is DeckCard => card !== null) : []
  const byId = new Map(current.cards.filter(card => !removed.has(card.id)).map(card => [card.id, card]))
  let restored = 0
  for (const card of incoming) {
    if (removed.has(card.id)) continue
    const known = byId.get(card.id)
    if (!known) {
      byId.set(card.id, card)
      restored += 1
      continue
    }
    const since = (card.schedule?.lastReview ?? -1) - (known.schedule?.lastReview ?? -1)
    const newer = since > 0 || (since === 0 && card.playOut?.second && !known.playOut?.second) ? card : known
    byId.set(card.id, { ...newer, games: [...new Set([...known.games, ...card.games])].slice(-MAX_GAMES_PER_CARD) })
  }
  const days = [...new Set([...current.days, ...readPracticeDays(value.days)])].sort().slice(-400)
  return { cards: [...byId.values()], days, removed: removedList, restored }
}

import { Chess, DEFAULT_POSITION } from 'chess.js'
import { gameKeyOf, positionKey, type DeckCard } from './mistakeDeck'

/**
 * Your repertoire: the opening moves you play, read from your own games.
 *
 * Three things are stored, and everything else is worked out from them:
 *  - `lines`: how each of your games began;
 *  - `book`: lines you added on purpose, from a PGN;
 *  - `choices`: positions where you said which move is yours.
 * What you play in a position is your choice if you made one, then the book,
 * then the move you have played most, unless a review graded that move a
 * mistake. No engine runs for any of it.
 *
 * Positions rather than move orders: a game that transposes back into what
 * you know is back in your repertoire.
 */

export type Side = 'w' | 'b'

/** Twelve moves a side: past that, two of your games are rarely the same game. */
export const OPENING_PLIES = 24
/** A line added on purpose may go deeper than a game is followed. */
export const MAX_BOOK_PLIES = 60
export const MAX_REPERTOIRE_LINES = 5000
export const MAX_BOOK_LINES = 3000
export const MAX_CHOICES = 5000
/** A second move played in this share of a position's games is another line of yours, not a slip. */
const SECOND_LINE_SHARE = 0.25

export type RepertoireLine = {
  key: string
  side: Side
  /** The first moves of the game, in UCI, from the standard start. */
  moves: string[]
  result: 'win' | 'draw' | 'loss' | null
  /** "2026.12.03", or '' when the game does not say. */
  playedOn: string
  title: string
  addedAt: number
  /** Added by reviewing the game, rather than with a batch of older ones. */
  reviewed?: true
}

export type BookLine = { key: string; side: Side; moves: string[]; addedAt: number }

export type RepertoireChoice = {
  /** `repertoireId(side, fen)`. */
  id: string
  /** The move, or null for a position you took out of your repertoire. */
  uci: string | null
  /** The moves that lead there, so that a position none of your games reached has a place in the tree. */
  path?: string[]
  updatedAt: number
}

export type RepertoireData = { lines: RepertoireLine[]; book: BookLine[]; choices: RepertoireChoice[] }
export const EMPTY_REPERTOIRE: RepertoireData = { lines: [], book: [], choices: [] }

/** Where a move of yours comes from. `engine`: a review found it better than what you had been playing. */
export type ChoiceOrigin = 'chosen' | 'book' | 'games' | 'engine'

export type RepertoireMove = {
  uci: string
  san: string
  fenAfter: string
  games: number
  wins: number
  draws: number
  losses: number
  book: boolean
  /** On your turn: one of your repertoire's moves here. */
  accepted: boolean
  /** A review graded it a mistake, a blunder or a miss. */
  costly: boolean
}

export type RepertoirePosition = {
  id: string
  side: Side
  fen: string
  /** Moves played before it, by the shortest way there. */
  ply: number
  path: string[]
  yours: boolean
  games: number
  moves: RepertoireMove[]
  choice: { uci: string; san: string; origin: ChoiceOrigin } | null
  /** Games in which you played something else here. */
  left: number
  /** When a reviewed game last did, or null. */
  leftAt: number | null
}

export type Repertoire = { positions: Map<string, RepertoirePosition>; games: Record<Side, number> }

export function repertoireId(side: Side, fen: string): string {
  return `${side}|${positionKey(fen)}`
}

type Step = { san: string; fen: string }
/** Openings repeat, so most moves of most games have been played here before. */
const steps = new Map<string, Step | null>()
const MAX_STEPS = 60_000

/** One move from a position; null when it is not legal there. */
export function stepFrom(fen: string, uci: string): Step | null {
  const key = `${fen}|${uci}`
  const known = steps.get(key)
  if (known !== undefined) return known
  let step: Step | null = null
  try {
    const chess = new Chess(fen)
    const move = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
    step = { san: move.san, fen: chess.fen() }
  } catch {
    // Not a legal move: a damaged line stops here.
  }
  if (steps.size >= MAX_STEPS) steps.clear()
  steps.set(key, step)
  return step
}

/** What reviews found out about your moves: the ones that cost, and what to play instead. */
export type Corrections = ReadonlyMap<string, { costly: ReadonlySet<string>; best: string }>

export function correctionsFromDeck(cards: readonly DeckCard[]): Corrections {
  const found = new Map<string, { costly: Set<string>; best: string }>()
  for (const card of cards) {
    if (card.label === 'opening') continue
    const id = repertoireId(card.side, card.fen)
    const entry = found.get(id) ?? { costly: new Set<string>(), best: card.bestUci }
    entry.costly.add(card.playedUci)
    found.set(id, entry)
  }
  return found
}

type Draft = Omit<RepertoirePosition, 'moves' | 'choice' | 'left' | 'leftAt'> & {
  moves: Map<string, Omit<RepertoireMove, 'accepted' | 'costly'> & { leftAt: number | null; order: number }>
}

export function buildRepertoire(data: RepertoireData, corrections: Corrections = new Map()): Repertoire {
  const drafts = new Map<string, Draft>()
  const games: Record<Side, number> = { w: 0, b: 0 }

  const draftAt = (side: Side, fen: string, path: readonly string[]): Draft => {
    const id = repertoireId(side, fen)
    let draft = drafts.get(id)
    if (!draft) {
      draft = { id, side, fen, ply: path.length, path: [...path], yours: fen.split(' ')[1] === side, games: 0, moves: new Map() }
      drafts.set(id, draft)
    } else if (path.length < draft.ply) {
      draft.ply = path.length
      draft.path = [...path]
      draft.fen = fen
    }
    return draft
  }
  const moveOf = (draft: Draft, uci: string, step: Step) => {
    let move = draft.moves.get(uci)
    if (!move) {
      move = { uci, san: step.san, fenAfter: step.fen, games: 0, wins: 0, draws: 0, losses: 0, book: false, leftAt: null, order: draft.moves.size }
      draft.moves.set(uci, move)
    }
    return move
  }

  for (const line of data.book) {
    let fen = DEFAULT_POSITION
    for (const [index, uci] of line.moves.entries()) {
      const step = stepFrom(fen, uci)
      if (!step) break
      moveOf(draftAt(line.side, fen, line.moves.slice(0, index)), uci, step).book = true
      fen = step.fen
    }
  }
  for (const { id, path, uci: chosen } of data.choices) {
    if (!path || !chosen) continue
    let fen = DEFAULT_POSITION
    const side = id[0] as Side
    for (const [index, uci] of [...path, chosen].entries()) {
      const step = stepFrom(fen, uci)
      if (!step) break
      moveOf(draftAt(side, fen, path.slice(0, index)), uci, step)
      fen = step.fen
    }
  }
  for (const line of data.lines) {
    games[line.side] += 1
    let fen = DEFAULT_POSITION
    const seen = new Set<string>()
    for (const [index, uci] of line.moves.entries()) {
      const step = stepFrom(fen, uci)
      if (!step) break
      const draft = draftAt(line.side, fen, line.moves.slice(0, index))
      // A repetition is one visit: the game is counted, not the times it came back.
      if (!seen.has(draft.id)) {
        seen.add(draft.id)
        draft.games += 1
        const move = moveOf(draft, uci, step)
        move.games += 1
        if (line.result === 'win') move.wins += 1
        else if (line.result === 'draw') move.draws += 1
        else if (line.result === 'loss') move.losses += 1
        if (line.reviewed) move.leftAt = Math.max(move.leftAt ?? 0, line.addedAt)
      }
      fen = step.fen
    }
  }

  const choices = new Map(data.choices.map(choice => [choice.id, choice]))
  const positions = new Map<string, RepertoirePosition>()
  for (const draft of drafts.values()) {
    const { moves: drafted, ...rest } = draft
    const correction = draft.yours ? corrections.get(draft.id) : undefined
    const isCostly = (uci: string) => correction?.costly.has(uci) ?? false
    let choice: RepertoirePosition['choice'] = null
    const accepted = new Set<string>()
    if (draft.yours) {
      const pick = (uci: string, origin: ChoiceOrigin) => {
        const step = stepFrom(draft.fen, uci)
        if (!step) return
        moveOf(draft, uci, step)
        accepted.add(uci)
        choice = { uci, san: step.san, origin }
      }
      const explicit = choices.get(draft.id)
      const book = [...drafted.values()].filter(move => move.book)
      const played = [...drafted.values()]
        .filter(move => move.games > 0)
        .sort((a, b) => b.games - a.games || (b.wins - b.losses) - (a.wins - a.losses) || a.order - b.order)
      const sound = played.filter(move => !isCostly(move.uci))
      if (explicit) {
        if (explicit.uci) pick(explicit.uci, 'chosen')
      } else if (book.length > 0) {
        pick(book[0]!.uci, 'book')
        for (const move of book) accepted.add(move.uci)
      } else if (draft.games >= 2 && sound[0] && sound[0].games >= 2) {
        pick(sound[0].uci, 'games')
        for (const move of sound) {
          if (move.games >= 2 && move.games >= draft.games * SECOND_LINE_SHARE) accepted.add(move.uci)
        }
      } else if (draft.games >= 2 && correction) {
        pick(correction.best, 'engine')
      }
    }
    const moves = [...drafted.values()]
      .sort((a, b) => Number(b.uci === choice?.uci) - Number(a.uci === choice?.uci) || b.games - a.games || a.order - b.order)
    const away = choice ? moves.filter(move => !accepted.has(move.uci) && move.games > 0) : []
    const leftTimes = away.flatMap(move => move.leftAt === null ? [] : [move.leftAt])
    positions.set(draft.id, {
      ...rest,
      choice,
      moves: moves.map(({ uci, san, fenAfter, games, wins, draws, losses, book }) => ({
        uci, san, fenAfter, games, wins, draws, losses, book, accepted: accepted.has(uci), costly: isCostly(uci),
      })),
      left: away.reduce((sum, move) => sum + move.games, 0),
      leftAt: leftTimes.length ? Math.max(...leftTimes) : null,
    })
  }
  return { positions, games }
}

export function positionAt(repertoire: Repertoire, side: Side, fen: string): RepertoirePosition | undefined {
  return repertoire.positions.get(repertoireId(side, fen))
}

/** The opponent's moves you have an answer to, most met first. */
export function preparedReplies(repertoire: Repertoire, position: RepertoirePosition): RepertoireMove[] {
  return position.moves.filter(move => positionAt(repertoire, position.side, move.fenAfter)?.choice)
}

export type Departure = {
  /**
   * `you`: you played something else than your repertoire's move.
   * `they`: the opponent played a move you have no answer to yet, though you have one to others.
   * `end`: the game went past where your repertoire stops.
   * `inside`: it never left.
   */
  kind: 'you' | 'they' | 'end' | 'inside'
  /** The move that left, counting from 1; the last known move for `end`, 0 when nothing is known. */
  ply: number
  /** The position before that move. */
  fen: string
  playedUci: string
  playedSan: string
  /** Your repertoire's move for `you`; the replies you do know for `they`. */
  expected: string[]
}

/** Where a game left your repertoire, and who left first. */
export function departureOf(repertoire: Repertoire, side: Side, moves: readonly string[]): Departure {
  let fen = DEFAULT_POSITION
  /** The opponent's move that left, until the game comes back. */
  let away: Departure | null = null
  let lastKnown = 0
  for (const [index, uci] of moves.slice(0, OPENING_PLIES).entries()) {
    const step = stepFrom(fen, uci)
    if (!step) break
    const position = positionAt(repertoire, side, fen)
    if (fen.split(' ')[1] === side) {
      if (position?.choice) {
        away = null
        if (!position.moves.some(move => move.uci === uci && move.accepted)) {
          return { kind: 'you', ply: index + 1, fen, playedUci: uci, playedSan: step.san, expected: position.moves.filter(move => move.accepted).map(move => move.san) }
        }
        lastKnown = index + 1
      }
    } else if (!away && !positionAt(repertoire, side, step.fen)?.choice) {
      const known = position && (lastKnown > 0 || index === 0) ? preparedReplies(repertoire, position) : []
      away = {
        kind: known.length > 0 ? 'they' : 'end', ply: known.length > 0 ? index + 1 : lastKnown, fen,
        playedUci: uci, playedSan: step.san, expected: known.slice(0, 3).map(move => move.san),
      }
    }
    fen = step.fen
  }
  if (away) return away
  return { kind: lastKnown > 0 ? 'inside' : 'end', ply: lastKnown, fen, playedUci: '', playedSan: '', expected: [] }
}

/** The positions you most often play something else in: most games first. */
export function rankedDepartures(repertoire: Repertoire, side?: Side): RepertoirePosition[] {
  return [...repertoire.positions.values()]
    .filter(position => position.left > 0 && (!side || position.side === side))
    .sort((a, b) => b.left - a.left || b.games - a.games || a.ply - b.ply)
}

/** "1. e4 c5 2. Nf3" for a path from the start. */
export function pathText(path: readonly string[]): string {
  let fen = DEFAULT_POSITION
  const words: string[] = []
  for (const [index, uci] of path.entries()) {
    const step = stepFrom(fen, uci)
    if (!step) break
    words.push(index % 2 === 0 ? `${index / 2 + 1}. ${step.san}` : step.san)
    fen = step.fen
  }
  return words.join(' ')
}

/** The position a path leads to, as far as its moves are legal. */
export function fenAlong(path: readonly string[]): string {
  let fen = DEFAULT_POSITION
  for (const uci of path) fen = stepFrom(fen, uci)?.fen ?? fen
  return fen
}

/** "5... a6": a move with its number, from the position before it. */
export function numberedMove(fen: string, san: string): string {
  const fields = fen.split(' ')
  return `${fields[5] ?? 1}${fields[1] === 'w' ? '.' : '...'} ${san}`
}

/** The same game, however it reached here: its players, its date and how it began. */
export function repertoireLineKey(side: Side, headers: Readonly<Record<string, string>>, moves: readonly string[]): string {
  const { White = '', Black = '', UTCTime = '' } = headers
  return gameKeyOf([side, White, Black, headers.UTCDate ?? headers.Date ?? '', UTCTime, ...moves.slice(0, OPENING_PLIES)].join('|'))
}

export function resultFor(result: string | undefined, side: Side): RepertoireLine['result'] {
  if (result === '1/2-1/2') return 'draw'
  if (result === '1-0') return side === 'w' ? 'win' : 'loss'
  if (result === '0-1') return side === 'b' ? 'win' : 'loss'
  return null
}

/** One of your games as a line of the repertoire, or null when it has no move of yours. */
export function repertoireLine(input: {
  side: Side
  moves: readonly string[]
  headers: Readonly<Record<string, string>>
  title: string
  addedAt: number
  reviewed?: boolean
}): RepertoireLine | null {
  const moves = input.moves.slice(0, OPENING_PLIES)
  if (moves.length < (input.side === 'w' ? 1 : 2)) return null
  const date = [input.headers.UTCDate, input.headers.Date].find(value => /^\d{4}\.\d{2}\.\d{2}$/.test(value ?? ''))
  return {
    key: repertoireLineKey(input.side, input.headers, moves), side: input.side, moves,
    result: resultFor(input.headers.Result, input.side), playedOn: date ?? '', title: input.title.slice(0, 200),
    addedAt: input.addedAt, ...(input.reviewed ? { reviewed: true as const } : {}),
  }
}

/** The newest lines, once there are more than anyone's openings need. */
export function newestLines(lines: readonly RepertoireLine[], keep = MAX_REPERTOIRE_LINES): RepertoireLine[] {
  if (lines.length <= keep) return [...lines]
  return [...lines].sort((a, b) => (a.playedOn < b.playedOn ? 1 : a.playedOn > b.playedOn ? -1 : b.addedAt - a.addedAt)).slice(0, keep)
}

// ── Reading stored data back ──────────────────────────

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
const UCI = /^[a-h][1-8][a-h][1-8][qrbn]?$/
const readMoves = (value: unknown, max: number): string[] | null =>
  Array.isArray(value) && value.length > 0 && value.length <= max && value.every(move => typeof move === 'string' && UCI.test(move))
    ? value as string[] : null
const readTime = (value: unknown): number => typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : 0
const isKey = (value: unknown): value is string => typeof value === 'string' && value.length > 0 && value.length <= 64

export function readRepertoireLine(value: unknown): RepertoireLine | null {
  if (!isObject(value) || !isKey(value.key) || (value.side !== 'w' && value.side !== 'b')) return null
  const moves = readMoves(value.moves, OPENING_PLIES)
  if (!moves) return null
  const result = value.result === 'win' || value.result === 'draw' || value.result === 'loss' ? value.result : null
  return {
    key: value.key, side: value.side, moves, result,
    playedOn: typeof value.playedOn === 'string' && /^\d{4}\.\d{2}\.\d{2}$/.test(value.playedOn) ? value.playedOn : '',
    title: typeof value.title === 'string' ? value.title.slice(0, 200) : '', addedAt: readTime(value.addedAt),
    ...(value.reviewed === true ? { reviewed: true as const } : {}),
  }
}

export function readBookLine(value: unknown): BookLine | null {
  if (!isObject(value) || !isKey(value.key) || (value.side !== 'w' && value.side !== 'b')) return null
  const moves = readMoves(value.moves, MAX_BOOK_PLIES)
  return moves && { key: value.key, side: value.side, moves, addedAt: readTime(value.addedAt) }
}

export function readChoice(value: unknown): RepertoireChoice | null {
  if (!isObject(value) || typeof value.id !== 'string' || !/^[wb]\|\S+ [wb] \S+ \S+$/.test(value.id) || value.id.length > 120) return null
  if (value.uci !== null && !(typeof value.uci === 'string' && UCI.test(value.uci))) return null
  const path = Array.isArray(value.path) && value.path.length ? readMoves(value.path, MAX_BOOK_PLIES) : null
  return { id: value.id, uci: value.uci, updatedAt: readTime(value.updatedAt), ...(path ? { path } : {}) }
}

/** A backup's repertoire merged into this one: games and lines are joined, and the later choice wins. */
export function mergeRepertoire(current: RepertoireData, value: unknown): RepertoireData & { restored: number } {
  if (!isObject(value)) return { ...current, restored: 0 }
  const list = <T>(items: unknown, read: (item: unknown) => T | null): T[] =>
    Array.isArray(items) ? items.map(read).filter((item): item is NonNullable<typeof item> => item !== null) as T[] : []
  let restored = 0
  const lines = new Map(current.lines.map(line => [line.key, line]))
  for (const line of list(value.lines, readRepertoireLine)) {
    if (!lines.has(line.key)) { lines.set(line.key, line); restored += 1 }
  }
  const book = new Map(current.book.map(line => [line.key, line]))
  for (const line of list(value.book, readBookLine)) {
    if (!book.has(line.key)) { book.set(line.key, line); restored += 1 }
  }
  const choices = new Map(current.choices.map(choice => [choice.id, choice]))
  for (const choice of list(value.choices, readChoice)) {
    const known = choices.get(choice.id)
    if (!known || known.updatedAt < choice.updatedAt) { choices.set(choice.id, choice); restored += 1 }
  }
  return {
    lines: newestLines([...lines.values()]), book: [...book.values()].slice(0, MAX_BOOK_LINES),
    choices: [...choices.values()].slice(0, MAX_CHOICES), restored,
  }
}

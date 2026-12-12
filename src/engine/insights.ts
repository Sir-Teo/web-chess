/**
 * Insights: what your reviewed games say about your play, taken together.
 *
 * Read from saved reviews, so every number here comes from readings the app
 * made the way the Review tab makes them (`buildReviewRows` over the saved
 * readings), never from scores a PGN carried in. A game counts when one of
 * its players is a name you have said is yours (Settings → Your names, or a
 * username a background review used); the others are counted and left out.
 *
 * Four questions, each answered with the games that answer it, so every line
 * can open the game at the position it is about:
 *  - which phase you lose the most in (accuracy and costly moves by phase);
 *  - how your openings go (results and accuracy by opening family);
 *  - which positions you have gone wrong in more than once;
 *  - whether the clock costs you (costly moves with little time left, where
 *    the games carry `[%clk]`).
 */
import { buildReviewRows, summarizeAccuracy, summarizeAccuracyByPhase, type ReviewRow } from './analysis'
import { bulkGameTitle } from './bulkReview'
import { realPlayerName } from './deckSides'
import { GAME_PHASES, type GamePhase } from './gamePhase'
import { deckCardId, positionKey } from './mistakeDeck'
import { openingAlong, openingKey, type OpeningInfo } from './openingTable'
import { parsePgnMoveTree } from './pgn'
import { mainLineNodes } from './reviewedGame'
import type { SavedReview } from './savedReviews'

export type CostlyLabel = 'inaccuracy' | 'mistake' | 'blunder'
const COSTLY: ReadonlySet<string> = new Set<CostlyLabel>(['inaccuracy', 'mistake', 'blunder'])
const WRONG: ReadonlySet<string> = new Set<CostlyLabel>(['mistake', 'blunder'])

export type InsightMove = {
  /** 1-based: the position before it is the game's line at `ply - 1`. */
  ply: number
  /** The position before the move. */
  fen: string
  label: CostlyLabel
  cardId?: string
  /** "14... Rd8" */
  moveLabel: string
  bestSan?: string
  phase: GamePhase
  /** Played with little time left on the mover's clock; undefined when the game has no clocks. */
  lowClock?: boolean
}

export type InsightGame = {
  reviewId: string
  title: string
  side: 'w' | 'b'
  result: 'win' | 'draw' | 'loss' | null
  opening: { eco: string; name: string; family: string } | null
  /** Your accuracy in the game, as the Review tab computes it. */
  accuracy: number | null
  /** Your moves with a reading either side of them. */
  moves: number
  phases: Partial<Record<GamePhase, { accuracy: number | null; moves: number; costly: number }>>
  costly: InsightMove[]
  /** Your moves with a clock reading, and how many were played with little time left. */
  clock: { moves: number; lowMoves: number } | null
  /** When the game was played, "2026.12.03 18:40:00", or '' when the game does not say. */
  playedOn: string
  /** When it was reviewed: the order among games played on the same day or on no known day. */
  finishedAt: number
}

export type SideOf = { kind: 'yours'; side: 'w' | 'b' } | { kind: 'not-yours' } | { kind: 'both' }

/** Which side was yours, from the names you have given. */
export function sideOf(headers: Readonly<Record<string, string>>, names: readonly string[]): SideOf {
  const same = (name: string | undefined) => Boolean(name) && names.some(mine => mine.localeCompare(name!, undefined, { sensitivity: 'accent' }) === 0)
  const white = same(realPlayerName(headers.White, 'White'))
  const black = same(realPlayerName(headers.Black, 'Black'))
  if (white && black) return { kind: 'both' }
  if (white) return { kind: 'yours', side: 'w' }
  if (black) return { kind: 'yours', side: 'b' }
  return { kind: 'not-yours' }
}

/** The game's own date and time, from its tags, comparable as text; '' when the date is not whole. */
function playedOn(headers: Readonly<Record<string, string>>): string {
  const date = [headers.UTCDate, headers.Date].find(value => /^\d{4}\.\d{2}\.\d{2}$/.test(value ?? ''))
  if (!date) return ''
  const time = /^\d{2}:\d{2}:\d{2}$/.test(headers.UTCTime ?? '') ? headers.UTCTime : ''
  return time ? `${date} ${time}` : date
}

function resultFor(result: string | undefined, side: 'w' | 'b'): InsightGame['result'] {
  if (result === '1/2-1/2') return 'draw'
  if (result === '1-0') return side === 'w' ? 'win' : 'loss'
  if (result === '0-1') return side === 'b' ? 'win' : 'loss'
  return null
}

/**
 * How little time counts as little: 15% of the starting clock, but never
 * under ten seconds (a bullet game is all "little") nor over thirty (a
 * classical game with five minutes left is not in trouble yet).
 */
export function lowClockThresholdMs(startMs: number): number {
  return Math.min(30_000, Math.max(10_000, startMs * 0.15))
}

/** One saved review, read for Insights; null when neither or both players are yours. */
export function readInsightGame(
  saved: SavedReview,
  names: readonly string[],
  table: Readonly<Record<string, OpeningInfo>> | null,
): InsightGame | null {
  const parsed = parsePgnMoveTree(saved.pgn)
  const whose = sideOf(parsed.headers, names)
  return whose.kind === 'yours' ? readInsightGameAs(saved, whose.side, table, parsed) : null
}

/**
 * One saved review read from one side. Most of the cost is replaying the
 * game (`parsePgnMoveTree`), so a caller that already knows the side from
 * the tags, or already parsed the game, need not pay it twice.
 */
export function readInsightGameAs(
  saved: SavedReview,
  side: 'w' | 'b',
  table: Readonly<Record<string, OpeningInfo>> | null,
  parsed: ReturnType<typeof parsePgnMoveTree> = parsePgnMoveTree(saved.pgn),
): InsightGame {
  const line = mainLineNodes(parsed)
  const moves = line.slice(1).map(node => node.move!)
  const rows: ReviewRow[] = buildReviewRows(moves, new Map(saved.evaluations), parsed.rootFen, {
    isBookPosition: table ? fen => Boolean(table[openingKey(fen)]) : undefined,
  })
  const mine = rows.filter(row => row.sideToMove === side)
  const pick = (summary: ReturnType<typeof summarizeAccuracy>) => side === 'w' ? summary.white : summary.black

  // The clock before each of your moves is the one your last move left.
  const firstMover = parsed.rootFen.split(' ')[1] === 'b' ? 'b' : 'w'
  const ownClocks = line.map((node, ply) => ply > 0 && (ply % 2 === 1) === (firstMover === side) ? node.clockMs : undefined)
  const firstClock = ownClocks.find(clock => clock !== undefined)
  const threshold = firstClock === undefined ? null : lowClockThresholdMs(firstClock)
  const lowBefore = (ply: number): boolean | undefined => {
    if (threshold === null) return undefined
    const before = ownClocks[ply - 2]
    return before === undefined ? undefined : before < threshold
  }

  const costly: InsightMove[] = mine
    .filter(row => COSTLY.has(row.quality))
    .map(row => ({
      ply: row.ply,
      fen: line[row.ply - 1]!.fen,
      label: row.quality as CostlyLabel,
      cardId: deckCardId(line[row.ply - 1]!.fen, row.uci),
      moveLabel: `${row.moveNumber}${row.sideToMove === 'w' ? '.' : '...'} ${row.san}`,
      ...(row.bestMoveSan ? { bestSan: row.bestMoveSan } : {}),
      phase: row.phase,
      ...(lowBefore(row.ply) !== undefined ? { lowClock: lowBefore(row.ply) } : {}),
    }))

  const phases: InsightGame['phases'] = {}
  for (const { phase, summary } of summarizeAccuracyByPhase(rows)) {
    const inPhase = mine.filter(row => row.phase === phase)
    if (!inPhase.length) continue
    phases[phase] = {
      accuracy: pick(summary),
      moves: inPhase.length,
      costly: costly.filter(move => move.phase === phase).length,
    }
  }

  let clock: InsightGame['clock'] = null
  if (threshold !== null) {
    const timed = mine.map(row => lowBefore(row.ply)).filter((low): low is boolean => low !== undefined)
    if (timed.length) clock = { moves: timed.length, lowMoves: timed.filter(Boolean).length }
  }

  const found = table ? openingAlong(table, line.map(node => node.fen)) : undefined
  return {
    reviewId: saved.id,
    title: bulkGameTitle(parsed.headers, 0).replace(/^Game 1$/, saved.title),
    side,
    result: resultFor(parsed.headers.Result, side),
    opening: found ? { eco: found.eco, name: found.name, family: found.name.split(':')[0]!.trim() } : null,
    accuracy: pick(summarizeAccuracy(rows)),
    moves: mine.length,
    phases,
    costly,
    clock,
    playedOn: playedOn(parsed.headers),
    finishedAt: saved.finishedAt,
  }
}

/** A costly move of yours in one game, to open at the position before it. */
export type InsightMoveRef = { reviewId: string; title: string; ply: number; moveLabel: string; label: CostlyLabel }

export type PhaseInsight = {
  phase: GamePhase
  /** Games with a move of yours in this phase. */
  games: number
  moves: number
  /** Your accuracy in this phase, each game weighted by its moves in it. */
  accuracy: number | null
  costly: number
  /** Up to three of your costliest moves in this phase, the worst and newest first. */
  examples: InsightMoveRef[]
}

export type OpeningInsight = {
  family: string
  /** The most common ECO code among its games. */
  eco: string
  games: number
  /** Points per game from your side: a win 1, a draw ½. Null with no results. */
  score: number | null
  accuracy: number | null
  /** Its games, newest first, so the first opens the latest time. */
  list: Array<{ reviewId: string; title: string; result: InsightGame['result'] }>
}

export type RepeatInsight = {
  key: string
  fen: string
  /** Games you went wrong in from here. */
  games: number
  worst: 'mistake' | 'blunder'
  /** Each time, newest first, to open. */
  moves: InsightMoveRef[]
}

export type Insights = {
  games: number
  /** Reviews left out: neither player is a name of yours, or both are. */
  notYours: number
  record: { win: number; draw: number; loss: number }
  accuracy: number | null
  phases: PhaseInsight[]
  /** The phase with the lowest accuracy, when there are at least two to compare. */
  weakest: GamePhase | null
  openings: OpeningInsight[]
  repeats: RepeatInsight[]
  clock: { games: number; lowMoves: number; lowCostly: number; otherMoves: number; otherCostly: number } | null
}

const mean = (values: Array<{ value: number | null; weight: number }>): number | null => {
  const counted = values.filter((entry): entry is { value: number; weight: number } => entry.value !== null && entry.weight > 0)
  const weight = counted.reduce((sum, entry) => sum + entry.weight, 0)
  return weight ? counted.reduce((sum, entry) => sum + entry.value * entry.weight, 0) / weight : null
}

const SEVERITY: Record<CostlyLabel, number> = { blunder: 3, mistake: 2, inaccuracy: 1 }
const refOf = (game: InsightGame, move: InsightMove): InsightMoveRef =>
  ({ reviewId: game.reviewId, title: game.title, ply: move.ply, moveLabel: move.moveLabel, label: move.label })

/** Newest played first; games with no date after those with one, each by when it was reviewed. */
const byNewest = (a: InsightGame, b: InsightGame) => b.playedOn.localeCompare(a.playedOn) || b.finishedAt - a.finishedAt

export function summarizeInsights(games: readonly InsightGame[], notYours = 0): Insights {
  const newestFirst = [...games].sort(byNewest)
  const record = { win: 0, draw: 0, loss: 0 }
  for (const game of games) if (game.result) record[game.result] += 1

  const phases: PhaseInsight[] = GAME_PHASES.map(({ key }) => {
    const entries = games.flatMap(game => game.phases[key] ? [game.phases[key]!] : [])
    return {
      phase: key,
      games: entries.length,
      moves: entries.reduce((sum, entry) => sum + entry.moves, 0),
      accuracy: mean(entries.map(entry => ({ value: entry.accuracy, weight: entry.moves }))),
      costly: entries.reduce((sum, entry) => sum + entry.costly, 0),
      examples: newestFirst
        .flatMap(game => game.costly.filter(move => move.phase === key).map(move => refOf(game, move)))
        .sort((a, b) => SEVERITY[b.label] - SEVERITY[a.label])
        .slice(0, 3),
    }
  }).filter(phase => phase.games > 0)
  const comparable = phases.filter(phase => phase.accuracy !== null)
  // Match the precision on the screen. A tie cannot support a unique winner.
  comparable.sort((a, b) => a.accuracy! - b.accuracy!)
  const weakest = comparable.length > 1 && comparable[0]!.accuracy!.toFixed(1) !== comparable[1]!.accuracy!.toFixed(1)
    ? comparable[0]!.phase : null

  const byFamily = new Map<string, InsightGame[]>()
  for (const game of newestFirst) {
    if (!game.opening) continue
    byFamily.set(game.opening.family, [...(byFamily.get(game.opening.family) ?? []), game])
  }
  const openings: OpeningInsight[] = [...byFamily.entries()].map(([family, members]) => {
    const ecos = new Map<string, number>()
    for (const game of members) ecos.set(game.opening!.eco, (ecos.get(game.opening!.eco) ?? 0) + 1)
    const decided = members.filter(game => game.result)
    return {
      family,
      eco: [...ecos.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]![0],
      games: members.length,
      score: decided.length
        ? decided.reduce((sum, game) => sum + (game.result === 'win' ? 1 : game.result === 'draw' ? 0.5 : 0), 0) / decided.length
        : null,
      accuracy: mean(members.map(game => ({ value: game.accuracy, weight: 1 }))),
      list: members.map(game => ({ reviewId: game.reviewId, title: game.title, result: game.result })),
    }
  }).sort((a, b) => b.games - a.games || a.family.localeCompare(b.family))

  const byPosition = new Map<string, RepeatInsight>()
  for (const game of newestFirst) {
    const counted = new Set<string>()
    for (const move of game.costly) {
      if (!WRONG.has(move.label)) continue
      const key = positionKey(move.fen)
      const entry = byPosition.get(key) ?? { key, fen: move.fen, games: 0, worst: 'mistake' as const, moves: [] }
      if (!counted.has(key)) { entry.games += 1; counted.add(key) }
      if (move.label === 'blunder') entry.worst = 'blunder'
      entry.moves.push(refOf(game, move))
      byPosition.set(key, entry)
    }
  }
  const repeats = [...byPosition.values()]
    .filter(entry => entry.games >= 2)
    .sort((a, b) => b.games - a.games || (a.worst === b.worst ? 0 : a.worst === 'blunder' ? -1 : 1))

  const timed = games.filter(game => game.clock)
  const clock = timed.length ? timed.reduce((sum, game) => {
    const low = game.costly.filter(move => move.lowClock === true).length
    const other = game.costly.filter(move => move.lowClock === false).length
    return {
      games: sum.games + 1,
      lowMoves: sum.lowMoves + game.clock!.lowMoves,
      lowCostly: sum.lowCostly + low,
      otherMoves: sum.otherMoves + game.clock!.moves - game.clock!.lowMoves,
      otherCostly: sum.otherCostly + other,
    }
  }, { games: 0, lowMoves: 0, lowCostly: 0, otherMoves: 0, otherCostly: 0 }) : null

  return {
    games: games.length,
    notYours,
    record,
    accuracy: mean(games.map(game => ({ value: game.accuracy, weight: 1 }))),
    phases,
    weakest,
    openings,
    repeats,
    clock,
  }
}

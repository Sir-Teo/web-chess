/**
 * Reviewing a batch of games in the background: the queue, as data.
 *
 * A queue is a list of games to review one after another, each with the
 * sides whose costly moves go to the mistake deck. It is stored after every
 * game (`bulkReviewStorage.ts`), so a tab that closes halfway picks up at the
 * next game it had not finished. Nothing here talks to an engine or to
 * storage; `bulkReviewRunner.ts` reviews a game, and `bulkReviewController.ts`
 * walks the queue.
 */
import type { DeckSide } from './deckSides'
import { realPlayerName } from './deckSides'
import { MAX_ARCHIVE_GAMES } from './gameArchives'
import { gameKeyOf } from './mistakeDeck'
import { flattenPgnMainLine, parsePgnMoveTree } from './pgn'
import { readPgnHeaderSection } from './pgnHeaders'
import { withoutAppPlaceholder } from './pgnPlaceholders'
import { MAX_SAVED_REVIEW_BYTES, MAX_SAVED_REVIEW_TITLE_LENGTH, reviewLineKey } from './savedReviews'

/** The most games one queue holds: as many as one archive fetch brings back. */
export const MAX_BULK_GAMES = MAX_ARCHIVE_GAMES

/** Where the games came from. A username names whose moves are whose. */
export type BulkSource = 'lichess' | 'chesscom' | 'pasted'

export type BulkItemState = 'waiting' | 'done' | 'failed' | 'skipped'

export type BulkItem = {
  /** The game's key: the same hash the deck files its cards under. */
  id: string
  pgn: string
  title: string
  /** Whose costly moves go to the deck. Empty: reviewed, nothing added. */
  sides: DeckSide[]
  state: BulkItemState
  /** The saved review, once the game is reviewed. */
  reviewId?: string
  /** Costly moves found for those sides, and how many of them were new cards. */
  found?: number
  added?: number
  /** Why a game failed or was skipped, in the words the list shows. */
  note?: string
}

export type BulkQueue = {
  version: 1
  id: string
  source: BulkSource
  username?: string
  depth: number
  createdAt: number
  /** Paused by the reader, or by the queue itself when it cannot go on. */
  paused: boolean
  /** Why the queue paused itself, when it did. */
  pauseReason?: string
  items: BulkItem[]
}

export type BulkProgress = {
  total: number
  done: number
  failed: number
  skipped: number
  waiting: number
  /** Costly moves found and new cards, over the games reviewed so far. */
  found: number
  added: number
}

const sameName = (a: string, b: string, sensitivity: 'base' | 'accent') =>
  a.localeCompare(b, undefined, { sensitivity }) === 0

/**
 * Whose moves are the reader's, from the name they gave.
 *
 * A site username matches whatever its case, as the sites treat it; a name
 * picked from pasted games matches as `decideDeckSides` does, accents and all.
 */
export function sidesFor(headers: Readonly<Record<string, string>>, name: string | undefined, source: BulkSource): DeckSide[] {
  const wanted = name?.trim()
  if (!wanted) return []
  const sensitivity = source === 'pasted' ? 'accent' : 'base'
  const sides: DeckSide[] = []
  const white = realPlayerName(headers.White, 'White')
  const black = realPlayerName(headers.Black, 'Black')
  if (white && sameName(white, wanted, sensitivity)) sides.push('w')
  if (black && sameName(black, wanted, sensitivity)) sides.push('b')
  return sides
}

/** "Ann vs Bob · 2026.11.30", the event, or the game's place in the list. */
export function bulkGameTitle(headers: Readonly<Record<string, string>>, index: number): string {
  const white = realPlayerName(headers.White, 'White')
  const black = realPlayerName(headers.Black, 'Black')
  const date = /^\d{4}\.\d{2}\.\d{2}$/.test(headers.Date?.trim() ?? '') ? ` · ${headers.Date!.trim()}` : ''
  const event = withoutAppPlaceholder('Event', headers.Event?.trim())
  const name = white && black ? `${white} vs ${black}` : event && event !== '?' ? event : `Game ${index + 1}`
  return `${name.slice(0, MAX_SAVED_REVIEW_TITLE_LENGTH - date.length)}${date}`
}

/**
 * The players in a set of pasted games, most games first, for "Which one is
 * you?". Read from the tags alone, so a long paste is not parsed twice.
 */
export function playersByGames(pgns: readonly string[], limit = MAX_BULK_GAMES): Array<{ name: string; games: number }> {
  const counts = new Map<string, { name: string; games: number }>()
  for (const pgn of pgns.slice(0, limit)) {
    const { headers } = readPgnHeaderSection(pgn)
    const seen = new Set<string>()
    for (const field of ['White', 'Black'] as const) {
      const name = realPlayerName(headers[field], field)
      if (!name) continue
      const key = name.toLocaleLowerCase()
      if (seen.has(key)) continue
      seen.add(key)
      const entry = counts.get(key) ?? { name, games: 0 }
      entry.games += 1
      counts.set(key, entry)
    }
  }
  return [...counts.values()].sort((a, b) => b.games - a.games || a.name.localeCompare(b.name))
}

const IDENTITY_TAGS = ['Site', 'White', 'Black', 'Date', 'UTCDate', 'UTCTime', 'Round'] as const

export type BulkPlan = {
  queue: BulkQueue
  /** Games that appeared twice in what was handed over, dropped. */
  duplicates: number
  /** Games past MAX_BULK_GAMES, left out. */
  leftOut: number
}

/**
 * A queue for these games.
 *
 * Every game is read once here, so one that cannot be read is marked on the
 * list now rather than failing halfway through the night. A game already
 * reviewed (a saved review of the same moves) is skipped: the deck already
 * has its cards, and the saved review is there to open.
 */
export function planBulkQueue(input: {
  pgns: readonly string[]
  source: BulkSource
  /** The site username, or the name the reader picked from pasted games. */
  name?: string
  depth: number
  now: number
  id: string
  /** The line keys of reviews already saved. */
  reviewed?: ReadonlySet<string>
}): BulkPlan {
  const items: BulkItem[] = []
  const seen = new Set<string>()
  let duplicates = 0
  const wanted = input.pgns.slice(0, MAX_BULK_GAMES)
  for (const [index, raw] of wanted.entries()) {
    const pgn = raw.trim()
    let parsed: ReturnType<typeof parsePgnMoveTree>
    try {
      if (new TextEncoder().encode(pgn).length > MAX_SAVED_REVIEW_BYTES / 2) throw new Error('too long')
      parsed = parsePgnMoveTree(pgn)
    } catch {
      const { headers } = readPgnHeaderSection(pgn)
      items.push({
        id: `unreadable-${index}`, pgn: '', title: bulkGameTitle(headers, index), sides: [],
        state: 'skipped', note: 'Could not be read',
      })
      continue
    }
    const moves = flattenPgnMainLine(parsed.moves)
    const line = [{ fen: parsed.rootFen, uci: '' }, ...moves.map(entry => ({
      fen: entry.fen, uci: entry.move.from + entry.move.to + (entry.move.promotion ?? ''),
    }))]
    const lineKey = reviewLineKey(line)
    // The moves and the tags that tell two games apart: two short games can
    // share every move, and are still two games to list.
    const id = gameKeyOf([lineKey, ...IDENTITY_TAGS.map(tag => parsed.headers[tag] ?? '')].join('|'))
    if (seen.has(id)) { duplicates += 1; continue }
    seen.add(id)
    const title = bulkGameTitle(parsed.headers, index)
    if (moves.length < 2) {
      items.push({ id, pgn: '', title, sides: [], state: 'skipped', note: 'Too short to review' })
      continue
    }
    if (input.reviewed?.has(lineKey)) {
      items.push({ id, pgn: '', title, sides: [], state: 'skipped', note: 'Already reviewed' })
      continue
    }
    items.push({ id, pgn, title, sides: sidesFor(parsed.headers, input.name, input.source), state: 'waiting' })
  }
  const username = input.source !== 'pasted' ? input.name?.trim().slice(0, 100) : undefined
  return {
    queue: {
      version: 1, id: input.id, source: input.source, ...(username ? { username } : {}),
      depth: input.depth, createdAt: input.now, paused: false, items,
    },
    duplicates,
    leftOut: Math.max(0, input.pgns.length - wanted.length),
  }
}

export function bulkProgress(queue: BulkQueue | null): BulkProgress {
  const progress: BulkProgress = { total: 0, done: 0, failed: 0, skipped: 0, waiting: 0, found: 0, added: 0 }
  for (const item of queue?.items ?? []) {
    progress.total += 1
    progress[item.state] += 1
    progress.found += item.found ?? 0
    progress.added += item.added ?? 0
  }
  return progress
}

/** The next game to review, if the queue is not paused and has one. */
export function nextBulkItem(queue: BulkQueue | null): BulkItem | undefined {
  if (!queue || queue.paused) return undefined
  return queue.items.find(item => item.state === 'waiting')
}

/** Whether the queue still has games to review, paused or not. */
export function bulkQueueHasWork(queue: BulkQueue | null): boolean {
  return Boolean(queue?.items.some(item => item.state === 'waiting'))
}

/** A game finished, failed or was skipped. A finished game drops its PGN: the saved review holds it. */
export function withBulkItem(queue: BulkQueue, id: string, patch: Partial<Omit<BulkItem, 'id'>>): BulkQueue {
  return {
    ...queue,
    items: queue.items.map(item => {
      if (item.id !== id) return item
      const next = { ...item, ...patch }
      return next.state === 'waiting' ? next : { ...next, pgn: '' }
    }),
  }
}

export function withBulkPause(queue: BulkQueue, paused: boolean, reason?: string): BulkQueue {
  const next: BulkQueue = { ...queue, paused }
  if (paused && reason) next.pauseReason = reason
  else delete next.pauseReason
  return next
}

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function shortText(value: unknown, limit: number): value is string {
  return typeof value === 'string' && value.length <= limit
}

function count(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= 10_000
}

const STATES: readonly BulkItemState[] = ['waiting', 'done', 'failed', 'skipped']

function readItem(value: unknown): BulkItem | null {
  if (!object(value) || !shortText(value.id, 100) || !value.id || !shortText(value.pgn, MAX_SAVED_REVIEW_BYTES)
    || !shortText(value.title, MAX_SAVED_REVIEW_TITLE_LENGTH) || !value.title
    || !STATES.includes(value.state as BulkItemState) || !Array.isArray(value.sides)) return null
  const sides = value.sides.filter((side): side is DeckSide => side === 'w' || side === 'b')
  if (sides.length !== value.sides.length || new Set(sides).size !== sides.length) return null
  const state = value.state as BulkItemState
  // A game waiting to be reviewed needs its moves; a finished one has a review instead.
  if (state === 'waiting' && !value.pgn) return null
  const item: BulkItem = { id: value.id, pgn: state === 'waiting' ? value.pgn : '', title: value.title, sides, state }
  if (value.reviewId !== undefined) {
    if (!shortText(value.reviewId, 100) || !/^[\w-]{1,100}$/.test(value.reviewId)) return null
    item.reviewId = value.reviewId
  }
  for (const key of ['found', 'added'] as const) {
    if (value[key] === undefined) continue
    if (!count(value[key])) return null
    item[key] = value[key]
  }
  if (value.note !== undefined) {
    if (!shortText(value.note, 300)) return null
    item.note = value.note
  }
  return item
}

/** A stored queue, or null when it is not one this app wrote. */
export function readBulkQueue(value: unknown): BulkQueue | null {
  if (!object(value) || value.version !== 1 || !shortText(value.id, 100) || !value.id
    || !['lichess', 'chesscom', 'pasted'].includes(value.source as string)
    || typeof value.depth !== 'number' || !Number.isSafeInteger(value.depth) || value.depth < 1 || value.depth > 128
    || typeof value.createdAt !== 'number' || !Number.isSafeInteger(value.createdAt) || value.createdAt < 0
    || typeof value.paused !== 'boolean' || !Array.isArray(value.items) || value.items.length > MAX_BULK_GAMES) return null
  const items: BulkItem[] = []
  const ids = new Set<string>()
  for (const raw of value.items) {
    const item = readItem(raw)
    if (!item || ids.has(item.id)) return null
    ids.add(item.id)
    items.push(item)
  }
  const queue: BulkQueue = {
    version: 1, id: value.id, source: value.source as BulkSource, depth: value.depth,
    createdAt: value.createdAt, paused: value.paused, items,
  }
  if (value.username !== undefined) {
    if (!shortText(value.username, 100)) return null
    queue.username = value.username
  }
  if (value.pauseReason !== undefined) {
    if (!shortText(value.pauseReason, 300)) return null
    if (queue.paused) queue.pauseReason = value.pauseReason
  }
  return queue
}

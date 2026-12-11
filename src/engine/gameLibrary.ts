/**
 * The saved-games model: a flat list of PGN games with the metadata the
 * library rows need. Pure data handling only — persistence lives alongside it
 * so this half stays testable without a browser.
 */
import { withoutAppPlaceholder } from './pgnPlaceholders'
import { matchesSearchTerms, toSearchTerms } from './searchTerms'
import { truncateUtf16 } from './textLength'
import { readPgnHeaderSection } from './pgnHeaders'
import { isPgnResult, readPgnMainlineResult } from './pgnText'

export const MAX_LIBRARY_GAMES = 500
export const MAX_LIBRARY_PGN_LENGTH = 512_000
export const MAX_LIBRARY_NAME_LENGTH = 120
export const MAX_LIBRARY_BACKUP_LENGTH = 8_000_000
// A UTF-8 file needs at most three bytes per UTF-16 code unit. Keep every
// valid exported part readable, including comments written in non-ASCII text.
export const MAX_LIBRARY_BACKUP_BYTES = MAX_LIBRARY_BACKUP_LENGTH * 3

export const LIBRARY_BACKUP_FORMAT = 'web-chess-library'
export const LIBRARY_BACKUP_VERSION = 1

export type LibraryGameMetadata = {
  event?: string
  site?: string
  date?: string
  round?: string
  white?: string
  black?: string
  result?: string
  eco?: string
  opening?: string
  whiteElo?: number
  blackElo?: number
}

export type LibraryGame = {
  id: string
  name: string
  pgn: string
  createdAt: number
  updatedAt: number
  moveCount: number
  /** UTF-8 bytes in the PGN, excluding library metadata. */
  size: number
  favorite: boolean
  metadata: LibraryGameMetadata
}

export type LibrarySort = 'recent' | 'oldest' | 'name' | 'moves' | 'date'

const SAN_TOKEN = /^(?:O-O-O|O-O|0-0-0|0-0|[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](?:=?[QRBN])?)[+#]?[!?]*$/
const RESULT_TOKEN = /^(?:1-0|0-1|1\/2-1\/2|\*)$/

function trimmedOrUndefined(value: string | undefined): string | undefined {
  const trimmed = value?.trim()
  if (!trimmed || trimmed === '?' || trimmed === '-') return undefined
  return trimmed
}

function positiveIntOrUndefined(value: string | undefined): number | undefined {
  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : undefined
}

export function parsePgnHeaders(pgn: string): Record<string, string> {
  return readPgnHeaderSection(String(pgn ?? '')).headers
}

/**
 * The variant a game is played under, when it is not the one this board plays.
 *
 * Chess960 is the case that matters: a chess.com archive mixes them in with
 * the standard games, and chess.js rejects their Shredder-FEN castling rights
 * ("HAha" rather than "KQkq") with "Invalid FEN". The importer therefore
 * counted three of a reader's own ten games as unreadable, which is true of
 * the parser and untrue of the games -- they are fine, and this board does not
 * play them. Saying which is the difference between a file that looks corrupt
 * and a board that has limits.
 *
 * "From Position" and "Standard" are Lichess's tags for ordinary chess that
 * happens to start somewhere else, so they are not variants for this purpose.
 */
const STANDARD_VARIANTS = new Set(['', 'standard', 'chess', 'normal', 'from position'])

export function pgnVariantName(pgn: string): string | null {
  const variant = (parsePgnHeaders(pgn).Variant ?? '').trim()
  return STANDARD_VARIANTS.has(variant.toLowerCase()) ? null : variant
}


export function extractLibraryMetadata(pgn: string): LibraryGameMetadata {
  const headers = parsePgnHeaders(pgn)
  return {
    event: trimmedOrUndefined(headers.Event),
    site: trimmedOrUndefined(headers.Site),
    date: trimmedOrUndefined(headers.Date),
    round: trimmedOrUndefined(headers.Round),
    white: trimmedOrUndefined(headers.White),
    black: trimmedOrUndefined(headers.Black),
    result: resultOrUndefined(headers.Result ?? readPgnMainlineResult(pgn) ?? undefined),
    eco: trimmedOrUndefined(headers.ECO),
    opening: trimmedOrUndefined(headers.Opening),
    whiteElo: positiveIntOrUndefined(headers.WhiteElo),
    blackElo: positiveIntOrUndefined(headers.BlackElo),
  }
}

/**
 * `*` is how a PGN says a game has no result yet, so it is a placeholder in
 * exactly the way `?` and `-` are -- but only in the Result tag, which is why
 * it does not belong in `trimmedOrUndefined`.
 *
 * Without this a row reads "Player 1 - Player 2 · * · 2026.08.31", showing a
 * person a token that means nothing to them, and every unfinished game carries
 * a `*` into the search index.
 */
function resultOrUndefined(value: string | undefined): string | undefined {
  const trimmed = trimmedOrUndefined(value)
  return trimmed === '*' ? undefined : trimmed
}

function stripPgnHeaders(pgn: string): string {
  const text = String(pgn ?? '')
  return text.slice(readPgnHeaderSection(text).end)
}

/**
 * Replaces each `{...}` comment with a space in one pass. The obvious
 * `/\{[^}]*\}/g` backtracks from every `{` that has no closing brace, which is
 * quadratic on a file full of braces that is not really a PGN.
 */
function stripBlockComments(text: string): string {
  if (!text.includes('{')) return text

  let out = ''
  let index = 0
  for (;;) {
    const open = text.indexOf('{', index)
    if (open < 0) return out + text.slice(index)
    const close = text.indexOf('}', open + 1)
    if (close < 0) return out + text.slice(index)
    out += `${text.slice(index, open)} `
    index = close + 1
  }
}

/** Main-line text with comment and variation boundaries kept as token gaps. */
function libraryMainlineMovetext(text: string): string {
  const delimiters = /[;{()]/g
  const lineEnding = /[\r\n]/g
  let depth = 0
  let out = ''
  let cursor = 0
  for (;;) {
    delimiters.lastIndex = cursor
    const delimiter = delimiters.exec(text)
    if (!delimiter) return out + (depth === 0 ? text.slice(cursor) : '')
    const open = delimiter.index
    if (depth === 0) out += text.slice(cursor, open) + ' '
    if (delimiter[0] === '{') {
      const close = text.indexOf('}', open + 1)
      // Keep an unfinished tail available to the tolerant library counter;
      // the actual game importer separately rejects malformed comments.
      if (close < 0) return out + (depth === 0 ? text.slice(open) : '')
      cursor = close + 1
    } else if (delimiter[0] === ';') {
      lineEnding.lastIndex = open + 1
      cursor = lineEnding.exec(text)?.index ?? text.length
    } else {
      depth = delimiter[0] === '(' ? depth + 1 : Math.max(0, depth - 1)
      cursor = open + 1
    }
  }
}

/** Plies in the main line. Comments, variations, NAGs and results do not count. */
export function countPgnMoves(pgn: string): number {
  const movetext = libraryMainlineMovetext(stripPgnHeaders(pgn))
    .replace(/\$\d+|\b\d+\.(?:\.\.)?/g, ' ')
  return movetext
    .split(/\s+/)
    .filter(token => token && !RESULT_TOKEN.test(token) && SAN_TOKEN.test(token))
    .length
}

/**
 * The row's players, or null when there are none to name. This app's own
 * "Player 1" and "Player 2" are not players: every unnamed game it saves
 * carries them.
 */
export function libraryPlayers(metadata: Pick<LibraryGameMetadata, 'white' | 'black'>, separator: string, unknown: string): string | null {
  const white = withoutAppPlaceholder('White', metadata.white)
  const black = withoutAppPlaceholder('Black', metadata.black)
  return white || black ? `${white ?? unknown}${separator}${black ?? unknown}` : null
}

/**
 * `openingName`, when the caller knows it, names a game that names nothing
 * else, rather than "Game" and a date the row already shows.
 */
export function suggestGameName(pgn: string, openingName?: string): string {
  const metadata = extractLibraryMetadata(pgn)
  const { date } = metadata
  const event = withoutAppPlaceholder('Event', metadata.event)
  const players = libraryPlayers(metadata, ' vs ', 'Unknown')
  // A date alone reads as a file name, not a game.
  const label = players || event || openingName?.trim() || (date ? 'Game' : '')
  const parts = [label, date].filter(Boolean)
  return truncateUtf16(parts.join(' · '), MAX_LIBRARY_NAME_LENGTH) || 'Untitled game'
}

export function getUniqueGameName(name: string, existingNames: Iterable<string>): string {
  const taken = new Set(existingNames)
  const base = truncateUtf16(name.trim(), MAX_LIBRARY_NAME_LENGTH) || 'Untitled game'
  if (!taken.has(base)) return base

  for (let suffix = 2; suffix < 1000; suffix += 1) {
    const tail = ` (${suffix})`
    const candidate = `${truncateUtf16(base, MAX_LIBRARY_NAME_LENGTH - tail.length)}${tail}`
    if (!taken.has(candidate)) return candidate
  }
  return base
}

let idCounter = 0

function makeLibraryId(now: number): string {
  idCounter += 1
  return `game-${now.toString(36)}-${idCounter.toString(36)}`
}

export function createLibraryGame(name: string, pgn: string, now: number, id?: string): LibraryGame {
  const text = String(pgn ?? '')
  return {
    id: id ?? makeLibraryId(now),
    name: truncateUtf16(name.trim(), MAX_LIBRARY_NAME_LENGTH) || suggestGameName(text),
    pgn: text,
    createdAt: now,
    updatedAt: now,
    moveCount: countPgnMoves(text),
    size: new TextEncoder().encode(text).byteLength,
    favorite: false,
    metadata: extractLibraryMetadata(text),
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function finiteTimestamp(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

/**
 * Turns whatever came back from storage into games we are willing to render.
 * Anything oversized, malformed, or duplicated by id is dropped rather than
 * trusted, so a corrupted store cannot take the library down with it.
 */
export function normalizeLibraryGames(value: unknown, now = 0): LibraryGame[] {
  if (!Array.isArray(value)) return []

  const seen = new Set<string>()
  const games: LibraryGame[] = []

  for (const entry of value) {
    if (games.length >= MAX_LIBRARY_GAMES) break
    if (!isRecord(entry)) continue

    const pgn = typeof entry.pgn === 'string' ? entry.pgn : ''
    if (!pgn || pgn.length > MAX_LIBRARY_PGN_LENGTH) continue

    const id = typeof entry.id === 'string' && entry.id ? entry.id : makeLibraryId(now)
    if (seen.has(id)) continue
    seen.add(id)

    const createdAt = finiteTimestamp(entry.createdAt, now)
    const rawName = typeof entry.name === 'string' ? entry.name.trim() : ''
    games.push({
      id,
      name: truncateUtf16(rawName, MAX_LIBRARY_NAME_LENGTH) || suggestGameName(pgn),
      pgn,
      createdAt,
      updatedAt: finiteTimestamp(entry.updatedAt, createdAt),
      moveCount: countPgnMoves(pgn),
      size: new TextEncoder().encode(pgn).byteLength,
      favorite: entry.favorite === true,
      metadata: extractLibraryMetadata(pgn),
    })
  }

  return games
}

export type LibraryBackupMerge = {
  /** The list to commit. Existing games are never displaced. */
  games: LibraryGame[]
  /** Games from the backup that were added. */
  added: number
  /** Games from the backup already in the library, so not added twice. */
  duplicates: number
  /** Games from the backup there was no room for under the cap. */
  omitted: number
}

/**
 * Merge a restored backup into the library, keeping what is already there.
 *
 * The cap has to be applied *here*, deliberately, rather than left to
 * `normalizeLibraryGames`, which stops at {@link MAX_LIBRARY_GAMES} and drops
 * the rest -- silently, and possibly the reader's own games. Saving a game
 * refuses when the library is full; this is the same rule for the other way in.
 *
 * Existing games keep their places and the backup fills whatever room is
 * left, in the order the file lists them, so what is dropped is the tail of
 * something the reader still has a copy of.
 */
export function mergeLibraryBackup(
  existing: LibraryGame[],
  restored: LibraryGame[],
): LibraryBackupMerge {
  const existingIds = new Set(existing.map(game => game.id))
  const names = existing.map(game => game.name)
  const room = Math.max(0, MAX_LIBRARY_GAMES - existing.length)

  const additions: LibraryGame[] = []
  let duplicates = 0
  let omitted = 0

  for (const game of restored) {
    if (existingIds.has(game.id)) { duplicates++; continue }
    if (additions.length >= room) { omitted++; continue }
    const name = getUniqueGameName(game.name, [...names, ...additions.map(item => item.name)])
    additions.push({ ...game, name })
  }

  return {
    games: additions.length ? [...additions, ...existing] : existing,
    added: additions.length,
    duplicates,
    omitted,
  }
}

/**
 * What to tell the reader about a merge, or null when it went entirely to plan.
 *
 * Silence is right only when every game in the file was added. Anything
 * skipped -- already held, or no room -- is a difference between what they
 * handed over and what they got, and they should hear it from the app rather
 * than notice it later.
 */
export function backupMergeNote(merge: LibraryBackupMerge, skippedEntries = 0): string | null {
  const plural = (count: number) => (count === 1 ? 'game' : 'games')
  const parts: string[] = []

  if (merge.duplicates > 0) {
    parts.push(`${merge.duplicates} ${plural(merge.duplicates)} already in the library`)
  }
  if (merge.omitted > 0) {
    parts.push(`${merge.omitted} ${plural(merge.omitted)} left out — the library holds ${MAX_LIBRARY_GAMES}`)
  }
  if (skippedEntries > 0) {
    parts.push(`${skippedEntries} backup ${skippedEntries === 1 ? 'entry' : 'entries'} skipped while reading the file`)
  }
  if (!parts.length) return null

  const added = merge.added > 0
    ? `Added ${merge.added} ${plural(merge.added)}; `
    : 'Added nothing: '
  return `${added}${parts.join(', ')}.`
}

/**
 * What to say after adding a batch of games from one file.
 *
 * Same rule as {@link backupMergeNote}: silence only when everything the
 * reader handed over went in. A file with three unreadable games in it is a
 * difference they should hear about now rather than discover later.
 */
export function libraryImportNote(counts: {
  added: number
  unreadable: number
  omitted: number
  /** Games this board does not play, named so they do not read as damaged. */
  variants?: Record<string, number>
}): string | null {
  const plural = (count: number) => (count === 1 ? 'game' : 'games')
  const parts: string[] = []

  // Named, and by name: "3 Chess960 games" tells the reader both that nothing
  // is wrong with their file and what this board would have to learn to open
  // them. Two variants in one file are listed rather than totalled.
  for (const [variant, count] of Object.entries(counts.variants ?? {}).sort()) {
    if (count > 0) parts.push(`${count} ${variant} ${plural(count)} skipped`)
  }
  if (counts.unreadable > 0) {
    parts.push(`${counts.unreadable} ${plural(counts.unreadable)} could not be read`)
  }
  if (counts.omitted > 0) {
    parts.push(`${counts.omitted} ${plural(counts.omitted)} left out — the library holds ${MAX_LIBRARY_GAMES}`)
  }

  const added = `Added ${counts.added} ${plural(counts.added)} to the library`
  if (!parts.length) return `${added}.`
  return `${added}; ${parts.join(', ')}.`
}

export function getLibraryGameSearchText(game: LibraryGame): string {
  const { white, black, event, site, date, result, eco, opening } = game.metadata
  return [game.name, white, black, event, site, date, result, eco, opening]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()
}

export function libraryGameMatchesQuery(game: LibraryGame, query: string): boolean {
  const terms = toSearchTerms(query)
  if (terms.length === 0) return true
  return matchesSearchTerms(getLibraryGameSearchText(game), terms)
}

/** Sort by recorded date parts, leaving unknown parts last in their period. */
function gameDateOrder(date: string | undefined): number {
  const match = /^(\d{4})(?:([.-])(\d{2}|\?\?)(?:\2(\d{2}|\?\?))?)?$/.exec(date?.trim() ?? '')
  if (!match) return -1
  const year = Number(match[1])
  const month = !match[3] || match[3] === '??' ? 0 : Number(match[3])
  const day = !match[4] || match[4] === '??' ? 0 : Number(match[4])
  if (!year || month > 12 || day > 31
    || match[3] === '00' || match[4] === '00') return -1
  // A known day cannot add precision when its month is unknown.
  return year * 10_000 + month * 100 + (month ? day : 0)
}

export function sortLibraryGames(games: LibraryGame[], sort: LibrarySort): LibraryGame[] {
  const sorted = [...games]
  switch (sort) {
    case 'oldest':
      return sorted.sort((a, b) => a.updatedAt - b.updatedAt)
    case 'name':
      return sorted.sort((a, b) => a.name.localeCompare(b.name))
    case 'moves':
      return sorted.sort((a, b) => b.moveCount - a.moveCount)
    case 'date':
      return sorted.map(game => ({ game, date: gameDateOrder(game.metadata.date) }))
        .sort((a, b) => b.date - a.date).map(entry => entry.game)
    case 'recent':
    default:
      return sorted.sort((a, b) => b.updatedAt - a.updatedAt)
  }
}

export function formatLibrarySize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB'
  if (bytes < 1024) return `${Math.round(bytes)} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function getLibraryStats(games: LibraryGame[]): { count: number; moves: number; size: number } {
  return games.reduce(
    (stats, game) => ({
      count: stats.count + 1,
      moves: stats.moves + game.moveCount,
      size: stats.size + game.size,
    }),
    { count: 0, moves: 0, size: 0 },
  )
}

/**
 * The whole library as one PGN database.
 *
 * The backup is JSON, which only this app reads. Games can come *in* as a PGN
 * database, so they can leave as one too -- a file that opens in Lichess,
 * chess.com, SCID, ChessBase and everything else.
 *
 * Games are separated by a blank line, which is what the standard asks for and
 * what `splitPgnGames` reads back. Missing termination markers are supplied
 * so headerless games and setup-only studies keep their own boundaries.
 * Names are not written: a library name is
 * this app's label for a game, and a PGN already carries the headers every
 * other program uses to identify one.
 */
export function createLibraryPgn(games: LibraryGame[]): string {
  const text = games
    .map(game => game.pgn.trim())
    .filter(Boolean)
    .map(pgn => {
      if (readPgnMainlineResult(pgn)) return pgn
      const declared = readPgnHeaderSection(pgn).headers.Result?.trim()
      // A fresh line keeps the marker outside a trailing semicolon comment.
      return `${pgn}\n${isPgnResult(declared) ? declared : '*'}`
    })
    .join('\n\n')
  return text ? `${text}\n` : ''
}

function backupRecord({ id, name, pgn, createdAt, updatedAt, favorite }: LibraryGame) {
  return { id, name, pgn, createdAt, updatedAt, favorite }
}

/**
 * Each part is an ordinary backup, independently importable in any order.
 *
 * The mistake deck, when there is one, rides in the last part, or in a part
 * of its own with no games when the last has no room for it. The library
 * does not read it: the deck checks every card itself when it is restored.
 */
export function createLibraryBackupParts(games: LibraryGame[], deck?: unknown): string[] {
  const prefix = `{"format":"${LIBRARY_BACKUP_FORMAT}","version":${LIBRARY_BACKUP_VERSION},"games":[`
  const suffix = ']}'
  const parts: string[] = []
  let records: string[] = []
  let length = prefix.length + suffix.length
  for (const game of games) {
    const record = JSON.stringify(backupRecord(game))
    if (prefix.length + record.length + suffix.length > MAX_LIBRARY_BACKUP_LENGTH) {
      throw new Error('A game is too large for a library backup.')
    }
    const size = record.length + (records.length ? 1 : 0)
    if (length + size > MAX_LIBRARY_BACKUP_LENGTH) {
      parts.push(prefix + records.join(',') + suffix)
      records = []
      length = prefix.length + suffix.length
    }
    length += record.length + (records.length ? 1 : 0)
    records.push(record)
  }
  if (records.length || !parts.length) parts.push(prefix + records.join(',') + suffix)
  if (deck === undefined || deck === null) return parts
  const deckField = `,"deck":${JSON.stringify(deck)}`
  if (prefix.length + suffix.length + deckField.length > MAX_LIBRARY_BACKUP_LENGTH) {
    throw new Error('The mistake deck is too large for a library backup.')
  }
  const last = parts[parts.length - 1]!
  if (last.length + deckField.length <= MAX_LIBRARY_BACKUP_LENGTH) {
    parts[parts.length - 1] = `${last.slice(0, -1)}${deckField}}`
  } else {
    parts.push(`${prefix}${suffix.slice(0, -1)}${deckField}}`)
  }
  return parts
}

/**
 * Skipped entries include malformed records, repeated IDs and the file cap.
 * `deck` is the mistake deck as the file has it, unread; absent when it has none.
 */
export type LibraryBackupReadResult =
  | { ok: true; games: LibraryGame[]; skippedEntries: number; deck?: unknown }
  | { ok: false; error: string }

/** Read an import envelope without confusing an unsupported backup with a PGN. */
export function readLibraryBackup(json: string, now = 0): LibraryBackupReadResult {
  const wrongFile = { ok: false, error: 'This is not a Web Chess library backup. Review backups and PGNs use their own import controls.' } as const
  if (typeof json !== 'string') return wrongFile
  const offset = json.charCodeAt(0) === 0xFEFF ? 1 : 0
  if (json.length - offset > MAX_LIBRARY_BACKUP_LENGTH) return { ok: false, error: 'That backup is too large. Import one exported backup part at a time.' }
  let parsed: unknown
  try {
    parsed = JSON.parse(offset ? json.slice(offset) : json)
  } catch {
    return wrongFile
  }
  if (!isRecord(parsed) || parsed.format !== LIBRARY_BACKUP_FORMAT) return wrongFile
  if (parsed.version !== LIBRARY_BACKUP_VERSION) return { ok: false, error: 'This library backup uses an unsupported version. Nothing was imported.' }
  if (!Array.isArray(parsed.games)) return { ok: false, error: 'The library backup is incomplete or damaged. Nothing was imported.' }
  const games = normalizeLibraryGames(parsed.games, now)
  const deck = isRecord(parsed.deck) && !Array.isArray(parsed.deck) ? { deck: parsed.deck } : {}
  if (parsed.games.length > 0 && games.length === 0 && !('deck' in deck)) {
    return { ok: false, error: 'No saved games could be read from this library backup.' }
  }
  return { ok: true, games, skippedEntries: parsed.games.length - games.length, ...deck }
}

/**
 * The game without its comments and glyphs. The export carries the engine's
 * live readings -- `[%eval]` tags and "Best Nc6" notes -- so while analysis
 * ran every new reading made the game just saved look unsaved and lit Save
 * again, inviting a duplicate per reading. Nothing else can change the export
 * while this sheet covers the board, so the moves and headers are the game.
 */
export function sameGameKey(pgn: string): string {
  // Move numbers too: a comment makes the exporter restate Black's ("13...").
  return stripBlockComments(pgn).replace(/\$\d+|\b\d+\.(\.\.)?/g, ' ').replace(/\s+/g, ' ').trim()
}

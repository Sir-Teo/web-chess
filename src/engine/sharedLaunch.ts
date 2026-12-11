import { fetchLichessResource, lichessRateLimitMessage } from './lichessQueue'
import { looksLikeFen, looksLikeGame } from './pastedText'
import type { SharedFields } from './shareTargetUrl'

/**
 * What another app handed the installed app: a game link, a PGN or a FEN,
 * shared to it from the share sheet (the manifest's `share_target`), and what
 * to do with each.
 *
 * The share sheet fills three fields, and apps disagree about which: the
 * Lichess app puts its game link in `text`, others use `url`, and some put a
 * sentence around the link. So every field is read, and a link is found
 * anywhere in the text.
 */

export type SharedLaunch =
  /** A game on Lichess, which its public export can fetch. */
  | { kind: 'lichess-game'; id: string }
  /** A game on chess.com, which no public endpoint will hand to another site. */
  | { kind: 'chesscom-game' }
  | { kind: 'pgn'; pgn: string }
  | { kind: 'fen'; fen: string }

/** Longer than any game anyone shares, short enough to parse at once. */
export const MAX_SHARED_TEXT_CHARS = 200_000

const LICHESS_HOSTS = new Set(['lichess.org', 'www.lichess.org', 'm.lichess.org'])
const CHESS_COM_HOSTS = new Set(['chess.com', 'www.chess.com'])

/**
 * Lichess's top-level pages whose names happen to be eight letters long, the
 * length of a game id. Anything else of that shape is tried as a game, and a
 * page that is not one comes back from the export as "not found".
 */
const LICHESS_EIGHT_LETTER_PAGES = new Set(['analysis', 'training', 'practice', 'streamer', 'features'])

/**
 * The game id in a Lichess game link, or null.
 *
 * A game link is the eight-character id, or twelve when it also names a
 * player's seat, optionally followed by `/white` or `/black` and a `#ply`.
 * Only the first eight characters name the game.
 */
export function lichessGameId(raw: string): string | null {
  let url: URL
  try {
    url = new URL(raw.trim())
  } catch {
    return null
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null
  if (!LICHESS_HOSTS.has(url.hostname.toLowerCase())) return null
  const segments = url.pathname.split('/').filter(Boolean)
  if (segments.length === 0 || segments.length > 2) return null
  const [first, second] = segments
  if (second !== undefined && second !== 'white' && second !== 'black') return null
  if (!/^[A-Za-z0-9]{8}(?:[A-Za-z0-9]{4})?$/.test(first!)) return null
  if (LICHESS_EIGHT_LETTER_PAGES.has(first!.toLowerCase())) return null
  return first!.slice(0, 8)
}

/** Whether a link is to a game on chess.com (live, daily or its analysis of one). */
export function isChessComGameUrl(raw: string): boolean {
  try {
    const url = new URL(raw.trim())
    if (!CHESS_COM_HOSTS.has(url.hostname.toLowerCase())) return false
    return /^\/(?:analysis\/)?game\/(?:live|daily|computer)\/\d+/.test(url.pathname)
      || /^\/(?:live|daily)\/game\/\d+/.test(url.pathname)
  } catch {
    return false
  }
}

/** Every http(s) link in a piece of text, in order. */
function linksIn(text: string): string[] {
  return [...text.matchAll(/https?:\/\/[^\s<>"']+/gi)].map(match => match[0].replace(/[.,;:!?)\]]+$/, ''))
}

/**
 * What was shared, or null when none of it is a game, a PGN or a position.
 *
 * A PGN wins over a link: a shared PGN often carries its game's link in its
 * `[Site]` header, and the moves are the thing itself. After that a Lichess
 * game link, then a chess.com one, then a FEN.
 */
export function parseSharedLaunch(fields: SharedFields): SharedLaunch | null {
  const texts = [fields.text, fields.url, fields.title]
    .map(value => (value ?? '').slice(0, MAX_SHARED_TEXT_CHARS).trim())
    .filter(Boolean)
  for (const text of texts) {
    if (looksLikeGame(text)) return { kind: 'pgn', pgn: text }
  }
  const links = texts.flatMap(linksIn)
  for (const link of links) {
    const id = lichessGameId(link)
    if (id) return { kind: 'lichess-game', id }
  }
  if (links.some(isChessComGameUrl)) return { kind: 'chesscom-game' }
  for (const text of texts) {
    if (looksLikeFen(text)) return { kind: 'fen', fen: text }
  }
  return null
}

/**
 * Lichess's export of one game, with the clocks: the move-times graph reads
 * them, and the review does its own evaluating.
 */
export function lichessGameExportUrl(id: string): string {
  const url = new URL(`https://lichess.org/game/export/${encodeURIComponent(id)}`)
  url.searchParams.set('moves', 'true')
  url.searchParams.set('tags', 'true')
  url.searchParams.set('clocks', 'true')
  url.searchParams.set('evals', 'false')
  url.searchParams.set('opening', 'true')
  url.searchParams.set('literate', 'false')
  return url.toString()
}

/**
 * One game's PGN from Lichess. Throws with a sentence for the reader: the
 * wrapper already words a timeout and an unreachable server.
 */
export async function fetchLichessGamePgn(id: string, signal?: AbortSignal): Promise<string> {
  const response = await fetchLichessResource(lichessGameExportUrl(id), {
    signal,
    headers: { Accept: 'application/x-chess-pgn' },
  }, 'The shared Lichess game')
  if (response.status === 404) throw new Error('Lichess has no game at the shared link.')
  if (response.status === 429) throw new Error(lichessRateLimitMessage('Lichess'))
  if (!response.ok) throw new Error(`Lichess could not send the shared game (${response.status}).`)
  const pgn = await response.text()
  if (!looksLikeGame(pgn)) throw new Error('Lichess sent something that is not a game.')
  return pgn
}

export const SHARED_NOTHING_TO_OPEN = 'Nothing in what was shared is a game or a position. Share a Lichess game link, a PGN or a FEN.'
export const SHARED_CHESS_COM_GAME = 'Chess.com does not let other sites fetch a single game. Share its PGN instead, or fetch your recent games by username here.'
export const SHARED_LICHESS_FETCHING = 'Fetching the shared game from Lichess…'

/** What opening a share may do to the app, supplied by `App.tsx`. */
export type SharedLaunchActions = {
  announce: (text: string) => void
  /** Close the palette, the new-game dialog, the library and Settings. */
  closeOverlays: () => void
  /** Open the import dialog, or close it. */
  openImport: () => void
  closeImport: () => void
  /** Open a position in Analysis. */
  loadFen: (fen: string) => void
  /** Import a game and review it. */
  importAndReview: (pgn: string) => { ok: boolean; error?: string }
  /** Aborted when a later share replaces this one. */
  signal: AbortSignal
  fetchGame?: (id: string, signal: AbortSignal) => Promise<string>
}

/**
 * Open what another app shared: a Lichess game is fetched and reviewed, a PGN
 * reviewed, a FEN opened in Analysis. A chess.com link cannot be fetched by
 * another site, so the reader is told how to bring the game in, in the
 * dialog where they can.
 */
export async function openSharedLaunch(fields: SharedFields, actions: SharedLaunchActions): Promise<void> {
  const launch = parseSharedLaunch(fields)
  if (!launch) {
    actions.announce(SHARED_NOTHING_TO_OPEN)
    return
  }
  actions.closeOverlays()
  if (launch.kind === 'chesscom-game') {
    actions.announce(SHARED_CHESS_COM_GAME)
    actions.openImport()
    return
  }
  actions.closeImport()
  if (launch.kind === 'fen') {
    actions.loadFen(launch.fen)
    return
  }
  let pgn = launch.kind === 'pgn' ? launch.pgn : ''
  if (launch.kind === 'lichess-game') {
    actions.announce(SHARED_LICHESS_FETCHING)
    try {
      pgn = await (actions.fetchGame ?? fetchLichessGamePgn)(launch.id, actions.signal)
    } catch (error) {
      if (!actions.signal.aborted) {
        actions.announce(error instanceof Error ? error.message : 'The shared game could not be fetched from Lichess.')
      }
      return
    }
    if (actions.signal.aborted) return
  }
  const result = actions.importAndReview(pgn)
  if (!result.ok) actions.announce(result.error ?? 'The shared game could not be read.')
}

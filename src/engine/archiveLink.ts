import { normalizeArchiveUsername, type ArchiveSource } from './gameArchives'

/**
 * A bookmarkable way in: `#lichess=NAME` or `#chesscom=NAME` opens the import
 * dialog with that player's recent games one press away. `#username=NAME`
 * works too, with `&site=lichess` or `&site=chesscom` (Lichess when absent),
 * which is the shape the December 2026 review proposed and Chessigma uses.
 *
 * It fills the form; it does not fetch. Fetching is a request to another site
 * and has always waited for the reader to press Fetch (see
 * `readArchivePreferences`): a link anyone can send must not make the
 * reader's browser call Lichess or Chess.com before they have asked it to.
 */
export type ArchiveLink = { source: ArchiveSource; username: string }

const SITE_ALIASES: Record<string, ArchiveSource> = {
  lichess: 'lichess',
  'lichess.org': 'lichess',
  chesscom: 'chesscom',
  'chess.com': 'chesscom',
}

const ARCHIVE_HASH_KEYS = ['lichess', 'chesscom', 'username'] as const

function hashParams(hash: string): URLSearchParams | null {
  const raw = hash.startsWith('#') ? hash.slice(1) : hash
  return raw.trim() ? new URLSearchParams(raw) : null
}

/** The player a hash names, or null when it names none that can be fetched. */
export function parseArchiveLinkHash(hash: string): ArchiveLink | null {
  const params = hashParams(hash)
  if (!params) return null
  for (const source of ['lichess', 'chesscom'] as const) {
    const value = params.get(source)
    if (value !== null) {
      const username = normalizeArchiveUsername(value)
      return username ? { source, username } : null
    }
  }
  const value = params.get('username')
  if (value === null) return null
  const site = params.get('site')
  const source = site === null ? 'lichess' : SITE_ALIASES[site.trim().toLowerCase()]
  const username = normalizeArchiveUsername(value)
  return source && username ? { source, username } : null
}

/** Whether a hash is trying to name a player at all, readable or not. */
export function hashCarriesArchiveLink(hash: string): boolean {
  const params = hashParams(hash)
  return Boolean(params && ARCHIVE_HASH_KEYS.some(key => params.has(key)))
}

export function buildArchiveLinkUrl({ source, username }: ArchiveLink, href: string): string {
  const url = new URL(href)
  url.hash = `${source}=${encodeURIComponent(username)}`
  return url.toString()
}

import { describe, expect, it } from 'vitest'
import { buildArchiveLinkUrl, hashCarriesArchiveLink, parseArchiveLinkHash } from './archiveLink'

describe('archive links', () => {
  it('reads a player from either site key', () => {
    expect(parseArchiveLinkHash('#lichess=DrNykterstein')).toEqual({ source: 'lichess', username: 'DrNykterstein' })
    expect(parseArchiveLinkHash('#chesscom=hikaru')).toEqual({ source: 'chesscom', username: 'hikaru' })
  })

  it('reads #username= with an optional site, defaulting to Lichess', () => {
    expect(parseArchiveLinkHash('#username=alice')).toEqual({ source: 'lichess', username: 'alice' })
    expect(parseArchiveLinkHash('#username=alice&site=chess.com')).toEqual({ source: 'chesscom', username: 'alice' })
    expect(parseArchiveLinkHash('#username=alice&site=Chesscom')).toEqual({ source: 'chesscom', username: 'alice' })
    expect(parseArchiveLinkHash('#username=alice&site=fics')).toBeNull()
  })

  it('accepts what the username field accepts, profile links included', () => {
    expect(parseArchiveLinkHash(`#lichess=${encodeURIComponent('https://lichess.org/@/alice')}`))
      .toEqual({ source: 'lichess', username: 'alice' })
    expect(parseArchiveLinkHash('#chesscom=@bob')).toEqual({ source: 'chesscom', username: 'bob' })
  })

  /** The name goes into a request path; the field's alphabet is the boundary. */
  it('rejects names that could steer the request', () => {
    for (const bad of ['../admin', 'a/b', 'x', '', 'evil%2F..', 'name with space']) {
      expect(parseArchiveLinkHash(`#lichess=${bad}`)).toBeNull()
    }
  })

  it('ignores hashes about other things', () => {
    expect(parseArchiveLinkHash('')).toBeNull()
    expect(parseArchiveLinkHash('#fen=8/8/8/8/8/8/8/8%20w%20-%20-%200%201')).toBeNull()
    expect(hashCarriesArchiveLink('#fen=x')).toBe(false)
    expect(hashCarriesArchiveLink('#lichess=')).toBe(true)
    expect(hashCarriesArchiveLink('#username=../x')).toBe(true)
  })

  it('round-trips a link it builds', () => {
    const url = buildArchiveLinkUrl({ source: 'chesscom', username: 'hikaru' }, 'https://teozeng.dev/web-chess/?x=1#fen=abc')
    expect(url).toBe('https://teozeng.dev/web-chess/?x=1#chesscom=hikaru')
    expect(parseArchiveLinkHash(new URL(url).hash)).toEqual({ source: 'chesscom', username: 'hikaru' })
  })
})

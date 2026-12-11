import { describe, expect, it } from 'vitest'
import { MAX_SEARCH_QUERY_LENGTH, matchesSearchTerms, toSearchTerms } from './searchTerms'
import {
  MAX_LIBRARY_GAMES,
  MAX_LIBRARY_NAME_LENGTH,
  backupMergeNote,
  countPgnMoves,
  createLibraryBackupParts,
  MAX_LIBRARY_BACKUP_LENGTH,
  createLibraryGame,
  createLibraryPgn,
  extractLibraryMetadata,
  formatLibrarySize,
  getLibraryStats,
  getUniqueGameName,
  libraryGameMatchesQuery,
  libraryImportNote,
  mergeLibraryBackup,
  normalizeLibraryGames,
  readLibraryBackup,
  parsePgnHeaders,
  pgnVariantName,
  sortLibraryGames,
  libraryPlayers,
  suggestGameName,
  sameGameKey,
  type LibraryGame,
} from './gameLibrary'
import { parsePgnMoveTree, pgnImportContentError, splitPgnGames } from './pgn'

/** One-part backup, or the games a backup holds (none when it is rejected). */
const backupOf = (games: LibraryGame[]) => createLibraryBackupParts(games)[0]
const gamesIn = (json: string) => {
  const result = readLibraryBackup(json)
  return result.ok ? result.games : []
}

const PGN = `[Event "Casual Game"]
[Site "Berlin GER"]
[Date "1852.??.??"]
[Round "?"]
[White "Adolf Anderssen"]
[Black "Jean Dufresne"]
[Result "1-0"]
[WhiteElo "2600"]
[ECO "C52"]

1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. b4 Bxb4 5. c3 Ba5 1-0`

describe('saved-game identity', () => {
  it('ignores comments, glyphs and repeated move numbers while keeping moves and headers', () => {
    expect(sameGameKey('[Event "Game"]\n\n1. e4 { [%eval 0.3] } $1 e5 2. Nf3 *'))
      .toBe(sameGameKey('[Event "Game"]\n\n1. e4 e5 2. Nf3 *'))
    expect(sameGameKey('1. e4 {note} 1... e5 *')).toBe('e4 e5 *')
    expect(sameGameKey('1. e4 {outer {inner} e5 *')).toBe('e4 e5 *')
  })

  it('retains text after an unterminated comment so malformed games stay distinct', () => {
    expect(sameGameKey('1. e4 {unfinished {note')).toBe('e4 {unfinished {note')
    expect(sameGameKey('1. e4 {unfinished {note')).not.toBe(sameGameKey('1. e4 *'))
  })
})

describe('pgn header reading', () => {
  it.each(['1-0', '0-1', '1/2-1/2'])('reads %s from headerless movetext', result => {
    expect(extractLibraryMetadata(`1. e4 e5 ${result}`).result).toBe(result)
  })

  it('keeps an unfinished headerless game without a winner', () => {
    expect(extractLibraryMetadata('1. e4 e5 *').result).toBeUndefined()
  })

  it('ignores result-looking notes, headers and side variations', () => {
    const pgn = '[Site "Final 1-0"]\n\n1. e4 {0-1} e5 (1... c5 {1/2-1/2}) *'
    expect(extractLibraryMetadata(pgn).result).toBeUndefined()
  })

  it('reads a completed result before a trailing line note', () => {
    expect(extractLibraryMetadata('1. e4 e5 1-0 ; the note quotes 0-1').result).toBe('1-0')
  })

  it.each([['1-0', '1-0'], ['*', undefined]])('preserves an explicit Result tag %s', (declared, expected) => {
    expect(extractLibraryMetadata(`[Result "${declared}"]\n\n1. e4 e5 0-1`).result).toBe(expected)
  })

  it('pulls the seven tag roster and the extras we show', () => {
    expect(extractLibraryMetadata(PGN)).toMatchObject({
      event: 'Casual Game',
      site: 'Berlin GER',
      date: '1852.??.??',
      white: 'Adolf Anderssen',
      black: 'Jean Dufresne',
      result: '1-0',
      whiteElo: 2600,
      eco: 'C52',
    })
  })

  it('reads inline tag pairs and stops at the first move', () => {
    expect(parsePgnHeaders('[Event "Club"] [White "Ada"] [Black "Grace"] 1. e4 [White "Prose"]')).toEqual({
      Event: 'Club', White: 'Ada', Black: 'Grace',
    })
    expect(extractLibraryMetadata('[White "Ada"] [Black "Grace"] [Date "2026.10.27"] 1. e4 *')).toMatchObject({
      white: 'Ada', black: 'Grace', date: '2026.10.27',
    })
  })

  it('reads CR-only and CRLF header sections', () => {
    for (const ending of ['\r', '\r\n']) {
      expect(parsePgnHeaders(`[Event "Club"]${ending}[White "Ada"]${ending}${ending}1. e4 *`)).toEqual({ Event: 'Club', White: 'Ada' })
    }
  })

  it('keeps quoted brackets, escapes and tag-looking value text literal', () => {
    expect(parsePgnHeaders(String.raw`[Event "The \"Final\" [White \"Guest\"]"] [White "Ada"] 1. e4 *`)).toEqual({
      Event: 'The "Final" [White "Guest"]', White: 'Ada',
    })
    expect(parsePgnHeaders('[Event "unfinished] [White "Ada"]')).toEqual({})
  })

  it('treats the placeholder tag values as absent', () => {
    const metadata = extractLibraryMetadata('[Round "?"]\n[Site "-"]\n[White "  "]\n\n1. e4 *')
    expect(metadata.round).toBeUndefined()
    expect(metadata.site).toBeUndefined()
    expect(metadata.white).toBeUndefined()
  })

  it('unescapes quotes inside a tag value', () => {
    expect(parsePgnHeaders('[Event "The \\"Immortal\\" Game"]\n\n1. e4 *').Event)
      .toBe('The "Immortal" Game')
  })

  it('stops reading headers once the movetext starts', () => {
    const headers = parsePgnHeaders('[Event "Real"]\n\n1. e4 e5\n[Event "Not a header"]')
    expect(headers.Event).toBe('Real')
  })

  it('ignores a rating that is not a positive number', () => {
    expect(extractLibraryMetadata('[WhiteElo "?"]\n\n1. e4 *').whiteElo).toBeUndefined()
    expect(extractLibraryMetadata('[BlackElo "-10"]\n\n1. e4 *').blackElo).toBeUndefined()
  })
})

describe('counting moves', () => {
  it('counts plies rather than move numbers', () => {
    expect(countPgnMoves(PGN)).toBe(10)
  })

  it('does not count the result, move numbers, or NAGs', () => {
    expect(countPgnMoves('1. e4 e5 2. Nf3 1/2-1/2')).toBe(3)
    expect(countPgnMoves('1. e4 $1 $16 e5 *')).toBe(2)
  })

  it('ignores comments and side lines', () => {
    expect(countPgnMoves('1. e4 {a strong move} e5 2. Nf3 *')).toBe(3)
    expect(countPgnMoves('1. e4 e5 (1... c5 2. Nf3 d6) 2. Nf3 *')).toBe(3)
    expect(countPgnMoves('1. e4 e5 (1... c5 (1... e6 2. d4) 2. Nf3) 2. Nf3 *')).toBe(3)
    expect(countPgnMoves('1. e4 ; a trailing comment\ne5 *')).toBe(2)
  })

  it('does not count SAN-looking words inside inline headers', () => {
    expect(countPgnMoves('[Event "e4 Nf3 Nc6"] [White "Ada"] 1. e4 e5 2. Nf3 *')).toBe(3)
  })

  it('counts moves attached to their move numbers', () => {
    expect(countPgnMoves('1.e4 e5 2.Nf3 *')).toBe(3)
    expect(countPgnMoves('1.e4 1...e5 2.Nf3 *')).toBe(3)
  })

  it('keeps moves on either side of an adjacent variation separate', () => {
    expect(countPgnMoves('1. e4(1. d4 d5)e5 2. Nf3 *')).toBe(3)
    expect(countPgnMoves('1. e4(1. d4 {;) literal} d5 (1...Nf6))e5 2. Nf3 *')).toBe(3)
  })

  it('keeps braces and parentheses in line comments literal', () => {
    expect(countPgnMoves('1. e4 ; { ( literal\ne5 2. Nf3 {last note} *')).toBe(3)
  })

  it('ends line comments at CR, LF or CRLF', () => {
    for (const ending of ['\r', '\n', '\r\n']) {
      expect(countPgnMoves(`1. e4 ; literal${ending}e5 2. Nf3 *`)).toBe(3)
    }
  })

  it('counts castling, promotion, and decorated moves', () => {
    expect(countPgnMoves('1. O-O O-O-O 2. e8=Q+ Kb8 3. Qxd8# *')).toBe(5)
    expect(countPgnMoves('1. e4! e5?? 2. Nf3!? *')).toBe(3)
  })

  it('has nothing to count in an empty or header-only PGN', () => {
    expect(countPgnMoves('')).toBe(0)
    expect(countPgnMoves('[Event "Empty"]\n\n*')).toBe(0)
  })
})

describe('naming a saved game', () => {
  it('names it after the players and the date', () => {
    expect(suggestGameName(PGN)).toBe('Adolf Anderssen vs Jean Dufresne · 1852.??.??')
  })

  it("does not name a game after this app's own placeholders", () => {
    const unnamed = '[Event "Web Chess Game"]\n[Date "2026.09.26"]\n[White "Player 1"]\n[Black "Player 2"]\n\n1. e4 *'
    expect(suggestGameName(unnamed)).toBe('Game · 2026.09.26')
    expect(suggestGameName(unnamed, 'Sicilian Defense')).toBe('Sicilian Defense · 2026.09.26')
    // Players, when there are real ones, still come first.
    expect(suggestGameName('[White "Carlsen"]\n[Black "Anand"]\n\n1. e4 *', 'Sicilian Defense')).toBe('Carlsen vs Anand')
    expect(libraryPlayers({ white: 'Player 1', black: 'Player 2' }, ' — ', '?')).toBeNull()
    expect(libraryPlayers({ white: 'Player 1', black: 'Carlsen' }, ' — ', '?')).toBe('? — Carlsen')
  })

  it('falls back to the event, then to a placeholder', () => {
    expect(suggestGameName('[Event "Club Night"]\n\n1. e4 *')).toBe('Club Night')
    expect(suggestGameName('1. e4 *')).toBe('Untitled game')
  })

  it('numbers a name that is already taken', () => {
    expect(getUniqueGameName('Game', [])).toBe('Game')
    expect(getUniqueGameName('Game', ['Game'])).toBe('Game (2)')
    expect(getUniqueGameName('Game', ['Game', 'Game (2)'])).toBe('Game (3)')
  })

  it('keeps a numbered name within the length limit', () => {
    const long = 'x'.repeat(MAX_LIBRARY_NAME_LENGTH)
    expect(getUniqueGameName(long, [long]).length).toBeLessThanOrEqual(MAX_LIBRARY_NAME_LENGTH)
  })

  it('keeps Unicode code points whole when making room for a duplicate-name suffix', () => {
    const prefix = 'x'.repeat(115)
    const name = `${prefix}😀abc`
    expect(getUniqueGameName(name, [name])).toBe(`${prefix} (2)`)
  })
})

describe('creating records', () => {
  it('keeps whole Unicode code points at the saved and suggested name limits', () => {
    const prefix = 'x'.repeat(119)
    const name = `${prefix}😀`
    expect(createLibraryGame(name, PGN, 1).name).toBe(prefix)
    expect(suggestGameName(`[Event "${name}"]\n\n1. e4 *`)).toBe(prefix)
    expect(normalizeLibraryGames([{ name, pgn: PGN }])[0].name).toBe(prefix)
    const fits = `${'x'.repeat(118)}😀`
    expect(createLibraryGame(fits, PGN, 1).name).toBe(fits)
  })
  it('reports UTF-8 file sizes for accented text, CJK, and surrogate pairs, including older saved records', () => {
    // Ten ASCII bytes, plus é (2), 棋 (3), and 😀 (4).
    const pgn = '1. e4 {é棋😀} *'
    const game = createLibraryGame('Unicode comments', pgn, 123)
    expect(game.size).toBe(19)
    const [restored] = normalizeLibraryGames([{ ...game, size: pgn.length }])
    expect(restored.size).toBe(19)
    expect(formatLibrarySize(getLibraryStats([restored]).size)).toBe('19 B')
  })

  it('captures the counts and metadata the rows need', () => {
    const game = createLibraryGame('Evergreen', PGN, 123)
    expect(game).toMatchObject({
      name: 'Evergreen',
      createdAt: 123,
      updatedAt: 123,
      moveCount: 10,
      size: PGN.length,
      favorite: false,
    })
    expect(game.metadata.white).toBe('Adolf Anderssen')
    expect(game.id).toBeTruthy()
  })

  it('names an untitled save from the PGN itself', () => {
    expect(createLibraryGame('   ', PGN, 1).name).toBe('Adolf Anderssen vs Jean Dufresne · 1852.??.??')
  })

  it('gives two games saved at the same instant different ids', () => {
    expect(createLibraryGame('A', PGN, 5).id).not.toBe(createLibraryGame('B', PGN, 5).id)
  })
})

describe('normalizing what came back from storage', () => {
  it('cleans fragments from older truncated names while retaining complete emoji and suffixes', () => {
    const games = normalizeLibraryGames([
      { id: 'old-copy', name: 'Prep\uD83D (2) 😀', pgn: PGN },
      { id: 'empty-after-repair', name: '\uDC00', pgn: PGN },
    ])
    expect(games[0].name).toBe('Prep (2) 😀')
    expect(games[1].name).toBe(suggestGameName(PGN))
    expect(games.map(game => game.pgn)).toEqual([PGN, PGN])
  })

  it('keeps well-formed rows and recomputes what it can', () => {
    const games = normalizeLibraryGames([
      { id: 'a', name: 'Kept', pgn: PGN, createdAt: 1, updatedAt: 2, favorite: true },
    ])
    expect(games).toHaveLength(1)
    expect(games[0]).toMatchObject({ id: 'a', name: 'Kept', favorite: true, moveCount: 10 })
  })

  it('drops rows that are not usable', () => {
    expect(normalizeLibraryGames(null)).toEqual([])
    expect(normalizeLibraryGames('nope')).toEqual([])
    expect(normalizeLibraryGames([null, 42, {}, { pgn: '' }])).toEqual([])
    expect(normalizeLibraryGames([{ pgn: 'x'.repeat(600_000) }])).toEqual([])
  })

  it('drops a duplicated id rather than rendering it twice', () => {
    const games = normalizeLibraryGames([
      { id: 'dup', pgn: PGN },
      { id: 'dup', pgn: PGN },
    ])
    expect(games).toHaveLength(1)
  })

  it('refuses to load more games than the cap allows', () => {
    const many = Array.from({ length: MAX_LIBRARY_GAMES + 25 }, (_, index) => ({ id: `g${index}`, pgn: PGN }))
    expect(normalizeLibraryGames(many)).toHaveLength(MAX_LIBRARY_GAMES)
  })

  it('repairs missing timestamps and names', () => {
    const [game] = normalizeLibraryGames([{ id: 'a', pgn: PGN }], 99)
    expect(game.createdAt).toBe(99)
    expect(game.updatedAt).toBe(99)
    expect(game.name).toBe('Adolf Anderssen vs Jean Dufresne · 1852.??.??')
  })
})

describe('searching and sorting', () => {
  const games = [
    createLibraryGame('Alpha', PGN, 300),
    createLibraryGame('Beta', '[White "Magnus Carlsen"]\n[Black "Hikaru Nakamura"]\n\n1. d4 *', 100),
    createLibraryGame('Gamma', '[Event "Rapid"]\n\n1. c4 e5 2. g3 *', 200),
  ]

  it('matches on any metadata field, and on every term given', () => {
    expect(libraryGameMatchesQuery(games[1], 'carlsen')).toBe(true)
    expect(libraryGameMatchesQuery(games[1], 'CARLSEN nakamura')).toBe(true)
    expect(libraryGameMatchesQuery(games[1], 'carlsen anderssen')).toBe(false)
    expect(libraryGameMatchesQuery(games[0], 'c52')).toBe(true)
    expect(libraryGameMatchesQuery(games[0], '   ')).toBe(true)
  })

  it('orders by the column asked for', () => {
    expect(sortLibraryGames(games, 'recent').map(g => g.name)).toEqual(['Alpha', 'Gamma', 'Beta'])
    expect(sortLibraryGames(games, 'oldest').map(g => g.name)).toEqual(['Beta', 'Gamma', 'Alpha'])
    expect(sortLibraryGames(games, 'name').map(g => g.name)).toEqual(['Alpha', 'Beta', 'Gamma'])
    expect(sortLibraryGames(games, 'moves')[0].name).toBe('Alpha')
  })

  it('does not reorder the array it was given', () => {
    const original = games.map(g => g.name)
    sortLibraryGames(games, 'name')
    sortLibraryGames(games, 'date')
    expect(games.map(g => g.name)).toEqual(original)
  })

  it('sorts game dates independently of when games were saved', () => {
    const newest = createLibraryGame('Newer game', '[Date "2026.10.27"]\n\n1. e4 *', 1, 'newer')
    const oldest = createLibraryGame('Older game', '[Date "2025.12.31"]\n\n1. e4 *', 100, 'older')
    expect(sortLibraryGames([oldest, newest], 'date').map(game => game.name)).toEqual(['Newer game', 'Older game'])
  })

  it('groups partial dates by the year and month that are known', () => {
    const dated = (name: string, date: string) => createLibraryGame(name, `[Date "${date}"]\n\n1. e4 *`, 1, name)
    const records = [dated('Year only', '2026.??.??'), dated('Previous year', '2025.12.31'),
      dated('Month only', '2026.10.??'), dated('Known day', '2026.10.27'), dated('Later month', '2026.11.??')]
    expect(sortLibraryGames(records, 'date').map(game => game.name))
      .toEqual(['Later month', 'Known day', 'Month only', 'Year only', 'Previous year'])
  })

  it('keeps unknown and unreadable dates last without changing their relative order', () => {
    const dates = ['????.12.31', 'not a date', '2026.13.01', '2026.00.01', '2026.10.32', '2026.10.00', '0000.01.01', '2026.10.27']
    const records = dates.map((date, index) => createLibraryGame(date, `[Date "${date}"]\n\n1. e4 *`, index + 1, date))
    const missing = createLibraryGame('Missing date', '1. e4 *', 100, 'missing')
    expect(sortLibraryGames([...records, missing], 'date').map(game => game.name))
      .toEqual(['2026.10.27', ...dates.slice(0, -1), 'Missing date'])
  })

  it('accepts ISO and shortened dates without inventing unknown month or day precision', () => {
    const dates = ['2026', '2026.??.15', '2026-10', '2026.10.27', '2026-10-28']
    const records = dates.map((date, index) => createLibraryGame(date, `[Date "${date}"]\n\n1. e4 *`, index + 1, date))
    expect(sortLibraryGames(records, 'date').map(game => game.name))
      .toEqual(['2026-10-28', '2026.10.27', '2026-10', '2026', '2026.??.15'])
  })

  it('totals the shelf', () => {
    expect(getLibraryStats(games)).toEqual({
      count: 3,
      moves: games.reduce((sum, g) => sum + g.moveCount, 0),
      size: games.reduce((sum, g) => sum + g.size, 0),
    })
    expect(getLibraryStats([])).toEqual({ count: 0, moves: 0, size: 0 })
  })

  it('shows a size a person can read', () => {
    expect(formatLibrarySize(0)).toBe('0 KB')
    expect(formatLibrarySize(512)).toBe('512 B')
    expect(formatLibrarySize(2048)).toBe('2.0 KB')
    expect(formatLibrarySize(5 * 1024 * 1024)).toBe('5.0 MB')
  })
})

describe('backup round trip', () => {
  it('reports damaged and repeated entries without losing the usable record', () => {
    const game = createLibraryGame('Réti', PGN, 7, 'partial-valid')
    const result = readLibraryBackup(JSON.stringify({ format: 'web-chess-library', version: 1,
      games: [game, null, { pgn: 5 }, { ...game, pgn: '1. d4 *' }],
    }))
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.games).toEqual([game])
      expect(result.skippedEntries).toBe(3)
    }
  })

  it('counts entries beyond the per-file normalization ceiling', () => {
    const games = Array.from({ length: MAX_LIBRARY_GAMES + 3 }, (_, i) => createLibraryGame(`Study ${i}`, '1. e4 *', 1, `large-${i}`))
    const result = readLibraryBackup(backupOf(games))
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.games).toHaveLength(MAX_LIBRARY_GAMES)
      expect(result.skippedEntries).toBe(3)
    }
  })

  it.each([
    ['not json', 'not a Web Chess library backup'],
    [JSON.stringify({ format: 'web-chess-review', version: 1, games: [] }), 'not a Web Chess library backup'],
    [JSON.stringify({ format: 'web-chess-library', version: 2, games: [] }), 'unsupported version'],
    [JSON.stringify({ format: 'web-chess-library', version: 1, games: {} }), 'incomplete or damaged'],
    [JSON.stringify({ format: 'web-chess-library', version: 1, games: [null, { pgn: 5 }] }), 'No saved games could be read'],
  ])('explains a rejected backup envelope: %s', (text, message) => {
    const result = readLibraryBackup(text)
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error).toContain(message)
  })

  it('recognizes an empty exported backup without calling it the wrong file', () => {
    expect(readLibraryBackup(backupOf([]))).toEqual({ ok: true, games: [], skippedEntries: 0 })
  })

  it('accepts a UTF-8 byte-order mark without changing the restored Unicode game', () => {
    const game = createLibraryGame('Réti — Łódź', PGN, 7)
    const backup = backupOf([game])
    expect(gamesIn('\uFEFF' + backup)).toEqual(gamesIn(backup))
    expect(gamesIn('\uFEFF' + backup)[0]?.name).toBe(game.name)
  })

  it('keeps the decoded backup limit when a byte-order mark is present', () => {
    const backup = backupOf([createLibraryGame('Study', PGN, 7)]).padEnd(MAX_LIBRARY_BACKUP_LENGTH, ' ')
    expect(gamesIn('\uFEFF' + backup)).toHaveLength(1)
    expect(readLibraryBackup('\uFEFF' + backup + ' ')).toMatchObject({ ok: false, error: expect.stringContaining('too large') })
  })

  it.each([0, 2, -1, '1', null, undefined])('refuses an unsupported backup version: %s', version => {
    const backup = JSON.parse(backupOf([createLibraryGame('Study', PGN, 7)]))
    backup.version = version
    expect(gamesIn(JSON.stringify(backup))).toEqual([])
  })

  it('restores the games it wrote', () => {
    const games = [createLibraryGame('Evergreen', PGN, 7)]
    const restored = gamesIn(backupOf(games))
    expect(restored).toHaveLength(1)
    expect(restored[0]).toMatchObject({ id: games[0].id, name: 'Evergreen', pgn: PGN, moveCount: 10 })
  })

  it('refuses anything that is not one of our backups', () => {
    expect(gamesIn('not json')).toEqual([])
    expect(gamesIn(JSON.stringify({ games: [{ pgn: PGN }] }))).toEqual([])
    expect(gamesIn(JSON.stringify({ format: 'something-else', games: [] }))).toEqual([])
  })
})

describe('bounded library search', () => {
    /**
     * The slip this guards against is a paste into the filter rather than the
     * importer. Every term has to match, so an unbounded query is terms x
     * haystack x games of work — 900ms against one haystack when measured in
     * web-xiangqi, and a frozen tab across a 500-game library.
     */
    it('truncates a pasted game instead of scanning every term of it', () => {
        const pastedPgn = Array.from({ length: 20_000 }, (_, i) => `${i}. e4 e5`).join(' ')
        const game = createLibraryGame('Aronian vs Carlsen', '[White "Aronian"]\n[Black "Carlsen"]\n\n1. d4 *', 1)

        const started = performance.now()
        const matched = libraryGameMatchesQuery(game, pastedPgn)
        const elapsed = performance.now() - started

        expect(matched).toBe(false)
        expect(elapsed, `took ${elapsed.toFixed(0)}ms`).toBeLessThan(50)
    })

    it('leaves a real query working across fields', () => {
        const game = createLibraryGame(
            'Aronian vs Carlsen',
            '[White "Aronian"]\n[Black "Carlsen"]\n[Date "2024.01.02"]\n\n1. d4 *',
            1,
        )
        expect(libraryGameMatchesQuery(game, 'carlsen 2024')).toBe(true)
        expect(libraryGameMatchesQuery(game, 'carlsen 1999')).toBe(false)
    })
})

describe('case insensitivity', () => {
    /**
     * The haystack is lowercased here rather than by the caller. web-xiangqi's
     * copy of this module always did; this one assumed a pre-lowercased string,
     * which its only caller happened to satisfy. Two functions with one name and
     * different preconditions is a trap for the next caller.
     */
    it('matches regardless of the case on either side', () => {
        expect(matchesSearchTerms('Aronian vs Carlsen', toSearchTerms('CARLSEN'))).toBe(true)
        expect(matchesSearchTerms('ARONIAN VS CARLSEN', toSearchTerms('carlsen'))).toBe(true)
        expect(matchesSearchTerms('Aronian vs Carlsen', toSearchTerms('nakamura'))).toBe(false)
    })

    it('matches everything when no terms were given', () => {
        expect(matchesSearchTerms('anything', [])).toBe(true)
    })
})

describe('international library search', () => {
    it.each([
        ['José Raúl Capablanca', 'JOSE RAUL'],
        ['Richard Réti', 'reti'],
        ['Joa\u0303o cafe\u0301', 'joao cafe'],
        ['Søren’s Łódź study', 'soren lodz'],
        ['Malmö Invitational', 'malmo'],
        ['Ægir, Œuvre and Groß', 'aegir oeuvre gross'],
        ['Héðinn Þór', 'hedinn thor'],
        ['İstanbul', 'istanbul'],
        ['Ｆｕｌｌｗｉｄｔｈ Réti', 'fullwidth reti'],
    ])('finds %s with %s', (text, query) => {
        expect(matchesSearchTerms(text, toSearchTerms(query))).toBe(true)
    })

    it('keeps marks that distinguish words in other writing systems', () => {
        expect(matchesSearchTerms('काली', toSearchTerms('काली'))).toBe(true)
        expect(matchesSearchTerms('काली', toSearchTerms('कली'))).toBe(false)
        expect(matchesSearchTerms('がく', toSearchTerms('かく'))).toBe(false)
        expect(matchesSearchTerms('がく', toSearchTerms('か\u3099く'))).toBe(true)
    })

    it('bounds the original query before expanding normalized letters', () => {
        expect(toSearchTerms('æ'.repeat(MAX_SEARCH_QUERY_LENGTH) + ' outside'))
            .toEqual(['ae'.repeat(MAX_SEARCH_QUERY_LENGTH)])
    })

    it('matches across accented metadata without rewriting the saved record', () => {
        const game = createLibraryGame('Réti study', '[White "José Raúl Capablanca"]\n[Black "Zsófia Polgár"]\n[Event "Łódź"]\n[Site "Malmö"]\n\n1. e4 e5 *', 1)
        const original = JSON.stringify(game)
        expect(libraryGameMatchesQuery(game, 'jose polgar lodz malmo')).toBe(true)
        expect(libraryGameMatchesQuery(game, 'jose tokyo')).toBe(false)
        expect(JSON.stringify(game)).toBe(original)
        expect(game.name).toBe('Réti study')
        expect(game.metadata.white).toBe('José Raúl Capablanca')
    })
})

describe('the result a library row shows', () => {
  const withResult = (result: string) =>
    extractLibraryMetadata(`[White "A"]\n[Black "B"]\n[Result "${result}"]\n\n1. e4 e5 ${result}`).result

  it('keeps a real result', () => {
    expect(withResult('1-0')).toBe('1-0')
    expect(withResult('0-1')).toBe('0-1')
    expect(withResult('1/2-1/2')).toBe('1/2-1/2')
  })

  /**
   * `*` means "no result", and a row that prints it shows a person a token
   * from a file format rather than a fact about their game.
   */
  it('drops the placeholder an unfinished game carries', () => {
    expect(withResult('*')).toBeUndefined()
  })

  it('drops a missing result the same way', () => {
    expect(extractLibraryMetadata('[White "A"]\n\n1. e4 *').result).toBeUndefined()
  })
})

describe('merging a backup into a library that already has games', () => {
  const make = (prefix: string, count: number, at: number) =>
    Array.from({ length: count }, (_, i) => createLibraryGame(`${prefix} ${i}`, '1. e4 *', at, `${prefix}-${i}`))

  it('keeps both sides when there is room', () => {
    const merged = mergeLibraryBackup(make('old', 3, 1), make('new', 2, 2))
    expect(merged.added).toBe(2)
    expect(merged.omitted).toBe(0)
    expect(merged.games).toHaveLength(5)
    expect(merged.games.map(game => game.name)).toEqual(
      expect.arrayContaining(['old 0', 'old 1', 'old 2', 'new 0', 'new 1']),
    )
  })

  it('does not add a game the library already holds', () => {
    const existing = make('same', 3, 1)
    const merged = mergeLibraryBackup(existing, make('same', 3, 2))
    expect(merged.duplicates).toBe(3)
    expect(merged.added).toBe(0)
    expect(merged.games).toBe(existing)
  })

  it('renames a collision rather than overwriting one', () => {
    const merged = mergeLibraryBackup(
      [createLibraryGame('Sicilian', '1. e4 c5 *', 1, 'a')],
      [createLibraryGame('Sicilian', '1. e4 c5 *', 2, 'b')],
    )
    expect(merged.added).toBe(1)
    expect(merged.games.map(game => game.name).sort()).toEqual(['Sicilian', 'Sicilian (2)'])
  })
})

describe('the data loss this merge exists to stop', () => {
  const make = (prefix: string, count: number) =>
    Array.from({ length: count }, (_, i) => createLibraryGame(`${prefix} ${i}`, '1. e4 *', 1, `${prefix}-${i}`))

  /**
   * What the import used to do: hand everything to `normalizeLibraryGames`,
   * which stops at the cap. With the additions first, the games it dropped
   * were the reader's own.
   */
  it('is real: normalizing additions-first silently drops the existing games', () => {
    const existing = make('old', 400)
    const restored = make('new', 300)
    const naive = normalizeLibraryGames([...restored, ...existing])
    expect(naive).toHaveLength(MAX_LIBRARY_GAMES)
    expect(naive.filter(game => game.name.startsWith('old'))).toHaveLength(200)
  })

  it('keeps every existing game and reports what would not fit', () => {
    const existing = make('old', 400)
    const merged = mergeLibraryBackup(existing, make('new', 300))
    expect(merged.games.filter(game => game.name.startsWith('old'))).toHaveLength(400)
    expect(merged.added).toBe(100)
    expect(merged.omitted).toBe(200)
    expect(merged.games).toHaveLength(MAX_LIBRARY_GAMES)
  })

  it('adds nothing at all to a full library, and says so', () => {
    const merged = mergeLibraryBackup(make('old', MAX_LIBRARY_GAMES), make('new', 5))
    expect(merged.added).toBe(0)
    expect(merged.omitted).toBe(5)
    expect(merged.games).toHaveLength(MAX_LIBRARY_GAMES)
  })

  it('survives normalizing afterwards without losing anything', () => {
    const merged = mergeLibraryBackup(make('old', 400), make('new', 300))
    expect(normalizeLibraryGames(merged.games)).toHaveLength(MAX_LIBRARY_GAMES)
  })
})

describe('what the reader is told about a merge', () => {
  it('reports skipped backup entries even when all readable games fit', () => {
    expect(backupMergeNote({ games: [], added: 1, duplicates: 0, omitted: 0 }, 2))
      .toBe('Added 1 game; 2 backup entries skipped while reading the file.')
  })

  it('counts a single skipped entry in the singular', () => {
    expect(backupMergeNote({ games: [], added: 2, duplicates: 0, omitted: 0 }, 1))
      .toBe('Added 2 games; 1 backup entry skipped while reading the file.')
  })

  it('separates unread entries from existing games and library capacity', () => {
    expect(backupMergeNote({ games: [], added: 0, duplicates: 1, omitted: 2 }, 3))
      .toBe(`Added nothing: 1 game already in the library, 2 games left out — the library holds ${MAX_LIBRARY_GAMES}, 3 backup entries skipped while reading the file.`)
  })

  const merge = (added: number, duplicates: number, omitted: number) =>
    backupMergeNote({ games: [], added, duplicates, omitted })

  it('says nothing when the whole backup went in', () => {
    expect(merge(5, 0, 0)).toBeNull()
  })

  it('says what was already there', () => {
    expect(merge(3, 2, 0)).toBe('Added 3 games; 2 games already in the library.')
  })

  it('says what would not fit, and why', () => {
    expect(merge(100, 0, 200)).toBe(
      `Added 100 games; 200 games left out — the library holds ${MAX_LIBRARY_GAMES}.`,
    )
  })

  it('says both when both happened', () => {
    expect(merge(1, 1, 1)).toBe(
      `Added 1 game; 1 game already in the library, 1 game left out — the library holds ${MAX_LIBRARY_GAMES}.`,
    )
  })

  it('counts one game as a game', () => {
    expect(merge(1, 1, 0)).toContain('1 game already')
    expect(merge(2, 2, 0)).toContain('2 games already')
  })
})

describe('exporting the library as a PGN database', () => {
  const withHeaders = (event: string, result: string) =>
    `[Event "${event}"]\n[Site "?"]\n[Date "2026.01.01"]\n[Round "1"]\n[White "A"]\n[Black "B"]\n[Result "${result}"]\n\n1. e4 e5 ${result}`

  it('writes nothing for an empty library', () => {
    expect(createLibraryPgn([])).toBe('')
  })

  it('writes one game as itself', () => {
    const pgn = withHeaders('Solo', '1-0')
    expect(createLibraryPgn([createLibraryGame('a', pgn, 1, 'a')])).toBe(`${pgn}\n`)
  })

  it('separates games with a blank line', () => {
    const games = [
      createLibraryGame('one', withHeaders('First', '1-0'), 1, 'a'),
      createLibraryGame('two', withHeaders('Second', '0-1'), 1, 'b'),
    ]
    expect(createLibraryPgn(games)).toContain('1-0\n\n[Event "Second"]')
  })

  it('skips an entry with no move text at all rather than writing a gap', () => {
    const games = [
      createLibraryGame('real', withHeaders('First', '1-0'), 1, 'a'),
      { ...createLibraryGame('blank', withHeaders('Second', '*'), 1, 'b'), pgn: '   ' },
    ]
    expect(createLibraryPgn(games)).toBe(`${withHeaders('First', '1-0')}\n`)
  })

  /** The point of the format: it has to come back in through the front door. */
  it('round-trips through the database splitter', () => {
    const games = ['First', 'Second', 'Third'].map((event, i) =>
      createLibraryGame(event, withHeaders(event, '1-0'), 1, `id-${i}`))
    const parts = splitPgnGames(createLibraryPgn(games))
    expect(parts).toHaveLength(3)
    expect(parts.map(part => (part.match(/\[Event "([^"]*)"\]/) ?? [])[1])).toEqual(['First', 'Second', 'Third'])
  })

  it('produces a file every game of which the importer accepts', () => {
    const games = ['First', 'Second'].map((event, i) =>
      createLibraryGame(event, withHeaders(event, '1-0'), 1, `id-${i}`))
    for (const part of splitPgnGames(createLibraryPgn(games))) {
      expect(pgnImportContentError(part), part).toBeNull()
    }
  })

  it.each([
    '1. e4 e5',
    '1. e4 {the note quotes 0-1} e5 ; the last note says 1-0',
    '1. e4 e5 (1... c5)',
  ])('keeps an unfinished headerless game separate from the next one: %s', first => {
    const games = [createLibraryGame('one', first, 1, 'a'), createLibraryGame('two', '1. d4 d5 *', 1, 'b')]
    const parts = splitPgnGames(createLibraryPgn(games))
    expect(parts).toHaveLength(2)
    expect(parts[0]).toContain(first)
    expect(parts[0]).toMatch(/\n\*$/)
    expect(parts.map(part => parsePgnMoveTree(part).moves[0].move.san)).toEqual(['e4', 'd4'])
    expect(games[0].pgn).toBe(first)
  })

  it('uses the declared result when its termination marker is missing', () => {
    const first = '[Result "0-1"]\n[Site "A quoted ] bracket and 1-0"]\n\n1. e4 e5'
    const games = [createLibraryGame('one', first, 1, 'a'), createLibraryGame('two', '1. d4 d5 *', 1, 'b')]
    const parts = splitPgnGames(createLibraryPgn(games))
    expect(parts).toHaveLength(2)
    expect(parts[0]).toBe(`${first}\n0-1`)
    expect(parsePgnMoveTree(parts[0]).result).toBe('0-1')
  })

  it('keeps a setup-only study separate from a following headerless game', () => {
    const fen = '4k3/8/8/8/8/8/4P3/4K3 w - - 0 1'
    const first = `[SetUp "1"]\n[FEN "${fen}"]`
    const games = [createLibraryGame('position', first, 1, 'a'), createLibraryGame('game', '1. d4 d5 *', 1, 'b')]
    const parts = splitPgnGames(createLibraryPgn(games))
    expect(parts).toHaveLength(2)
    expect(parsePgnMoveTree(parts[0]).rootFen).toBe(fen)
    expect(parsePgnMoveTree(parts[1]).moves[0].move.san).toBe('d4')
  })
})

describe('pgnVariantName', () => {
  it('recognizes unsupported variants in inline and CR-only headers', () => {
    expect(pgnVariantName('[Event "Club"] [Variant "Chess960"] 1. e4 *')).toBe('Chess960')
    expect(pgnVariantName('[Event "Club"]\r[Variant "Crazyhouse"]\r\r1. e4 *')).toBe('Crazyhouse')
  })

  it('names a variant this board does not play', () => {
    expect(pgnVariantName('[Variant "Chess960"]\n[SetUp "1"]\n\n1. e4 *')).toBe('Chess960')
    expect(pgnVariantName('[Variant "Crazyhouse"]\n\n1. e4 *')).toBe('Crazyhouse')
  })

  // Lichess tags ordinary chess that starts somewhere else "From Position",
  // and standard games "Standard"; neither is a variant for this purpose.
  it.each([
    ['no tag', '[Event "x"]\n\n1. e4 *'],
    ['Standard', '[Variant "Standard"]\n\n1. e4 *'],
    ['From Position', '[Variant "From Position"]\n\n1. e4 *'],
    ['Chess', '[Variant "Chess"]\n\n1. e4 *'],
    ['empty', '[Variant ""]\n\n1. e4 *'],
  ])('is null for %s', (_label, pgn) => {
    expect(pgnVariantName(pgn)).toBeNull()
  })
})

describe('libraryImportNote with variants', () => {
  it('names skipped variants rather than calling them unreadable', () => {
    expect(libraryImportNote({ added: 7, unreadable: 0, omitted: 0, variants: { Chess960: 3 } }))
      .toBe('Added 7 games to the library; 3 Chess960 games skipped.')
  })

  it('lists two variants rather than totalling them', () => {
    expect(libraryImportNote({ added: 1, unreadable: 0, omitted: 0, variants: { Chess960: 2, Crazyhouse: 1 } }))
      .toBe('Added 1 game to the library; 2 Chess960 games skipped, 1 Crazyhouse game skipped.')
  })

  it('still reports genuinely unreadable games alongside them', () => {
    expect(libraryImportNote({ added: 4, unreadable: 1, omitted: 0, variants: { Chess960: 1 } }))
      .toBe('Added 4 games to the library; 1 Chess960 game skipped, 1 game could not be read.')
  })

  it('is unchanged when nothing was skipped', () => {
    expect(libraryImportNote({ added: 3, unreadable: 0, omitted: 0, variants: {} }))
      .toBe('Added 3 games to the library.')
  })
})


describe('multipart library backups', () => {
  it('round-trips the formerly rejected 17-game annotated library', () => {
    const pgn = '1. e4 { ' + 'a'.repeat(480_000) + ' } *'
    const games = Array.from({ length: 17 }, (_, i) => createLibraryGame(`Game ${i}`, pgn, 1, `g${i}`))
    const parts = createLibraryBackupParts(games)
    expect(parts).toHaveLength(2)
    expect(parts.every(part => part.length <= MAX_LIBRARY_BACKUP_LENGTH)).toBe(true)
    expect(parts.flatMap(part => gamesIn(part))).toEqual(games)
  })

  it('counts JSON escaping and retains all 500 games', () => {
    const pgn = '1. e4 { ' + '\n\t"\\♞'.repeat(3000) + ' } *'
    const games = Array.from({ length: 500 }, (_, i) => createLibraryGame(`Game ${i}`, pgn, 1, `g${i}`))
    const parts = createLibraryBackupParts(games)
    expect(parts.length).toBeGreaterThan(1)
    expect(parts.every(part => part.length <= MAX_LIBRARY_BACKUP_LENGTH)).toBe(true)
    expect(parts.flatMap(part => gamesIn(part))).toEqual(games)
  })
})

describe('the mistake deck in a library backup', () => {
  const deck = { cards: [{ id: 'x|e2e4', note: 'checked by the deck, not here' }], days: ['2026-12-01'], removed: [] }

  it('rides in the last part, and reading it hands it over unread', () => {
    const games = [createLibraryGame('One', PGN, 1, 'g1')]
    const parts = createLibraryBackupParts(games, deck)
    expect(parts).toHaveLength(1)
    const read = readLibraryBackup(parts[0]!)
    expect(read).toMatchObject({ ok: true, games, deck })
  })

  it('takes a part of its own when the last part has no room, which restores with no games', () => {
    const pgn = '1. e4 { ' + 'a'.repeat(480_000) + ' } *'
    const games = Array.from({ length: 16 }, (_, i) => createLibraryGame(`Game ${i}`, pgn, 1, `g${i}`))
    const big = { cards: Array.from({ length: 1 }, () => ({ padding: 'p'.repeat(600_000) })), days: [], removed: [] }
    const parts = createLibraryBackupParts(games, big)
    expect(parts.every(part => part.length <= MAX_LIBRARY_BACKUP_LENGTH)).toBe(true)
    const last = readLibraryBackup(parts.at(-1)!)
    expect(last).toMatchObject({ ok: true, games: [], deck: big })
    expect(parts.slice(0, -1).flatMap(part => gamesIn(part))).toEqual(games)
  })

  it('reads an empty library with a deck as a backup, and one without as before', () => {
    expect(readLibraryBackup(createLibraryBackupParts([], deck)[0]!)).toMatchObject({ ok: true, games: [], deck })
    expect(readLibraryBackup(createLibraryBackupParts([])[0]!)).toEqual({ ok: true, games: [], skippedEntries: 0 })
    // A deck that is not an object is not a deck.
    const odd = JSON.stringify({ format: 'web-chess-library', version: 1, games: [], deck: [1, 2] })
    expect(readLibraryBackup(odd)).toEqual({ ok: true, games: [], skippedEntries: 0 })
  })
})

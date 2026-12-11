import { describe, expect, it } from 'vitest'
import {
  MAX_BULK_GAMES, bulkGameTitle, bulkProgress, bulkQueueHasWork, nextBulkItem, planBulkQueue, playersByGames,
  readBulkQueue, sidesFor, withBulkItem, withBulkPause,
} from './bulkReview'
import { flattenPgnMainLine, parsePgnMoveTree } from './pgn'
import { reviewLineKey } from './savedReviews'

const OPERA = '1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7 14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0'
const game = (white: string, black: string, moves = OPERA, date = '2026.11.30') =>
  `[Event "Rated blitz"]\n[White "${white}"]\n[Black "${black}"]\n[Date "${date}"]\n\n${moves}`
const lineKeyOf = (pgn: string) => {
  const parsed = parsePgnMoveTree(pgn)
  return reviewLineKey([{ fen: parsed.rootFen, uci: '' }, ...flattenPgnMainLine(parsed.moves).map(entry => ({
    fen: entry.fen, uci: entry.move.from + entry.move.to + (entry.move.promotion ?? ''),
  }))])
}

describe('whose moves are the reader’s', () => {
  it('matches a site username whatever its case', () => {
    expect(sidesFor({ White: 'DrNykterstein', Black: 'Ann' }, 'drnykterstein', 'lichess')).toEqual(['w'])
    expect(sidesFor({ White: 'Ann', Black: 'Hikaru' }, 'HIKARU', 'chesscom')).toEqual(['b'])
    expect(sidesFor({ White: 'Ann', Black: 'Bob' }, 'carol', 'lichess')).toEqual([])
    expect(sidesFor({ White: 'Ann', Black: 'Bob' }, undefined, 'lichess')).toEqual([])
  })

  it('matches a name picked from pasted games as the deck does, accents and all', () => {
    expect(sidesFor({ White: 'José', Black: 'Ann' }, 'josé', 'pasted')).toEqual(['w'])
    expect(sidesFor({ White: 'José', Black: 'Ann' }, 'Jose', 'pasted')).toEqual([])
  })

  it('never takes a placeholder for a player', () => {
    expect(sidesFor({ White: '?', Black: 'Ann' }, '?', 'pasted')).toEqual([])
  })
})

describe('the list of games', () => {
  it('titles a game by its players and date, or its event, or its place', () => {
    expect(bulkGameTitle({ White: 'Ann', Black: 'Bob', Date: '2026.11.30' }, 0)).toBe('Ann vs Bob · 2026.11.30')
    expect(bulkGameTitle({ White: 'Ann', Black: 'Bob', Date: '2026.??.??' }, 0)).toBe('Ann vs Bob')
    expect(bulkGameTitle({ Event: 'Club night' }, 2)).toBe('Club night')
    expect(bulkGameTitle({}, 2)).toBe('Game 3')
  })

  it('counts the players in pasted games, most games first', () => {
    const players = playersByGames([game('Ann', 'Bob'), game('Carol', 'ann'), game('Ann', 'Dave'), game('?', 'Bob')])
    expect(players.slice(0, 2)).toEqual([{ name: 'Ann', games: 3 }, { name: 'Bob', games: 2 }])
    expect(players.map(player => player.name)).not.toContain('?')
  })
})

describe('planning a queue', () => {
  const plan = (pgns: string[], extra: Partial<Parameters<typeof planBulkQueue>[0]> = {}) =>
    planBulkQueue({ pgns, source: 'lichess', name: 'ann', depth: 14, now: 5, id: 'q1', ...extra })

  it('queues each game with the reader’s side', () => {
    const { queue, duplicates, leftOut } = plan([game('Ann', 'Bob'), game('Bob', 'Ann', '1. d4 d5 2. c4 e6 *')])
    expect(duplicates).toBe(0)
    expect(leftOut).toBe(0)
    expect(queue).toMatchObject({ version: 1, id: 'q1', source: 'lichess', username: 'ann', depth: 14, createdAt: 5, paused: false })
    expect(queue.items.map(item => [item.state, item.sides, item.title])).toEqual([
      ['waiting', ['w'], 'Ann vs Bob · 2026.11.30'],
      ['waiting', ['b'], 'Bob vs Ann · 2026.11.30'],
    ])
    expect(nextBulkItem(queue)?.title).toBe('Ann vs Bob · 2026.11.30')
  })

  it('drops a game handed over twice and marks the ones it cannot review', () => {
    const { queue, duplicates } = plan([
      game('Ann', 'Bob'), game('Ann', 'Bob'), game('Ann', 'Bob', '1. e4 *'), game('Ann', 'Bob', '1. e4 e5 2. Qh5 Ke7 3. Qxe5#'),
      '[White "Ann"]\n[Black "Bob"]\n\n1. e4 e5 2. Ke3 Ke6 *',
    ], { reviewed: new Set([lineKeyOf(game('Ann', 'Bob', '1. e4 e5 2. Qh5 Ke7 3. Qxe5#'))]) })
    expect(duplicates).toBe(1)
    expect(queue.items.map(item => [item.state, item.note])).toEqual([
      ['waiting', undefined], ['skipped', 'Too short to review'], ['skipped', 'Already reviewed'], ['skipped', 'Could not be read'],
    ])
    expect(queue.items.filter(item => item.state !== 'waiting').every(item => item.pgn === '')).toBe(true)
  })

  it('takes at most MAX_BULK_GAMES and says how many it left out', () => {
    const many = Array.from({ length: MAX_BULK_GAMES + 3 }, (_, index) => game('Ann', `Bob${index}`))
    const { queue, leftOut } = plan(many)
    expect(queue.items).toHaveLength(MAX_BULK_GAMES)
    expect(leftOut).toBe(3)
  })

  it('keeps no username for pasted games', () => {
    expect(plan([game('Ann', 'Bob')], { source: 'pasted', name: 'Ann' }).queue.username).toBeUndefined()
  })
})

describe('walking the queue', () => {
  const base = planBulkQueue({ pgns: [game('Ann', 'Bob'), game('Bob', 'Ann', '1. d4 d5 2. c4 e6 *')], source: 'lichess', name: 'ann', depth: 14, now: 5, id: 'q1' }).queue

  it('records a finished game and forgets its moves', () => {
    const first = base.items[0]!
    const next = withBulkItem(base, first.id, { state: 'done', reviewId: 'r1', found: 3, added: 2 })
    expect(next.items[0]).toMatchObject({ state: 'done', reviewId: 'r1', found: 3, added: 2, pgn: '' })
    expect(base.items[0]!.pgn).not.toBe('')
    expect(bulkProgress(next)).toEqual({ total: 2, done: 1, failed: 0, skipped: 0, waiting: 1, found: 3, added: 2 })
    expect(nextBulkItem(next)?.id).toBe(base.items[1]!.id)
  })

  it('offers nothing while paused, and says why it paused itself', () => {
    const paused = withBulkPause(base, true, 'Saved reviews is full.')
    expect(nextBulkItem(paused)).toBeUndefined()
    expect(bulkQueueHasWork(paused)).toBe(true)
    expect(paused.pauseReason).toBe('Saved reviews is full.')
    expect(withBulkPause(paused, false).pauseReason).toBeUndefined()
  })

  it('has no work once every game is settled', () => {
    let queue = base
    for (const item of base.items) queue = withBulkItem(queue, item.id, { state: 'failed', note: 'The engine stopped.' })
    expect(bulkQueueHasWork(queue)).toBe(false)
    expect(bulkProgress(null)).toEqual({ total: 0, done: 0, failed: 0, skipped: 0, waiting: 0, found: 0, added: 0 })
  })
})

describe('reading a stored queue', () => {
  const stored = planBulkQueue({ pgns: [game('Ann', 'Bob'), game('Ann', 'Bob', '1. e4 *')], source: 'chesscom', name: 'Ann', depth: 12, now: 9, id: 'q2' }).queue

  it('reads back what it wrote', () => {
    const roundTrip = readBulkQueue(JSON.parse(JSON.stringify(withBulkPause(stored, true, 'Paused.'))))
    expect(roundTrip).toEqual(withBulkPause(stored, true, 'Paused.'))
  })

  it('refuses anything it did not write', () => {
    expect(readBulkQueue(null)).toBeNull()
    expect(readBulkQueue([])).toBeNull()
    expect(readBulkQueue({ ...stored, version: 2 })).toBeNull()
    expect(readBulkQueue({ ...stored, source: 'fics' })).toBeNull()
    expect(readBulkQueue({ ...stored, depth: 0 })).toBeNull()
    expect(readBulkQueue({ ...stored, items: [stored.items[0], stored.items[0]] })).toBeNull()
    expect(readBulkQueue({ ...stored, items: [{ ...stored.items[0], pgn: '' }] })).toBeNull()
    expect(readBulkQueue({ ...stored, items: [{ ...stored.items[0], sides: ['w', 'w'] }] })).toBeNull()
    expect(readBulkQueue({ ...stored, items: [{ ...stored.items[0], state: 'running' }] })).toBeNull()
    expect(readBulkQueue({ ...stored, items: [{ ...stored.items[0], reviewId: 'no spaces allowed' }] })).toBeNull()
    expect(readBulkQueue({ ...stored, items: Array.from({ length: MAX_BULK_GAMES + 1 }, (_, i) => ({ ...stored.items[0], id: `g${i}` })) })).toBeNull()
  })

  it('drops a pause reason left on a running queue', () => {
    expect(readBulkQueue({ ...stored, paused: false, pauseReason: 'Old.' })?.pauseReason).toBeUndefined()
  })
})

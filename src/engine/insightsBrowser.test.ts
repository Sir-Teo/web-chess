import { IDBFactory } from 'fake-indexeddb'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { clearInsightsCache, insightsFor, loadInsightsSource, playersOf } from './insightsBrowser'
import { game, savedReviewOf } from './savedReviewFixture'
import { saveReview } from './savedReviewStorage'

vi.mock('./openingTable', async original => ({
  ...await original<typeof import('./openingTable')>(),
  // The real table is a 400 KB JSON import; its failing (offline, never cached) is what matters here.
  loadOpeningMap: () => Promise.reject(new Error('offline')),
}))

const original = globalThis.indexedDB
beforeEach(() => { globalThis.indexedDB = new IDBFactory(); clearInsightsCache() })
afterEach(() => { globalThis.indexedDB = original })

/** Write a record straight into the store, as an older or damaged build might have left it. */
async function putRaw(record: unknown) {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('web-chess-reviews', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('runs', { keyPath: 'id' })
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction('runs', 'readwrite')
    tx.objectStore('runs').put(record)
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
  db.close()
}

describe('Insights read from the saved reviews on this device', () => {
  it('reads every review once, newest first, and counts a damaged one without losing the rest', async () => {
    await saveReview(await savedReviewOf(game('Ann', 'Bob', '0-1', 'https://lichess.org/x1'), 'old'))
    await saveReview(await savedReviewOf(game('Carol', 'Ann', '1-0', 'https://lichess.org/x2', '2026.12.04'), 'new'))
    await saveReview(await savedReviewOf(game('Dave', 'Erin', '1/2-1/2', 'https://lichess.org/x3'), 'other'))
    await putRaw({ id: 'broken', title: 'Half a review' })

    const source = await loadInsightsSource()
    expect(source.reviews.map(review => review.id)).toEqual(['other', 'new', 'old'])
    expect(source.unreadable).toBe(1)
    // Without the opening names, the games still count; their openings are just unnamed.
    expect(source.table).toBeNull()
    expect(playersOf(source)).toEqual([
      { name: 'Ann', games: 2 }, { name: 'Bob', games: 1 }, { name: 'Carol', games: 1 }, { name: 'Dave', games: 1 }, { name: 'Erin', games: 1 },
    ])

    const progress: number[] = []
    const { insights, games, unreadable } = await insightsFor(source, ['ann'], { onProgress: done => progress.push(done) })
    expect(games.map(read => [read.reviewId, read.side, read.result])).toEqual([['new', 'b', 'loss'], ['old', 'w', 'loss']])
    expect(insights).toMatchObject({ games: 2, notYours: 1, record: { win: 0, draw: 0, loss: 2 }, openings: [] })
    expect(unreadable).toBe(0)
    expect(progress.at(-1)).toBe(3)
  })

  it('leaves out a review whose game no longer reads, and says so', async () => {
    const saved = await savedReviewOf(game('Ann', 'Bob', '0-1', 'https://lichess.org/y1'), 'y1')
    const source = { reviews: [saved, { ...saved, id: 'y2', pgn: '[White "Ann"]\n[Black "Bob"]\n\n1. e4 e5 2. Qxf7' }], unreadable: 0, table: null }
    const result = await insightsFor(source, ['Ann'])
    expect(result.games).toHaveLength(1)
    expect(result.unreadable).toBe(1)
  })

  it('reads a review once a visit, for each side, until its title changes', async () => {
    const saved = await savedReviewOf(game('Ann', 'Bob', '0-1', 'https://lichess.org/c1'), 'c1')
    const source = { reviews: [saved], unreadable: 0, table: null }
    const first = (await insightsFor(source, ['Ann'])).games[0]
    expect((await insightsFor(source, ['ann'])).games[0]).toBe(first)
    // The other side is its own reading.
    const black = (await insightsFor(source, ['Bob'])).games[0]
    expect(black).not.toBe(first)
    expect(black?.side).toBe('b')
    // A game with no names is titled by its review, so a new title is read afresh.
    const renamed = { ...saved, title: 'Renamed' }
    expect((await insightsFor({ ...source, reviews: [renamed] }, ['Ann'])).games[0]).not.toBe(first)
  })

  it('gives the page a turn between slices of work, and stops when closed', async () => {
    const saved = await savedReviewOf(game('Ann', 'Bob', '0-1', 'https://lichess.org/z1'), 'z1')
    const source = { reviews: Array.from({ length: 40 }, (_, index) => ({ ...saved, id: `z${index}` })), unreadable: 0, table: null }
    // Every slice looks overdue, so the reader yields before each game after the first.
    let clock = 0
    const now = vi.spyOn(performance, 'now').mockImplementation(() => (clock += 20))
    try {
      const controller = new AbortController()
      const progress: number[] = []
      const reading = insightsFor(source, ['Ann'], {
        signal: controller.signal,
        onProgress: done => { progress.push(done); if (done === 3) controller.abort() },
      })
      await expect(reading).rejects.toMatchObject({ name: 'AbortError' })
      expect(progress).toEqual([1, 2, 3])
    } finally {
      now.mockRestore()
    }
  })
})

it('counts a game once, chooses a complete deep run and preserves actual rematches', async () => {
  const first = await savedReviewOf(game('Ann', 'Bob', '0-1', 'https://lichess.org/OpEra001'), 'first')
  const second = await savedReviewOf(game('Ann', 'Bob', '0-1', 'https://lichess.org/OpEra002'), 'second')
  const partial = { ...first, complete: false, id: 'partial', finishedAt: 9000 }
  const shallow = { ...first, settings: { ...first.settings, depth: 10 }, id: 'shallow' }
  const source = { reviews: [partial, first, shallow], table: null, unreadable: 0 }
  const one = await insightsFor(source, ['Ann'])
  expect(one.duplicates).toBe(2)
  expect(one.games.map(game => game.reviewId)).toEqual(['first'])
  expect(one.insights.repeats).toEqual([])
  const rematch = await insightsFor({ ...source, reviews: [first, second] }, ['Ann'])
  expect(rematch.insights.games).toBe(2)
  expect(rematch.insights.repeats[0]?.games).toBe(2)
})

it('separates ambiguous matches from platform IDs and also deduplicates player counts', async () => {
  const first = await savedReviewOf(game('Ann', 'Bob', '0-1', 'Paris'), 'game-a')
  const source = { reviews: [first, { ...first, id: 'game-b' }], table: null, unreadable: 0 }
  expect((await insightsFor(source, ['Ann'])).inferredDuplicates).toBe(1)
  expect(playersOf(source).map(player => player.games)).toEqual([1, 1])
  const chessCom = await savedReviewOf(game('Ann', 'Bob', '0-1', 'https://www.chess.com/game/live/1234'), 'game-c')
  const duplicate = { ...chessCom, id: 'game-d', pgn: chessCom.pgn.replace('/1234', '/1234?view=analysis') }
  const result = await insightsFor({ ...source, reviews: [duplicate, chessCom] }, ['Ann'])
  expect(result.duplicates).toBe(1)
  expect(result.inferredDuplicates).toBe(0)
})

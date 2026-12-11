import { describe, expect, it, vi } from 'vitest'
import type { BulkItem, BulkQueue } from './bulkReview'
import { bulkProgress } from './bulkReview'
import { createBulkController, type BulkDeps, type BulkStatus } from './bulkReviewController'
import { BulkReviewCancelled, type BulkGameReview } from './bulkReviewRunner'
import type { ReviewToAdd } from './deckActions'
import { ReviewEngineCrashed } from './reviewPoolRunner'
import type { SavedReview } from './savedReviews'

const game = (white: string, black: string, moves = '1. e4 e5 2. Nf3 Nc6 *') =>
  `[White "${white}"]\n[Black "${black}"]\n[Site "https://lichess.org/${white}${black}"]\n\n${moves}`
const GAMES = [game('ann', 'Bob'), game('Carol', 'Ann'), game('Ann', 'Dave')]

/** One storage all controllers share, as tabs share IndexedDB. */
function memoryStore() {
  let stored: BulkQueue | null = null
  const update: BulkDeps['update'] = async change => {
    await Promise.resolve()
    const next = change(stored ? structuredClone(stored) : null)
    if (next !== undefined) stored = next ? structuredClone(next) : null
    return stored ? structuredClone(stored) : null
  }
  return { update, read: () => stored }
}

type Script = {
  /** Games that fail, and how. */
  fail?: Map<string, Error>
  /** Hold every game until `release` is called. */
  gate?: boolean
}

function reviewer(script: Script = {}) {
  const started: string[] = []
  let release: (() => void) | null = null
  const reviewGame: BulkDeps['reviewGame'] = (item: BulkItem, _queue, signal, onProgress) => new Promise((resolve, reject) => {
    started.push(item.title)
    const finish = () => {
      if (signal.aborted) return
      const failure = script.fail?.get(item.title)
      if (failure) { reject(failure); return }
      onProgress(10, 10)
      resolve({
        saved: { id: `r-${item.id}`, lineKey: item.id } as SavedReview,
        review: { rows: [], notes: new Map(), fenAt: () => undefined, title: item.title, depth: 12, lineKey: item.id },
      } satisfies BulkGameReview)
    }
    signal.addEventListener('abort', () => reject(new BulkReviewCancelled()), { once: true })
    onProgress(0, 10)
    if (script.gate) release = finish
    else void Promise.resolve().then(finish)
  })
  return { reviewGame, started, release: () => { const next = release; release = null; next?.() } }
}

function setup(options: { store?: ReturnType<typeof memoryStore>; script?: Script; deps?: Partial<BulkDeps> } = {}) {
  const store = options.store ?? memoryStore()
  const games = reviewer(options.script)
  const saved: string[] = []
  const decked: ReviewToAdd[] = []
  const statuses: BulkStatus[] = []
  const pending: boolean[] = []
  let id = 0
  const controller = createBulkController({
    update: store.update,
    reviewGame: games.reviewGame,
    saveReview: async review => { saved.push(review.id) },
    addToDeck: async review => { decked.push(review); return { added: 2, found: 3 } },
    reviewed: async () => ({ lineKeys: new Set(), room: 200 }),
    onChange: status => statuses.push(status),
    onPending: value => pending.push(value),
    newId: () => `q${++id}`,
    now: () => 7,
    pollMs: 5,
    ...options.deps,
  })
  const last = () => statuses.at(-1)!
  const settled = () => vi.waitFor(() => {
    expect(last().current).toBeNull()
    expect(bulkProgress(store.read()).waiting === 0 || store.read()?.paused || last().held || last().elsewhere).toBeTruthy()
  })
  return { controller, store, games, saved, decked, statuses, pending, last, settled }
}

const start = (controller: ReturnType<typeof setup>['controller']) =>
  controller.start({ pgns: GAMES, source: 'lichess', name: 'ann', depth: 12 })

describe('walking a background review list', () => {
  it('reviews every game in order, saves each, and gives the deck the reader’s side', async () => {
    const t = setup()
    const started = await start(t.controller)
    expect(started).toMatchObject({ duplicates: 0, leftOut: 0, room: 200 })
    await t.settled()
    expect(t.games.started).toEqual(['ann vs Bob', 'Carol vs Ann', 'Ann vs Dave'])
    expect(t.saved).toHaveLength(3)
    expect(t.decked.map(review => review.sides)).toEqual([['w'], ['b'], ['w']])
    expect(bulkProgress(t.store.read())).toMatchObject({ total: 3, done: 3, waiting: 0, found: 9, added: 6 })
    expect(t.store.read()?.items.every(item => item.reviewId === `r-${item.id}` && item.pgn === '')).toBe(true)
    // A later visit is told to look while games wait, and not after.
    expect(t.pending[0]).toBe(true)
    expect(t.pending.at(-1)).toBe(false)
  })

  it('reports the game in progress as it goes', async () => {
    const t = setup({ script: { gate: true } })
    await start(t.controller)
    await vi.waitFor(() => expect(t.last().current).toMatchObject({ done: 0, total: 10 }))
    t.games.release()
    await vi.waitFor(() => expect(t.saved).toHaveLength(1))
    t.controller.dispose()
  })

  it('picks up where a closed tab stopped, at the game it had not finished', async () => {
    const store = memoryStore()
    const first = setup({ store, script: { gate: true } })
    await start(first.controller)
    await vi.waitFor(() => expect(first.games.started).toHaveLength(1))
    first.games.release()
    await vi.waitFor(() => expect(first.games.started).toHaveLength(2))
    // The tab closes halfway through the second game.
    first.controller.dispose()
    expect(bulkProgress(store.read())).toMatchObject({ done: 1, waiting: 2 })

    const second = setup({ store })
    await second.controller.wake()
    await second.settled()
    expect(second.games.started).toEqual(['Carol vs Ann', 'Ann vs Dave'])
    expect(bulkProgress(store.read())).toMatchObject({ done: 3, waiting: 0 })
  })

  it('pauses mid-game without losing the game, and resumes with it', async () => {
    const t = setup({ script: { gate: true } })
    await start(t.controller)
    await vi.waitFor(() => expect(t.games.started).toHaveLength(1))
    await t.controller.pause()
    await vi.waitFor(() => expect(t.last().current).toBeNull())
    expect(t.store.read()).toMatchObject({ paused: true })
    expect(bulkProgress(t.store.read())).toMatchObject({ done: 0, waiting: 3 })
    expect(t.games.started).toHaveLength(1)

    await t.controller.resume()
    await vi.waitFor(() => expect(t.games.started).toHaveLength(2))
    expect(t.games.started[1]).toBe('ann vs Bob')
    t.controller.dispose()
  })

  it('gives the engine to the review on screen and carries on after it', async () => {
    const t = setup({ script: { gate: true } })
    await start(t.controller)
    await vi.waitFor(() => expect(t.games.started).toHaveLength(1))
    t.controller.hold(true)
    await vi.waitFor(() => expect(t.last()).toMatchObject({ held: true, current: null }))
    expect(bulkProgress(t.store.read()).waiting).toBe(3)
    t.controller.hold(false)
    await vi.waitFor(() => expect(t.games.started).toHaveLength(2))
    t.controller.dispose()
  })

  it('pauses itself, keeping the game, when saved reviews is full', async () => {
    const t = setup({ deps: { saveReview: async () => { throw new Error('Saved reviews is full (200). Delete a saved review before saving another.') } } })
    await start(t.controller)
    await t.settled()
    expect(t.store.read()).toMatchObject({ paused: true, pauseReason: expect.stringContaining('Saved reviews is full') })
    expect(bulkProgress(t.store.read())).toMatchObject({ done: 0, waiting: 3 })
    expect(t.games.started).toHaveLength(1)
  })

  it('marks one failed game and goes on, but pauses after two in a row', async () => {
    const once = setup({ script: { fail: new Map([['Carol vs Ann', new Error('Bad game.')]]) } })
    await start(once.controller)
    await once.settled()
    expect(once.store.read()?.items.map(item => [item.state, item.note])).toEqual([
      ['done', undefined], ['failed', 'Bad game.'], ['done', undefined],
    ])

    const twice = setup({ script: { fail: new Map([
      ['ann vs Bob', new ReviewEngineCrashed('RuntimeError: unreachable')],
      ['Carol vs Ann', new ReviewEngineCrashed('RuntimeError: unreachable')],
    ]) } })
    await start(twice.controller)
    await twice.settled()
    expect(twice.store.read()?.items.map(item => item.state)).toEqual(['failed', 'failed', 'waiting'])
    expect(twice.store.read()?.items[0]?.note).toBe('The engine stopped during this game.')
    expect(twice.store.read()).toMatchObject({ paused: true, pauseReason: expect.stringContaining('Two games in a row') })
  })

  it('still finishes a game whose mistakes the deck could not take', async () => {
    const t = setup({ deps: { addToDeck: async () => { throw new Error('quota') } } })
    await start(t.controller)
    await t.settled()
    expect(t.store.read()?.items[0]).toMatchObject({ state: 'done', note: 'Reviewed. Its mistakes could not be added to your deck.' })
  })

  it('adds nothing to the deck for a game where the reader played neither side', async () => {
    const t = setup()
    await t.controller.start({ pgns: [game('Eve', 'Frank')], source: 'lichess', name: 'ann', depth: 12 })
    await t.settled()
    expect(t.saved).toHaveLength(1)
    expect(t.decked).toHaveLength(0)
  })

  it('leaves the list to the tab that has it, and takes over when that tab lets go', async () => {
    let held = true
    const lock: BulkDeps['lock'] = async walk => {
      if (held) return false
      await walk()
      return true
    }
    const t = setup({ deps: { lock } })
    await start(t.controller)
    await vi.waitFor(() => expect(t.last().elsewhere).toBe(true))
    expect(t.games.started).toHaveLength(0)
    held = false
    await vi.waitFor(() => expect(t.saved).toHaveLength(3))
    await vi.waitFor(() => expect(t.last()).toMatchObject({ elsewhere: false, current: null }))
  })

  it('forgets the list on Clear and keeps what was saved', async () => {
    const t = setup({ script: { gate: true } })
    await start(t.controller)
    await vi.waitFor(() => expect(t.games.started).toHaveLength(1))
    await t.controller.clear()
    expect(t.store.read()).toBeNull()
    expect(t.last().queue).toBeNull()
    expect(t.pending.at(-1)).toBe(false)
  })

  it('skips games already reviewed and says how much room is left', async () => {
    const t = setup({ deps: { reviewed: async () => ({ lineKeys: new Set(), room: 1 }) } })
    const started = await t.controller.start({ pgns: [...GAMES, GAMES[0]!], source: 'lichess', name: 'ann', depth: 12 })
    expect(started).toMatchObject({ duplicates: 1, room: 1 })
    t.controller.dispose()
  })

  it('says so when the list cannot be read', async () => {
    const t = setup({ deps: { update: async () => { throw new Error('This browser is not keeping data for the site.') } } })
    await t.controller.wake()
    expect(t.last().error).toBe('This browser is not keeping data for the site.')
  })
})

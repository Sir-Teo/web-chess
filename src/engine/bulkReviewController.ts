/**
 * Walking a background review queue: one game at a time, stored after each.
 *
 * The queue lives in IndexedDB and is read again before every game, so what
 * the reader did in another tab (paused, cleared, started a new list) is what
 * happens next here. Only one tab reviews at a time: the walk holds a Web
 * Lock, and a tab that cannot take it shows the other tab's progress instead.
 * A game interrupted by a pause, by the on-screen review or by the tab
 * closing stays waiting and is reviewed from its start next time; a finished
 * one is saved as a saved review and its costly moves go to the deck.
 */
import type { DeckAddition, ReviewToAdd } from './deckActions'
import {
  bulkQueueHasWork, nextBulkItem, planBulkQueue, withBulkItem, withBulkPause,
  type BulkItem, type BulkPlan, type BulkQueue, type BulkSource,
} from './bulkReview'
import { BulkReviewCancelled, type BulkGameReview } from './bulkReviewRunner'
import { ReviewEngineCrashed } from './reviewPoolRunner'
import type { SavedReview } from './savedReviews'

export type BulkStatus = {
  queue: BulkQueue | null
  /** The game being reviewed in this tab, and how far it has got. */
  current: { id: string; done: number; total: number } | null
  /** Another tab is reviewing the list; this one shows its progress. */
  elsewhere: boolean
  /** Waiting for the review on screen to finish, which has the engine first. */
  held: boolean
  /** The list could not be read or written. */
  error: string | null
}

export type BulkDeps = {
  update: (change: (queue: BulkQueue | null) => BulkQueue | null | undefined) => Promise<BulkQueue | null>
  reviewGame: (item: BulkItem, queue: BulkQueue, signal: AbortSignal, onProgress: (done: number, total: number) => void) => Promise<BulkGameReview>
  saveReview: (saved: SavedReview) => Promise<void>
  addToDeck: (review: ReviewToAdd) => Promise<Pick<DeckAddition, 'added' | 'found'>>
  /** The line keys of saved reviews, and how many more fit. */
  reviewed: () => Promise<{ lineKeys: Set<string>; room: number }>
  /**
   * Run `walk` holding the one lock all tabs share. Resolves false at once
   * when another tab holds it. Absent where the browser has no Web Locks.
   */
  lock?: (walk: () => Promise<void>) => Promise<boolean>
  onChange: (status: BulkStatus) => void
  /** Told whether a stored list still has games to review, so a later visit knows to look. */
  onPending?: (pending: boolean) => void
  newId?: () => string
  now?: () => number
  /** How often a tab that is not reviewing looks again. */
  pollMs?: number
}

export type BulkStart = {
  pgns: readonly string[]
  source: BulkSource
  name?: string
  depth: number
}

export type BulkStarted = BulkPlan & {
  /** How many more reviews fit in saved reviews before the list pauses. */
  room: number
}

export type BulkController = ReturnType<typeof createBulkController>

/** What a failure says on the list, in the reader's words. */
function failureNote(error: unknown): string {
  if (error instanceof ReviewEngineCrashed) return 'The engine stopped during this game.'
  const message = error instanceof Error ? error.message.trim() : ''
  return message ? message.slice(0, 300) : 'This game could not be reviewed.'
}

/** Engine trouble twice in a row is the device, not the game: the list pauses. */
const PAUSE_AFTER_FAILURES = 2

export function createBulkController(deps: BulkDeps) {
  const newId = deps.newId ?? (() => crypto.randomUUID())
  const pollMs = deps.pollMs ?? 15_000
  let status: BulkStatus = { queue: null, current: null, elsewhere: false, held: false, error: null }
  let walking = false
  let disposed = false
  /**
   * Set at once by Pause and Clear, before their write lands: without it, a
   * walk that stops in between reads the list as not yet paused and starts
   * the game it just gave up again.
   */
  let stopped = false
  let abort: AbortController | null = null
  let poll: ReturnType<typeof setTimeout> | null = null

  const publish = (patch: Partial<BulkStatus>) => {
    status = { ...status, ...patch }
    if (!disposed) deps.onChange(status)
  }

  const store = async (change: (queue: BulkQueue | null) => BulkQueue | null | undefined) => {
    const queue = await deps.update(change)
    deps.onPending?.(bulkQueueHasWork(queue))
    publish({ queue, error: null })
    return queue
  }

  const stopPolling = () => {
    if (poll !== null) clearTimeout(poll)
    poll = null
  }

  /** Another tab has the list: show its progress, and take over when it lets go. */
  const pollLater = () => {
    stopPolling()
    if (disposed) return
    poll = setTimeout(() => { poll = null; void wake() }, pollMs)
  }

  /** The walk itself: one game after another until none is left, or something stops it. */
  const walk = async () => {
    let failures = 0
    publish({ elsewhere: false })
    while (!disposed && !status.held && !stopped) {
      const queue = await store(() => undefined)
      const item = nextBulkItem(queue)
      if (!queue || !item || status.held || stopped || disposed) return
      const controller = new AbortController()
      abort = controller
      publish({ current: { id: item.id, done: 0, total: 0 } })
      try {
        const result = await deps.reviewGame(item, queue, controller.signal, (done, total) => {
          if (abort === controller) publish({ current: { id: item.id, done, total } })
        })
        if (controller.signal.aborted) return
        try {
          await deps.saveReview(result.saved)
        } catch (error) {
          // Saved reviews is full, or storage refused: every game after this one would fail the same way.
          await store(current => current?.id === queue.id ? withBulkPause(current, true, failureNote(error)) : undefined)
          return
        }
        let note: string | undefined
        let counts: { found?: number; added?: number } = {}
        if (item.sides.length) {
          try {
            const addition = await deps.addToDeck({ ...result.review, sides: item.sides })
            counts = { found: addition.found, added: addition.added }
          } catch {
            note = 'Reviewed. Its mistakes could not be added to your deck.'
          }
        }
        await store(current => current?.id === queue.id
          ? withBulkItem(current, item.id, { state: 'done', reviewId: result.saved.id, ...counts, ...(note ? { note } : {}) })
          : undefined)
        failures = 0
      } catch (error) {
        if (error instanceof BulkReviewCancelled || controller.signal.aborted) return
        failures += 1
        await store(current => {
          if (current?.id !== queue.id) return undefined
          const marked = withBulkItem(current, item.id, { state: 'failed', note: failureNote(error) })
          return failures >= PAUSE_AFTER_FAILURES
            ? withBulkPause(marked, true, 'Two games in a row could not be reviewed, so the list is paused. Resume to try the rest.')
            : marked
        })
      } finally {
        if (abort === controller) abort = null
        publish({ current: null })
      }
    }
  }

  /** Read the stored list and review it if nothing stops this tab. */
  async function wake(): Promise<void> {
    if (disposed || walking) return
    walking = true
    stopPolling()
    try {
      const queue = await store(() => undefined)
      if (!nextBulkItem(queue) || status.held || stopped) {
        if (status.elsewhere) publish({ elsewhere: false })
        return
      }
      const took = deps.lock ? await deps.lock(walk) : (await walk(), true)
      if (!took) {
        publish({ elsewhere: true })
        pollLater()
      } else await store(() => undefined)
    } catch (error) {
      publish({ error: error instanceof Error ? error.message : 'The list of games could not be read.', current: null })
    } finally {
      walking = false
    }
    // A pause lifted or a hold released while the last game was finishing.
    if (!disposed && !status.held && !stopped && !status.elsewhere && nextBulkItem(status.queue)) void wake()
  }

  const interrupt = () => {
    abort?.abort()
    abort = null
  }

  return {
    status: () => status,
    wake,

    /** Plan a list from these games, replace any list there was, and start on it. */
    async start(input: BulkStart): Promise<BulkStarted> {
      const { lineKeys, room } = await deps.reviewed()
      const plan = planBulkQueue({
        pgns: input.pgns, source: input.source, name: input.name, depth: input.depth,
        now: (deps.now ?? Date.now)(), id: newId(), reviewed: lineKeys,
      })
      interrupt()
      await store(() => plan.queue)
      stopped = false
      void wake()
      return { ...plan, room }
    },

    async pause() {
      stopped = true
      interrupt()
      await store(current => current && withBulkPause(current, true))
    },

    async resume() {
      await store(current => current && withBulkPause(current, false))
      stopped = false
      void wake()
    },

    /** Forget the list. Reviews already saved, and cards already added, stay. */
    async clear() {
      stopped = true
      interrupt()
      await store(() => null)
    },

    /** The review on screen needs the engine: stop after giving the game back, and wait. */
    hold(on: boolean) {
      if (status.held === on) return
      publish({ held: on })
      if (on) interrupt()
      else void wake()
    },

    dispose() {
      disposed = true
      stopPolling()
      interrupt()
    },
  }
}

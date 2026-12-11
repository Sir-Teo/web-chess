import { useCallback, useEffect, useRef, useState } from 'react'
import type { BulkController, BulkEnvironment, BulkStarted, BulkStatus } from '../engine/bulkReviewBrowser'
import type { BulkStart } from '../engine/bulkReviewController'
import type { DeckAddition, ReviewToAdd } from '../engine/deckActions'
import { readStorage, removeStorage, writeStorage } from '../engine/storage'

/**
 * Set while a stored list still has games to review: a visit that finds it
 * loads the background review's code and carries on. A visit that does not
 * loads nothing.
 */
export const BULK_PENDING_KEY = 'webchess:bulk-review:pending:v1'

const loadBrowserBulk = () => import('../engine/bulkReviewBrowser')

/**
 * The background review of a list of games, as the rest of the app sees it.
 *
 * The list outlives the tab: it is stored after every game and picked up on
 * the next visit. While the review on screen runs (`hold`), the list waits
 * and gives the game it was on back, so the two never share the device.
 */
export function useBulkReview(input: {
  environment: BulkEnvironment
  hold: boolean
  addToDeck: (review: ReviewToAdd) => Promise<DeckAddition>
}) {
  const [status, setStatus] = useState<BulkStatus | null>(null)
  const controllerRef = useRef<Promise<BulkController> | null>(null)
  const environmentRef = useRef(input.environment)
  const addToDeckRef = useRef(input.addToDeck)
  const holdRef = useRef(input.hold)
  useEffect(() => {
    environmentRef.current = input.environment
    addToDeckRef.current = input.addToDeck
    holdRef.current = input.hold
  })

  const controller = useCallback((): Promise<BulkController> => {
    controllerRef.current ??= loadBrowserBulk().then(module => {
      const made = module.createBrowserBulkController({
        environment: () => environmentRef.current,
        addToDeck: review => addToDeckRef.current(review),
        onChange: setStatus,
        onPending: pending => {
          if (pending) writeStorage(BULK_PENDING_KEY, '1')
          else removeStorage(BULK_PENDING_KEY)
        },
      })
      if (holdRef.current) made.hold(true)
      return made
    }).catch(error => {
      controllerRef.current = null
      throw error
    })
    return controllerRef.current
  }, [])

  // A list left from the last visit carries on once the first screen is up.
  useEffect(() => {
    if (readStorage(BULK_PENDING_KEY) !== '1') return
    let cancelled = false
    const begin = () => {
      if (!cancelled) controller().then(made => made.wake()).catch(() => {})
    }
    const idle = typeof window.requestIdleCallback === 'function'
    const handle = idle ? window.requestIdleCallback(begin, { timeout: 5000 }) : window.setTimeout(begin, 2000)
    return () => {
      cancelled = true
      if (idle) window.cancelIdleCallback(handle)
      else window.clearTimeout(handle)
    }
  }, [controller])

  useEffect(() => {
    controllerRef.current?.then(made => made.hold(input.hold)).catch(() => {})
  }, [input.hold])

  useEffect(() => () => {
    const loading = controllerRef.current
    controllerRef.current = null
    loading?.then(made => made.dispose()).catch(() => {})
  }, [])

  /** Open the list as stored, for the dialog: loads the code if this visit had not. */
  const open = useCallback(async () => {
    const made = await controller()
    await made.wake()
  }, [controller])

  const start = useCallback(async (request: BulkStart): Promise<BulkStarted> => (await controller()).start(request), [controller])
  const pause = useCallback(async () => (await controller()).pause(), [controller])
  const resume = useCallback(async () => (await controller()).resume(), [controller])
  const clear = useCallback(async () => (await controller()).clear(), [controller])

  return { status, open, start, pause, resume, clear }
}

export type BulkReview = ReturnType<typeof useBulkReview>

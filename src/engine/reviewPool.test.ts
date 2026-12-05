import { describe, expect, it } from 'vitest'
import { profileById } from './profiles'
import type { EngineCapabilities } from './profiles'
import {
  MAX_POOL_WORKERS,
  MIN_HASH_MB_PER_WORKER,
  MIN_QUEUE_FOR_POOL,
  planReviewPool,
  splitReviewQueue,
} from './reviewPool'

const multi = profileById('lite-multi-local')
const single = profileById('lite-single-local')

function desktop(overrides: Partial<EngineCapabilities> = {}): EngineCapabilities {
  return {
    sharedArrayBuffer: true,
    crossOriginIsolated: true,
    hardwareConcurrency: 16,
    isMobile: false,
    ...overrides,
  }
}

const LONG_QUEUE = 83

describe('sizing a review pool', () => {
  it('splits a capable desktop into several engines that share the thread budget', () => {
    const plan = planReviewPool({ profile: multi, capabilities: desktop(), queueLength: LONG_QUEUE, hashMb: 64 })
    expect(plan.workers).toBeGreaterThan(1)
    expect(plan.workers).toBeLessThanOrEqual(MAX_POOL_WORKERS)
    expect(plan.threadsPerWorker).toBeGreaterThanOrEqual(1)
    // The point of dividing: N engines at the reader's Hash would be N times
    // the memory they asked for.
    expect(plan.hashMbPerWorker * plan.workers).toBeLessThanOrEqual(64)
  })

  it('never runs more engines than the cap, however many cores are claimed', () => {
    const plan = planReviewPool({
      profile: multi,
      capabilities: desktop({ hardwareConcurrency: 128 }),
      queueLength: LONG_QUEUE,
      hashMb: 512,
    })
    expect(plan.workers).toBe(MAX_POOL_WORKERS)
  })

  describe('falling back to the single engine', () => {
    it('for a queue too short to earn back the boots', () => {
      const plan = planReviewPool({
        profile: multi,
        capabilities: desktop(),
        queueLength: MIN_QUEUE_FOR_POOL - 1,
        hashMb: 64,
      })
      expect(plan.workers).toBe(1)
    })

    it('on a phone, which does not want a second WASM heap', () => {
      const plan = planReviewPool({
        profile: multi,
        capabilities: desktop({ isMobile: true }),
        queueLength: LONG_QUEUE,
        hashMb: 64,
      })
      expect(plan.workers).toBe(1)
    })

    it('on a machine with too few cores to share', () => {
      for (const cores of [1, 2, 3]) {
        const plan = planReviewPool({
          profile: multi,
          capabilities: desktop({ hardwareConcurrency: cores }),
          queueLength: LONG_QUEUE,
          hashMb: 64,
        })
        expect(plan.workers, `${cores} cores`).toBe(1)
      }
    })

    it('on a low-memory device, even with many cores', () => {
      const plan = planReviewPool({ profile: single, capabilities: desktop({ deviceMemoryGb: 4 }), queueLength: LONG_QUEUE, hashMb: 64 })
      expect(plan.workers).toBe(1)
    })

    it('when dividing the hash would leave each engine without a usable table', () => {
      const plan = planReviewPool({
        profile: multi,
        capabilities: desktop(),
        queueLength: LONG_QUEUE,
        hashMb: MIN_HASH_MB_PER_WORKER,
      })
      expect(plan.workers).toBe(1)
      expect(plan.hashMbPerWorker).toBe(MIN_HASH_MB_PER_WORKER)
    })
  })

  it('uses independent single-thread workers without cross-origin isolation', () => {
    const plan = planReviewPool({
      profile: single,
      capabilities: desktop({ sharedArrayBuffer: false, crossOriginIsolated: false }),
      queueLength: LONG_QUEUE,
      hashMb: 64,
    })
    expect(plan).toEqual({ workers: 4, threadsPerWorker: 1, hashMbPerWorker: 16 })
  })

  it('leaves a core free on four-core desktops with single-thread builds', () => {
    const plan = planReviewPool({ profile: single, capabilities: desktop({ hardwareConcurrency: 4 }), queueLength: LONG_QUEUE, hashMb: 64 })
    expect(plan.workers).toBe(2)
    expect(plan.threadsPerWorker).toBe(1)
  })

  /**
   * Isolation used to make a four-core review slower: one engine per pair of
   * threads left a single three-thread search, 18-28s against 6s for the two
   * single-thread engines the same machine got without isolation.
   */
  it('runs one engine per usable thread on four-core isolated desktops', () => {
    const plan = planReviewPool({ profile: multi, capabilities: desktop({ hardwareConcurrency: 4 }), queueLength: LONG_QUEUE, hashMb: 64 })
    expect(plan).toEqual({ workers: 2, threadsPerWorker: 1, hashMbPerWorker: 32 })
  })

  it('still gives each engine two threads when there are eight to spend', () => {
    const plan = planReviewPool({ profile: multi, capabilities: desktop({ hardwareConcurrency: 16 }), queueLength: LONG_QUEUE, hashMb: 64 })
    expect(plan).toEqual({ workers: MAX_POOL_WORKERS, threadsPerWorker: 2, hashMbPerWorker: 16 })
  })

  it('leaves the hash the reader chose alone when it falls back', () => {
    const plan = planReviewPool({ profile: multi, capabilities: desktop(), queueLength: 2, hashMb: 128 })
    expect(plan).toEqual({ workers: 1, threadsPerWorker: 8, hashMbPerWorker: 128 })
  })

  it('uses fewer workers instead of abandoning parallelism at smaller hash sizes', () => {
    for (const profile of [single, multi]) {
      for (const [hashMb, workers] of [[32, 2], [48, 3]]) {
        const plan = planReviewPool({ profile, capabilities: desktop(), queueLength: LONG_QUEUE, hashMb: hashMb! })
        expect(plan.workers).toBe(workers)
        expect(plan.hashMbPerWorker).toBe(16)
      }
    }
  })

  it('respects the selected total thread budget for threaded profiles', () => {
    for (const threadBudget of [1, 2, 3, 4, 6, 8, 12]) {
      const plan = planReviewPool({ profile: multi, capabilities: desktop(), queueLength: LONG_QUEUE, hashMb: 64, threadBudget })
      expect(plan.workers * plan.threadsPerWorker).toBeLessThanOrEqual(threadBudget)
    }
  })

  it('lets the user limit independent engines for either profile', () => {
    for (const profile of [single, multi]) {
      for (const maxWorkers of [1, 2, 3]) {
        const plan = planReviewPool({ profile, capabilities: desktop(), queueLength: LONG_QUEUE, hashMb: 64, maxWorkers })
        expect(plan.workers).toBe(maxWorkers)
      }
    }
  })
})

describe('splitting the queue between engines', () => {
  const queue = Array.from({ length: 10 }, (_, index) => index)

  /**
   * The reason blocks beat round-robin: adjacent positions in a game
   * transpose into one another, so an engine given a run of them keeps its own
   * table warm. Round-robin would give up the single-engine path's one
   * advantage.
   */
  it('hands each engine a contiguous run, not every Nth position', () => {
    expect(splitReviewQueue(queue, 2)).toEqual([[0, 1, 2, 3, 4], [5, 6, 7, 8, 9]])
  })

  it('gives the remainder to the earliest blocks so nothing waits at the end', () => {
    const blocks = splitReviewQueue(queue, 3)
    expect(blocks.map(block => block.length)).toEqual([4, 3, 3])
    expect(blocks.flat()).toEqual(queue)
  })

  it('loses no position and duplicates none, at any width', () => {
    for (const workers of [1, 2, 3, 4, 7, 10, 13]) {
      const blocks = splitReviewQueue(queue, workers)
      expect(blocks.flat(), `${workers} workers`).toEqual(queue)
    }
  })

  it('produces no empty block when there are more engines than positions', () => {
    const blocks = splitReviewQueue([1, 2], 5)
    expect(blocks).toEqual([[1], [2]])
    expect(blocks.every(block => block.length > 0)).toBe(true)
  })

  it('has nothing to split when there is nothing queued', () => {
    expect(splitReviewQueue([], 4)).toEqual([])
    expect(splitReviewQueue([], 1)).toEqual([])
  })

  it('returns the queue whole for a single engine', () => {
    expect(splitReviewQueue(queue, 1)).toEqual([queue])
  })
})

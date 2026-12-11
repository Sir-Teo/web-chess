import { describe, expect, it } from 'vitest'
import { profileById } from './profiles'
import type { EngineCapabilities } from './profiles'
import {
  MAX_POOL_WORKERS,
  MIN_QUEUE_FOR_POOL,
  REVIEW_HASH_MB,
  REVIEW_THREADS_PER_ENGINE,
  planReviewPool,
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
  /**
   * The point of R1: whatever the device, the engines search the same way, so
   * the grades do not depend on the device. Only how many engines run varies.
   */
  it('gives every engine one thread and the same table, on any device and with any settings', () => {
    const devices = [desktop(), desktop({ hardwareConcurrency: 4 }), desktop({ isMobile: true }),
      desktop({ deviceMemoryGb: 2 }), desktop({ hardwareConcurrency: 2, sharedArrayBuffer: false, crossOriginIsolated: false })]
    for (const profile of [single, multi]) {
      for (const capabilities of devices) {
        for (const queueLength of [2, LONG_QUEUE]) {
          for (const threadBudget of [undefined, 1, 8]) {
            const plan = planReviewPool({ profile, capabilities, queueLength, threadBudget })
            expect(plan.threadsPerWorker).toBe(REVIEW_THREADS_PER_ENGINE)
            expect(plan.hashMbPerWorker).toBe(REVIEW_HASH_MB)
            expect(plan.workers).toBeGreaterThanOrEqual(1)
          }
        }
      }
    }
    expect(REVIEW_THREADS_PER_ENGINE).toBe(1)
  })

  it('splits a capable desktop into several engines', () => {
    const plan = planReviewPool({ profile: multi, capabilities: desktop(), queueLength: LONG_QUEUE })
    expect(plan.workers).toBeGreaterThan(1)
    expect(plan.workers).toBeLessThanOrEqual(MAX_POOL_WORKERS)
  })

  it('never runs more engines than the cap, however many cores are claimed', () => {
    const plan = planReviewPool({ profile: multi, capabilities: desktop({ hardwareConcurrency: 128 }), queueLength: LONG_QUEUE })
    expect(plan.workers).toBe(MAX_POOL_WORKERS)
  })

  describe('runs one engine', () => {
    it('for a queue too short to earn back the boots', () => {
      const plan = planReviewPool({ profile: multi, capabilities: desktop(), queueLength: MIN_QUEUE_FOR_POOL - 1 })
      expect(plan.workers).toBe(1)
    })

    it('on a phone, which does not want a second WASM heap', () => {
      const plan = planReviewPool({ profile: multi, capabilities: desktop({ isMobile: true }), queueLength: LONG_QUEUE })
      expect(plan.workers).toBe(1)
    })

    it('on a machine with too few cores to share', () => {
      for (const cores of [1, 2, 3]) {
        const plan = planReviewPool({ profile: multi, capabilities: desktop({ hardwareConcurrency: cores }), queueLength: LONG_QUEUE })
        expect(plan.workers, `${cores} cores`).toBe(1)
      }
    })

    it('on a low-memory device, even with many cores', () => {
      const plan = planReviewPool({ profile: single, capabilities: desktop({ deviceMemoryGb: 4 }), queueLength: LONG_QUEUE })
      expect(plan.workers).toBe(1)
    })
  })

  it('uses independent single-thread engines without cross-origin isolation', () => {
    const plan = planReviewPool({
      profile: single,
      capabilities: desktop({ sharedArrayBuffer: false, crossOriginIsolated: false }),
      queueLength: LONG_QUEUE,
    })
    expect(plan).toEqual({ workers: 4, threadsPerWorker: 1, hashMbPerWorker: REVIEW_HASH_MB })
  })

  it('leaves a core free on four-core desktops', () => {
    for (const profile of [single, multi]) {
      const plan = planReviewPool({ profile, capabilities: desktop({ hardwareConcurrency: 4 }), queueLength: LONG_QUEUE })
      expect(plan).toEqual({ workers: 2, threadsPerWorker: 1, hashMbPerWorker: REVIEW_HASH_MB })
    }
  })

  it('runs no more engines than the threads the reader gave a threaded engine', () => {
    for (const threadBudget of [1, 2, 3, 4, 6, 8, 12]) {
      const plan = planReviewPool({ profile: multi, capabilities: desktop(), queueLength: LONG_QUEUE, threadBudget })
      expect(plan.workers).toBe(Math.min(threadBudget, MAX_POOL_WORKERS))
    }
  })

  it('lets the user limit independent engines for either profile', () => {
    for (const profile of [single, multi]) {
      for (const maxWorkers of [1, 2, 3]) {
        const plan = planReviewPool({ profile, capabilities: desktop(), queueLength: LONG_QUEUE, maxWorkers })
        expect(plan.workers).toBe(maxWorkers)
      }
    }
  })
})

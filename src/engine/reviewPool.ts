import type { EngineCapabilities, EngineProfile } from './profiles'
import { recommendedThreadCount } from './profiles'

/**
 * How many engines a game review runs at once, and how each one searches.
 *
 * Every review engine searches the same way: one thread, a table of
 * REVIEW_HASH_MB, cleared before every position (see `reviewPoolRunner.ts`).
 * That is what makes a review reproducible. A grade used to depend on how
 * many threads searched and on what an engine's table still held from the
 * positions it happened to search before, so one game gave different grades
 * from one device, one thread count or one split of the work to the next:
 * reviewing the QA fixture on one engine and then on two changed the reading
 * of 56 of its 117 positions. With the regime below it changes none, on one,
 * two or four engines, and on the threaded build as on the single-threaded
 * one. The table's size has to be fixed too: 16 MB and 64 MB tables disagree
 * on 6 of those positions.
 *
 * It costs nothing measurable. A position's own search fills the table far
 * faster than its neighbours' leftovers help it: the fixture took 10.9s with
 * a cleared table and 11.1s with a warm one, at depth 14 on one engine.
 *
 * So the reader's Threads and Hash settings shape analysis, not reviews, and
 * the only thing left to decide here is how many engines to run. Each is a
 * WASM instance with its own heap and a boot of a second or so, which a short
 * queue never earns back, and which a phone or a low-memory device should not
 * multiply.
 */

/** Threads for every review engine. More than one makes a search depend on scheduling. */
export const REVIEW_THREADS_PER_ENGINE = 1

/** Hash for every review engine, in MB. A fixed size, because the size changes the search. */
export const REVIEW_HASH_MB = 16

/**
 * The way review searches are made, as `EvalSnapshot.reviewRegime` records it.
 * Raise it whenever a change here or in `reviewPoolRunner.ts` could change a
 * reading, so readings made the old way are searched again rather than reused.
 */
export const REVIEW_REGIME = 1

export type ReviewPoolPlan = {
  /** How many engines to run, each on its own share of the positions. */
  workers: number
  /** Threads for each engine: REVIEW_THREADS_PER_ENGINE. */
  threadsPerWorker: number
  /** Hash for each engine, in MB: REVIEW_HASH_MB. */
  hashMbPerWorker: number
}

/**
 * The shortest queue worth booting more than one engine for.
 *
 * Below this the boots cost more than the overlap saves: a WASM engine takes
 * roughly a second to come up, and a depth-16 position takes well under one.
 */
export const MIN_QUEUE_FOR_POOL = 12

/** The most engines to run, whatever the machine claims. */
export const MAX_POOL_WORKERS = 4

export function planReviewPool(input: {
  profile: EngineProfile
  capabilities: EngineCapabilities
  /** How many positions are queued. */
  queueLength: number
  /** User-selected Threads for a threaded engine: the CPU the reader gave it. Otherwise the device default. */
  threadBudget?: number
  /** Upper bound on independent engines, including single-thread profiles. */
  maxWorkers?: number
}): ReviewPoolPlan {
  const threaded = input.profile.requiresIsolation
  const configuredThreads = Number.isFinite(input.threadBudget)
    ? Math.max(1, Math.floor(input.threadBudget!))
    : recommendedThreadCount(input.profile, input.capabilities)
  const engines = (workers: number): ReviewPoolPlan => ({
    workers, threadsPerWorker: REVIEW_THREADS_PER_ENGINE, hashMbPerWorker: REVIEW_HASH_MB,
  })
  const single = engines(1)
  const maxWorkers = Number.isFinite(input.maxWorkers)
    ? Math.max(1, Math.min(MAX_POOL_WORKERS, Math.floor(input.maxWorkers!)))
    : MAX_POOL_WORKERS

  // A Full instance also holds a ~99 MB network and compilation buffers.
  if (input.profile.strength === 'full') return single
  if (input.queueLength < MIN_QUEUE_FOR_POOL) return single
  // A phone runs one engine at a time and is told so by `recommendedThreadCount`
  // already; a second WASM heap is the last thing it needs.
  if (input.capabilities.isMobile) return single

  // Multiple single-threaded WASM instances need no SharedArrayBuffer: each
  // owns its memory and can search an independent position on another core.
  // Keep low-memory devices on one heap even when they report many cores.
  if (typeof input.capabilities.deviceMemoryGb === 'number' && input.capabilities.deviceMemoryGb <= 4) return single

  const cores = Math.max(1, Math.floor(input.capabilities.hardwareConcurrency || 1))
  if (cores < 4) return single
  // The CPU to spend: what the reader gave a threaded engine, or three
  // quarters of the cores. Each engine takes one thread of it. Positions are
  // independent, so parallel engines beat parallel threads in one search
  // anyway: Lazy SMP helpers mostly re-search the same tree.
  const threads = threaded
    ? configuredThreads
    : Math.min(8, Math.floor(cores * 0.75))
  // Half the logical cores, which on most machines are hyperthreads.
  const byCores = Math.floor(cores / 2)
  return engines(Math.max(1, Math.min(maxWorkers, threads, byCores)))
}

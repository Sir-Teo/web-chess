import type { UciGoLimits } from './uci'

/**
 * Wall-clock ceilings for the searches nobody chose to wait on.
 *
 * A depth target is not a promise that a search ends. Stockfish 19 lite has
 * positions where one iteration never completes: on
 * `3r3k/pbq1rpp1/1p2pNnp/2p1P2Q/2BP2R1/2P4R/P4PPP/6K1 b - - 3 24`
 * (stockfish.js issue #124) `go depth 16` sits at depth 15 indefinitely, while
 * `stop` answers at once. A review that met such a position waited forever.
 *
 * Stockfish honours `movetime` alongside `depth` and stops at whichever comes
 * first, so the cap is part of the `go` command itself: the engine ends the
 * search and reports the deepest line it has, and every caller's ordinary
 * `bestmove` handling takes it from there. Nothing in the app requires a
 * search to reach its target depth; a review grades any reading from depth
 * `MIN_REVIEW_GRADING_DEPTH` up.
 *
 * Searches a reader starts and can stop themselves (Analyze position, Mate,
 * Engine Lab) are not capped: a deep search may legitimately take minutes.
 */

/**
 * One position of a game review. A depth-16 search takes well under a second
 * on a desktop and a few seconds on a slow phone, so this only ever cuts a
 * search that would not have finished.
 */
export const REVIEW_SEARCH_CAP_MS = 10_000

/** The analysis that starts by itself when the reader moves through a game. */
export const AUTOMATIC_SEARCH_CAP_MS = 30_000

/**
 * The limits with a wall-clock ceiling added, unless something already bounds
 * the search by time: `movetime`, a clock (`wtime`/`btime`, which Stockfish's
 * time management turns into a deadline), `infinite` and `ponder` (which end
 * on `stop` by design), or `mate` (which `buildGoCommand` sends on its own).
 */
export function withSearchCap(limits: UciGoLimits, capMs: number): UciGoLimits {
  if (!Number.isFinite(capMs) || capMs <= 0) return limits
  if (limits.infinite || limits.ponder) return limits
  if (typeof limits.mate === 'number' && limits.mate > 0) return limits
  if (typeof limits.movetime === 'number' && limits.movetime > 0) return limits
  if (typeof limits.wtime === 'number' || typeof limits.btime === 'number') return limits
  return { ...limits, movetime: Math.floor(capMs) }
}

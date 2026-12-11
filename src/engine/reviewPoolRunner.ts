import { parseInfoLine, shouldReplaceLiveLine } from '../hooks/useStockfishEngine'
import type { EvalSnapshot } from './analysis'
import { scoreToCp } from './analysis'
import type { BatchReviewTarget } from './batchReview'
import type { EngineProfile } from './profiles'
import { createEngineProcess, type EngineProcess } from './engineProcess'
import { buildGoCommand, buildPositionCommand } from './uci'
import { splitReviewQueue, type ReviewPoolPlan } from './reviewPool'
import { engineStartupTimeoutMs } from './engineStartup'
import { evaluationEngine, type EvaluationEngine } from './evaluationSource'
import { REVIEW_SEARCH_CAP_MS, withSearchCap } from './searchCaps'

/**
 * Running a game review across several engines at once.
 *
 * The single-engine path lives in `App.tsx` as a state machine keyed off the
 * shared engine's status, and it stays there: it is what an ordinary analysis
 * uses, and what this falls back to. This owns engines of its own, boots them
 * for the length of one review, and terminates them at the end -- a review is
 * a burst of work with a beginning and an end, which is exactly the shape that
 * justifies its own engines rather than sharing the one the panel is using.
 *
 * Every position is independent, so the only ordering that matters is the one
 * `splitReviewQueue` preserves inside each block, for the transposition table.
 */

/**
 * Every search carries its own `movetime` cap (see `searchCaps.ts`), so the
 * engine answers by then even on a position whose depth target never
 * completes. Silence well past the cap is a stuck or dead engine.
 */
export const SEARCH_TIMEOUT_MS = REVIEW_SEARCH_CAP_MS + 20_000

export type ReviewPoolCallbacks = {
  /** One position finished. Called once per target, in whatever order they land. */
  onResult: (fen: string, snapshot: EvalSnapshot) => void
  /** One position finished, for the progress bar. Called after `onResult`. */
  onProgress: () => void
}

export type ReviewPoolRun = {
  /** Resolves when every target has been searched, or rejects if the pool could not run. */
  done: Promise<void>
  /** Stop everything and terminate the engines. Safe to call more than once. */
  cancel: () => void
}

/**
 * The reading a finished search leaves behind.
 *
 * Built from the deepest `info` line carrying a score for the top rank, which
 * is the same thing `engineLineToSnapshot` takes from the shared engine -- the
 * two have to agree, or a pooled review would grade a game differently from a
 * single-engine one.
 */
export function snapshotFromSearchLines(lines: string[], searchedAt: number, engine?: EvaluationEngine): EvalSnapshot | null {
  let best: ReturnType<typeof parseInfoLine> = null
  for (const line of lines) {
    if (!line.startsWith('info ')) continue
    const parsed = parseInfoLine(line)
    if (!parsed || parsed.multipv !== 1) continue
    if (typeof scoreToCp(parsed.cp, parsed.mate) !== 'number') continue
    if ((!best || parsed.depth >= best.depth) && shouldReplaceLiveLine(best ?? undefined, parsed)) best = parsed
  }
  if (!best) return null
  const cp = scoreToCp(best.cp, best.mate)
  if (typeof cp !== 'number') return null

  return {
    cp,
    engine,
    mate: best.mate,
    scoreBound: best.scoreBound,
    bestMove: best.pv[0],
    wdl: best.wdl,
    depth: best.depth,
    nodes: best.nodes,
    nps: best.nps,
    time: best.time,
    mode: 'review',
    purpose: 'batch-review',
    searchedAt,
  }
}

/**
 * Boot the pool, search every target, and tear the engines down.
 *
 * Rejects rather than degrading if the engines will not start, so the caller
 * can fall back to the single-engine path with nothing half-done: no result is
 * reported until an engine has actually answered.
 */
export function runReviewPool(input: {
  targets: BatchReviewTarget[]
  plan: ReviewPoolPlan
  profile: EngineProfile
  depth: number
  showWdl: boolean
  callbacks: ReviewPoolCallbacks
}): ReviewPoolRun {
  const blocks = splitReviewQueue(input.targets, input.plan.workers)
  const engines: EngineProcess[] = []
  let cancelled = false

  const cancel = () => {
    cancelled = true
    for (const engine of engines) engine.terminate()
  }

  const runBlock = async (block: BatchReviewTarget[]) => {
    const engine = createEngineProcess(input.profile)
    engines.push(engine)
    if (cancelled) { engine.terminate(); return }

    engine.send('uci')
    await engine.await(line => line === 'uciok', engineStartupTimeoutMs(input.profile), 'uciok')
    const name = engine.lines.find(line => line.startsWith('id name '))?.slice(8).trim() || 'Stockfish'
    const source = evaluationEngine(input.profile, name)
    engine.send(`setoption name Threads value ${input.plan.threadsPerWorker}`)
    engine.send(`setoption name Hash value ${input.plan.hashMbPerWorker}`)
    engine.send('setoption name MultiPV value 1')
    engine.send(`setoption name UCI_ShowWDL value ${input.showWdl}`)
    // After the options, never between them and a `go`: changing Threads
    // rebuilds the pool, and a `go` in the same tick as that rebuild never
    // answers. The same hang `useStockfishEngine` documents.
    engine.lines.length = 0
    engine.send('isready')
    await engine.await(line => line === 'readyok', engineStartupTimeoutMs(input.profile), 'readyok')

    for (const target of block) {
      if (cancelled) return
      engine.lines.length = 0
      engine.send(buildPositionCommand(target.fen, target.historyMoves, target.rootFen))
      engine.send(buildGoCommand('custom', withSearchCap({ depth: input.depth }, REVIEW_SEARCH_CAP_MS)))
      await engine.await(line => line.startsWith('bestmove '), SEARCH_TIMEOUT_MS, `bestmove for ${target.fen}`)
      if (cancelled) return

      const snapshot = snapshotFromSearchLines(engine.lines, Date.now(), source)
      if (snapshot) input.callbacks.onResult(target.fen, snapshot)
      input.callbacks.onProgress()
    }
  }

  const done = (async () => {
    try {
      await Promise.all(blocks.map(runBlock))
    } finally {
      for (const engine of engines) engine.terminate()
    }
  })()

  return { done, cancel }
}

import build from './localStockfishBuild.json'
import { parseInfoLine, shouldReplaceLiveLine } from '../hooks/useStockfishEngine'
import type { EvalSnapshot } from './analysis'
import { scoreToCp, snapshotLine } from './analysis'
import type { BatchReviewTarget } from './batchReview'
import { nativeRuntime, type EngineProfile } from './profiles'
import { createEngineProcess, type EngineProcess } from './engineProcess'
import { buildGoCommand, buildPositionCommand } from './uci'
import { REVIEW_REGIME, type ReviewPoolPlan } from './reviewPool'
import { engineStartupTimeoutMs } from './engineStartup'
import { evaluationEngine, type EvaluationEngine } from './evaluationSource'
import { REVIEW_SEARCH_CAP_MS, withSearchCap } from './searchCaps'
import { engineFailureDecision } from './engineCrash'

/**
 * Running a game review on engines of its own.
 *
 * This boots one or more engines for the length of one review and terminates
 * them at the end -- a review is a burst of work with a beginning and an end,
 * which is exactly the shape that justifies its own engines rather than
 * sharing the one the panel is using. The shared engine's state machine in
 * `App.tsx` is what a review falls back to if these will not start.
 *
 * Every position is searched the same way, whichever engine takes it and
 * whatever it searched before: one thread, a table of REVIEW_HASH_MB, and
 * `ucinewgame` to clear it first. So the reading of a position depends on the
 * position, the depth and the engine build, and nothing else, and a review
 * grades a game the same on any device and with any number of engines (see
 * `reviewPool.ts`, and `tests/engine/reviewReproducible.test.ts`).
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
  /**
   * An engine stopped mid-search and was replaced; its position is searched
   * again. `message` says so in the words the shared engine's restart uses.
   */
  onRestart?: (message: string) => void
}

/**
 * A review engine crashed again before its replacement had finished a search.
 *
 * Distinct from an engine that will not start: that one hands the review to
 * the shared engine, but a pool that ran and keeps crashing says so and stops
 * the review with what it has, because the shared engine would search the
 * rest in another regime (`reviewPool.ts`) and grade them differently.
 */
export class ReviewEngineCrashed extends Error {
  /** What the engine said when it died, for telling memory from anything else. */
  readonly raw: string

  constructor(raw: string) {
    super(raw)
    this.name = 'ReviewEngineCrashed'
    this.raw = raw
  }
}

export type ReviewPoolRun = {
  /**
   * Resolves when every target has been searched. Rejects with
   * `ReviewEngineCrashed` when an engine crashed twice in a row, and with
   * anything else when the pool could not run at all.
   */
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
    line: snapshotLine(best.pv),
    wdl: best.wdl,
    depth: best.depth,
    nodes: best.nodes,
    nps: best.nps,
    tbhits: best.tbhits,
    time: best.time,
    mode: 'review',
    purpose: 'batch-review',
    searchedAt,
    reviewRegime: REVIEW_REGIME,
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
  /** How to start an engine. Tests pass Node child processes of the shipped build. */
  create?: (profile: EngineProfile) => EngineProcess
}): ReviewPoolRun {
  const create = input.create ?? createEngineProcess
  // One queue, which each engine takes its next position from as it comes
  // free. Which engine searches which position changes no reading, so the
  // only thing the order decides is that no engine sits idle at the end
  // while another works through a block of hard positions.
  let next = 0
  const take = (): BatchReviewTarget | undefined => (next < input.targets.length ? input.targets[next++] : undefined)
  const engineCount = Math.min(Math.max(1, Math.floor(input.plan.workers)), input.targets.length)
  const engines: EngineProcess[] = []
  let cancelled = false

  const cancel = () => {
    cancelled = true
    for (const engine of engines) engine.terminate()
  }

  /** Start an engine and bring it to the review's settings. Null if the run was cancelled meanwhile. */
  const boot = async (): Promise<{ engine: EngineProcess; source: EvaluationEngine; network?: string } | null> => {
    const engine = create(input.profile)
    engines.push(engine)
    if (cancelled) { engine.terminate(); return null }

    engine.send('uci')
    await engine.await(line => line === 'uciok', engineStartupTimeoutMs(input.profile), 'uciok')
    const name = engine.lines.find(line => line.startsWith('id name '))?.slice(8).trim() || 'Stockfish'
    const source = evaluationEngine(input.profile, name)
    const network = engine.lines.join('\n').match(/^option name EvalFile type string default (nn-[0-9a-f]{12})\.nnue$/m)?.[1]
    const expected = nativeRuntime ? 'nn-' + nativeRuntime.network.slice(0, 12)
      : input.profile.strength === 'lite' ? build.liteNet : build.fullNet
    if ((network || nativeRuntime) && network !== expected) {
      throw new Error('Unexpected Stockfish network ' + network)
    }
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
    return { engine, source, network }
  }

  const search = async (engine: EngineProcess, source: EvaluationEngine, target: BatchReviewTarget, network?: string) => {
    // A table that still holds the last position's search would make this
    // reading depend on which engine took which positions.
    engine.lines.length = 0
    engine.send('ucinewgame')
    engine.send('isready')
    await engine.await(line => line === 'readyok', SEARCH_TIMEOUT_MS, `readyok before ${target.fen}`)
    engine.lines.length = 0
    const positionCommand = buildPositionCommand(target.fen, target.historyMoves, target.rootFen)
    engine.send(positionCommand)
    // Native reports must reach the requested depth. The watchdog can
    // interrupt a stuck worker but never turn a timeout into a graded score.
    engine.send(buildGoCommand('custom', nativeRuntime ? { depth: input.depth } : withSearchCap({ depth: input.depth }, REVIEW_SEARCH_CAP_MS)))
    await engine.await(line => line.startsWith('bestmove '), nativeRuntime ? 600_000 : SEARCH_TIMEOUT_MS, `bestmove for ${target.fen}`)
    const reading = snapshotFromSearchLines(engine.lines, Date.now(), source)
    if (reading) {
      if (network) reading.network = network
      reading.requestedDepth = input.depth
      reading.positionCommand = positionCommand
    }
    return reading
  }

  /**
   * One engine's share of the queue. An engine that will not start rejects
   * the run, so `App` can fall back with nothing half-done. One that stops
   * mid-search is replaced once and the position searched again, as the
   * shared engine is (`engineCrash.ts`); stopping again before the
   * replacement has finished a search rejects the run.
   */
  const runEngine = async () => {
    let current = await boot()
    let restartsUsed = 0
    let target = take()
    while (current && target && !cancelled) {
      let snapshot: EvalSnapshot | null
      try {
        snapshot = await search(current.engine, current.source, target, current.network)
      } catch (error) {
        if (cancelled) throw error
        if (error instanceof Error && error.message.includes('CRITICAL ERROR')) throw new ReviewEngineCrashed(error.message)
        const decision = engineFailureDecision({
          profileName: input.profile.name,
          raw: error instanceof Error ? error.message : String(error),
          booted: true,
          restartsUsed,
        })
        if (!decision.restart) throw new ReviewEngineCrashed(error instanceof Error ? error.message : String(error))
        restartsUsed += 1
        current.engine.terminate()
        input.callbacks.onRestart?.(decision.message)
        current = await boot()
        continue
      }
      if (cancelled) return
      restartsUsed = 0
      if (snapshot) input.callbacks.onResult(target.fen, snapshot)
      input.callbacks.onProgress()
      target = take()
    }
  }

  const done = (async () => {
    try {
      await Promise.all(Array.from({ length: engineCount }, runEngine))
      // However far the engines had got, a cancelled run did not review the game.
      if (cancelled) throw new Error('The review was cancelled.')
    } finally {
      for (const engine of engines) engine.terminate()
    }
  })()

  return { done, cancel }
}

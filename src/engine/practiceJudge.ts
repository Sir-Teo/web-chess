import { parseInfoLine } from '../hooks/useStockfishEngine'
import { qualityForLoss, scoreToCp, winPercentFromCp } from './analysis'
import { createEngineProcess, type EngineProcess } from './engineProcess'
import { engineStartupTimeoutMs } from './engineStartup'
import type { EngineProfile } from './profiles'
import { buildGoCommand, buildPositionCommand } from './uci'

/**
 * Practice's judge: whether a move other than the engine's own is as good.
 *
 * Practice asked for the engine's move and nothing else, so a reader who
 * found an equally strong one was told "Not quite" and sent back. A move is
 * now accepted when the review would grade it Excellent or better: at most
 * 20 centipawns or 1.8% of winning chances short of the engine's move, by
 * the review's own ladder. Any forced mate counts as a mate, as it does in
 * the review.
 *
 * Both moves are scored by one search, restricted to the two of them with
 * MultiPV 2, so they are compared at the same depth. Two separate searches
 * drift apart by a few dozen centipawns as a matter of course, which is a
 * whole rung of the ladder; the review learned that the hard way.
 */

/** Long enough for depth 16 on a restricted root on a phone; a judgement nobody waits a minute for. */
export const PRACTICE_JUDGE_CAP_MS = 3_000

/** How long past the cap a search may take to answer before the engine is called dead. */
const DEAD_ENGINE_GRACE_MS = 10_000

export type PracticeVerdict =
  /**
   * As good as the engine's move: what the review would grade Excellent.
   * Only the engine's own move is graded Best, so this carries no grade.
   */
  | { kind: 'accepted' }
  | { kind: 'rejected'; quality: 'good' | 'inaccuracy' | 'mistake' | 'blunder' }
  /** The search did not score both moves, or the engine could not run. */
  | { kind: 'unknown' }

/**
 * The verdict a search restricted to `expectedUci` and `attemptUci` gives,
 * read from its `info` lines. Scores are the mover's, since the mover is to
 * move. Each move is read at the deepest depth that scored both, because a
 * search stopped by its time cap can leave one line a depth ahead.
 */
export function judgePracticeLines(lines: string[], expectedUci: string, attemptUci: string, minDepth = 0): PracticeVerdict {
  const expected = expectedUci.trim().toLowerCase()
  const attempt = attemptUci.trim().toLowerCase()
  const scores = new Map<string, Map<number, number>>()
  for (const line of lines) {
    if (!line.startsWith('info ')) continue
    const parsed = parseInfoLine(line)
    const move = parsed?.pv[0]?.toLowerCase()
    // A bound is a promise about a score, not a score.
    if (!parsed || !move || parsed.scoreBound) continue
    const score = scoreToCp(parsed.cp, parsed.mate)
    if (typeof score !== 'number') continue
    const byDepth = scores.get(move) ?? new Map<number, number>()
    byDepth.set(parsed.depth, score)
    scores.set(move, byDepth)
  }
  const expectedScores = scores.get(expected)
  const attemptScores = scores.get(attempt)
  if (!expectedScores || !attemptScores) return { kind: 'unknown' }
  const depth = Math.max(-1, ...[...attemptScores.keys()].filter(key => expectedScores.has(key)))
  if (depth < minDepth) return { kind: 'unknown' }

  const expectedScore = expectedScores.get(depth)!
  const attemptScore = attemptScores.get(depth)!
  const deltaCp = attemptScore - expectedScore
  if (deltaCp >= 0) return { kind: 'accepted' }
  const winPercentLoss = Math.max(0, winPercentFromCp(expectedScore) - winPercentFromCp(attemptScore))
  const quality = qualityForLoss(deltaCp, winPercentLoss)
  return quality === 'excellent' ? { kind: 'accepted' } : { kind: 'rejected', quality }
}

export type PracticePosition = { fen: string; rootFen?: string; historyMoves?: string[]; depth: number }
type Comparison = PracticePosition & {
  expectedUci: string
  attemptUci: string
  /** Use the remaining answer budget to confirm a borderline rejection. */
  confirmClose?: boolean
}

export type PracticeJudge = {
  /** Unrestricted search for the reply or the next question. Never grade a partial result. */
  best: (input: PracticePosition) => Promise<string | null>
  /** Boot the engine now, so the first judgement does not wait for it. */
  warm: () => void
  /** Judge one attempt. Never rejects: anything that goes wrong is `unknown`. */
  judge: (input: Comparison) => Promise<PracticeVerdict>
  /** Stop the engine. A judgement still in flight answers `unknown`. */
  dispose: () => void
}

/**
 * One engine for a practice session, booted on first use and kept for the
 * next attempt. Judgements run one at a time. A failure discards the engine,
 * so the next judgement boots a fresh one rather than asking a dead one.
 */
export function createPracticeJudge(
  profile: EngineProfile,
  options: { capMs?: number; graceMs?: number; create?: (profile: EngineProfile) => EngineProcess } = {},
): PracticeJudge {
  const capMs = options.capMs ?? PRACTICE_JUDGE_CAP_MS
  const graceMs = options.graceMs ?? DEAD_ENGINE_GRACE_MS
  const create = options.create ?? createEngineProcess
  let engine: EngineProcess | null = null
  let booting: Promise<EngineProcess> | null = null
  let queue: Promise<unknown> = Promise.resolve()
  let disposed = false

  const discard = () => {
    engine?.terminate()
    engine = null
    booting = null
  }

  const boot = (): Promise<EngineProcess> => {
    if (booting) return booting
    if (engine) return Promise.resolve(engine)
    booting = (async () => {
      const process = create(profile)
      engine = process
      process.send('uci')
      await process.await(line => line === 'uciok', engineStartupTimeoutMs(profile), 'uciok')
      process.send('setoption name Threads value 1')
      process.send('setoption name Hash value 16')
      process.send('setoption name MultiPV value 2')
      process.send('setoption name UCI_ShowWDL value false')
      process.lines.length = 0
      process.send('isready')
      await process.await(line => line === 'readyok', engineStartupTimeoutMs(profile), 'readyok')
      return process
    })()
    booting.catch(() => discard())
    return booting
  }

  const run = async (input: Comparison): Promise<PracticeVerdict> => {
    if (disposed) return { kind: 'unknown' }
    try {
      const process = await boot()
      if (disposed) return { kind: 'unknown' }
      const deadline = performance.now() + PRACTICE_JUDGE_CAP_MS
      const grace = input.confirmClose ? Math.min(150, graceMs) : graceMs
      const compare = async (depth: number): Promise<PracticeVerdict> => {
        const budget = input.confirmClose ? Math.floor(deadline - performance.now() - grace) : capMs
        if (budget <= 0 || disposed) return { kind: 'unknown' }
        process.lines.length = 0
        process.send('setoption name MultiPV value 2')
        if (input.confirmClose) process.send('setoption name Clear Hash')
        process.send(buildPositionCommand(input.fen, input.historyMoves, input.rootFen))
        process.send(buildGoCommand('custom', { depth, movetime: budget }, [input.expectedUci, input.attemptUci]))
        await process.await(line => line.startsWith('bestmove '), budget + grace, 'bestmove')
        const minimum = input.confirmClose || input.historyMoves ? depth : 0
        return judgePracticeLines(process.lines, input.expectedUci, input.attemptUci, minimum)
      }
      const initial = await compare(input.depth)
      // At lower depths the order of two nearly equal candidates can flip.
      // Never penalize an incomplete confirmation or relax the grading bar.
      if (input.confirmClose && input.depth < 18 && initial.kind === 'rejected' && initial.quality === 'good') {
        return await compare(18)
      }
      return initial
    } catch {
      discard()
      return { kind: 'unknown' }
    }
  }

  const best = async (input: PracticePosition): Promise<string | null> => {
    if (disposed) return null
    try {
      const process = await boot()
      if (disposed) return null
      process.lines.length = 0
      process.send('setoption name MultiPV value 1')
      process.send('setoption name Clear Hash')
      process.send('isready')
      await process.await(line => line === 'readyok', capMs, 'readyok')
      process.lines.length = 0
      process.send(buildPositionCommand(input.fen, input.historyMoves, input.rootFen))
      process.send(buildGoCommand('custom', { depth: input.depth, movetime: capMs }))
      await process.await(line => line.startsWith('bestmove '), capMs + graceMs, 'bestmove')
      const move = process.lines.find(line => line.startsWith('bestmove '))?.split(' ')[1]
      if (!move) return null
      for (const line of process.lines) {
        const info = parseInfoLine(line)
        if (info && info.depth >= input.depth && !info.scoreBound && info.multipv === 1
          && info.pv[0] === move && typeof scoreToCp(info.cp, info.mate) === 'number') return move
      }
    } catch { discard() }
    return null
  }

  const enqueue = <T>(work: () => Promise<T>) => {
    const next = queue.then(work)
    queue = next.catch(() => undefined)
    return next
  }

  return {
    warm: () => {
      if (!disposed) boot().catch(() => undefined)
    },
    judge: input => enqueue(() => run(input)),
    best: input => enqueue(() => best(input)),
    dispose: () => {
      disposed = true
      discard()
    },
  }
}

import { useCallback, useEffect, useRef, useState } from 'react'
import {
    nativeRuntime,
    detectEngineCapabilities,
    profileById,
    recommendedThreadCount,
    resolveProfile,
    type EngineCapabilities,
    type EngineProfile,
} from '../engine/profiles'
import { createStockfishWorker } from '../engine/stockfishWorker'
import { engineStartupTimeoutMs } from '../engine/engineStartup'
import {
    exactTablebaseMove,
    fetchTablebase,
    isTablebaseEligible,
    type TablebaseResult,
} from '../engine/tablebase'
import type { AiSearchHistory, AiSearchReading } from '../engine/playMode'
import { buildPositionCommand, isUciMove } from '../engine/uci'
import { scoreToCp } from '../engine/analysis'
import { parseInfoLine, type EngineLine } from './useStockfishEngine'

export type AiDifficulty = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8

// Per Stockfish.js docs: UCI_LimitStrength + UCI_Elo (range 1320-3190)
// Skill Level alone is coarser (0-20) so we use Elo for a richer difficulty curve.
// Learner (0) is below that range and is set another way: see LEARNER_DEPTH.
const DIFFICULTY_ELO: Record<Exclude<AiDifficulty, 0>, number> = {
    1: 1320,
    2: 1500,
    3: 1700,
    4: 1900,
    5: 2100,
    6: 2300,
    7: 2600,
    8: 3190,
}

// movetime in ms per difficulty — give easier levels more think time
// so they can choose from more moves (and still not feel instant)
const DIFFICULTY_MOVETIME: Record<AiDifficulty, number> = {
    0: 100,
    1: 200,
    2: 300,
    3: 400,
    4: 500,
    5: 700,
    6: 1000,
    7: 1500,
    8: 2000,
}

/**
 * How much of the clock the opponent leaves untouched for the round trip: the
 * `postMessage` out, the search, the `bestmove` back, and React applying the
 * move. Its own margin rather than Stockfish's `Move Overhead`, because the
 * budget below is computed here -- two mechanisms clipping the same number
 * would just make the sum hard to reason about.
 */
export const AI_MOVE_OVERHEAD_MS = 300
/** Below this there is no search worth running; the engine just moves. */
export const AI_MIN_MOVETIME_MS = 50

export type AiClockReading = {
    /** What the side about to move has left, in milliseconds. */
    whiteMs?: number
    blackMs?: number
    remainingMs: number
    incrementMs: number
}

/**
 * How long the opponent may think about one move.
 *
 * Without a clock this is the difficulty's fixed budget. With one it is a
 * share of what that side has left: Maximum's fixed 2000ms a move would flag
 * a 1+0 game around move thirty.
 *
 * The share is the ordinary sudden-death rule -- a thirtieth of what is left,
 * plus most of the increment -- which decays rather than running out: 2.0s at
 * the start of a 1+0 game, 1.0s at half time, 0.3s with ten seconds left.
 *
 * Maximum is allowed to spend the whole share; one to seven are still capped at
 * their own budget, for the same reason they get one thread. An Elo-capped
 * search does not get better with more time, so a longer think would only make
 * a beginner wait.
 */
export function aiMovetimeMs(difficulty: AiDifficulty, clock?: AiClockReading | null): number {
    const preferred = DIFFICULTY_MOVETIME[difficulty]
    if (!clock) return preferred

    const remaining = Math.max(0, clock.remainingMs)
    const increment = Math.max(0, clock.incrementMs)
    const share = remaining / 30 + increment * 0.8
    const ceiling = difficulty === 8 ? share : Math.min(preferred, share)
    const budget = Math.min(ceiling, Math.max(0, remaining - AI_MOVE_OVERHEAD_MS))

    return Math.max(AI_MIN_MOVETIME_MS, Math.round(budget))
}

/**
 * How often the two weakest levels play something other than the engine's
 * first choice, and how much worse that something may be.
 *
 * The alternative comes from the engine's top four lines, no further below
 * the best than the window allows, not from a random legal move that would
 * hang pieces no 1320 hangs. Stockfish's own strength limit already blunts the
 * lines themselves; this only spreads the choice among them.
 */
const VARIETY: Partial<Record<AiDifficulty, { chance: number; windowCp: number; lines: number }>> = {
    0: { chance: 0.5, windowCp: 350, lines: 4 },
    1: { chance: 0.38, windowCp: 180, lines: 4 },
    2: { chance: 0.20, windowCp: 90, lines: 4 },
}

/** How many lines the opponent searches: enough to choose among at the weakest levels, one otherwise. */
export function aiMultiPv(difficulty: AiDifficulty): number {
    return VARIETY[difficulty]?.lines ?? 1
}

/**
 * How far Learner looks ahead, in plies. Stockfish's strength options bottom
 * out at UCI_Elo 1320, which it treats as Skill Level 0 -- too strong for
 * someone in their first games, the players a free app most has to keep.
 * Lichess's weakest levels cap depth and time the same way. Quiescence search
 * still runs past the cap, so a piece left hanging to a capture is still seen;
 * what goes is any plan.
 *
 * **Measured** (December 2026, Stockfish 19 lite, these exact settings
 * against Beginner's, alternating colours over ten openings): depth 1 with
 * the variety above scored 11.5/50, 23%, about 210 Elo below Beginner. Depth
 * 2 with a 300cp window scored 8/20 (about 70 below), too close to Beginner
 * to be a separate level; depth 1 with a 60% chance and a 400cp window scored
 * 5/30, 17%, and ended games twenty plies sooner -- gifts rather than games.
 */
export const LEARNER_DEPTH = 1

export function nativeClockCommand(fen: string, clock: AiClockReading, elapsed: number) {
    if (clock.whiteMs === undefined || clock.blackMs === undefined || (!nativeRuntime && clock.remainingMs - elapsed < 1000)) return null
    const white = fen.split(' ')[1] === 'w'
    const time = (ms: number, moving: boolean) => Math.max(1, Math.floor(ms - (moving ? elapsed + (nativeRuntime ? 0 : AI_MOVE_OVERHEAD_MS) : 0)))
    const inc = Math.max(0, Math.floor(clock.incrementMs))
    return `go wtime ${time(clock.whiteMs, white)} btime ${time(clock.blackMs, !white)} winc ${inc} binc ${inc}`
}

/** The search request for one opponent move. */
export function aiGoCommand(difficulty: AiDifficulty, movetimeMs: number): string {
    return difficulty === 0
        ? `go depth ${LEARNER_DEPTH} movetime ${movetimeMs}`
        : `go movetime ${movetimeMs}`
}

const EXACT_TABLEBASE_DIFFICULTY: AiDifficulty = 8
const TABLEBASE_AI_TIMEOUT_MS = 2500
const TABLEBASE_AI_ABORT_MESSAGE = 'AI tablebase request aborted.'

export const DIFFICULTY_LABELS: Record<AiDifficulty, string> = {
    0: 'Learner',
    1: 'Beginner',
    2: 'Novice',
    3: 'Club',
    4: 'Intermediate',
    5: 'Advanced',
    6: 'Expert',
    7: 'Master',
    8: 'Maximum',
}

/**
 * The options that set the opponent's strength, and only the ones the engine
 * will read.
 *
 * Stockfish documents that **`UCI_Elo` takes precedence over `Skill Level`**:
 * with `UCI_LimitStrength` on it derives its own internal level from the Elo
 * and the `Skill Level` option is not consulted. So levels below Maximum do
 * not send it: it would be ignored, and would read as a second, disagreeing
 * strength control to anyone in the Engine Lab watching the values.
 *
 * Maximum is the exception and its `Skill Level 20` is load-bearing. It turns
 * `UCI_LimitStrength` *off*, at which point `Skill Level` starts being read
 * again -- and whatever an earlier difficulty left behind would silently
 * weaken the "Maximum" opponent. Sending 20 is what undoes that.
 */
export function aiDifficultyCommands(difficulty: AiDifficulty): string[] {
    if (difficulty === 8) {
        return [
            'setoption name UCI_LimitStrength value false',
            'setoption name Skill Level value 20',
        ]
    }
    // Below the Elo range. UCI_Elo 1320, its floor, is Skill Level 0 inside the
    // engine, so asking for less is a matter of how deep it may look instead:
    // see aiGoCommand.
    if (difficulty === 0) {
        return [
            'setoption name UCI_LimitStrength value false',
            'setoption name Skill Level value 0',
        ]
    }

    return [
        'setoption name UCI_LimitStrength value true',
        `setoption name UCI_Elo value ${DIFFICULTY_ELO[difficulty]}`,
    ]
}

/**
 * How many threads the opponent searches on.
 *
 * One at every difficulty but Maximum, and that is not a compromise: one to
 * seven set `UCI_LimitStrength` with a `UCI_Elo`, and an Elo-capped search does
 * not get stronger with more threads. It would burn eight cores to keep playing
 * like a 1320. Maximum is the setting that turns the limit off, so it is the
 * only one where the cores buy anything: roughly seven times the nodes in the
 * same 2000 ms budget.
 */
export function aiThreadCount(
    profile: EngineProfile,
    capabilities: EngineCapabilities,
    difficulty: AiDifficulty,
): number {
    if (difficulty !== 8) return 1
    return recommendedThreadCount(profile, capabilities)
}

type AiStatus = 'loading' | 'ready' | 'thinking' | 'stopping' | 'error' | 'disabled'
const STOPPED_SEARCH_ACK_TIMEOUT_MS = 10_000

export function consumeStoppedSearchBestMove(pendingStoppedSearches: number): {
    ignore: boolean
    remaining: number
} {
    if (!Number.isFinite(pendingStoppedSearches) || pendingStoppedSearches <= 0) {
        return { ignore: false, remaining: 0 }
    }

    return { ignore: true, remaining: Math.max(0, Math.floor(pendingStoppedSearches) - 1) }
}

export function addStoppedSearchBestMoveAck(pendingStoppedSearches: number): number {
    if (!Number.isFinite(pendingStoppedSearches) || pendingStoppedSearches <= 0) return 1
    return Math.floor(pendingStoppedSearches) + 1
}

/** One of the engine's lines, reduced to what the choice needs. */
export type AiSearchLine = { multipv: number; cp?: number; mate?: number; move: string }

/**
 * The move a weak level actually plays, given the engine's lines and its
 * first choice. Two rolls: whether to vary at all, then which alternative --
 * uniformly among the lines within the window, the best excluded, because
 * the point of the roll is to not play it. Anything above Novice, a search
 * that reported nothing, or a window nothing falls inside, plays the engine
 * move. A mate scores as the sentinel either way, so a line that mates or is
 * mated sits far outside any window on its own.
 */
export function pickVarietyMove(
    difficulty: AiDifficulty,
    lines: AiSearchLine[],
    bestMove: string | null,
    random = Math.random,
): string | null {
    const variety = VARIETY[difficulty]
    if (!variety || !bestMove) return bestMove
    if (random() >= variety.chance) return bestMove

    const scored = lines.flatMap(line => {
        const score = scoreToCp(line.cp, line.mate)
        return typeof score === 'number' && isUciMove(line.move) ? [{ move: line.move, score }] : []
    })
    if (!scored.length) return bestMove
    const top = scored.find(line => line.move === bestMove)?.score
        ?? Math.max(...scored.map(line => line.score))
    const alternatives = scored.filter(line => line.move !== bestMove && line.score >= top - variety.windowCp)
    if (!alternatives.length) return bestMove

    const index = Math.min(alternatives.length - 1, Math.floor(random() * alternatives.length))
    return alternatives[index]!.move
}

/**
 * What the opponent's search says the position is worth once it has played
 * `played`: that move's own line, or the best line when the search reported
 * none for it. The Coach's nudge measures the human's next move from here.
 *
 * Not the best line: at the weak levels the opponent plays a weaker move on
 * purpose, and measuring from the best line credited the human with ground
 * the opponent gave away, so a human who handed it straight back was never
 * told. Learner, which varies most, warned least.
 */
export function readingForPlayedMove(
    lines: AiSearchLine[],
    played: string | null,
): { cp?: number; mate?: number } | null {
    const line = (played ? lines.find(candidate => candidate.move === played) : undefined)
        ?? lines.find(candidate => candidate.multipv === 1)
    return line ? { cp: line.cp, mate: line.mate } : null
}

export function pickExactTablebaseMove(result: TablebaseResult | null): string | null {
    return exactTablebaseMove(result)
}

function abortLinkedController(controller: AbortController, signal?: AbortSignal) {
    const reason = signal?.reason
    controller.abort(reason instanceof Error ? reason : new Error(TABLEBASE_AI_ABORT_MESSAGE))
}

/**
 * The exact move from the Lichess tablebase, or null when there is none to
 * be had in time.
 *
 * `timeoutMs` is how long the opponent may wait for the answer. The caller
 * passes its move budget, so on a bullet clock the lookup can never cost more
 * than the move it is for.
 */
export async function fetchExactTablebaseMove(
    fen: string,
    difficulty: AiDifficulty,
    signal?: AbortSignal,
    timeoutMs = TABLEBASE_AI_TIMEOUT_MS,
): Promise<string | null> {
    if (difficulty !== EXACT_TABLEBASE_DIFFICULTY) return null
    if (!isTablebaseEligible(fen)) return null

    const controller = new AbortController()
    let onAbort: (() => void) | null = null

    if (signal?.aborted) {
        abortLinkedController(controller, signal)
    } else if (signal) {
        onAbort = () => abortLinkedController(controller, signal)
        signal.addEventListener('abort', onAbort, { once: true })
    }

    const timeout = setTimeout(
        () => controller.abort(new Error('AI tablebase request timed out.')),
        Math.min(TABLEBASE_AI_TIMEOUT_MS, Math.max(0, timeoutMs)),
    )
    try {
        return pickExactTablebaseMove(await fetchTablebase(fen, controller.signal))
    } catch {
        return null
    } finally {
        clearTimeout(timeout)
        if (signal && onAbort) signal.removeEventListener('abort', onAbort)
    }
}

export function useAiPlayer(enabled = true, full = false, nativeClock = false, ponder = false) {
    const requestedProfile = full ? 'full-single-cdn' : 'auto'
    const workerRef = useRef<Worker | null>(null)
    const isReadyRef = useRef(false)
    const resolveRef = useRef<((move: string | null) => void) | null>(null)
    const requestTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
    const stopAckTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
    const tablebaseRequestControllerRef = useRef<AbortController | null>(null)
    const ignoredBestMoveCountRef = useRef(0)
    /**
     * The thread count this worker was last told, and how many `readyok`s are
     * still owed before it is safe to search.
     *
     * `setoption name Threads` tears down and rebuilds the engine's thread
     * pool, and on the multi-threaded WASM build a `go` issued in the same tick
     * as that rebuild never answers -- one `go`, no `bestmove`, the engine
     * stuck for good. That is the hang `useStockfishEngine` records; this
     * handshake keeps a search out of that tick.
     */
    const appliedThreadsRef = useRef<number | null>(null)
    const awaitingReadyRef = useRef(0)
    /**
     * Requests parked behind a thread-count handshake, and the generation a
     * cancel bumps so a parked request knows it was overtaken. Parking, rather
     * than resolving null, means every caller -- the hint as well as the AI
     * loop -- gets its search once the handshake finishes.
     */
    const readyWaitersRef = useRef<Array<() => void>>([])
    const cancelGenerationRef = useRef(0)
    /** The lines of the search in flight, newest depth per rank, for the weak levels' choice. */
    const searchLinesRef = useRef<Map<number, EngineLine>>(new Map())
    /** The position that search is of, and what its first line said once it finished. */
    const searchFenRef = useRef<string>('')
    const lastSearchRef = useRef<AiSearchReading | null>(null)
    const [status, setStatus] = useState<AiStatus>('loading')
    const [profileName, setProfileName] = useState('Stockfish')
    /**
     * The build to fall back to when the chosen one will not boot.
     *
     * Analysis without its preferred build is analysis on fewer threads. An
     * opponent without its build is no opponent at all: `requestMove` returns
     * null forever and the game cannot be started.
     *
     * `lite-single-local` is the floor -- no isolation, no pthreads, nothing to
     * fail past -- so a failure there is a real failure and stops here.
     */
    const [failedProfile, setFailedProfile] = useState<'auto' | 'full-single-cdn' | null>(null)
    const fallbackProfileId = failedProfile === requestedProfile ? 'lite-single-local' : null
    const [bootRevision, setBootRevision] = useState(0)
    const [retrying, setRetrying] = useState(false)
    const retryPendingRef = useRef(false)
    /** What the Play panel reports, so "Maximum" can say what it is costing. */
    const [threadCount, setThreadCount] = useState(1)
    const difficultyRef = useRef<AiDifficulty>(4)
    /**
     * The opponent's level, as distinct from whatever a single request asks
     * for. `requestMove` writes `difficultyRef` from its own argument -- a
     * hint asks at 8 -- so that ref cannot answer "how many threads does this
     * game want". This one is written only by `setDifficulty`, which is the
     * reader choosing an opponent.
     */
    const opponentDifficultyRef = useRef<AiDifficulty>(4)

    const clearRequestTimeout = useCallback(() => {
        if (!requestTimeoutRef.current) return
        clearTimeout(requestTimeoutRef.current)
        requestTimeoutRef.current = null
    }, [])

    const clearStopAckTimeout = useCallback(() => {
        if (!stopAckTimeoutRef.current) return
        clearTimeout(stopAckTimeoutRef.current)
        stopAckTimeoutRef.current = null
    }, [])

    const cancelTablebaseRequest = useCallback(() => {
        const controller = tablebaseRequestControllerRef.current
        if (!controller) return
        tablebaseRequestControllerRef.current = null
        controller.abort(new Error(TABLEBASE_AI_ABORT_MESSAGE))
    }, [])

    const releaseStoppedSearch = useCallback(() => {
        ignoredBestMoveCountRef.current = 0
        clearStopAckTimeout()
        if (enabled && workerRef.current && isReadyRef.current) {
            setStatus('ready')
        }
    }, [clearStopAckTimeout, enabled])

    const settleRequest = useCallback((move: string | null) => {
        clearRequestTimeout()
        const resolve = resolveRef.current
        resolveRef.current = null
        resolve?.(move)
    }, [clearRequestTimeout])

    /** Wake whatever was waiting for a handshake; each re-checks the engine for itself. */
    const releaseReadyWaiters = useCallback(() => {
        const waiters = readyWaitersRef.current
        readyWaitersRef.current = []
        for (const waiter of waiters) waiter()
    }, [])

    const finishRequest = useCallback((move: string | null, nextStatus: AiStatus) => {
        settleRequest(move)
        setStatus(nextStatus)
    }, [settleRequest])

    /**
     * Set the opponent's strength, and the thread count that strength wants.
     *
     * Returns whether it is safe to search straight after. It is not when the
     * thread count changed: the pool is being rebuilt, an `isready` is
     * outstanding, and a `go` before its `readyok` is the hang described on
     * `appliedThreadsRef`. The caller waits for `ready` and asks again.
     */
    const applyStrength = useCallback((
        worker: Worker,
        difficulty: AiDifficulty,
        profile: EngineProfile,
        capabilities: EngineCapabilities,
    ): boolean => {
        for (const command of aiDifficultyCommands(difficulty)) {
            worker.postMessage(command)
        }
        // The lines the weakest levels choose among. Unlike Threads this does
        // not rebuild anything, so it needs no handshake of its own.
        worker.postMessage(`setoption name MultiPV value ${aiMultiPv(difficulty)}`)

        /*
         * Threads follow the opponent, not the request.
         *
         * A hint is asked at `HINT_DIFFICULTY`, which is 8, and
         * `aiThreadCount` gives the device's full count at 8 and one thread
         * below it. Following the request would tear down and rebuild the WASM
         * thread pool twice per hint against a weaker opponent; the comment on
         * `shouldApplyRecommendedThreads` records what that costs.
         *
         * Strength is unaffected: what makes a hint full strength is
         * `UCI_LimitStrength` and the Elo, applied above from the requested
         * difficulty. Threads buy nodes, not a higher ceiling -- and a hint
         * that does not rebuild the pool twice arrives sooner than one that
         * searches wider and does.
         */
        const threads = aiThreadCount(profile, capabilities, opponentDifficultyRef.current)
        if (appliedThreadsRef.current === threads) return true

        appliedThreadsRef.current = threads
        worker.postMessage(`setoption name Threads value ${threads}`)
        awaitingReadyRef.current += 1
        isReadyRef.current = false
        setStatus('loading')
        worker.postMessage('isready')
        return false
    }, [])

    // Boot a fresh Stockfish worker for the AI player.
    useEffect(() => {
        let active = true
        let worker: Worker | null = null
        let workerBlobUrl: string | undefined

        if (!enabled) {
            workerRef.current = null
            isReadyRef.current = false
            cancelTablebaseRequest()
            settleRequest(null)
            queueMicrotask(() => {
                if (active) {
                    retryPendingRef.current = false
                    setRetrying(false)
                    setFailedProfile(null)
                    setStatus('disabled')
                }
            })
            return () => {
                active = false
            }
        }

        const capabilities = detectEngineCapabilities()
        const profile = fallbackProfileId
            ? profileById(fallbackProfileId)
            : resolveProfile(requestedProfile, capabilities)

        try {
            const created = createStockfishWorker(profile)
            worker = created.worker
            workerBlobUrl = created.blobUrl
        } catch {
            const canFallBack = profile.source !== 'native' && profile.id !== 'lite-single-local'
            queueMicrotask(() => {
                if (!active) return
                retryPendingRef.current = false
                setRetrying(false)
                setStatus(canFallBack ? 'loading' : 'error')
                if (canFallBack) setFailedProfile(requestedProfile)
            })
            return () => {
                active = false
                if (workerBlobUrl) URL.revokeObjectURL(workerBlobUrl)
            }
        }

        workerRef.current = worker
        if (nativeRuntime) {
            worker.postMessage('setoption name Hash value ' + nativeRuntime.hash)
            worker.postMessage('setoption name Ponder value ' + ponder)
        }
        isReadyRef.current = false
        appliedThreadsRef.current = null
        awaitingReadyRef.current = 0
        queueMicrotask(() => {
            if (active) {
                // Enabling after Analysis or a human game starts from 'disabled'.
                setStatus('loading')
                setProfileName(profile.name)
                setThreadCount(aiThreadCount(profile, capabilities, difficultyRef.current))
            }
        })

        const failWorker = () => {
            retryPendingRef.current = false
            setRetrying(false)
            clearTimeout(startupTimer)
            isReadyRef.current = false
            ignoredBestMoveCountRef.current = 0
            cancelTablebaseRequest()
            clearStopAckTimeout()
            releaseReadyWaiters()
            // 'loading' rather than 'error' when there is somewhere to fall
            // back to: the effect is about to re-run with the simpler build, and
            // reporting a failure the app is in the middle of recovering from
            // puts a red card on screen for as long as a boot takes.
            const canFallBack = profile.source !== 'native' && profile.id !== 'lite-single-local'
            finishRequest(null, canFallBack ? 'loading' : 'error')
            if (workerRef.current === worker) workerRef.current = null
            try {
                worker?.terminate()
            } catch {
                // Ignore shutdown errors from workers that are already gone.
            }
            if (canFallBack) setFailedProfile(requestedProfile)
        }

        worker.onmessage = (event: MessageEvent<unknown>) => {
            if (!active || workerRef.current !== worker) return
            if (typeof event.data !== 'string') return
            const lines = event.data.split(/\r?\n/g).map(line => line.trim()).filter(Boolean)

            for (const line of lines) {
                if (line.startsWith('__BOOT_ERROR__:') || line.startsWith('info string CRITICAL ERROR')) {
                    failWorker()
                    return
                }

                if (line === 'uciok') {
                    worker?.postMessage('isready')
                }

                if (line === 'readyok' && worker) {
                    if (awaitingReadyRef.current > 0) awaitingReadyRef.current -= 1
                    // Re-applied on every handshake, which is cheap and means
                    // the record of what the worker has been told cannot drift
                    // from what it was actually sent.
                    applyStrength(worker, difficultyRef.current, profile, capabilities)
                    if (awaitingReadyRef.current > 0) continue
                    clearTimeout(startupTimer)
                    isReadyRef.current = true
                    retryPendingRef.current = false
                    setRetrying(false)
                    setStatus('ready')
                    releaseReadyWaiters()
                }

                if (line.startsWith('info ') && resolveRef.current) {
                    const parsed = parseInfoLine(line)
                    if (parsed?.pv[0]) {
                        const held = searchLinesRef.current.get(parsed.multipv)
                        if (!held || (parsed.depth >= held.depth && (!parsed.scoreBound || held.scoreBound))) {
                            searchLinesRef.current.set(parsed.multipv, parsed)
                        }
                    }
                }

                if (line.startsWith('bestmove ')) {
                    const stoppedSearchAck = consumeStoppedSearchBestMove(ignoredBestMoveCountRef.current)
                    if (stoppedSearchAck.ignore) {
                        ignoredBestMoveCountRef.current = stoppedSearchAck.remaining
                        if (ignoredBestMoveCountRef.current === 0) {
                            clearStopAckTimeout()
                        }
                        if (!resolveRef.current && workerRef.current && isReadyRef.current) {
                            setStatus('ready')
                        }
                        continue
                    }

                    const parts = line.split(' ')
                    const move = parts[1] ?? null
                    const bestMove = move === '(none)' ? null : move
                    const searchLines = [...searchLinesRef.current.values()]
                        .map(held => ({ multipv: held.multipv, cp: held.cp, mate: held.mate, move: held.pv[0]! }))
                    const played = pickVarietyMove(difficultyRef.current, searchLines, bestMove)
                    // What the position is worth after the move actually
                    // played, by the engine's own account, for the nudge that
                    // compares one search with the next.
                    const matching = [...searchLinesRef.current.values()].find(line => line.pv[0] === played)
                    const reading = matching && !matching.scoreBound ? readingForPlayedMove(searchLines, played) : null
                    lastSearchRef.current = reading
                        ? { fen: searchFenRef.current, cp: reading.cp, mate: reading.mate }
                        : null
                    finishRequest(played, 'ready')
                }
            }
        }

        worker.onerror = () => {
            if (!active || workerRef.current !== worker) return
            failWorker()
        }

        const startupTimer = setTimeout(() => {
            if (active && workerRef.current === worker) failWorker()
        }, engineStartupTimeoutMs(profile))
        worker.postMessage('uci')

        return () => {
            active = false
            clearTimeout(startupTimer)
            try { worker?.postMessage('quit') } catch { /* already gone */ }
            worker?.terminate()
            workerRef.current = null
            isReadyRef.current = false
            ignoredBestMoveCountRef.current = 0
            cancelTablebaseRequest()
            clearStopAckTimeout()
            settleRequest(null)
            releaseReadyWaiters()
            if (workerBlobUrl) URL.revokeObjectURL(workerBlobUrl)
        }
    }, [applyStrength, cancelTablebaseRequest, clearStopAckTimeout, enabled, fallbackProfileId, requestedProfile, ponder, bootRevision, finishRequest, releaseReadyWaiters, settleRequest])

    const setDifficulty = useCallback((difficulty: AiDifficulty) => {
        difficultyRef.current = difficulty
        opponentDifficultyRef.current = difficulty
        const worker = workerRef.current
        if (!worker || !isReadyRef.current) return
        const capabilities = detectEngineCapabilities()
        const profile = fallbackProfileId
            ? profileById(fallbackProfileId)
            : resolveProfile(requestedProfile, capabilities)
        setThreadCount(aiThreadCount(profile, capabilities, difficulty))
        applyStrength(worker, difficulty, profile, capabilities)
    }, [applyStrength, fallbackProfileId, requestedProfile])

    const cancelRequest = useCallback(() => {
        const worker = workerRef.current
        cancelGenerationRef.current += 1
        cancelTablebaseRequest()
        clearRequestTimeout()
        if (resolveRef.current) {
            if (worker) {
                ignoredBestMoveCountRef.current = addStoppedSearchBestMoveAck(ignoredBestMoveCountRef.current)
                setStatus('stopping')
                clearStopAckTimeout()
                stopAckTimeoutRef.current = setTimeout(releaseStoppedSearch, STOPPED_SEARCH_ACK_TIMEOUT_MS)
            }
            try { worker?.postMessage('stop') } catch { /* worker may already be gone */ }
            settleRequest(null)
            return
        }
        if (enabled && worker && isReadyRef.current) setStatus('ready')
    }, [cancelTablebaseRequest, clearRequestTimeout, clearStopAckTimeout, enabled, releaseStoppedSearch, settleRequest])

    // Start over from the chosen engine after terminal failure. A synchronous
    // guard also covers repeated activations before React commits the loading state.
    const retry = useCallback(() => {
        if (!enabled || status !== 'error' || retryPendingRef.current) return
        retryPendingRef.current = true
        setRetrying(true)
        cancelGenerationRef.current += 1
        setStatus('loading')
        setFailedProfile(null)
        setBootRevision(revision => revision + 1)
    }, [enabled, status])

    /** Request the engine to pick a move for the given position.
     *  Returns a promise resolving to a UCI move string (e.g. "e2e4") or null. */
    const requestMove = useCallback(
        (
            fen: string,
            difficulty: AiDifficulty,
            history?: AiSearchHistory,
            clock?: AiClockReading | null,
            hint = false,
        ): Promise<string | null> => {
            if (!enabled) return Promise.resolve(null)

            return (async () => {
                // One budget for the whole move: the tablebase lookup is
                // paid for out of it, and whatever it used comes off the
                // search. Read before the wait, because the clock keeps
                // running through it.
                const budgetMs = aiMovetimeMs(difficulty, clock)
                const startedAt = Date.now()

                cancelTablebaseRequest()
                const tablebaseController = new AbortController()
                tablebaseRequestControllerRef.current = tablebaseController
                const exactMove = nativeRuntime ? null : await fetchExactTablebaseMove(fen, difficulty, tablebaseController.signal, budgetMs)
                if (tablebaseRequestControllerRef.current === tablebaseController) {
                    tablebaseRequestControllerRef.current = null
                }
                if (tablebaseController.signal.aborted) return null
                if (exactMove) return exactMove

                // Learner and Beginner may play as people do (`humanOpponent.ts`).
                // The model picks the move and Stockfish searches only that one,
                // so the clock, a cancel and the reading for the nudge all stay.
                const asked = cancelGenerationRef.current
                const human = !hint && difficulty < 2
                    ? await import('../human/humanOpponent').then(model =>
                        model.humanOpponentMove(fen, difficulty as 0 | 1, history, budgetMs), () => null)
                    : null
                if (asked !== cancelGenerationRef.current) return null

                const worker = workerRef.current
                if (!worker || !isReadyRef.current || resolveRef.current) return null
                if (ignoredBestMoveCountRef.current > 0) return null

                if (difficultyRef.current !== difficulty) {
                    difficultyRef.current = difficulty
                    const capabilities = detectEngineCapabilities()
                    const activeProfile = fallbackProfileId
                        ? profileById(fallbackProfileId)
                        : resolveProfile(requestedProfile, capabilities)
                    setThreadCount(aiThreadCount(activeProfile, capabilities, opponentDifficultyRef.current))
                    // A thread change is not safe to search behind: the pool is
                    // being rebuilt and an isready is outstanding. Wait here for
                    // its readyok rather than handing the caller a null to retry
                    // -- the AI loop did retry, the hint never did.
                    if (!applyStrength(worker, difficulty, activeProfile, capabilities)) {
                        const generation = cancelGenerationRef.current
                        await new Promise<void>(resolve => { readyWaitersRef.current.push(resolve) })
                        if (generation !== cancelGenerationRef.current) return null
                        if (!workerRef.current || !isReadyRef.current || resolveRef.current) return null
                    }
                }

                return new Promise((resolve) => {
                    resolveRef.current = resolve
                    setStatus('thinking')

                    const movetime = Math.max(AI_MIN_MOVETIME_MS, Math.round(budgetMs - (Date.now() - startedAt)))
                    const timedGo = !hint && nativeClock && difficulty === 8 && clock
                        ? nativeClockCommand(fen, clock, Date.now() - startedAt) : null
                    requestTimeoutRef.current = setTimeout(() => {
                        ignoredBestMoveCountRef.current = addStoppedSearchBestMoveAck(ignoredBestMoveCountRef.current)
                        setStatus('stopping')
                        clearStopAckTimeout()
                        stopAckTimeoutRef.current = setTimeout(releaseStoppedSearch, STOPPED_SEARCH_ACK_TIMEOUT_MS)
                        try { worker.postMessage('stop') } catch { /* worker may already be gone */ }
                        settleRequest(null)
                    }, (timedGo ? Math.max(1, (clock?.remainingMs ?? 0) - (Date.now() - startedAt)) : movetime) + 10_000)
                    // With the moves that led here, not just the position: the
                    // engine builds its repetition history from them, and
                    // without it cannot see that a position has occurred before.
                    searchLinesRef.current = new Map()
                    searchFenRef.current = fen
                    const position = buildPositionCommand(fen, history?.moves, history?.rootFen)
                    const go = (timedGo ?? aiGoCommand(difficulty, movetime)) + (human ? ` searchmoves ${human}` : '')
                    if (nativeRuntime && ponder && !hint && difficulty === 8) {
                        worker.postMessage('@play ' + JSON.stringify({ position, go }))
                    } else {
                        worker.postMessage(position)
                        worker.postMessage(go)
                    }
                })
            })()
        },
        [applyStrength, cancelTablebaseRequest, clearStopAckTimeout, enabled, fallbackProfileId, requestedProfile, nativeClock, ponder, releaseStoppedSearch, settleRequest],
    )

    /**
     * The last completed search's reading of its position, from the engine's
     * side. A function rather than state: the caller reads it inside the move
     * loop the moment a move resolves, and a state value would be a render
     * behind.
     */
    const readLastSearch = useCallback((): AiSearchReading | null => lastSearchRef.current, [])

    return { status, requestMove, setDifficulty, cancelRequest, retry,
        retrying, profileName, threadCount, readLastSearch }
}

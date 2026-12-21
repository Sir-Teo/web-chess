import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  nativeRuntime,
  canRunThreads,
  constrainedDevice,
  detectEngineCapabilities,
  profileById,
  recommendedThreadCount,
  resolveProfile,
  type EngineCapabilities,
  type EngineProfile,
  type EngineProfileId,
} from '../engine/profiles'
import { createStockfishWorker } from '../engine/stockfishWorker'
import { engineStartupTimeoutMs } from '../engine/engineStartup'
import { buildAnalyzeCommand, buildNewGameCommands, changedSetOptions, engineOptionValueToString, normalizeUciMoves, optionKey, parseBestMoveLine, parseSetOptionCommand, type AnalyzeMode, type AnalyzePurpose, type AnalyzeRequest, type UciGoLimits } from '../engine/uci'
import { RESUMED_AFTER_CRASH, engineFailureDecision } from '../engine/engineCrash'
import { ENGINE_CONSOLE_LINE_LIMIT, isEngineLabPerftDiagnostic, isUnboundedEngineLabSearch } from '../engine/labProtocol'
import { withBoundedMapEntry } from './cacheLimit'
import { evaluationEngine, type EvaluationEngine } from '../engine/evaluationSource'

type EngineStatus = 'loading' | 'ready' | 'analyzing' | 'unloaded' | 'error' | 'disabled'

type EngineLine = {
  positionCommand?: string
  fen?: string
  searchId?: number
  purpose?: AnalyzePurpose
  mode?: AnalyzeMode
  limits?: UciGoLimits
  /** A restricted root search evaluates these candidates, not the position. */
  searchMoves?: string[]
  engine?: EvaluationEngine
  multipv: number
  depth: number
  seldepth?: number
  cp?: number
  mate?: number
  scoreBound?: 'upperbound' | 'lowerbound'
  wdl?: { w: number; d: number; l: number }
  pv: string[]
  nodes?: number
  nps?: number
  hashfull?: number
  tbhits?: number
  time?: number
}

type EngineOptionType = 'check' | 'spin' | 'string' | 'button' | 'combo'

type EngineOption = {
  name: string
  type: EngineOptionType
  defaultValue?: string
  currentValue?: string
  min?: number
  max?: number
  vars?: string[]
}

type EngineCommandKind = 'uci' | 'isready' | 'go' | 'other'

type SendCommandOptions = {
  stream?: (line: string) => void
  /** Zero disables the timeout. Searches use their UCI limits by default. */
  timeoutMs?: number
}

type QueuedCommand = {
  id: number
  command: string
  firstWord: string
  kind: EngineCommandKind
  stream?: (line: string) => void
  resolve: (lines: string[]) => void
  reject: (error: Error) => void
  /** Only the latest ENGINE_CONSOLE_LINE_LIMIT replies are retained. */
  lines: string[]
  timeoutId?: ReturnType<typeof setTimeout>
  discard?: boolean
  suspension?: 'stopping' | 'paused'
  /** Finished by the `readyok` of an `isready` sent after it; see below. */
  readySentinel?: boolean
}

/**
 * How often parsed engine state reaches React. The engine emits `info` far
 * faster than the UI can usefully render, so lines are collected in a ref and
 * published on this interval instead of per line.
 *
 * There is deliberately only *one* such mirror. A second one held every raw
 * line the worker ever sent, capped at 800, and copied the array into state on
 * the same interval -- so every search re-rendered the whole app twice as often
 * as it needed to, and each line past the cap shifted an 800-element array, for
 * a value no caller read. The Engine Lab console does not use it either: it
 * streams its own output through `sendCommand`'s `stream` option.
 */
const ENGINE_STATE_FLUSH_INTERVAL_MS = 100
const NAVIGATION_ANALYSIS_CACHE_LIMIT = 96
const NO_REPLY_COMMANDS = new Set(['ucinewgame', 'position', 'stop', 'ponderhit', 'quit'])
/**
 * The commands whose reply `isQueuedCommandDone` knows the end of. Anything
 * else -- a typo, a native-only command -- this browser build of Stockfish
 * ignores without a word: there is no "Unknown command" line to wait for. So
 * the console sent "foo", waited fifteen seconds for a reply that could not
 * come, and refused every command meanwhile ("wait for the pending command").
 * Such a command is followed by `isready`; the engine reads its input in
 * order, so the `readyok` means the first one has been dealt with.
 */
const COMMANDS_WITH_A_KNOWN_REPLY = new Set(['uci', 'isready', 'go', 'd', 'eval', 'bench', 'perft'])

type CachedAnalysisResult = {
  lines: Map<number, EngineLine>
  bestMove: string | null
  ponderMove: string | null
}

/**
 * Automatic navigation searches are safe to reuse only when they are finite.
 * A manual Analyze click is deliberately fresh, while infinite analysis has no
 * completed answer to cache. The built UCI commands make the key sensitive to
 * the full position history, search limits, MultiPV, Hash, WDL, and root-move
 * filters instead of treating equal-looking board diagrams as equal searches.
 */
export function reusableAnalysisCacheKey(request: AnalyzeRequest): string | null {
  const isAutomaticNavigation = request.purpose === 'auto' || request.purpose === 'review-ponder'
  if (!isAutomaticNavigation || request.limits?.infinite || request.mode === 'infinite') return null
  const built = buildAnalyzeCommand(request)
  return JSON.stringify([built.position, built.go, built.setOptions])
}

/**
 * Whether a search works through other positions of an imported game while the
 * reader looks at one of them. Its scores are reported, but the lines and best
 * move on screen stay with the position they were found for: publishing these
 * emptied the coach, and once the last one finished nothing filled it again.
 */
export function searchesInBackground(purpose: AnalyzePurpose | undefined): boolean {
  return purpose === 'import-sweep'
}

/**
 * Whether to send the thread count this device is sized for.
 *
 * Only when the worker has not been told one. The recommendation is a
 * *default*: `readyok` arrives after every `isready` and `ucinewgame` sends
 * one, so comparing against the recommended value would re-send it on every
 * new game and import, silently undoing a Threads value set in the Engine Lab.
 *
 * Skipping the resend also avoids a hang. A `setoption name Threads` tears
 * down and rebuilds the pool, and on the multi-threaded WASM build a `go`
 * issued in the same tick as that rebuild never answers -- one `go`, no
 * `bestmove`, the engine stuck on "analyzing" for good. The import path does
 * `ucinewgame` and then queues a 70ms search, which is exactly that tick.
 *
 * A fresh worker starts at its own defaults with an empty record, so the
 * recommendation lands once per worker, which is exactly where it belongs.
 */
export function shouldApplyRecommendedThreads(
  recommended: number,
  appliedThreads: string | undefined,
): boolean {
  if (!Number.isFinite(recommended) || recommended <= 1) return false
  return appliedThreads === undefined
}

/**
 * Whether a search is the kind that should not run while nobody is looking.
 *
 * Only an unbounded one. Stockfish does not become cheap when a browser
 * deprioritises its tab, and an infinite search occupies every configured
 * thread until something stops it -- that is the work worth parking. A finite
 * search ends on its own in seconds, and stopping it costs more than it saves:
 * the game review counts a position as reviewed the moment the engine goes
 * ready, and cannot tell a search that reached its depth from one a tab
 * switch cut off at depth 6, so stopping it would grade positions shallow
 * with nothing to say so -- and the review is precisely the work the reader
 * switched away to let finish. The import sweep has the same shape.
 */
export function suspendsWhileHidden(request: AnalyzeRequest): boolean {
  return Boolean(request.limits?.infinite) || request.mode === 'infinite'
}


function firstWord(input: string): string {
  // UCI accepts tabs as token separators too. Keep the payload unchanged,
  // including option values, while recognizing who owns the replies.
  return input.trim().split(/\s+/, 1)[0] ?? ''
}

function hasNoReply(command: string): boolean {
  return NO_REPLY_COMMANDS.has(firstWord(command))
}

/** Whether a console command has to be ended by a following `isready`. */
export function commandNeedsReadySentinel(command: string): boolean {
  const first = firstWord(command)
  return Boolean(first) && !NO_REPLY_COMMANDS.has(first) && !COMMANDS_WITH_A_KNOWN_REPLY.has(first)
}

function commandKindFromCommand(command: string): EngineCommandKind {
  const fw = firstWord(command)
  if (fw === 'uci') return 'uci'
  if (fw === 'isready') return 'isready'
  if (fw === 'go') return 'go'
  return 'other'
}

export function shouldStopTimedOutSearchCommand(command: string): boolean {
  return firstWord(command) === 'go'
}

function commandKindFromLine(line: string): EngineCommandKind {
  if (line === 'uciok' || line.startsWith('option name ')) return 'uci'
  if (line === 'readyok') return 'isready'
  if (line.startsWith('bestmove ') || line.startsWith('info ')) return 'go'
  return 'other'
}

export function isQueuedCommandDone(item: Pick<QueuedCommand, 'command' | 'kind' | 'firstWord'>, line: string): boolean {
  if (line.startsWith('Unknown command')) return true
  if (item.kind === 'uci' && line === 'uciok') return true
  if (item.kind === 'isready' && line === 'readyok') return true
  // A go command can run perft with parameters in any order. Its terminal
  // count replaces bestmove; the actual reply determines completion.
  if (item.firstWord === 'go' && (line.startsWith('bestmove ') || line.startsWith('Nodes searched:'))) return true
  if (item.firstWord === 'd' && (line.startsWith('Legal uci moves') || line.startsWith('Key is') || line.startsWith('Checkers:'))) {
    return true
  }
  if (item.firstWord === 'eval' && line.startsWith('Final evaluation')) return true
  if ((item.firstWord === 'bench' || item.firstWord === 'perft') && line.startsWith('Nodes/second')) return true
  return false
}

function normalizeWorkerLines(data: string): string[] {
  return data
    .split(/\r?\n/g)
    .map(line => line.trim())
    .filter(Boolean)
}

/**
 * What the Engine Lab says about the engine that is actually running.
 *
 * `fallbackReason` is why the app is not running what it chose, and it is a
 * parameter rather than something this works out because only the boot that
 * failed knows: setting the fallback re-resolves the profile and re-runs the
 * boot effect, whose own message describes the *replacement*, so a build that
 * failed to start would otherwise leave no trace.
 */
export function profileRuntimeMessage(
  selectedProfile: EngineProfileId,
  activeProfile: EngineProfile,
  capabilities: EngineCapabilities,
  fallbackReason?: string | null,
): string {
  if (fallbackReason) return fallbackReason
  if (selectedProfile === 'auto') return activeProfile.description

  const requested = profileById(selectedProfile)
  if (requested.id === activeProfile.id) return activeProfile.description

  if (requested.requiresIsolation && capabilities.appleWebKit) {
    return `Multi-threaded engines are off in Safari and on iPhone and iPad, where they crash. Running ${activeProfile.name} instead.`
  }
  if (requested.requiresIsolation && !canRunThreads(capabilities)) {
    return `${requested.name} needs cross-origin isolation and SharedArrayBuffer. Running ${activeProfile.name} instead.`
  }

  return `Running ${activeProfile.name} instead of ${requested.name}.`
}

function finiteNumber(value: string | undefined): number | undefined {
  if (typeof value !== 'string') return undefined
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : undefined
}

function nonNegativeNumber(value: string | undefined): number | undefined {
  const parsed = finiteNumber(value)
  return typeof parsed === 'number' && parsed >= 0 ? parsed : undefined
}

function positiveNumber(value: string | undefined): number | undefined {
  const parsed = finiteNumber(value)
  return typeof parsed === 'number' && parsed > 0 ? parsed : undefined
}


/**
 * Whether a freshly parsed info line should replace the one already held for
 * its multipv slot.
 *
 * Almost always yes -- later lines are deeper or better informed. The exception
 * is a bound: `score cp 900 lowerbound` means "at least 900", and it arrives
 * from an aspiration re-search *after* the exact line at that depth, so
 * last-line-wins would put an inequality on the eval bar (+3.0 shown as +9.0).
 *
 * A deeper bound still wins, because depth is the stronger signal and a bound
 * at greater depth is the most the engine has said about the position.
 */
export function shouldReplaceLiveLine(
  previous: EngineLine | undefined,
  next: EngineLine,
): boolean {
  if (!previous) return true
  if (!next.scoreBound) return true
  if (previous.scoreBound) return true
  return (next.depth ?? 0) > (previous.depth ?? 0)
}

export function parseInfoLine(line: string): EngineLine | null {
  const parts = line.trim().split(/\s+/)
  if (parts[0] !== 'info') return null

  let depth = 0
  let seldepth: number | undefined
  let multipv = 1
  let cp: number | undefined
  let mate: number | undefined
  let wdl: { w: number; d: number; l: number } | undefined
  let nodes: number | undefined
  let nps: number | undefined
  let hashfull: number | undefined
  let tbhits: number | undefined
  let time: number | undefined
  let scoreBound: 'upperbound' | 'lowerbound' | undefined
  let pv: string[] = []

  for (let i = 1; i < parts.length; i += 1) {
    const part = parts[i]

    if (part === 'depth') depth = nonNegativeNumber(parts[i + 1]) ?? depth
    if (part === 'seldepth') seldepth = nonNegativeNumber(parts[i + 1])
    if (part === 'multipv') multipv = positiveNumber(parts[i + 1]) ?? multipv
    if (part === 'nodes') nodes = nonNegativeNumber(parts[i + 1])
    if (part === 'nps') nps = nonNegativeNumber(parts[i + 1])
    if (part === 'hashfull') hashfull = nonNegativeNumber(parts[i + 1])
    if (part === 'tbhits') tbhits = nonNegativeNumber(parts[i + 1])
    if (part === 'time') time = nonNegativeNumber(parts[i + 1])
    if (part === 'score' && parts[i + 1] === 'cp') cp = finiteNumber(parts[i + 2])
    if (part === 'score' && parts[i + 1] === 'mate') mate = finiteNumber(parts[i + 2])
    if (part === 'upperbound') scoreBound = 'upperbound'
    if (part === 'lowerbound') scoreBound = 'lowerbound'
    if (part === 'wdl') {
      const w = nonNegativeNumber(parts[i + 1])
      const d = nonNegativeNumber(parts[i + 2])
      const l = nonNegativeNumber(parts[i + 3])
      wdl = typeof w === 'number' && typeof d === 'number' && typeof l === 'number'
        ? { w, d, l }
        : undefined
    }
    if (part === 'pv') {
      pv = parts.slice(i + 1)
      break
    }
  }

  if (!pv.length) return null

  return { multipv, depth, seldepth, cp, mate, scoreBound, wdl, pv, nodes, nps, hashfull, tbhits, time }
}

function optionFieldValue(input: string, field: 'default' | 'min' | 'max' | 'var'): string | undefined {
  const match = input.match(new RegExp(`(?:^|\\s)${field}\\s+([^]+?)(?=\\s(?:default|min|max|var)\\s|$)`))
  return match?.[1]?.trim()
}

function optionVarValues(input: string): string[] {
  const values: string[] = []
  const pattern = /(?:^|\s)var\s+([^]+?)(?=\s(?:default|min|max|var)\s|$)/g
  let match: RegExpExecArray | null
  while ((match = pattern.exec(input)) !== null) {
    const value = match[1]?.trim()
    if (value) values.push(value)
  }
  return values
}

export function parseOptionLine(line: string): EngineOption | null {
  if (!line.startsWith('option name ')) return null

  const typeToken = ' type '
  const typeIndex = line.indexOf(typeToken)
  if (typeIndex < 0) return null

  const name = line.slice('option name '.length, typeIndex).trim()
  const rest = line.slice(typeIndex + typeToken.length)
  const [typeRaw] = rest.split(' ')
  const type = typeRaw as EngineOptionType
  if (!['check', 'spin', 'string', 'button', 'combo'].includes(type)) return null

  const min = optionFieldValue(rest, 'min')
  const max = optionFieldValue(rest, 'max')
  const defaultValue = optionFieldValue(rest, 'default')
  const vars = type === 'combo' ? optionVarValues(rest) : undefined

  return {
    name,
    type,
    defaultValue,
    currentValue: defaultValue,
    min: min ? Number(min) : undefined,
    max: max ? Number(max) : undefined,
    vars,
  }
}

/**
 * `onLines` hears each published set of lines in the same tick React is given
 * them, so state a caller derives from them lands in one render. Deriving it in
 * an effect rendered the whole app a second time for every update.
 */
export function useStockfishEngine(
  selectedProfile: EngineProfileId = 'auto',
  enabled = true,
  onLines?: (lines: ReadonlyMap<number, EngineLine>) => void,
) {
  const onLinesRef = useRef(onLines)
  useEffect(() => { onLinesRef.current = onLines }, [onLines])
  const workerRef = useRef<Worker | null>(null)
  const [released, setReleased] = useState(false)
  const [retryCount, setRetryCount] = useState(0)
  /**
   * Automatic restarts after a crash mid-search. A caller that owns a search
   * the engine was running when it died (a review, an import sweep) watches
   * this to ask it again; the reader's own analysis is resumed here.
   */
  const [engineRestarts, setEngineRestarts] = useState(0)
  /** Restarts since the engine last finished a search; see `engineFailureDecision`. */
  const crashRestartsRef = useRef(0)
  /** What the last crash said, kept through the restart's boot, which resets the message. */
  const crashNoticeRef = useRef<string | null>(null)
  const releasedRef = useRef(false)
  const wakeAnalyzeRef = useRef<AnalyzeRequest | null>(null)
  const preserveReadingsOnBootRef = useRef(false)
  const isReadyRef = useRef(false)
  const pendingAnalyzeRef = useRef<AnalyzeRequest | null>(null)
  const currentAnalysisRequestRef = useRef<AnalyzeRequest | null>(null)
  /**
   * The newest search that was active or requested while the page was hidden.
   * Stockfish does not become cheap when a browser deprioritises its tab: an
   * infinite search can still occupy every configured worker thread. Keep one
   * request (last request wins), stop off-screen work, and restart it when the
   * reader returns.
   */
  const visibilityResumeRequestRef = useRef<AnalyzeRequest | null>(null)
  const isSearchingRef = useRef(false)
  const stopRequestedRef = useRef(false)
  const currentAnalysisFenRef = useRef<string>('')
  const currentAnalysisPurposeRef = useRef<AnalyzePurpose | undefined>(undefined)
  const currentAnalysisModeRef = useRef<AnalyzeMode | undefined>(undefined)
  const currentAnalysisLimitsRef = useRef<UciGoLimits | undefined>(undefined)
  const currentAnalysisSearchMovesRef = useRef<string[]>([])
  const currentSearchIdRef = useRef<number>(0)
  const newGamePendingRef = useRef(false)
  const commandQueueRef = useRef<QueuedCommand[]>([])
  // Console work owns the worker too, but its position and scores do not
  // belong to the board. Keep its replies separate until completion/stop.
  const rawWorkRef = useRef<QueuedCommand | null>(null)
  const nextCommandIdRef = useRef(0)
  const bootSessionRef = useRef(0)
  const liveLinesMapRef = useRef<Map<number, EngineLine>>(new Map())
  const analysisCacheRef = useRef<Map<string, CachedAnalysisResult>>(new Map())
  const currentAnalysisCacheKeyRef = useRef<string | null>(null)
  /**
   * What this worker has already been told each option is. Per worker, because
   * a replacement starts at its own defaults; see `changedSetOptions` for why
   * re-sending an unchanged value is not free.
   */
  const appliedOptionsRef = useRef<Map<string, string>>(new Map())
  const linesMapFlushTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const capabilities = useMemo<EngineCapabilities>(() => detectEngineCapabilities(), [])
  const [fallbackOverride, setFallbackOverride] = useState<{
    selected: EngineProfileId
    profile: Exclude<EngineProfileId, 'auto'>
    /** Why, kept so the replacement's boot can still say it. */
    reason: string
  } | null>(null)

  const [status, setStatus] = useState<EngineStatus>('loading')
  const [engineName, setEngineName] = useState('Stockfish')
  const [lastBestMove, setLastBestMove] = useState<string | null>(null)
  const [lastBestMoveFen, setLastBestMoveFen] = useState<string | null>(null)
  const [lastPonderMove, setLastPonderMove] = useState<string | null>(null)
  const [lastPonderMoveFen, setLastPonderMoveFen] = useState<string | null>(null)
  const [activeGoCommand, setActiveGoCommand] = useState<string>('')
  /**
   * What the running search is for, as state so the page can tell a search
   * the reader can stop from background work it should not offer to stop.
   * Set when a search starts and not cleared when it ends: it is read only
   * while `status` is 'analyzing'. A console `go` has no purpose.
   */
  const [activePurpose, setActivePurpose] = useState<AnalyzePurpose | undefined>(undefined)
  const [queueLength, setQueueLength] = useState(0)
  const [consoleSearchPaused, setConsoleSearchPaused] = useState(false)
  const [linesMap, setLinesMap] = useState<Map<number, EngineLine>>(new Map())
  const [options, setOptions] = useState<EngineOption[]>([])
  const [activeProfile, setActiveProfile] = useState<EngineProfile>(() => resolveProfile(selectedProfile, capabilities))
  const [profileMessage, setProfileMessage] = useState<string>('')

  const loadEngine = useCallback(() => {
    if (!enabled || !releasedRef.current) return
    releasedRef.current = false
    preserveReadingsOnBootRef.current = true
    setReleased(false)
    setStatus('loading')
  }, [enabled])

  const retryEngine = useCallback(() => {
    if (!enabled || status !== 'error') return false
    // A retry replaces the failed worker, without replaying its console work
    // or a discarded threat/review request. The caller can requeue auto analysis.
    wakeAnalyzeRef.current = null
    visibilityResumeRequestRef.current = null
    preserveReadingsOnBootRef.current = true
    crashRestartsRef.current = 0
    setStatus('loading')
    setRetryCount(value => value + 1)
    return true
  }, [enabled, status])

  const releaseEngine = useCallback(() => {
    if (!enabled || !workerRef.current || !isReadyRef.current
      || isSearchingRef.current || commandQueueRef.current.length || pendingAnalyzeRef.current) return false
    // Block automatic requests immediately. The worker effect then terminates
    // the WASM worker and its thread pool, while keeping the displayed readings.
    releasedRef.current = true
    visibilityResumeRequestRef.current = null
    currentAnalysisRequestRef.current = null
    wakeAnalyzeRef.current = null
    setReleased(true)
    setStatus('unloaded')
    return true
  }, [enabled])

  const resolvedProfile = useMemo(
    () =>
      resolveProfile(
        fallbackOverride?.selected === selectedProfile ? fallbackOverride.profile : selectedProfile,
        capabilities,
      ),
    [capabilities, fallbackOverride, selectedProfile],
  )

  /**
   * Why the running engine is not the one that was asked for, or null when it
   * is. Cleared by choosing a different profile, which is a fresh request.
   */
  const activeFallbackReason = fallbackOverride?.selected === selectedProfile ? fallbackOverride.reason : null

  const send = useCallback((command: string) => {
    workerRef.current?.postMessage(command)
  }, [])

  const clearLinesMapFlushTimer = useCallback(() => {
    if (!linesMapFlushTimerRef.current) return
    clearTimeout(linesMapFlushTimerRef.current)
    linesMapFlushTimerRef.current = null
  }, [])

  const publishLinesMap = useCallback(() => {
    const lines = new Map(liveLinesMapRef.current)
    if (!searchesInBackground(currentAnalysisPurposeRef.current)) setLinesMap(lines)
    // With another search waiting, these lines are cleared before anyone sees
    // them. Reporting them graded the game again on every step through it.
    if (!pendingAnalyzeRef.current) onLinesRef.current?.(lines)
  }, [])

  const flushLinesMap = useCallback(() => {
    clearLinesMapFlushTimer()
    publishLinesMap()
  }, [clearLinesMapFlushTimer, publishLinesMap])

  const scheduleLinesMapFlush = useCallback(() => {
    if (linesMapFlushTimerRef.current) return
    linesMapFlushTimerRef.current = setTimeout(() => {
      linesMapFlushTimerRef.current = null
      publishLinesMap()
    }, constrainedDevice(capabilities) ? 200 : ENGINE_STATE_FLUSH_INTERVAL_MS)
  }, [capabilities, publishLinesMap])

  const resetLinesMap = useCallback(() => {
    clearLinesMapFlushTimer()
    liveLinesMapRef.current = new Map()
    setLinesMap(new Map())
  }, [clearLinesMapFlushTimer])

  const rejectQueuedCommands = useCallback((message: string) => {
    const queue = commandQueueRef.current
    for (const item of queue) {
      if (item.timeoutId) clearTimeout(item.timeoutId)
      item.reject(new Error(message))
    }
    commandQueueRef.current = []
    rawWorkRef.current = null
    setConsoleSearchPaused(false)
    setQueueLength(0)
  }, [])

  const finishQueuedCommand = useCallback((item: QueuedCommand) => {
    const queue = commandQueueRef.current
    const index = queue.indexOf(item)
    if (index < 0) return
    queue.splice(index, 1)
    if (item.timeoutId) clearTimeout(item.timeoutId)
    setQueueLength(queue.length)
    if (!item.discard) item.resolve(item.lines)
  }, [])

  const cancelPerftDiagnostic = useCallback(() => {
    const item = rawWorkRef.current
    if (!item || !isEngineLabPerftDiagnostic(item.command)) return false
    // Native perft does not poll Stop, so release its worker instead of waiting
    // indefinitely for an acknowledgement. Loading again starts a fresh session.
    releasedRef.current = true
    visibilityResumeRequestRef.current = null
    currentAnalysisRequestRef.current = null
    pendingAnalyzeRef.current = null
    wakeAnalyzeRef.current = null
    setReleased(true)
    setStatus('unloaded')
    const message = '[app] Perft canceled; engine released. Load engine to continue. Console position and session-only options reset on reload.'
    item.lines.push(message)
    if (item.lines.length > ENGINE_CONSOLE_LINE_LIMIT) item.lines.splice(0, item.lines.length - ENGINE_CONSOLE_LINE_LIMIT)
    item.stream?.(message)
    finishQueuedCommand(item)
    rawWorkRef.current = null
    return true
  }, [finishQueuedCommand])

  // A hidden console command keeps its queue entry and stream callback. Stop,
  // a board search or a new game cancels that reservation before doing new work.
  const cancelConsoleSuspension = useCallback(() => {
    const item = rawWorkRef.current
    if (!item?.suspension) return false
    const wasPaused = item.suspension === 'paused'
    item.suspension = undefined
    setConsoleSearchPaused(false)
    if (wasPaused) {
      finishQueuedCommand(item)
      rawWorkRef.current = null
      setActiveGoCommand('')
      setStatus(value => value === 'error' ? value : 'ready')
    }
    return wasPaused
  }, [finishQueuedCommand])

  const resumeConsoleSearch = useCallback(() => {
    const item = rawWorkRef.current
    if (item?.suspension !== 'paused' || !isReadyRef.current || document.visibilityState === 'hidden') return
    item.suspension = undefined
    isSearchingRef.current = true
    stopRequestedRef.current = false
    setConsoleSearchPaused(false)
    send(item.command)
  }, [send])

  const dispatchQueuedLine = useCallback((line: string) => {
    const queue = commandQueueRef.current
    if (!queue.length) return

    const lineKind = commandKindFromLine(line)
    let queueIndex = -1

    if (queue[0] && queue[0].firstWord !== 'bench' && queue[0].firstWord !== 'perft') {
      queueIndex = queue.findIndex(item => {
        if (item.kind === lineKind) return true
        if (lineKind !== 'other') return false
        return ['d', 'eval', 'bench', 'perft', 'compiler', 'flip'].includes(item.firstWord)
      })
    }

    if (queueIndex < 0) {
      const firstItem = queue[0]
      const firstItemConsumesSearchOutput =
        firstItem?.kind === 'go' || firstItem?.firstWord === 'bench' || firstItem?.firstWord === 'perft'
      if (lineKind === 'go' && !firstItemConsumesSearchOutput) return
      queueIndex = 0
    }
    const item = queue[queueIndex]
    if (!item) return

    // The sentinel's own reply is not the command's: end it without printing it.
    if (item.readySentinel && line === 'readyok') {
      finishQueuedCommand(item)
      return
    }

    item.lines.push(line)
    if (item.lines.length > ENGINE_CONSOLE_LINE_LIMIT) item.lines.splice(0, item.lines.length - ENGINE_CONSOLE_LINE_LIMIT)
    item.stream?.(line)

    if (!isQueuedCommandDone(item, line)) return
    if (item.suspension === 'stopping') return
    finishQueuedCommand(item)
  }, [finishQueuedCommand])

  /**
   * Record that the engine has been told an option's value, wherever the
   * command came from. The map is what `changedSetOptions` reads before every
   * search, and the option list is what the Engine Lab's controls display, so
   * both have to move together or one of them describes an engine that no
   * longer exists.
   */
  const recordSentOption = useCallback((name: string, value: string) => {
    const key = optionKey(name)
    appliedOptionsRef.current.set(key, value)
    setOptions((previous) =>
      previous.map((option) =>
        optionKey(option.name) === key ? { ...option, currentValue: value } : option,
      ),
    )
  }, [])

  const rawSearch = useRef(false)
  const sendRaw = useCallback(
    (command: string) => {
      const trimmed = command.trim()
      if (!trimmed) return
      // The Engine Lab console can set an option behind this hook's back, and
      // the engine remembers what it was told whoever told it. Record the value
      // so the next search re-sends only what actually differs; a `setoption`
      // that cannot be read is treated as "anything may have changed", which
      // costs one transposition table and never a wrong skip.
      if (firstWord(trimmed) === 'setoption') {
        // Engine Lab options extend beyond the request fields used in the
        // automatic-search cache key. Any manual option mutation invalidates
        // those answers rather than presenting analysis produced under a
        // different engine configuration.
        analysisCacheRef.current = new Map()
        currentAnalysisCacheKeyRef.current = null
        const parsed = parseSetOptionCommand(trimmed)
        if (parsed?.value !== undefined) recordSentOption(parsed.name, parsed.value)
        else if (!parsed) appliedOptionsRef.current.clear()
      }
      if (firstWord(trimmed) === 'go') rawSearch.current = true
      send(trimmed)
    },
    [recordSentOption, send],
  )

  const sendNewGameSync = useCallback(() => {
    isReadyRef.current = false
    setStatus((value) => (value === 'error' ? value : 'loading'))
    for (const command of buildNewGameCommands()) {
      sendRaw(command)
    }
  }, [sendRaw])

  const sendCommand = useCallback(
    (command: string, options?: SendCommandOptions): Promise<string[]> => {
      const trimmed = command.trim()
      if (!trimmed) return Promise.resolve([])
      if (releasedRef.current) return Promise.reject(new Error('Load the engine before sending console commands. Its console position and session options reset when reloaded.'))
      if (!workerRef.current) return Promise.reject(new Error('Engine worker is not available.'))
      if (trimmed === 'stop' && (cancelConsoleSuspension() || cancelPerftDiagnostic())) return Promise.resolve([])
      if (trimmed !== 'stop') {
        if (!isReadyRef.current) return Promise.reject(new Error('Wait for the engine to finish starting before sending commands.'))
        if (isSearchingRef.current || commandQueueRef.current.length) {
          return Promise.reject(new Error('Stop the active search or wait for the pending command before sending another command.'))
        }
      }

      // Through `sendRaw`, not `send`: this is the path the Engine Lab console
      // takes, and a `setoption` typed there has to reach the applied-options
      // record. It did not, which is what the comment on `sendRaw` promised.
      if (hasNoReply(trimmed)) {
        if (trimmed === 'stop' && isSearchingRef.current) {
          if (!stopRequestedRef.current) sendRaw(trimmed)
          stopRequestedRef.current = true
          return Promise.resolve([])
        }
        sendRaw(trimmed)
        return Promise.resolve([])
      }

      return new Promise((resolve, reject) => {
        const id = ++nextCommandIdRef.current
        const first = firstWord(trimmed)
        const unbounded = first === 'go' && isUnboundedEngineLabSearch(trimmed)
        // A depth/node search can legitimately take hours; movetime can also
        // exceed 90 seconds. Let Stockfish enforce these limits and complete
        // with bestmove, while preserving Stop and explicit caller deadlines.
        const timeoutMs =
          options?.timeoutMs ?? (first === 'go' ? 0 : first === 'bench' || first === 'perft' ? 90_000 : 15_000)

        const readySentinel = commandNeedsReadySentinel(trimmed)
        const item: QueuedCommand = {
          id,
          command: trimmed,
          firstWord: first,
          kind: readySentinel ? 'isready' : commandKindFromCommand(trimmed),
          stream: options?.stream,
          resolve,
          reject,
          lines: [],
          readySentinel,
        }

        if (timeoutMs > 0) item.timeoutId = setTimeout(() => {
          const queue = commandQueueRef.current
          const idx = queue.findIndex(entry => entry.id === id)
          const wasPaused = item.suspension === 'paused'
          if (idx >= 0) {
            queue.splice(idx, 1)
            item.suspension = undefined
            if (wasPaused) {
              rawWorkRef.current = null
              setConsoleSearchPaused(false)
              setActiveGoCommand('')
              setStatus(value => value === 'error' ? value : 'ready')
            } else if (shouldStopTimedOutSearchCommand(trimmed)) {
              stopRequestedRef.current = true
              send('stop')
            }
          }
          setQueueLength(queue.length)
          const stopSuffix = wasPaused ? ' Canceled the paused search.'
            : shouldStopTimedOutSearchCommand(trimmed) ? ' Sent "stop" to cancel the search.' : ''
          reject(new Error(`Timed out waiting for response to "${trimmed}".${stopSuffix}`))
        }, timeoutMs)

        commandQueueRef.current = [...commandQueueRef.current, item]
        setQueueLength(commandQueueRef.current.length)
        if (first === 'go') {
          rawWorkRef.current = item
          isSearchingRef.current = true
          stopRequestedRef.current = false
          currentAnalysisRequestRef.current = null
          visibilityResumeRequestRef.current = null
          currentAnalysisCacheKeyRef.current = null
          setActiveGoCommand(trimmed)
          setActivePurpose(undefined)
          setStatus('analyzing')
          if (unbounded && document.visibilityState === 'hidden') {
            item.suspension = 'paused'
            isSearchingRef.current = false
            setConsoleSearchPaused(true)
            return
          }
        }
        sendRaw(trimmed)
        if (readySentinel) send('isready')
      })
    },
    [cancelConsoleSuspension, cancelPerftDiagnostic, send, sendRaw],
  )

  const setOption = useCallback(
    (name: string, value?: string | number | boolean, awaitReady = false) => {
      analysisCacheRef.current = new Map()
      currentAnalysisCacheKeyRef.current = null
      const normalized = value === undefined ? undefined : engineOptionValueToString(value)
      const command = `setoption name ${name}${normalized === undefined ? '' : ` value ${normalized}`}`
      if (isReadyRef.current && (awaitReady || optionKey(name) === 'threads')) {
        // Lab mutations finish before another control can reconfigure the worker.
        // Startup and managed search batches own their own ordering.
        void sendCommand(command).catch(error => {
          setProfileMessage(error instanceof Error ? error.message : String(error))
        })
        return
      }
      if (normalized === undefined) {
        send(command)
        return
      }
      recordSentOption(name, normalized)
      send(command)
    },
    [recordSentOption, send, sendCommand],
  )

  const positionCommandRef = useRef<string | undefined>(undefined)
  const startAnalysis = useCallback(
    (request: AnalyzeRequest) => {
      pendingAnalyzeRef.current = null
      wakeAnalyzeRef.current = null
      currentAnalysisRequestRef.current = request
      const built = buildAnalyzeCommand(request)
      if (nativeRuntime) {
        if (rawSearch.current) {
          send('ucinewgame')
          rawSearch.current = false
        }
        // The Lab can adjust strength and search semantics. A managed search
        // must explicitly unwind those changes before looking up a result.
        const defaults = {
          'Skill Level': 20, UCI_LimitStrength: false, nodestime: 0, Ponder: false,
          'Move Overhead': 10, Syzygy50MoveRule: true, SyzygyProbeDepth: 1, SyzygyProbeLimit: 7,
        }
        for (const [name, value] of Object.entries(defaults)) {
          const current = appliedOptionsRef.current.get(optionKey(name))
          if (current !== undefined && current !== String(value)) setOption(name, value)
        }
        for (const option of built.setOptions) {
          if (option.name === 'Hash') option.value = Math.min(Number(option.value), nativeRuntime.hash)
        }
      }
      const searchMoves = normalizeUciMoves(request.searchMoves)
      currentAnalysisSearchMovesRef.current = searchMoves
      const searchId = currentSearchIdRef.current + 1
      currentSearchIdRef.current = searchId

      const cacheKey = reusableAnalysisCacheKey(request)
      const cached = cacheKey ? analysisCacheRef.current.get(cacheKey) : undefined
      if (cacheKey && cached) {
        // Touch the entry so the bounded map evicts genuinely cold positions.
        analysisCacheRef.current = withBoundedMapEntry(
          analysisCacheRef.current,
          cacheKey,
          cached,
          NAVIGATION_ANALYSIS_CACHE_LIMIT,
        )
        const restoredLines = new Map(
          [...cached.lines].map(([multipv, line]) => [multipv, {
            ...line,
            fen: request.fen,
            searchId,
            purpose: request.purpose,
            mode: request.mode,
            limits: request.limits,
            searchMoves,
          }]),
        )
        clearLinesMapFlushTimer()
        liveLinesMapRef.current = restoredLines
        setLinesMap(new Map(restoredLines))
        setLastBestMove(cached.bestMove)
        setLastBestMoveFen(cached.bestMove ? request.fen : null)
        setLastPonderMove(cached.ponderMove)
        setLastPonderMoveFen(cached.ponderMove ? request.fen : null)
        currentAnalysisFenRef.current = request.fen
        currentAnalysisPurposeRef.current = request.purpose
        currentAnalysisModeRef.current = request.mode
        currentAnalysisLimitsRef.current = request.limits
        currentAnalysisCacheKeyRef.current = null
        isSearchingRef.current = false
        stopRequestedRef.current = false
        setActiveGoCommand('')
        setStatus((value) => (value === 'error' ? value : 'ready'))
        return
      }

      setStatus('analyzing')
      setActivePurpose(request.purpose)
      if (searchesInBackground(request.purpose)) {
        clearLinesMapFlushTimer()
        liveLinesMapRef.current = new Map()
      } else {
        resetLinesMap()
        setLastBestMove(null)
        setLastBestMoveFen(null)
        setLastPonderMove(null)
        setLastPonderMoveFen(null)
      }
      currentAnalysisFenRef.current = request.fen
      currentAnalysisPurposeRef.current = request.purpose
      currentAnalysisModeRef.current = request.mode
      currentAnalysisLimitsRef.current = request.limits
      setActiveGoCommand(built.go)

      // A Chess960 Lab command must not change the encoding of a standard game.
      if (appliedOptionsRef.current.get(optionKey('UCI_Chess960'))?.toLowerCase() === 'true') {
        setOption('UCI_Chess960', false)
      }
      for (const option of changedSetOptions(built.setOptions, appliedOptionsRef.current)) {
        setOption(option.name, option.value)
      }
      // Assign after changing options: `setOption` invalidates an in-flight
      // cache candidate so a Lab mutation cannot file a mixed-config search.
      currentAnalysisCacheKeyRef.current = cacheKey
      positionCommandRef.current = built.position
      send(built.position)
      send(built.go)
      isSearchingRef.current = true
      stopRequestedRef.current = false
    },
    [clearLinesMapFlushTimer, resetLinesMap, send, setOption],
  )

  const flushPendingAnalyze = useCallback(() => {
    if (!isReadyRef.current) return

    const pending = pendingAnalyzeRef.current
    if (!pending) return

    // A reload can finish after its tab was hidden. Preserve the request for
    // visibility restoration instead of starting an unseen infinite search.
    if (document.visibilityState === 'hidden' && suspendsWhileHidden(pending)) {
      visibilityResumeRequestRef.current = pending
      pendingAnalyzeRef.current = null
      wakeAnalyzeRef.current = null
      return
    }

    if (isSearchingRef.current) {
      if (!stopRequestedRef.current) {
        send('stop')
        stopRequestedRef.current = true
      }
      return
    }

    startAnalysis(pending)
  }, [send, startAnalysis])

  const analyze = useCallback(
    (request: AnalyzeRequest) => {
      if (!enabled) return
      if (releasedRef.current) {
        // Navigation and background work respect an explicit release. Manual
        // analysis and a requested threat probe carry their position through boot.
        if (request.purpose !== 'manual' && request.purpose !== 'threat') return
        // Retained completion markers cannot finish the new probe before boot.
        if (request.purpose === 'threat') setLastBestMoveFen(null)
        wakeAnalyzeRef.current = request
        loadEngine()
        return
      }
      cancelConsoleSuspension()
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden' && suspendsWhileHidden(request)) {
        visibilityResumeRequestRef.current = request
        pendingAnalyzeRef.current = null
        if (isSearchingRef.current && !stopRequestedRef.current) {
          send('stop')
          stopRequestedRef.current = true
        }
        return
      }
      visibilityResumeRequestRef.current = null
      pendingAnalyzeRef.current = request
      if (wakeAnalyzeRef.current) wakeAnalyzeRef.current = request
      flushPendingAnalyze()
    },
    [cancelConsoleSuspension, enabled, flushPendingAnalyze, loadEngine, send],
  )

  const stop = useCallback(() => {
    cancelConsoleSuspension()
    visibilityResumeRequestRef.current = null
    pendingAnalyzeRef.current = null
    wakeAnalyzeRef.current = null
    if (cancelPerftDiagnostic()) return
    if (!enabled) {
      setStatus('disabled')
      return
    }
    if (releasedRef.current) {
      setStatus('unloaded')
      return
    }
    if (isSearchingRef.current) {
      if (!stopRequestedRef.current) {
        send('stop')
        stopRequestedRef.current = true
      }
      return
    }
    setStatus((value) => {
      if (value === 'error') return value
      return isReadyRef.current ? 'ready' : value
    })
  }, [cancelConsoleSuspension, cancelPerftDiagnostic, enabled, send])

  const newGame = useCallback(() => {
    cancelConsoleSuspension()
    visibilityResumeRequestRef.current = null
    pendingAnalyzeRef.current = null
    wakeAnalyzeRef.current = null
    currentAnalysisRequestRef.current = null
    resetLinesMap()
    setLastBestMove(null)
    setLastBestMoveFen(null)
    setLastPonderMove(null)
    setLastPonderMoveFen(null)

    if (!enabled || releasedRef.current) {
      newGamePendingRef.current = false
      setStatus(enabled ? 'unloaded' : 'disabled')
      return
    }

    if (isSearchingRef.current) {
      newGamePendingRef.current = true
      if (!stopRequestedRef.current) {
        sendRaw('stop')
        stopRequestedRef.current = true
      }
      return
    }

    sendNewGameSync()
  }, [cancelConsoleSuspension, enabled, resetLinesMap, sendNewGameSync, sendRaw])

  useEffect(() => {
    if (!enabled || typeof document === 'undefined') return

    const handleVisibilityChange = () => {
      if (releasedRef.current) return
      const rawWork = rawWorkRef.current
      if (rawWork && isUnboundedEngineLabSearch(rawWork.command)) {
        if (document.visibilityState === 'hidden') {
          if (isSearchingRef.current && !stopRequestedRef.current) {
            rawWork.suspension = 'stopping'
            send('stop')
            stopRequestedRef.current = true
          }
          return
        } else if (rawWork.suspension) {
          resumeConsoleSearch()
          return
        }
      }
      if (document.visibilityState === 'hidden') {
        const requestToResume = pendingAnalyzeRef.current
          ?? (isSearchingRef.current ? currentAnalysisRequestRef.current : null)
        // A finite search is left to finish; see suspendsWhileHidden.
        if (!requestToResume || !suspendsWhileHidden(requestToResume)) return

        visibilityResumeRequestRef.current = requestToResume
        pendingAnalyzeRef.current = null
        if (isSearchingRef.current && !stopRequestedRef.current) {
          send('stop')
          stopRequestedRef.current = true
        }
        return
      }

      const requestToResume = visibilityResumeRequestRef.current
      if (!requestToResume) return
      visibilityResumeRequestRef.current = null
      pendingAnalyzeRef.current = requestToResume
      flushPendingAnalyze()
    }

    document.addEventListener('visibilitychange', handleVisibilityChange)
    handleVisibilityChange()
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange)
  }, [enabled, flushPendingAnalyze, resumeConsoleSearch, send])

  useEffect(() => {
    bootSessionRef.current += 1
    const currentSession = bootSessionRef.current
    const profile = resolvedProfile
    let worker: Worker | null = null
    let workerBlobUrl: string | undefined

    if (!enabled || released) {
      workerRef.current = null
      isReadyRef.current = false
      isSearchingRef.current = false
      stopRequestedRef.current = false
      pendingAnalyzeRef.current = null
      currentAnalysisRequestRef.current = null
      visibilityResumeRequestRef.current = null
      currentAnalysisCacheKeyRef.current = null
      analysisCacheRef.current = new Map()
      newGamePendingRef.current = false
      commandQueueRef.current = []
      appliedOptionsRef.current = new Map()
      wakeAnalyzeRef.current = null
      preserveReadingsOnBootRef.current = false
      queueMicrotask(() => {
        if (currentSession !== bootSessionRef.current) return
        setStatus(enabled ? 'unloaded' : 'disabled')
        if (!enabled) {
          resetLinesMap()
          setLastBestMove(null)
          setLastBestMoveFen(null)
          setLastPonderMove(null)
          setLastPonderMoveFen(null)
        }
        setOptions([])
        setActiveGoCommand('')
        setQueueLength(0)
      })
      return
    }

    const applyFallback = (reason: string, pendingRequest = pendingAnalyzeRef.current ?? visibilityResumeRequestRef.current) => {
      if (profile.source !== 'native' && profile.id !== 'lite-single-local') {
        // A requested Analyze/Auto pass waiting for startup still belongs to
        // the reader. Carry its exact request into the replacement handshake.
        // Other workflows handle their own failure/cancellation state.
        if (pendingRequest?.purpose === 'manual' || pendingRequest?.purpose === 'auto') {
          wakeAnalyzeRef.current = pendingRequest
        }
        const fallback = resolveProfile(profile.id === 'full-multi-cdn' ? 'full-single-cdn' : 'lite-single-local', capabilities)
        const message = `${reason} Falling back to ${fallback.name}.`
        setFallbackOverride({
          selected: selectedProfile,
          profile: fallback.id,
          reason: message,
        })
        setActiveProfile(fallback)
        setProfileMessage(message)
      } else {
        setProfileMessage(reason)
      }
    }

    const failWorker = (reason: string, queueMessage: string) => {
      const pendingRequest = pendingAnalyzeRef.current ?? visibilityResumeRequestRef.current
      clearTimeout(startupTimer)
      isReadyRef.current = false
      isSearchingRef.current = false
      stopRequestedRef.current = false
      pendingAnalyzeRef.current = null
      newGamePendingRef.current = false
      setActiveGoCommand('')
      setStatus('error')
      rejectQueuedCommands(queueMessage)
      if (workerRef.current === worker) workerRef.current = null
      try {
        worker?.terminate()
      } catch {
        // Ignore shutdown errors from workers that are already gone.
      }
      applyFallback(reason, pendingRequest)
    }

    // Whether this worker answered `readyok`. A failure after that is a crash
    // while running, not a failure to start.
    let booted = false

    /**
     * The worker died. Before `readyok` that is a failure to start, handled as
     * it always was. After it, the engine is restarted once, keeping its
     * readings, and the reader's own analysis is asked again; a review or an
     * import sweep asks its own position again when `engineRestarts` moves.
     * Console commands still waiting are refused with `queueMessage`, the same
     * text a failed engine refuses them with.
     */
    const crashWorker = (raw: string, queueMessage: string, failure: () => void) => {
      const decision = engineFailureDecision({
        profileName: profile.name,
        raw,
        booted,
        restartsUsed: crashRestartsRef.current,
      })
      if (!decision.restart) {
        failure()
        return
      }
      // Only a search that was running, or waiting its turn, is asked again:
      // not one that had finished, and not the console's own work. And only a
      // reading of the board: the threat question is answered as interrupted,
      // and a review or a sweep re-queues its own position.
      const interrupted = pendingAnalyzeRef.current
        ?? (isSearchingRef.current && !rawWorkRef.current ? currentAnalysisRequestRef.current : null)
      crashRestartsRef.current += 1
      clearTimeout(startupTimer)
      isReadyRef.current = false
      isSearchingRef.current = false
      stopRequestedRef.current = false
      pendingAnalyzeRef.current = null
      newGamePendingRef.current = false
      rejectQueuedCommands(queueMessage)
      if (workerRef.current === worker) workerRef.current = null
      try {
        worker?.terminate()
      } catch {
        // Ignore shutdown errors from workers that are already gone.
      }
      wakeAnalyzeRef.current = interrupted?.purpose && RESUMED_AFTER_CRASH.has(interrupted.purpose) ? interrupted : null
      visibilityResumeRequestRef.current = null
      preserveReadingsOnBootRef.current = true
      setActiveGoCommand('')
      crashNoticeRef.current = decision.message
      setProfileMessage(decision.message)
      setStatus('loading')
      setEngineRestarts(value => value + 1)
      setRetryCount(value => value + 1)
    }

    try {
      const created = createStockfishWorker(profile)
      worker = created.worker
      workerBlobUrl = created.blobUrl
    } catch (error) {
      const message =
        error instanceof Error ? error.message : `Unknown worker boot error while loading ${profile.name}.`
      queueMicrotask(() => {
        if (currentSession !== bootSessionRef.current) return
        setStatus('error')
        applyFallback(`Failed to start ${profile.name}: ${message}.`)
      })
      return () => {
        if (workerBlobUrl) URL.revokeObjectURL(workerBlobUrl)
      }
    }

    if (!worker) {
      return () => {
        if (workerBlobUrl) URL.revokeObjectURL(workerBlobUrl)
      }
    }

    workerRef.current = worker
    isReadyRef.current = false
    isSearchingRef.current = false
    stopRequestedRef.current = false
    pendingAnalyzeRef.current = wakeAnalyzeRef.current
    const preserveReadings = preserveReadingsOnBootRef.current
    currentAnalysisRequestRef.current = null
    visibilityResumeRequestRef.current = null
    currentAnalysisCacheKeyRef.current = null
    analysisCacheRef.current = new Map()
    currentSearchIdRef.current = 0
    commandQueueRef.current = []
    appliedOptionsRef.current = new Map()

    queueMicrotask(() => {
      if (currentSession !== bootSessionRef.current) return
      setStatus('loading')
      if (!preserveReadings) resetLinesMap()
      setOptions([])
      setEngineName('Stockfish')
      if (!preserveReadings) {
        setLastBestMove(null)
        setLastBestMoveFen(null)
        setLastPonderMove(null)
        setLastPonderMoveFen(null)
      }
      setActiveGoCommand('')
      setQueueLength(0)
      setActiveProfile(profile)
      const runtimeMessage = profileRuntimeMessage(selectedProfile, profile, capabilities, activeFallbackReason)
      const crashNotice = crashNoticeRef.current
      crashNoticeRef.current = null
      setProfileMessage(crashNotice ? [crashNotice, runtimeMessage].filter(Boolean).join(' ') : runtimeMessage)
    })

    let source = evaluationEngine(profile, 'Stockfish')
    worker.onmessage = (event: MessageEvent<unknown>) => {
      if (currentSession !== bootSessionRef.current || workerRef.current !== worker) return
      if (typeof event.data !== 'string') return
      const lines = normalizeWorkerLines(event.data)
      for (const line of lines) {
        const rawWork = rawWorkRef.current
        dispatchQueuedLine(line)

        if (line.startsWith('info string CRITICAL ERROR')) {
          const detail = line.split('Reason: ').at(-1) ?? line
          const message = `Stockfish rejected the command. ${detail}`
          // Stockfish exits immediately. Never replay a rejected command.
          pendingAnalyzeRef.current = null
          currentAnalysisRequestRef.current = null
          visibilityResumeRequestRef.current = null
          rejectQueuedCommands(message)
          worker?.terminate()
          workerRef.current = null
          clearTimeout(startupTimer)
          isReadyRef.current = false
          isSearchingRef.current = false
          preserveReadingsOnBootRef.current = true
          crashNoticeRef.current = message
          setActiveGoCommand('')
          setProfileMessage(message)
          setStatus('loading')
          setRetryCount(value => value + 1)
          return
        }

        if (line.startsWith('__BOOT_ERROR__:')) {
          const message = line.replace('__BOOT_ERROR__:', '').trim()
          const queueMessage = booted ? `${profile.name} stopped while searching.` : `Engine bootstrap failed for ${profile.name}.`
          crashWorker(message, queueMessage, () => failWorker(
            engineFailureDecision({ profileName: profile.name, raw: message, booted, restartsUsed: crashRestartsRef.current }).message,
            queueMessage,
          ))
          return
        }

        if (rawWork) {
          // Capture ownership before resolving the command. A managed search
          // may start below, but this reply still belongs to the console.
          if (isQueuedCommandDone(rawWork, line)) {
            if (rawWork.suspension === 'stopping') {
              isSearchingRef.current = false
              stopRequestedRef.current = false
              rawWork.suspension = 'paused'
              setConsoleSearchPaused(true)
              resumeConsoleSearch()
              continue
            }
            rawWorkRef.current = null
            isSearchingRef.current = false
            stopRequestedRef.current = false
            setActiveGoCommand('')
            if (newGamePendingRef.current) {
              newGamePendingRef.current = false
              sendNewGameSync()
            } else if (pendingAnalyzeRef.current) {
              flushPendingAnalyze()
            } else {
              setStatus(value => value === 'error' ? value : 'ready')
            }
          }
          continue
        }

        if (line.startsWith('id name ')) {
          const name = line.replace('id name ', '').trim()
          source = evaluationEngine(profile, name)
          setEngineName(name)
        }

        if (line.startsWith('option name ')) {
          const option = parseOptionLine(line)
          if (option) {
            setOptions((previous) => {
              if (previous.some((item) => item.name === option.name)) return previous
              return [...previous, option]
            })
          }
        }

        if (line === 'uciok') {
          // Configure the worker before advertising readiness. Overlapping a
          // new Threads command with initial setup can stall native pthreads.
          if (shouldApplyRecommendedThreads(
            recommendedThreadCount(profile, capabilities),
            appliedOptionsRef.current.get(optionKey('Threads')),
          )) {
            setOption('Threads', recommendedThreadCount(profile, capabilities))
          }
          send('isready')
        }

        if (line === 'readyok') {
          clearTimeout(startupTimer)
          booted = true
          isReadyRef.current = true
          // A failed preferred boot can create a fallback worker. Retain the
          // old readings through that replacement until startup succeeds.
          preserveReadingsOnBootRef.current = false
          setStatus((value) => (value === 'error' ? value : isSearchingRef.current ? 'analyzing' : 'ready'))
          flushPendingAnalyze()
        }

        if (line.startsWith('info ')) {
          if (!isSearchingRef.current) continue
          if (pendingAnalyzeRef.current && pendingAnalyzeRef.current.fen !== currentAnalysisFenRef.current) continue

          const parsed = parseInfoLine(line)
          if (!parsed) continue

          const heldLine = liveLinesMapRef.current.get(parsed.multipv)
          const heldThisSearch = heldLine?.searchId === currentSearchIdRef.current
          if (heldThisSearch && !shouldReplaceLiveLine(heldLine, parsed)) continue

          liveLinesMapRef.current.set(parsed.multipv, {
            ...parsed,
            fen: currentAnalysisFenRef.current,
            positionCommand: positionCommandRef.current,
            searchId: currentSearchIdRef.current,
            purpose: currentAnalysisPurposeRef.current,
            mode: currentAnalysisModeRef.current,
            limits: currentAnalysisLimitsRef.current,
            searchMoves: currentAnalysisSearchMovesRef.current,
            engine: source,
          })
          scheduleLinesMapFlush()
        }

        if (line.startsWith('bestmove ')) {
          if (!isSearchingRef.current) continue
          flushLinesMap()
          const parsed = parseBestMoveLine(line)
          const searchWasStopped = stopRequestedRef.current
          const cacheKey = currentAnalysisCacheKeyRef.current
          if (!searchWasStopped && cacheKey) {
            analysisCacheRef.current = withBoundedMapEntry(
              analysisCacheRef.current,
              cacheKey,
              {
                lines: new Map(liveLinesMapRef.current),
                bestMove: parsed?.bestMove ?? null,
                ponderMove: parsed?.ponderMove ?? null,
              },
              NAVIGATION_ANALYSIS_CACHE_LIMIT,
            )
          }
          currentAnalysisCacheKeyRef.current = null
          // A search finished: whatever crashed before, this engine works.
          crashRestartsRef.current = 0
          if (!searchesInBackground(currentAnalysisPurposeRef.current)) {
            setLastBestMove(parsed?.bestMove ?? null)
            setLastBestMoveFen(parsed?.bestMove ? currentAnalysisFenRef.current : null)
            setLastPonderMove(parsed?.ponderMove ?? null)
            setLastPonderMoveFen(parsed?.ponderMove ? currentAnalysisFenRef.current : null)
          }
          isSearchingRef.current = false
          stopRequestedRef.current = false

          const sentNewGameSync = newGamePendingRef.current
          if (sentNewGameSync) {
            newGamePendingRef.current = false
            sendNewGameSync()
          }

          if (sentNewGameSync) {
            setActiveGoCommand('')
            continue
          }

          if (pendingAnalyzeRef.current) {
            setActiveGoCommand('')
            flushPendingAnalyze()
            continue
          }

          setActiveGoCommand('')
          setStatus((value) => (value === 'error' ? value : 'ready'))
        }
      }
    }

    worker.onerror = (event) => {
      if (currentSession !== bootSessionRef.current) return
      const message = event.message || 'Unknown worker error.'
      // The browser's messages usually end in a full stop of their own, and
      // two of them read as a typo.
      const punctuated = /[.!?]$/.test(message) ? message : `${message}.`
      const queueMessage = `Engine worker error while running ${profile.name}: ${message}`
      crashWorker(message, queueMessage, () => failWorker(
        booted
          ? engineFailureDecision({ profileName: profile.name, raw: message, booted, restartsUsed: crashRestartsRef.current }).message
          : `Engine worker error while running ${profile.name}: ${punctuated}`,
        queueMessage,
      ))
    }

    const startupTimer = setTimeout(() => {
      if (currentSession !== bootSessionRef.current || workerRef.current !== worker) return
      failWorker(
        `${profile.name} did not finish starting. Check your connection, then retry the engine.`,
        'Engine startup timed out.',
      )
    }, engineStartupTimeoutMs(profile))
    send('uci')

    return () => {
      clearTimeout(startupTimer)
      try {
        worker.postMessage('quit')
      } catch {
        // Ignore shutdown errors from workers that are already gone.
      }
      worker.terminate()
      workerRef.current = null
      isReadyRef.current = false
      isSearchingRef.current = false
      stopRequestedRef.current = false
      pendingAnalyzeRef.current = null
      currentAnalysisRequestRef.current = null
      visibilityResumeRequestRef.current = null
      currentAnalysisCacheKeyRef.current = null
      analysisCacheRef.current = new Map()
      newGamePendingRef.current = false
      clearLinesMapFlushTimer()
      rejectQueuedCommands('Engine worker terminated.')
      if (workerBlobUrl) URL.revokeObjectURL(workerBlobUrl)
    }
  }, [
    activeFallbackReason,
    capabilities,
    clearLinesMapFlushTimer,
    dispatchQueuedLine,
    enabled,
    flushLinesMap,
    flushPendingAnalyze,
    rejectQueuedCommands,
    released,
    retryCount,
    resumeConsoleSearch,
    resetLinesMap,
    resolvedProfile,
    scheduleLinesMapFlush,
    selectedProfile,
    send,
    sendNewGameSync,
    setOption,
  ])

  const lines = useMemo(
    () =>
      [...linesMap.values()].sort((a, b) => {
        if (a.multipv !== b.multipv) return a.multipv - b.multipv
        return b.depth - a.depth
      }),
    [linesMap],
  )

  return {
    status,
    engineName,
    options,
    lines,
    lastBestMove,
    lastBestMoveFen,
    lastPonderMove,
    lastPonderMoveFen,
    activeGoCommand,
    activePurpose,
    queueLength,
    consoleSearchPaused,
    capabilities,
    activeProfile,
    /**
     * The profile the engine boots with when it is next enabled, which
     * `activeProfile` only becomes once it has. What a prefetch fetches.
     */
    resolvedProfile,
    profileMessage,
    releaseEngine,
    loadEngine,
    retryEngine,
    retryCount,
    engineRestarts,
    analyze,
    sendRaw,
    sendCommand,
    newGame,
    stop,
    setOption,
  }
}

export type { EngineLine, EngineOption, EngineStatus }

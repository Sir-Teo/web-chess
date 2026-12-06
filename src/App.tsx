import { Chess, DEFAULT_POSITION, type Move, type Square } from 'chess.js'
import { Suspense, lazy, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type SyntheticEvent } from 'react'
import { flushSync } from 'react-dom'
import type { PieceDropHandlerArgs } from 'react-chessboard'
import { BoardCanvas } from './components/BoardCanvas'
import { PinnedReviewBoard } from './components/PinnedReviewBoard'
import { formatDiagnostics, serviceWorkerState, storageState } from './engine/diagnostics'
import { COACH_NOTE_LABELS, coachNotes as readCoachNotes, countCoachNotes, type CoachNote } from './engine/coachNotes'
import { GradingMethod } from './components/GradingMethod'
import { formatReviewSearch, summarizeReviewSearch } from './engine/reviewSearchSummary'
import {
  LICHESS_OAUTH_CHANNEL, LichessLoginError, exchangeLichessCode, lichessAuthorizeUrl, lichessRedirectUri,
  pkceChallenge, randomUrlSafe, readCallbackMessage, revokeLichessToken,
} from './engine/lichessOAuth'
import { EngineDetails } from './components/EngineDetails'
import { EngineConsoleOutput } from './components/EngineConsoleOutput'
import { keepFocusedControlVisible, revealInViewport } from './components/keepFocusedControlVisible'
import {
  buildWdlSeries,
  buildWinrateSeries,
  buildReviewRows,
  MIN_REVIEW_GRADING_DEPTH,
  formatCompactWhitePovEvaluation,
  describeAdvantage,
  whiteScoreEstimate,
  describeReviewScope,
  normalizeWhitePovCp,
  normalizeWhitePovMate,
  filterReviewRowsByPhase,
  filterReviewRowsBySide,
  formatWhitePovEvaluation,
  pvToSan,
  pvLineMoves,
  type PvMove,
  scoreToCp,
  rankCriticalMoments,
  summarizeAccuracy,
  summarizeReview,
  uciToSan,
  type EvalSnapshot,
  type ReviewLabel,
  type ReviewRow,
  type ReviewSideFilter,
  recordEvaluation,
  engineLineToSnapshot,
  terminalSnapshotForFen,
  reportedCentipawnLoss,
} from './engine/analysis'
import { historicalSampleGames, type HistoricalSampleGame, type HistoricalSampleFormat } from './assets/historicalSamples'
import {
  cloudEvalToSnapshot,
  cloudLineToSideToMoveScore,
} from './engine/cloudEval'
import { shouldFetchCloudEvaluation } from './engine/cloudEvalPolicy'
import {
  fetchOpeningExplorer,
  getCachedOpeningExplorer,
  hasOpeningExplorerAuthToken,
  openingExplorerGameCount,
  openingMoveGameCount,
  openingMoveActionLabel,
  shouldContinueOpeningBookLine,
  type OpeningDatabaseSource,
  type OpeningSpeed,
} from './engine/openingExplorer'
import { parseCandidateMoveInput, describeBestMove } from './engine/candidateMoves'
import { parseSetOptionCommand, type AnalyzeMode, type UciGoLimits } from './engine/uci'
import { exportAnnotatedPgn, flattenPgnMainLine, parsePgnMoveTree, pgnImportUserErrorMessage } from './engine/pgn'
import { APP_PLACEHOLDER_HEADERS } from './engine/pgnPlaceholders'
import { pgnDownloadFilename } from './engine/pgnFilename'
import { formatLocalDate } from './engine/localDate'
import { type LibraryGame, extractLibraryMetadata, suggestGameName } from './engine/gameLibrary'
import { libraryStorageIsDurable } from './engine/gameLibraryStorage'
import { narrativeTagToneClass, narrativeTags } from './engine/narrativeTags'
import type { ReviewPhaseFilter } from './engine/analysis'
import { reviewImpactLabel } from './engine/reviewImpact'
import { isReviewFault, reviewFaultPosition, reviewFaults, stepToReviewFault } from './engine/reviewNavigation'
import { normalizeSpinOptionInput } from './engine/options'
import { topArrowColor } from './engine/arrowColors'
import { bestMoveLabel, moveNumberPrefix, ponderMoveLabel } from './engine/moveLabels'
import {
  countLabel,
  engineTelemetryLabel,
  formatAccuracyValue,
  formatCentipawnLossValue,
  formatCloudNodes,
  knownPgnHeader,
  percentage,
} from './engine/panelReadings'
import { REVIEW_LABELS } from './engine/reviewLabels'
import { LazyDialogBoundary } from './components/LazyDialogBoundary'
import { PhaseAccuracy } from './components/PhaseAccuracy'
import {
  type AutoSavedGame,
  type AutoSavedPlay,
  type AutoSaveRevision,
  type AutoSaveWriteResult,
  autoSaveDelayMs,
  clearAutoSavedGame,
  readAutoSavedGame,
  writeAutoSavedGame,
} from './engine/autoSave'
import { AutoSaveRecoveryDialog } from './components/AutoSaveRecoveryDialog'
import { AutoSaveStatus } from './components/AutoSaveStatus'
import { AnalysisGuide, GraphEstimateGuide } from './components/AnalysisGuide'
import { type LibraryWriteResult, useGameLibrary } from './hooks/useGameLibrary'
import { FEN_PARSE_ERROR, validateFenForAnalysis } from './engine/fen'
import { buildImportSweepTargets, countImportSweepCandidates, type ImportSweepTarget } from './engine/importSweep'
import { type BatchReviewTarget, planBatchReview } from './engine/batchReview'
import { planReviewPool } from './engine/reviewPool'
import { runReviewPool, type ReviewPoolRun } from './engine/reviewPoolRunner'
import {
  normalizeOptionalIntegerInput,
  normalizeRequiredIntegerInput,
  optionalIntegerInputToNullable,
  parseIntegerInputValue,
  type NumericInputValue,
} from './engine/numericInput'
import { engineProfiles, type EngineProfileId } from './engine/profiles'
import { evaluationEngine, evaluationSourceLabel, sameEvaluationEngine } from './engine/evaluationSource'
import { createReviewSession, recordReviewResult, snapshotReviewSession, type ReviewSession, type ReviewSnapshot } from './engine/reviewSession'
import { exportReviewPgn } from './engine/reviewPgn'
import { restoreSavedReview, reviewLineKey, type SavedReview } from './engine/savedReviews'
import { SavedReviews } from './components/SavedReviews'
import { fetchSamplePgn } from './engine/samplePgn'
import { buildFenShareUrl, hashCarriesShare, parseFenShareHash } from './engine/shareLink'
import { hashCarriesArchiveLink, parseArchiveLinkHash, type ArchiveLink } from './engine/archiveLink'
import { MAX_SHARED_GAME_CHARS, buildGameShareUrl, parseGameShareHash, replaySharedGame } from './engine/shareGame'
import { clearSharedRecovery, recordSharedRecovery, shouldResumeSharedRecovery } from './engine/sharedRecovery'
import { nullMoveProbe } from './engine/threats'
import {
  tablebaseMoveActionLabel,
  tablebaseMoveSummary,
  tablebaseSummary,
} from './engine/tablebaseLabels'
import { boardKeyboardDestination, isBoardSquare } from './engine/boardAccessibility'
import { BOARD_A11Y_SYNC_MAX_RETRIES, syncRenderedBoardAccessibility } from './components/boardAccessibilitySync'
import { isBoardInputLocked, isPromotionMove } from './engine/boardInput'
import { boardSizing, isLandscapePhoneViewport, isMobileViewport } from './engine/boardSizing'
import { maximumSidePanelWidth, resizeSidePanel, sidePanelSizing, type PanelWidths } from './engine/panelSizing'
import {
  applyPremove,
  canPremove,
  isPremoveablePiece,
  premoveFromSquares,
  type Premove,
} from './engine/premove'
import { moveSoundFor } from './engine/moveSound'
import { spokenMove } from './engine/spokenMove'
import { gameTreeCursor, hasSiblingVariations, siblingVariation } from './engine/moveTree'
import { chessComPositionUrl, lichessAnalysisUrl } from './engine/externalLinks'
import { BOARD_THEMES, boardThemeById } from './engine/boardThemes'
import {
  clockMsAfterMove,
  createClock,
  flagPgnResult,
  flagResultLabel,
  moveEndedGame,
  moveMade,
  msUntilLowTime,
  remainingMs,
  pauseClock,
  settleFlag,
  startSide,
  timeControlPresetById,
  timeControlTag,
  type ClockState,
} from './engine/chessClock'
import { describeGameEnd, describeGameEndFromPath, gameResultScore } from './engine/gameEnd'
import { describeCaptures, materialAdvantageLabel, materialBalance, type MaterialMove } from './engine/material'
import { hasMatingMaterial } from './engine/matingMaterial'
import {
  resignDisabledReason,
  resignPgnResult,
  resignResultLabel,
  resigningSide,
  type ResignedBy,
} from './engine/resignation'
import { ChessClock } from './components/ChessClock'
import {
  MARK_COLORS,
  hasSquareMarks,
  markColorForModifiers,
  toggleSquareMark,
  type SquareMarks,
} from './engine/boardMarks'
import {
  type DrawnArrow,
  resolveTouchDraw,
  squareAtPoint,
  toggleDrawnArrow,
} from './engine/touchDraw'
import { coachReadingSource, describeCoachDepth, isExactTablebaseCoachMove, selectCoachBestMove, selectCoachLineSource } from './engine/coach'
import { isReviewPracticeAnswer } from './engine/reviewPractice'
import {
  type DrillLine,
  drillProgress,
  drillUnavailableReason,
  expectedDrillMove,
  isDrillTurn,
  judgeDrillMove,
  opponentMovesFrom,
} from './engine/lineDrill'
import { ENGINE_CONSOLE_LINE_LIMIT, engineLabCommandBlockMessage, engineLabCommandSafetyMessage, engineLabSpinOptionValue, normalizeEngineLabCommand } from './engine/labCommands'
import { aiSearchHistory, defaultOrientationForGameMode, describePlayEngine, hintDisabledReason, sideToMoveColor, takebackDisabledReason, takebackPlyCount, judgeMoveBetweenSearches, type AiSearchReading, type MoveJudgement } from './engine/playMode'
import { useStockfishEngine } from './hooks/useStockfishEngine'
import { DIFFICULTY_LABELS, useAiPlayer, type AiDifficulty } from './hooks/useAiPlayer'
import { sameNodeList, useGameTree, type GameNode } from './hooks/useGameTree'
import { useOpening, useOpeningBook } from './hooks/useOpening'
import { scheduleRevealRetries } from './hooks/revealRetries'
import { useCloudEvaluation } from './hooks/useCloudEvaluation'
import { useOpeningExplorer } from './hooks/useOpeningExplorer'
import { useTablebase } from './hooks/useTablebase'
import {
  CLOCK_INCREMENT_BOUNDS,
  CLOCK_TIME_BOUNDS,
  DEFAULT_PERSISTED_SETTINGS,
  LIMIT_NODES_BOUNDS,
  MATE_TARGET_BOUNDS,
  MOVES_TO_GO_BOUNDS,
  OPENING_SOURCES,
  OPENING_SPEEDS,
  QUICK_MOVETIME_BOUNDS,
  defaultHashMb,
  defaultMultiPv,
  loadPersistedSettings,
  persistSettings,
  type AnalysisExperience,
  type AnalysisTab,
  type AnalyzePresetId,
  type OpeningRatingPresetId,
  type WorkspaceMode,
  type ThemePreference,
  resolveTheme,
} from './engine/appSettings'
import { ANALYSIS_SETTINGS_STORAGE_KEY } from './storageKeys'
import type { GameMode, PlayerColor } from './components/NewGameDialog'
import { SIDE_CHOICES, resolveSideChoice, type SideChoice } from './engine/sideChoice'
import { WatchControls } from './components/WatchControls'
import { AI_SPEED_MS, AUTOPLAY_MS, type AiSpeed } from './components/aiSpeed'
import { WdlBar } from './components/WdlBar'
import { HorizontalWdlBar } from './components/HorizontalWdlBar'
import { EngineOptionControl } from './components/EngineOptionControl'
import { MoveListTree } from './components/MoveListTree'
import { MoveEntry } from './components/MoveEntry'
import { ReviewMoveList } from './components/ReviewMoveList'
import { MoveTimesGraph, WdlProgressGraph, WinrateGraph } from './components/TrendGraph'
import { buildMoveTimeSeries, formatMoveTime, parseTimeControlTag } from './engine/moveTimes'
import { useElementHeight } from './hooks/useElementWidth'
import { useModalFocus } from './hooks/useModalFocus'
import { useDisarmAfter } from './hooks/useDisarmAfter'
import { useMoveSound } from './hooks/useMoveSound'
import { IconClock, IconBot, IconDraw, IconBarChart, IconSearch, IconSwords, IconAlert, IconKing, IconRefresh, IconFlag, IconFlip, IconDownload, IconClipboard, IconUsers, IconZap, IconSettings, IconPlay, IconStop, IconTrendingUp, IconChevronLeft, IconChevronRight } from './components/icons'
import { isCompositionKey, isPlainShortcut, isTypingTarget } from './components/shortcutKeys'
import { CommandPaletteDialog } from './components/CommandPaletteDialog'
import type { Command } from './components/commandPalette'
import { COMMAND_PALETTE_ARIA_KEYSHORTCUTS, commandPaletteShortcutLabel, isCommandPaletteChord } from './components/commandPalette'
import './App.css'

const NewGameDialog = lazy(() =>
  import('./components/NewGameDialog').then(module => ({ default: module.NewGameDialog })),
)
const PgnDialog = lazy(() =>
  import('./components/PgnDialog').then(module => ({ default: module.PgnDialog })),
)
/** Long enough that a fast sequence of moves writes once, not per move. */
const AUTO_SAVE_DEBOUNCE_MS = 700
const ENGINE_CONSOLE_DOWNLOAD_ERROR = 'The console output could not be downloaded. Try Copy or select the output manually.'

const LibraryDialog = lazy(() =>
  import('./components/LibraryDialog').then(module => ({ default: module.LibraryDialog })),
)

type Orientation = 'white' | 'black'
type SampleLibraryFilter = 'all' | HistoricalSampleFormat
type PromotionPiece = 'q' | 'r' | 'b' | 'n'
type PendingPromotion = { from: Square; to: Square }
type ImportSweepProgress = { done: number; total: number; sampledFrom?: number }
type ReviewPracticeState = {
  beforeFen: string
  /** The node the exercise began from -- on the game, which is where Done goes back to. */
  beforeNodeId: string
  expectedUci: string
  expectedSan: string
  moveLabel: string
  attempts: number
  hintRequested: boolean
  status: 'ready' | 'retry' | 'correct'
  solvedFen?: string
}

// Classic scrollbars take layout width from the stacked mobile layout; overlay
// scrollbars (every touch browser) take none. Measured once — it is a property
// of the browser, not of the page.
let cachedScrollbarWidth: number | null = null
const measureScrollbarWidth = () => {
  if (cachedScrollbarWidth !== null) return cachedScrollbarWidth
  const probe = document.createElement('div')
  probe.style.cssText = 'position:absolute;top:-9999px;width:100px;height:100px;overflow:scroll'
  document.body.append(probe)
  cachedScrollbarWidth = probe.offsetWidth - probe.clientWidth
  probe.remove()
  return cachedScrollbarWidth
}

const readViewport = () => ({
  width: window.innerWidth,
  height: window.innerHeight,
  rem: parseFloat(getComputedStyle(document.documentElement).fontSize) || 16,
  scrollbar: measureScrollbarWidth(),
})

const LIGHT_SCHEME_QUERY = '(prefers-color-scheme: light)'
const readSystemPrefersLight = () => typeof window !== 'undefined' && Boolean(window.matchMedia?.(LIGHT_SCHEME_QUERY).matches)
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)'
const readReducedMotion = () => typeof window !== 'undefined' && Boolean(window.matchMedia?.(REDUCED_MOTION_QUERY).matches)

const LICHESS_TOKEN_PAGE_URL = 'https://lichess.org/account/oauth/token/create?'
const SAMPLE_PGN_CACHE_LIMIT = 12
const DEFAULT_LEFT_PANEL_WIDTH = 320
const OPENING_RATING_PRESETS: Array<{ id: OpeningRatingPresetId; label: string; ratings: number[] }> = [
  { id: 'all', label: 'All ratings', ratings: [] },
  { id: 'club', label: '1600-2200', ratings: [1600, 1800, 2000, 2200] },
  { id: 'advanced', label: '2000+', ratings: [2000, 2200, 2500] },
]
const PROMOTION_OPTIONS: Array<{ piece: PromotionPiece; label: string }> = [
  { piece: 'q', label: 'Queen' },
  { piece: 'r', label: 'Rook' },
  { piece: 'b', label: 'Bishop' },
  { piece: 'n', label: 'Knight' },
]
const PROMOTION_KEYS: Record<string, PromotionPiece | undefined> = {
  q: 'q', r: 'r', b: 'b', n: 'n',
}
const PROMOTION_GLYPHS: Record<'w' | 'b', Record<PromotionPiece, string>> = {
  w: { q: '♕', r: '♖', b: '♗', n: '♘' },
  b: { q: '♛', r: '♜', b: '♝', n: '♞' },
}
/**
 * A hint answers "what is best here?", so it is asked at full strength rather
 * than at whatever the opponent has been set to.
 */
const HINT_DIFFICULTY: AiDifficulty = 8
const IMPORT_LOAD_MOVETIME_MS = 70
const IMPORT_SHALLOW_MULTIPV = 1
const MOVE_PONDER_MIN_DEPTH = 20
const IMPORT_SWEEP_MOVETIME_MS = 70
const IMPORT_SWEEP_TARGET_LIMIT = 80
const IMPORT_SWEEP_MULTIPV = 1
const AUTO_ANALYZE_DEBOUNCE_MS = 140
// Long enough to be worth trusting on a threat, short enough that the main
// analysis is only interrupted for a moment.
const THREAT_MOVETIME_MS = 700
const REVIEW_BOOK_PREFETCH_LIMIT = 30
const REVIEW_BOOK_VISIBLE_LIMIT = 14
const SEARCH_MOVES_HELP_ID = 'search-moves-help'

const analyzePresets: Array<{ id: AnalyzePresetId; label: string; summary: string }> = [
  { id: 'blunder-check', label: 'Fast Blunder Check', summary: 'Quick scan after each move.' },
  { id: 'game-review', label: 'Game Review', summary: 'Balanced depth across the line.' },
  { id: 'deep-candidate', label: 'Deep Candidate Search', summary: 'Higher depth and wider MultiPV.' },
  { id: 'mate-hunt', label: 'Mate Hunt', summary: 'Prioritize forced mating lines.' },
]

const REVIEW_SIDE_FILTERS: Array<{ id: ReviewSideFilter; label: string }> = [
  { id: 'both', label: 'Both' },
  { id: 'white', label: 'White' },
  { id: 'black', label: 'Black' },
]


type AnalysisTarget = {
  fen: string
  rootFen: string
  pathMovesKey: string
}

type PgnImportOptions = {
  analyzeAfterLoad?: boolean
  fromSample?: boolean
  cursor?: readonly number[]
}

type FenLoadOptions = {
  forceAnalysis?: boolean
}
















function DialogLoadingFallback({ label, onClose }: { label: string; onClose: () => void }) {
  const panelRef = useRef<HTMLDivElement>(null)
  useModalFocus(true, panelRef, onClose)
  return (
    <div className="lazy-dialog-backdrop">
      <div ref={panelRef} className="lazy-dialog-panel" role="dialog" aria-modal="true" aria-label={label} aria-live="polite">
        <span className="lazy-dialog-spinner" aria-hidden="true" />
        <span>{label}</span>
        <button type="button" onClick={onClose}>Cancel</button>
      </div>
    </div>
  )
}

function resultLabel(result: HistoricalSampleGame['result']): string {
  if (result === '1-0') return 'White won'
  if (result === '0-1') return 'Black won'
  return 'Draw'
}

/**
 * What Settings tells the reader they can press. It is the only place in the
 * app that answers the question, so anything the keydown handler claims and
 * this list omits is a shortcut nobody finds — the command palette was exactly
 * that, documented in the README and nowhere the app itself would show it.
 *
 * The palette chord is built rather than written out, so the list cannot say
 * Ctrl on a Mac.
 */
const KEYBOARD_SHORTCUTS: { keys: string[]; action: string }[] = [
  { keys: ['N'], action: 'New game' },
  { keys: ['←', '→'], action: 'Previous / next move' },
  { keys: ['↑', '↓'], action: 'Previous / next variation at this move' },
  { keys: ['Home', 'End'], action: 'First / last position' },
  { keys: ['F'], action: 'Flip the board' },
  { keys: ['Esc'], action: 'Cancel selection or premove; leave marking mode' },
  { keys: ['T'], action: 'Show what the opponent threatens (Analysis mode)' },
  { keys: ['Z'], action: 'Take back your last move (Play mode)' },
  { keys: ['H'], action: 'Ask the engine for a hint (Play mode)' },
  { keys: ['Space'], action: 'Pause or resume the game and clock (Play) · autoplay the moves (Analysis)' },
  { keys: [commandPaletteShortcutLabel()], action: 'Open the command palette' },
  { keys: ['?'], action: 'Show these shortcuts' },
]

function uniqueSquares(squares: Square[]): Square[] {
  return Array.from(new Set(squares))
}

function playerColorToTurn(color: PlayerColor): 'w' | 'b' {
  return color === 'white' ? 'w' : 'b'
}



/** How long a receipt stays up. Long enough to read, short enough to ignore. */
const NOTICE_HOLD_MS = 2400
/**
 * How long a notice that *explains* something stays up. A receipt can be missed
 * without cost -- "FEN copied" for something the reader just did. These two say
 * why the board is not what was expected, and have to be read to be acted on.
 */
const NOTICE_EXPLAIN_MS = 6000

/**
 * How often a running review hands its results to React. The same beat the
 * engine's live lines use, and shorter than the frame a reader could have seen
 * the difference in.
 */
const REVIEW_RESULT_FLUSH_INTERVAL_MS = 100

/**
 * Keep the previous list when the new one holds the same nodes.
 *
 * Navigating publishes `{ ...tree, currentId }` -- the same `nodes` Map, the
 * same node objects, a different cursor. Every line derived from the tree
 * therefore comes back **equal and new** on every arrow key, and each new
 * identity invalidates the memo below it: the winrate series, the move-times
 * series, the accuracy curve, and the graphs that plot them.
 *
 * **Measured** at 6x CPU in Play mode, where the analysis panel is not even on
 * screen: a 12-ply game costs nothing measurable per arrow press and a 120-ply
 * one costs 54ms, and the only thing in the DOM that grows with the game is an
 * SVG graph with a point per move. Splitting the static half of that graph into
 * its own memo was tried first and bought nothing at all, because the array it
 * memoises on was new every time. This is the same fix one level up, where it
 * can hold.
 */
function useStableNodeList(next: GameNode[]): GameNode[] {
  const held = useRef(next)
  const previous = held.current
  if (previous !== next && sameNodeList(previous, next)) return previous
  held.current = next
  return next
}
const SHARED_LINK_UNREADABLE = 'That shared link could not be read — showing the starting position.'
const ARCHIVE_LINK_UNREADABLE = 'That link names a player who cannot be looked up: use a Lichess or Chess.com username.'
const SHARED_LINK_UNREADABLE_CURRENT = 'That shared link could not be read — keeping the current position.'

/**
 * A link that carried more than it could give.
 *
 * Playing as far as a damaged link really goes is deliberate -- `decodeSharedGame`
 * says so, and showing six moves of eight beats showing none. What was missing is
 * the sentence: **measured** on a link cut short the way a chat app cuts one, the
 * board came up with six of the eight moves and said nothing at all, so whoever
 * opened it had no reason to think anything was gone. The unreadable case has had
 * a notice all along; this is the same case one degree less broken.
 */
const sharedLinkTruncated = (shown: number) =>
  `That shared link was cut short — showing the ${shown} ${shown === 1 ? 'move' : 'moves'} that survived it.`
const PGN_POSITION_ONLY_NOTICE = 'Position study loaded.'

function loadSharedFenFromUrl(): string | null {
  if (typeof window === 'undefined') return null
  const sharedFen = parseFenShareHash(window.location.hash)
  if (!sharedFen) return null

  const validation = validateFenForAnalysis(sharedFen)
  return validation.ok ? validation.fen : null
}

/** The most of a phone's scroller the pinned review board may cover. */
const PINNED_REVIEW_BOARD_MAX_SHARE = 0.45

function App() {
  // ── Chess game instance ──────────────────────────────
  const sharedInitialFen = useMemo(() => loadSharedFenFromUrl(), [])
  const game = useMemo(() => sharedInitialFen ? new Chess(sharedInitialFen) : new Chess(), [sharedInitialFen])
  const [fen, setFen] = useState(game.fen())
  const [orientation, setOrientation] = useState<Orientation>('white')
  const persistedSettings = useMemo(() => loadPersistedSettings(), [])
  const initialWorkspaceMode: WorkspaceMode = sharedInitialFen ? 'analysis' : persistedSettings.workspaceMode
  const [workspaceMode, setWorkspaceMode] = useState<WorkspaceMode>(initialWorkspaceMode)
  const engineEnabled = workspaceMode === 'analysis'

  // ── Layout ───────────────────────────────────────────
  const [topPanelOpen, setTopPanelOpen] = useState(true)
  const [leftWidth, setLeftWidth] = useState(initialWorkspaceMode === 'play' ? 0 : persistedSettings.leftPanelWidth)
  const [rightWidth, setRightWidth] = useState(persistedSettings.rightPanelWidth)
  /**
   * The width each panel was last given, which is what it opens and reopens
   * at. Every open used a fixed 320 and nothing was kept, so a reader who
   * widened the analysis rail for the graphs lost it on every reload and on
   * every collapse. Zero is a collapse, not a width, and is never recorded.
   */
  const preferredLeftWidthRef = useRef(persistedSettings.leftPanelWidth)
  const preferredRightWidthRef = useRef(persistedSettings.rightPanelWidth)
  useEffect(() => {
    if (leftWidth > 0) preferredLeftWidthRef.current = leftWidth
    if (rightWidth > 0) preferredRightWidthRef.current = rightWidth
  }, [leftWidth, rightWidth])
  const [bottomPanelOpen, setBottomPanelOpen] = useState(true)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const settingsBodyRef = useRef<HTMLDivElement>(null)
  /** Settings was opened by "?", so it should open on the shortcut list. */
  const settingsOpenedForShortcutsRef = useRef(false)
  const openingIntelRef = useRef<HTMLDivElement>(null)
  const mainContainerRef = useRef<HTMLDivElement>(null)
  const insightsPanelRef = useRef<HTMLElement>(null)
  const remProbeRef = useRef<HTMLSpanElement>(null)
  const boardStageRef = useRef<HTMLElement>(null)
  const analysisPanelRef = useRef<HTMLElement>(null)
  const analysisHeaderRef = useRef<HTMLElement>(null)
  const analysisStatusRef = useRef<HTMLDivElement>(null)
  const revealCandidateAnalysisRef = useRef(false)
  const revealOpeningIntelRef = useRef<{ source: Element | null } | null>(null)
  const [viewport, setViewport] = useState(readViewport)
  /**
   * The OS-level request for less motion. The app's own scrolling already
   * honoured it; the board animated every move at the library's default
   * regardless, which is the one animation on the page a reader cannot avoid.
   */
  const [reduceMotion, setReduceMotion] = useState(readReducedMotion)
  useEffect(() => {
    const query = window.matchMedia?.(REDUCED_MOTION_QUERY)
    if (!query) return
    const onChange = () => setReduceMotion(query.matches)
    query.addEventListener('change', onChange)
    return () => query.removeEventListener('change', onChange)
  }, [])
  /**
   * Whether the layout is stacked. Derived once and depended on by name: the
   * effects below used `viewport.width`, which changes on every pixel of a
   * window drag, to answer a question that changes twice.
   */
  const isMobileLayout = isMobileViewport(viewport)
  // Text enlargement can make a desktop toolbar as crowded as a phone's.
  // Derive this from the viewport, not toolbar height, to avoid resize feedback.
  const compactDesktopChrome = !isMobileLayout
    && (viewport.width < 56.25 * viewport.rem || viewport.height < 30 * viewport.rem)
  const scrollWorkspaceChrome = viewport.height < 20 * viewport.rem
  // Large text also wraps portrait headings and actions: at 320px / 200%,
  // they left only 137px for a 180px field in an otherwise tall viewport.
  const scrollDialogs = scrollWorkspaceChrome
    || (viewport.width < 14 * viewport.rem && viewport.height < 30 * viewport.rem)
  const previousBarStateRef = useRef({ top: topPanelOpen, bottom: bottomPanelOpen })
  useEffect(() => {
    const previous = previousBarStateRef.current
    previousBarStateRef.current = { top: topPanelOpen, bottom: bottomPanelOpen }
    if (!scrollWorkspaceChrome) return
    const changed = previous.top !== topPanelOpen ? 'top' : previous.bottom !== bottomPanelOpen ? 'bottom' : null
    // A collapsed bar moves its still-focused handle. Focusing it again does
    // not make browsers reveal it, so keep the action's way back on screen.
    if (changed) document.querySelector(`.app-shell > .${changed} > .resize-handle`)
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' })
  }, [topPanelOpen, bottomPanelOpen, scrollWorkspaceChrome])

  /**
   * Keep a focused control inside a dialog that scrolls.
   *
   * Firefox scrolls the panel to reveal a newly focused control and then, in
   * the very next frame, scrolls it straight back. **Measured** against the
   * built app at 901x256 with a 32px root font: `panel.scrollTop` reads 984
   * on the frame the control is focused -- correctly in view -- and 848 on
   * every frame after, a revert of exactly 136px, with one `scroll` event to
   * show for it. So a reader tabbing through a dialog on a short window lands
   * on a button they cannot see, about half the time.
   *
   * Nothing in this app does it, and it is not a layout problem. During the
   * revert a `MutationObserver` over the whole panel records **zero**
   * mutations, `panel.scrollHeight` holds at 1206 from before the focus to
   * after it, `document.fonts.status` is `loaded` throughout, the focused
   * node is the same node and still attached, and hooks on the panel's
   * `scrollTop` setter, `scrollTo` and `scrollIntoView` catch no call at all.
   * Chromium never reverts.
   *
   * Do not reach for `overflow-anchor: none` instead. Twenty runs per arm, a
   * fresh Firefox each, say it makes this four times *worse* -- 3/20 clipped
   * as shipped against 14/20 with anchoring off -- because anchoring is most
   * of what currently corrects the revert before a frame is painted.
   *
   * So: one frame after focus, if the control the reader is on has ended up
   * outside its panel, put it back. A capability check rather than a browser
   * check, and it costs a rect comparison per focus; Chromium takes the same
   * path and never satisfies the condition. Measured 9/20 outside before,
   * 0/20 after, and 0/20 either way in Chromium. Same shape as the board
   * stage's own reveal handler below, and for the same kind of reason.
   */
  useEffect(() => {
    const reveal = (event: FocusEvent) => {
      const target = event.target
      if (!(target instanceof HTMLElement)) return
      const panel = target.closest('.dialog-panel')
      if (!panel || panel.scrollHeight <= panel.clientHeight) return
      requestAnimationFrame(() => {
        // Only the control still being focused, and only when the browser has
        // actually taken it away -- a correction applied unconditionally would
        // fight every scroll the reader makes themselves.
        if (document.activeElement !== target) return
        const control = target.getBoundingClientRect()
        const bounds = panel.getBoundingClientRect()
        /*
         * A whole pixel of slack, and it is not cosmetic.
         *
         * Written first as an exact comparison, which fires on a control
         * sitting a rounding error past its panel's edge -- so every focus
         * scrolled something, every focused control moved, and Playwright's
         * own actionability check started reporting "element is not stable,
         * retrying click action" until it gave up. `checkSavedReviews` went
         * from passing to failing in Firefox on that alone. The revert this
         * exists for is 136px; nothing it needs to catch is under a pixel.
         */
        if (control.top >= bounds.top - 1 && control.bottom <= bounds.bottom + 1) return
        target.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' })
      })
    }
    document.addEventListener('focusin', reveal)
    return () => document.removeEventListener('focusin', reveal)
  }, [])
  const compactEngineStatus = compactDesktopChrome && typeof HTMLElement !== 'undefined'
    && typeof HTMLElement.prototype.showPopover === 'function'
  const leftPanelUnavailable = workspaceMode === 'play'
  const fittedPanels = sidePanelSizing(viewport, { left: leftPanelUnavailable ? 0 : leftWidth, right: rightWidth }, engineEnabled)
  const layoutLeftWidth = fittedPanels.left
  const layoutRightWidth = fittedPanels.right
  /**
   * Where the opening's name goes, and it is only ever in one of the two.
   *
   * A phone held upright cannot spare a centred row of its own for it -- 32px,
   * which is the difference between the panel under the board showing its one
   * button whole and showing the top half of it -- so it joins the strip, which
   * was going to be drawn anyway and already scrolls. A phone on its side gets
   * neither: height is the scarce axis there and the panel beside the board
   * names the opening already.
   *
   * Chosen here rather than by two `display: none` rules over one pair of
   * elements, because both copies would then be in the document at once, and
   * anything looking for "the opening's code" finds the hidden one first.
   */
  const openingInStrip = isMobileLayout && !isLandscapePhoneViewport(viewport)
  const openingOnItsOwnRow = !isMobileLayout
  /**
   * In the strip the name is capped at 8.5rem, so "Ruy Lopez: Morphy Defense"
   * reads "Ruy Lopez: Mo…" -- and its `title` is no help on a touch screen,
   * which is the only place this copy exists. A tap lifts the cap; the strip
   * already scrolls, so the full name costs width and no height. Held as the
   * name that was opened rather than a flag, so the next opening arrives
   * capped again instead of silently pushing the rest of the row away.
   */
  const [expandedOpeningName, setExpandedOpeningName] = useState<string | null>(null)
  // The stage is sized by the row it sits in, never by the board inside it, so
  // it is safe to measure and size the board from.
  const stageHeight = useElementHeight(boardStageRef, viewport.height)
  // The opening pill stays on one line (long names ellipsize), so its height
  // does not depend on the board size this measurement helps choose.
  const boardOpeningRef = useRef<HTMLDivElement>(null)
  const openingRowHeight = useElementHeight(boardOpeningRef, 0)
  /**
   * The room the stage has, which is not the same question as how tall it is.
   * On a phone the stage takes its height from the board inside it, so it can
   * only ever report what was already drawn; the container between the two bars
   * is the number that says how much there is. See `boardSizing`.
   */
  const containerHeight = useElementHeight(mainContainerRef, viewport.height)
  // Measuring this header never changes its size: only whether it stays pinned.
  const analysisHeaderHeight = useElementHeight(analysisHeaderRef, 0)
  const scrollAnalysisHeader = !isMobileLayout && rightWidth > 0
    && analysisHeaderHeight > containerHeight * 0.35
  const hasAutoOpenedAnalysisLeftRef = useRef(initialWorkspaceMode === 'analysis')

  // ── Engine settings ──────────────────────────────────
  const [searchDepth, setSearchDepth] = useState(persistedSettings.searchDepth)
  const [multiPv, setMultiPv] = useState(persistedSettings.multiPv)
  const [hashMb, setHashMb] = useState(persistedSettings.hashMb)
  const [reviewMaxWorkers, setReviewMaxWorkers] = useState(persistedSettings.reviewMaxWorkers)
  const [showWdl, setShowWdl] = useState(persistedSettings.showWdl)
  const [autoAnalyze, setAutoAnalyze] = useState(persistedSettings.autoAnalyze)
  const [engineProfile, setEngineProfile] = useState<EngineProfileId>(persistedSettings.engineProfile)
  const [analysisTab, setAnalysisTab] = useState<AnalysisTab>(persistedSettings.analysisTab)
  const [analysisExperience, setAnalysisExperience] = useState<AnalysisExperience>(persistedSettings.analysisExperience)
  const [reviewSideFilter, setReviewSideFilter] = useState<ReviewSideFilter>('both')
  const [reviewPhaseFilter, setReviewPhaseFilter] = useState<ReviewPhaseFilter>('all')
  const [activePreset, setActivePreset] = useState<AnalyzePresetId | null>(persistedSettings.activePreset)
  const [analyzeMode, setAnalyzeMode] = useState<AnalyzeMode>(persistedSettings.analyzeMode)
  const [showAdvancedAnalyze, setShowAdvancedAnalyze] = useState(persistedSettings.showAdvancedAnalyze)
  const [quickMovetimeMs, setQuickMovetimeMs] = useState<NumericInputValue>(persistedSettings.quickMovetimeMs)
  const [mateTarget, setMateTarget] = useState<NumericInputValue>(persistedSettings.mateTarget)
  const [limitNodes, setLimitNodes] = useState<NumericInputValue>(persistedSettings.limitNodes ?? '')
  const [searchMovesInput, setSearchMovesInput] = useState(persistedSettings.searchMovesInput)
  const searchMovesFenRef = useRef(fen)
  const [useClockLimits, setUseClockLimits] = useState(persistedSettings.useClockLimits)
  const [whiteTimeMs, setWhiteTimeMs] = useState<NumericInputValue>(persistedSettings.whiteTimeMs)
  const [blackTimeMs, setBlackTimeMs] = useState<NumericInputValue>(persistedSettings.blackTimeMs)
  const [whiteIncMs, setWhiteIncMs] = useState<NumericInputValue>(persistedSettings.whiteIncMs)
  const [blackIncMs, setBlackIncMs] = useState<NumericInputValue>(persistedSettings.blackIncMs)
  const [movesToGo, setMovesToGo] = useState<NumericInputValue>(persistedSettings.movesToGo ?? '')
  const [engineLabCommand, setEngineLabCommand] = useState('')
  const [engineLabError, setEngineLabError] = useState<string | null>(null)
  const engineLabErrorId = useId()
  const labCommandHelpId = useId()
  const labCommandInputRef = useRef<HTMLInputElement>(null)
  const [labHistoryRecallTick, setLabHistoryRecallTick] = useState(0)
  // A completed command owns only its original draft, including when the
  // reader edits away and back or recalls the same text from history.
  const labCommandDraftVersionRef = useRef(0)
  const labConsoleCopyVersionRef = useRef(0)
  const labHistoryCursorRef = useRef<number | null>(null)
  const labHistoryDraftRef = useRef('')
  const labHistorySelectRef = useRef(true)
  const updateLabCommandDraft = useCallback((value: string) => {
    labCommandDraftVersionRef.current += 1
    labConsoleCopyVersionRef.current += 1
    labHistoryCursorRef.current = null
    labHistorySelectRef.current = true
    setEngineLabCommand(value)
    setEngineLabError(null)
  }, [])
  useLayoutEffect(() => {
    if (!labHistoryRecallTick) return
    labCommandInputRef.current?.focus()
    const input = labCommandInputRef.current
    if (labHistorySelectRef.current) input?.select()
    else if (input) input.setSelectionRange(input.value.length, input.value.length)
  }, [labHistoryRecallTick])
  useLayoutEffect(() => {
    // Feedback appears above the form; retain the active control as it moves.
    const active = document.activeElement
    if (active instanceof HTMLElement && labCommandInputRef.current?.form?.contains(active)) {
      active.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' })
    }
  }, [engineLabError])
  useEffect(() => () => { labConsoleCopyVersionRef.current += 1 }, [workspaceMode, analysisTab])
  const [engineLabOutputLines, setEngineLabOutputLines] = useState<string[]>([])
  const [labConsoleSession, setLabConsoleSession] = useState(0)
  const labConsoleBufferRef = useRef<string[]>([])
  const labConsoleFrameRef = useRef<number | null>(null)
  const cancelLabConsolePublication = useCallback(() => {
    if (labConsoleFrameRef.current !== null) window.cancelAnimationFrame(labConsoleFrameRef.current)
    labConsoleFrameRef.current = null
  }, [])
  useEffect(() => cancelLabConsolePublication, [cancelLabConsolePublication])
  const [engineLabCopiedText, setEngineLabCopiedText] = useState<string | null>(null)
  // Engine Lab's diagnostics: whether the last copy reached the clipboard, and
  // the text itself when it did not, for the reader to select by hand.
  const [diagnosticsCopied, setDiagnosticsCopied] = useState(false)
  const [diagnosticsText, setDiagnosticsText] = useState<string | null>(null)
  const [expertModeEnabled, setExpertModeEnabled] = useState(persistedSettings.expertModeEnabled)
  const [labCommandHistory, setLabCommandHistory] = useState<string[]>(persistedSettings.labCommandHistory)
  const [lastLabRun, setLastLabRun] = useState<{ command: string; durationMs: number } | null>(null)
  const [openingSource, setOpeningSource] = useState<OpeningDatabaseSource>(persistedSettings.openingSource)
  const [openingSpeeds, setOpeningSpeeds] = useState<OpeningSpeed[]>(persistedSettings.openingSpeeds)
  const [openingRatingPreset, setOpeningRatingPreset] = useState<OpeningRatingPresetId>(persistedSettings.openingRatingPreset)
  const [openingAuthToken, setOpeningAuthToken] = useState('')
  // "Log in with Lichess": the popup's progress, the PKCE verifier it waits on
  // (memory only), and the token it produced, to tell it from a pasted one.
  const [lichessLogin, setLichessLogin] = useState<{ status: 'idle' | 'waiting'; error: string | null }>({ status: 'idle', error: null })
  const lichessPendingRef = useRef<{ verifier: string; state: string; redirectUri: string } | null>(null)
  const [lichessOAuthToken, setLichessOAuthToken] = useState<string | null>(null)
  const [reviewBookError, setReviewBookError] = useState<string | null>(null)
  const [reviewBookTerminalPly, setReviewBookTerminalPly] = useState<number | null>(null)
  const [showBoardArrows, setShowBoardArrows] = useState<boolean>(persistedSettings.showBoardArrows)
  const [showTopMoveArrows, setShowTopMoveArrows] = useState<boolean>(persistedSettings.showTopMoveArrows)
  const [topMoveArrowCount, setTopMoveArrowCount] = useState<number>(persistedSettings.topMoveArrowCount)
  /**
   * Keep the engine on the position until the board moves.
   *
   * The automatic search stops at the depth slider -- sixteen by default --
   * which on a desktop is over in a second, and the panel then sits at D16
   * while the reader looks. Lichess and every desktop GUI run the engine
   * until told otherwise; that is what a reader with the Pro view expects,
   * and what this switch gives them. Only in Pro: Coach mode is never left
   * running the machine, and a persisted switch behind a view that does not
   * show it would be a setting nobody could find to turn off. Everything an
   * unbounded search needs is already there: a new position replaces it,
   * Stop stops it, and a hidden tab parks it and resumes it.
   */
  const [continuousAnalysis, setContinuousAnalysis] = useState<boolean>(persistedSettings.continuousAnalysis)
  const [soundEnabled, setSoundEnabled] = useState<boolean>(persistedSettings.soundEnabled)
  const [blunderNudges, setBlunderNudges] = useState<boolean>(persistedSettings.blunderNudges)
  /**
   * Blindfold: the pieces are drawn transparent rather than removed.
   *
   * They still have to be picked up and dragged, and an element that is not
   * there cannot be — so this is `opacity`, not `visibility` or a piece the
   * board never renders. The accessible names are untouched on purpose: a
   * blindfold is a thing you choose, and taking the board away from a screen
   * reader to enforce it would be taking it away from someone who did not.
   */
  const [blindfold, setBlindfold] = useState<boolean>(persistedSettings.blindfold)
  // Read by the AI loop, which must not re-install when the switch changes.
  const [autoFlipBoard, setAutoFlipBoard] = useState<boolean>(persistedSettings.autoFlipBoard)
  const blunderNudgesRef = useRef(blunderNudges)
  blunderNudgesRef.current = blunderNudges
  /**
   * The opponent's reading before its previous move, so the one after the
   * human's reply can be compared with it. Null whenever the two would not be
   * consecutive: a new game, a takeback, a navigation, a position handed over.
   */
  const lastAiSearchRef = useRef<AiSearchReading | null>(null)
  /** The human's last move, when the opponent's searches say it was a mistake. */
  const [blunderNudge, setBlunderNudge] = useState<(MoveJudgement & { san: string; fen: string }) | null>(null)
  const [timeControlId, setTimeControlId] = useState<string>(persistedSettings.timeControlId)
  const [boardThemeId, setBoardThemeId] = useState<string>(persistedSettings.boardThemeId)
  const boardTheme = useMemo(() => boardThemeById(boardThemeId), [boardThemeId])
  const [theme, setTheme] = useState<ThemePreference>(persistedSettings.theme)
  const [systemPrefersLight, setSystemPrefersLight] = useState(readSystemPrefersLight)
  useEffect(() => {
    const query = window.matchMedia?.(LIGHT_SCHEME_QUERY)
    if (!query) return
    const onChange = () => setSystemPrefersLight(query.matches)
    query.addEventListener('change', onChange)
    return () => query.removeEventListener('change', onChange)
  }, [])
  const resolvedTheme = resolveTheme(theme, systemPrefersLight)
  /**
   * The theme is a document-level fact -- the tokens live on :root and the
   * browser draws its own scrollbars and form controls from color-scheme --
   * so it is written to the root element and the meta tag rather than to any
   * component. Dark is the app's own look and the default; nothing here runs
   * for a reader who never touched the switch except writing "dark" where
   * "dark" already was.
   */
  useEffect(() => {
    document.documentElement.dataset.theme = resolvedTheme
    const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]')
    if (meta) meta.content = resolvedTheme
    const themeColor = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
    if (themeColor) themeColor.content = resolvedTheme === 'light' ? '#f3f4f6' : '#0d1117'
  }, [resolvedTheme])
  /** Null whenever the game is untimed, which is the default and most of the time. */
  const [clock, setClock] = useState<ClockState | null>(null)
  /**
   * Who has given up, if anyone. Held beside the board rather than in it,
   * because a resignation leaves an ordinary position -- the same reason the
   * clock's flag lives out here.
   */
  const [resignedBy, setResignedBy] = useState<ResignedBy | null>(null)
  /**
   * Whether Resign is one click from happening. Two clicks rather than a
   * modal: a misclick that ends a game is worth guarding against, and a dialog
   * for it would be heavier than the action deserves.
   */
  // Armed for one position and a few seconds; see useDisarmAfter for why blur
  // alone left "Confirm?" live for the rest of the game.
  const [resignArmedFen, setResignArmedFen] = useState<string | null>(null)
  const resignArmed = resignArmedFen === fen
  const disarmResign = useCallback(() => setResignArmedFen(null), [])
  useDisarmAfter(resignArmed, disarmResign)
  // The AI loop is an effect that must not re-install on every clock change,
  // and a clock changes on every move. Same shape as gameTreeRef.
  const endedOffBoardRef = useRef<'w' | 'b' | null>(null)
  const clockFlagged = clock?.flagged ?? null
  // A flag and a resignation end the game identically as far as the board is
  // concerned: the position stays legal, so everything that asks "is there
  // still a game here" has to be told separately.
  const endedOffBoard = clockFlagged ?? resignedBy
  endedOffBoardRef.current = endedOffBoard
  // Read by the auto-save, which must not list the clock as a dependency: the
  // clock changes on every move and the save is already debounced on the tree.
  const clockRef = useRef<ClockState | null>(null)
  const playSessionRef = useRef<AutoSavedPlay | undefined>(undefined)
  const timeControlIdRef = useRef(timeControlId)
  timeControlIdRef.current = timeControlId
  const [openingPrefetchTick, setOpeningPrefetchTick] = useState(0)
  const [sampleFilter, setSampleFilter] = useState<SampleLibraryFilter>('all')
  const [sampleLoadingId, setSampleLoadingId] = useState<string | null>(null)
  const [sampleLoadError, setSampleLoadError] = useState<string | null>(null)
  const [isImportingGame, setIsImportingGame] = useState(false)
  const [boardRevealTick, setBoardRevealTick] = useState(0)
  const boardRevealTargetRef = useRef<'stage' | 'board'>('stage')
  const newGameBoardFocusRef = useRef(false)
  const [analysisPanelRevealTick, setAnalysisPanelRevealTick] = useState(0)
  const handledBoardRevealRef = useRef(0)
  const handledAnalysisRevealRef = useRef(0)
  const [moveEntryFocusTick, setMoveEntryFocusTick] = useState(0)
  const handledMoveEntryFocusRef = useRef(0)
  const [pendingShallowAnalyzeFen, setPendingShallowAnalyzeFen] = useState<string | null>(null)
  const [pendingPonderFen, setPendingPonderFen] = useState<string | null>(null)
  // The null-move position the "What is threatened?" probe is asking about, and
  // the board position it was asked for. Kept apart so a stale answer is never
  // shown against a position it was not computed for.
  const [threatRequest, setThreatRequest] = useState<{ boardFen: string; probeFen: string } | null>(null)
  const [threatResult, setThreatResult] = useState<
    { boardFen: string; uci: string; san: string; evaluation: string } | null
  >(null)
  const [threatError, setThreatError] = useState<string | null>(null)
  const threatSettledRef = useRef<string | null>(null)
  // A review asked for from Play mode, which cannot start until the workspace
  // has actually switched and the analysis engine is up.
  const [pendingGameReview, setPendingGameReview] = useState(false)
  const pendingReviewOptionsRef = useRef<{ fresh?: boolean; depth?: number } | undefined>(undefined)
  const [reviewPractice, setReviewPractice] = useState<ReviewPracticeState | null>(null)
  const reviewPracticeAwaitingAnswer = Boolean(reviewPractice && reviewPractice.status !== 'correct'
    && !reviewPractice.hintRequested && reviewPractice.attempts < 2)

  // ── What a running review hands back ─────────────────
  const reviewSessionRef = useRef<ReviewSession | null>(null)
  /**
   * A pool of five engines finishing a position each is five React renders,
   * and `evaluationsByFen` is read by the move list, the graph, the accuracy
   * summary and the export -- so each one re-renders all of it.
   *
   * **Measured** with long-animation-frame attribution, a 120-ply review at 6x
   * CPU: 4,654ms of long frames, of which **4,028ms across 58 frames** was
   * React rendering from its own scheduler, and only 68ms style and layout.
   * The results are collected here and handed over on the same 100ms beat the
   * live analysis lines already use, which is under the frame the reader could
   * have seen them in anyway.
   */
  const reviewFlushRef = useRef<{ results: Array<[string, EvalSnapshot]>; done: number; timer: number | null }>(
    { results: [], done: 0, timer: null },
  )

  const flushReviewResults = useCallback(() => {
    const buffer = reviewFlushRef.current
    if (buffer.timer !== null) {
      window.clearTimeout(buffer.timer)
      buffer.timer = null
    }
    if (!buffer.results.length && buffer.done === 0) return
    const results = buffer.results
    const done = buffer.done
    buffer.results = []
    buffer.done = 0
    if (results.length) {
      const session = reviewSessionRef.current
      if (session) {
        for (const [fen, snapshot] of results) recordReviewResult(session, fen, snapshot)
        setRunningReviewEvaluations(new Map(session.evaluations))
      }
      setEvaluationsByFen(previous => {
        let next = previous
        for (const [fen, snapshot] of results) next = recordEvaluation(next, fen, snapshot)
        return next
      })
    }
    if (done > 0) {
      setBatchReviewProgress(previous => ({
        total: previous.total,
        done: Math.min(previous.total, previous.done + done),
      }))
    }
  }, [])

  const scheduleReviewFlush = useCallback(() => {
    const buffer = reviewFlushRef.current
    if (buffer.timer !== null) return
    buffer.timer = window.setTimeout(() => {
      buffer.timer = null
      flushReviewResults()
    }, REVIEW_RESULT_FLUSH_INTERVAL_MS)
  }, [flushReviewResults])
  /**
   * Playing a line from memory. Null when no drill is running.
   *
   * Keep the captured line and root for Restart. `expectedFen` limits judging
   * to the question being asked; browsing elsewhere pauses the drill.
   */
  const [drill, setDrill] = useState<
    { line: DrillLine; rootFen: string; expectedFen: string; expectedNodeId?: string; ply: number; misses: number; revealed: boolean } | null
  >(null)
  const [importSweepProgress, setImportSweepProgress] = useState<ImportSweepProgress>({ done: 0, total: 0 })
  const skipFullAnalyzeFenRef = useRef<string | null>(null)
  const importSweepQueueRef = useRef<ImportSweepTarget[]>([])
  const activeImportSweepRef = useRef<ImportSweepTarget | null>(null)
  const samplePgnCacheRef = useRef<Map<string, string>>(new Map())
  const sampleFetchControllerRef = useRef<AbortController | null>(null)
  const sampleLoadSeqRef = useRef(0)

  // ── Evaluations ──────────────────────────────────────
  const [evaluationsByFen, setEvaluationsByFen] = useState<Map<string, EvalSnapshot>>(new Map())
  /**
   * The evaluation map as it stands right now, for the callbacks that run
   * outside a render -- the review pool's fallback, which has to know what the
   * pool managed to finish before it failed. Same shape as `gameTreeRef`.
   */
  const evaluationsByFenRef = useRef(evaluationsByFen)
  evaluationsByFenRef.current = evaluationsByFen
  const [pgnHeaders, setPgnHeaders] = useState<Record<string, string>>({})

  // ── Game mode ────────────────────────────────────────
  const [showNewGameDialog, setShowNewGameDialog] = useState(false)
  const [showPgnDialog, setShowPgnDialog] = useState(false)
  const [pgnDialogInitialTab, setPgnDialogInitialTab] = useState<'import' | 'fen' | 'export'>('import')
  /** The player a `#lichess=` style link named, for the dialog to fill in. */
  const [pgnDialogArchiveLink, setPgnDialogArchiveLink] = useState<ArchiveLink | null>(null)
  /**
   * Held until the offer to restore the last session has been answered. A
   * shared game dismisses that offer because it replaces the board; this link
   * does not touch the board, so dismissing would delete an unfinished game
   * for nothing, and the two dialogs cannot both hold focus.
   */
  const [pendingArchiveLink, setPendingArchiveLink] = useState<ArchiveLink | null>(null)
  const [droppedPgnFile, setDroppedPgnFile] = useState<File | null>(null)
  /** Set when the browser refuses to keep settings. See {@link persistSettings}. */
  const [settingsAreKept, setSettingsAreKept] = useState(true)
  const [showLibraryDialog, setShowLibraryDialog] = useState(false)
  const [showCommandPalette, setShowCommandPalette] = useState(false)
  /**
   * A word about what just happened -- "FEN copied" -- for the commands that
   * otherwise finish in silence. One at a time and gone in a moment; it is a
   * receipt, not a log.
   */
  const [notice, setNotice] = useState<string | null>(null)
  const noticeTimerRef = useRef<number | null>(null)
  const announce = useCallback((text: string, holdMs = NOTICE_HOLD_MS) => {
    setNotice(text)
    if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current)
    noticeTimerRef.current = window.setTimeout(() => {
      noticeTimerRef.current = null
      setNotice(null)
    }, holdMs)
  }, [])
  useEffect(() => () => {
    if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current)
  }, [])
  const [autoSaveRecovery, setAutoSaveRecovery] = useState<AutoSavedGame | null>(null)
  const [autoSaveRestoreError, setAutoSaveRestoreError] = useState<string | null>(null)
  const [autoSaveCopyState, setAutoSaveCopyState] = useState<'idle' | 'copying' | 'copied' | 'failed'>('idle')
  const autoSaveCopyGeneration = useRef(0)
  const [autoSaveResult, setAutoSaveResult] = useState<AutoSaveWriteResult | null>(null)
  const [autoSaveReady, setAutoSaveReady] = useState(false)
  const [autoSaveRetry, setAutoSaveRetry] = useState(0)
  const [gameMode, setGameMode] = useState<GameMode>('human-vs-human')
  const [newGameMode, setNewGameMode] = useState<GameMode>('human-vs-human')
  const [playerColor, setPlayerColor] = useState<PlayerColor>('white')
  /**
   * What the New Game dialog was last set to, which is not the same as the
   * colour being played: "Random" resolves to a side the moment Start is
   * pressed, and the dialog has to reopen on Random rather than on whatever it
   * rolled last time.
   */
  const [sideChoice, setSideChoice] = useState<SideChoice>(persistedSettings.lastSideChoice)
  const [aiDifficulty, setAiDifficulty] = useState<AiDifficulty>(persistedSettings.lastDifficulty)
  const [isAiThinking, setIsAiThinking] = useState(false)
  const aiMoveScheduledRef = useRef(false)
  const gameModeRef = useRef<GameMode>('human-vs-human')
  const playerColorRef = useRef<PlayerColor>('white')
  const modalTriggerRef = useRef<{ element: HTMLElement | SVGElement; restoring: boolean } | null>(null)
  /**
   * The palette's open and close are declared with the keyboard handler, well
   * above `rememberModalTrigger` and `restoreModalTriggerFocus`. Reached
   * through refs rather than moved, because the handler they belong to is
   * installed once and must not be re-installed to pick up a new identity.
   */
  const rememberModalTriggerRef = useRef<(event?: SyntheticEvent<HTMLElement>) => void>(() => {})
  const restoreModalTriggerFocusRef = useRef<() => void>(() => {})
  gameModeRef.current = gameMode
  playerColorRef.current = playerColor

  // ── Click-to-move (tap support) ───────────────────────
  const restoreBoardFocusRef = useRef<{ square: Square; origin: Element | null; fen: string } | null>(null)
  const exerciseQuestionFocusRef = useRef<{ kind: 'drill' | 'practice'; fen: string } | null>(null)
  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null)
  const [pendingPromotion, setPendingPromotion] = useState<PendingPromotion | null>(null)
  // Squares the reader right-clicked. Arrows they drag are the library's own
  // state; only the squares are ours, because it has no notion of them.
  const [markedSquares, setMarkedSquares] = useState<SquareMarks>({})
  /**
   * Drawing on a screen with no right button. See `engine/touchDraw.ts` for why
   * it is a mode rather than a gesture.
   *
   * The arrows are ours here where a mouse's are the library's, because the
   * library only ever builds one from a right press, and nothing on a phone
   * produces one. Not persisted: it is a thing the reader is doing, not a thing
   * they have set, and a board that would not move pieces on the next visit
   * because of a switch thrown last week is a bug report.
   */
  const [touchDrawing, setTouchDrawing] = useState(false)
  const [drawnArrows, setDrawnArrows] = useState<DrawnArrow[]>([])
  const [drawInProgress, setDrawInProgress] = useState<{ from: string; to: string | null } | null>(null)
  const endTouchDrawing = useCallback(() => {
    setTouchDrawing(false)
    setDrawInProgress(null)
  }, [])
  useEffect(() => {
    const query = window.matchMedia?.('(pointer: coarse)')
    if (!query) return
    const onChange = () => {
      // The controls disappear with this media query; release their overlay too.
      if (!query.matches) endTouchDrawing()
    }
    query.addEventListener('change', onChange)
    return () => query.removeEventListener('change', onChange)
  }, [endTouchDrawing])
  /** A move queued while the engine is thinking. One at a time, like everywhere else. */
  const [premove, setPremove] = useState<Premove | null>(null)
  /** The move a hint suggested, and whether one is being searched for. */
  const [hintMove, setHintMove] = useState<string | null>(null)
  const [isHinting, setIsHinting] = useState(false)
  /**
   * A position from an engine line, shown on the board while the reader points
   * at the move -- and gone when they point somewhere else.
   *
   * Clicking a principal variation walks into it for real, as a variation that
   * can be reviewed or discarded. That is the right thing to *do* with a line
   * and the wrong thing to do to *read* one: a reader comparing three lines had
   * to commit to each and navigate back out, leaving three branches behind.
   * Nibbler answers it by playing the line out on the board without changing
   * the position being analysed, which is what this is. Nothing else moves --
   * not the evaluation, not the move list, not the engine.
   */
  const [linePreview, setLinePreview] = useState<{ fen: string; uci: string; label: string; moves: readonly MaterialMove[] } | null>(null)
  const rightClickAnchorRef = useRef<string | null>(null)
  const promotionDialogRef = useRef<HTMLDivElement>(null)

  // ── AI speed (throttle delay between AI moves) ───────
  const [aiSpeed, setAiSpeed] = useState<AiSpeed>('normal')
  const aiSpeedRef = useRef<AiSpeed>('normal')
  // A queued Step belongs to this exact node, including while the engine boots.
  const stepPendingNodeRef = useRef<string | null>(null)
  const [stepRequestTick, setStepRequestTick] = useState(0)

  const handleSpeedChange = useCallback((s: AiSpeed) => {
    setAiSpeed(s)
    aiSpeedRef.current = s
  }, [])

  /**
   * Walking the moves already on the board, one every `AUTOPLAY_MS`.
   *
   * Nothing here plays a move: it is the Next button on a timer, which is
   * why it is safe wherever the engine is not on move. It stops on its own
   * at the end of the line, and whenever the reader takes over -- a move
   * played, a game started or imported, the engine put on the board.
   */
  const [autoplay, setAutoplay] = useState(false)
  /**
   * Whether a game has been started this visit. The Start card is for the
   * board as it loads; once a game has been asked for, an empty board is a
   * game at move one and the card would be offering to start it again.
   */
  const [gameStarted, setGameStarted] = useState(false)

  // ── Pause state ──────────────────────────────────────
  const [paused, setPaused] = useState(false)
  const pausedRef = useRef(false)

  // ── Game tree ────────────────────────────────────────
  const gameTree = useGameTree(sharedInitialFen ?? undefined)
  // Stable ref so the AI-loop effect can call addMove without
  // including the (ever-changing) gameTree object in its dep array.
  const gameTreeRef = useRef(gameTree)
  gameTreeRef.current = gameTree

  // Events and engine replies need the newly published path, before React's
  // next render. The mutable Chess board loses history when loaded from FEN.
  const readBoardEnding = useCallback(() => describeGameEndFromPath(gameTreeRef.current.currentPath()), [])

  const clearImportSweep = useCallback(() => {
    importSweepQueueRef.current = []
    activeImportSweepRef.current = null
    setImportSweepProgress({ done: 0, total: 0 })
    setPendingPonderFen(null)
  }, [])

  const syncGameToNode = useCallback((chess: Chess) => {
    game.load(chess.fen())
    setFen(chess.fen())
    aiMoveScheduledRef.current = false
    setPendingPromotion(null)
    setSelectedSquare(null)
    // A premove was queued against the position you were looking at. Take the
    // board anywhere else -- navigate, take a move back -- and it is a move for
    // a game that no longer exists: without this, a takeback played the queued
    // move the instant it handed you the turn. A hint is the same: it answers a
    // question about one position and means nothing at another.
    setPremove(null)
    setHintMove(null)
    // The nudge is about the move that got the board here, and the readings
    // it compares are consecutive only while the game goes forward.
    setBlunderNudge(null)
    lastAiSearchRef.current = null
  }, [game])

  /**
   * Navigate, and leave the game saying the same thing everywhere.
   *
   * In pass and play, a running clock follows the selected turn and a paused
   * one stays stopped. Before the turn handover, pressing ← after 1. e4
   * left "White to move" over Black's clock counting down.
   *
   * Everywhere else the engine is held while the reader explores, and a held
   * game's clock stops with it. `paused` over a running clock is the one state
   * the badge cannot describe -- it says nothing at all -- and in a timed game
   * against the engine it quietly drained the clock of whoever was on move
   * while the game itself was going nowhere.
   *
   * A finished position stops the clock in either mode: there is no side to
   * move, which is what `moveEndedGame` says on the move that ends a game. No
   * refund anywhere here -- the think that was spent stays spent.
   */
  const navigateAndPause = useCallback((chess: Chess | null) => {
    if (!chess) return
    syncGameToNode(chess)
    const over = Boolean(readBoardEnding()) || Boolean(endedOffBoardRef.current)
    if (gameMode === 'human-vs-human') {
      const holdClock = pausedRef.current || over
      // React may replay the updater after another clock tick. The handover
      // belongs to this navigation, not the later time when it is replayed.
      const now = Date.now(), turn = chess.turn()
      setClock(previous => {
        if (!previous || previous.flagged) return previous
        return holdClock ? pauseClock(previous, now) : startSide(previous, turn, now)
      })
      return
    }
    pausedRef.current = true
    setPaused(true)
    const now = Date.now()
    setClock(previous => (previous ? pauseClock(previous, now) : previous))
  }, [gameMode, readBoardEnding, syncGameToNode])

  const navigateAndPonder = useCallback((chess: Chess | null) => {
    if (!chess) return
    if (!engineEnabled) {
      navigateAndPause(chess)
      return
    }
    setPendingPonderFen(chess.fen())
    navigateAndPause(chess)
  }, [engineEnabled, navigateAndPause])

  // ── Playback helpers for WatchControls ───────────────
  const currentPathNodes = useMemo(() => gameTree.currentPath(), [gameTree])
  const boardEnding = useMemo(() => describeGameEndFromPath(currentPathNodes), [currentPathNodes])
  const isGameOver = boardEnding !== null

  // ── Pause and resume ─────────────────────────────────
  // Below `readBoardEnding` because that is what tells them whether there is
  // still a game to hold up.

  /**
   * Pause stops the clock as well as the AI. It is the only way to step away
   * from a timed game, and a pause that left the clock running would be worse
   * than no pause at all.
   *
   * The side to move is read back from the board on resume rather than
   * remembered, because navigating the move list while paused can move it.
   */
  const pause = useCallback(() => {
    // A queued updater can run again after a later tick. Keep the instant the
    // player paused, so a replay cannot charge time spent with the game held.
    const now = Date.now()
    pausedRef.current = true
    setPaused(true)
    setIsAiThinking(false)
    setClock(previous => (previous ? pauseClock(previous, now) : previous))
  }, [])

  /**
   * Resume hands the clock back to whoever is on move -- unless the game is
   * over, and then there is nobody to hand it to.
   *
   * `moveEndedGame` stops the clock on the move that ends a game, for the
   * reason its own comment gives: a mated side's clock counting on will flag
   * and replace "Checkmate" with "flagged on time", and a stalemate would
   * become a loss. Resume put it straight back; two Space presses over a
   * finished game were all it took. The pause flag still clears, which lets the
   * board and the AI loop out of it; only the clock stays where the ending
   * left it.
   *
   * The ending is read from the current path rather than from `boardEnding`
   * for the reason `readBoardEnding` exists: a keypress can arrive before the
   * render that would have noticed it. A flag or a resignation counts too --
   * both leave a position whose moves are all still legal.
   */
  const resume = useCallback(() => {
    pausedRef.current = false
    setPaused(false)
    aiMoveScheduledRef.current = false
    const over = Boolean(readBoardEnding()) || Boolean(endedOffBoardRef.current)
    const now = Date.now(), turn = game.turn()
    const aiTurn = gameMode === 'ai-vs-ai'
      || (gameMode === 'human-vs-ai' && turn !== playerColorToTurn(playerColor))
    const waitForEngine = aiTurn && (aiPlayerStatusRef.current !== 'ready'
      || (aiSpeedRef.current === 'step' && (stepPendingNodeRef.current === null
        || stepPendingNodeRef.current !== gameTreeRef.current.currentPath().at(-1)?.id)))
    setClock(previous => {
      if (!previous || previous.flagged || over) return previous
      return waitForEngine ? pauseClock(previous, now) : startSide(previous, turn, now)
    })
    // `setPaused(false)` is what re-enters the AI loop: `paused` is one of that
    // effect's dependencies. This used to also call `setFen(f => f)`, commented
    // "nudge AI effect", which cannot do that -- React bails out of a state
    // update to an Object.is-equal value, so no dependency changed and no
    // effect re-ran. It was doing nothing, next to the line that does the job.
  }, [game, gameMode, playerColor, readBoardEnding])

  const currentPathMoves = useMemo(
    () => currentPathNodes.slice(1).map(node => node.uci).filter(Boolean),
    [currentPathNodes],
  )
  const currentPathMovesKey = currentPathMoves.join(' ')
  const currentRootFen = gameTree.root.fen
  const [settledAnalysisTarget, setSettledAnalysisTarget] = useState<AnalysisTarget>(() => ({
    fen: game.fen(),
    rootFen: currentRootFen,
    pathMovesKey: '',
  }))
  const openingRatings = useMemo(
    () => OPENING_RATING_PRESETS.find(preset => preset.id === openingRatingPreset)?.ratings ?? [],
    [openingRatingPreset],
  )
  const openingRequestSpeeds = openingSource === 'lichess' ? openingSpeeds : undefined
  const openingRequestRatings = openingSource === 'lichess' ? openingRatings : undefined
  const hasOpeningExplorerToken = hasOpeningExplorerAuthToken(openingAuthToken)
  const openingExplorerStatusRef = useRef<HTMLParagraphElement>(null)
  const openingExplorer = useOpeningExplorer({
    source: openingSource,
    fen: currentRootFen,
    moves: currentPathMoves,
    speeds: openingRequestSpeeds,
    ratings: openingRequestRatings,
    authToken: openingAuthToken,
    enabled: workspaceMode === 'analysis'
      && (analysisTab === 'analyze' || (analysisTab === 'engine-lab' && hasOpeningExplorerToken)),
  })
  const filteredSampleGames = useMemo(
    () => historicalSampleGames.filter(sample => sampleFilter === 'all' || sample.format === sampleFilter),
    [sampleFilter],
  )
  const isImportSweepActive = importSweepProgress.total > 0 && importSweepProgress.done < importSweepProgress.total
  const openingFenPath = useMemo(() => currentPathNodes.map(n => n.fen), [currentPathNodes])
  const shouldLoadOpeningNames = currentPathNodes.length > 1
  const opening = useOpening(openingFenPath, shouldLoadOpeningNames)
  // For the review's Book label: the same table the opening name reads, and
  // literally the same lazily-loaded copy -- so this gate has to hold its end
  // too. Enabled on the engine alone it pulls the whole table into the boot
  // path of anyone who was last in analysis mode, for a board with nothing on
  // it to grade, defeating the gate above. A review reads the line forward from
  // the root rather than the path the user has navigated, so the wait is on the
  // tree holding a move, not on having stepped into one.
  const isBookPosition = useOpeningBook(engineEnabled && gameTree.root.children.length > 0)
  const canGoBack = currentPathNodes.length > 1
  const canGoForward = gameTree.current.children.length > 0
  const appModalOpen = showNewGameDialog || showPgnDialog || showLibraryDialog || showCommandPalette || autoSaveRecovery !== null
  const promotionDialogOpen = pendingPromotion !== null
  const topChromeHidden = appModalOpen || promotionDialogOpen
  const backgroundUiHidden = appModalOpen || settingsOpen || promotionDialogOpen
  const dialogLoadingLabel = showNewGameDialog
    ? 'Loading new game…'
    : showLibraryDialog
      ? 'Loading library…'
      : 'Loading import tools…'
  const shortcutsSuspended =
    appModalOpen || settingsOpen || promotionDialogOpen

  useEffect(() => {
    if (workspaceMode !== 'analysis') return
    if (hasAutoOpenedAnalysisLeftRef.current) return
    hasAutoOpenedAnalysisLeftRef.current = true
    setLeftWidth(width => width === 0 ? preferredLeftWidthRef.current : width)
  }, [workspaceMode])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      // Keep the identity when nothing changed. The auto-analyze effect
      // depends on this object, and on mount the target is already the
      // board position: switching to Analysis inside these 140ms fired that
      // effect once against the initial value and once more against an
      // identical replacement, which asked the engine for the same search
      // twice. A real engine is still booting and takes the second request
      // quietly; one that had already started answered with a stop and a
      // restart, which is how the browser harness found it.
      setSettledAnalysisTarget(previous => (
        previous.fen === fen
          && previous.rootFen === currentRootFen
          && previous.pathMovesKey === currentPathMovesKey
          ? previous
          : { fen, rootFen: currentRootFen, pathMovesKey: currentPathMovesKey }
      ))
    }, AUTO_ANALYZE_DEBOUNCE_MS)

    return () => window.clearTimeout(timer)
  }, [currentPathMovesKey, currentRootFen, fen])

  const goFirst = useCallback(() => {
    const root = gameTree.root
    navigateAndPonder(gameTree.navigateTo(root.id))
  }, [gameTree, navigateAndPonder])

  const goPrev = useCallback(() => {
    navigateAndPonder(gameTree.goBack())
  }, [gameTree, navigateAndPonder])

  const goNext = useCallback(() => {
    navigateAndPonder(gameTree.goForward())
  }, [gameTree, navigateAndPonder])

  const goLast = useCallback(() => {
    // The tip of the line the board is standing in, not the game's. It used
    // to walk the main line, so End pressed inside a variation left the line
    // being read and landed on the last move of a different one -- while the
    // button beside it was enabled by whether *this* line goes on. Lichess and
    // every desktop GUI take End to the end of the current line.
    const tree = gameTreeRef.current
    let tip = tree.current
    for (;;) {
      const next = tip.children[0] ? tree.getNode(tip.children[0]) : undefined
      if (!next) break
      tip = next
    }
    if (tip.id !== tree.current.id) navigateAndPonder(tree.navigateTo(tip.id))
  }, [navigateAndPonder])

  /**
   * Step to the variation beside this one at the same fork -- what ↑ and ↓
   * do in every desktop GUI, and what this app had no key for: the only way
   * from 2. Nf3 to the 2. Nc3 beside it was the mouse.
   *
   * Returns whether there was a fork to step within at all, because that is
   * what decides whether the key is the app's: with nothing to step between,
   * ↑ and ↓ stay the browser's and scroll the panel the reader is in.
   */
  const goSiblingVariation = useCallback((direction: -1 | 1): boolean => {
    const tree = gameTreeRef.current
    if (!hasSiblingVariations(tree.nodesSnapshot, tree.current.id)) return false
    const target = siblingVariation(tree.nodesSnapshot, tree.current.id, direction)
    if (target) navigateAndPonder(tree.navigateTo(target))
    return true
  }, [navigateAndPonder])
  const atVariationFork = hasSiblingVariations(gameTree.nodesSnapshot, gameTree.current.id)

  useEffect(() => {
    if (!autoplay) return
    if (!canGoForward) {
      setAutoplay(false)
      return
    }
    const timer = window.setTimeout(goNext, AUTOPLAY_MS[aiSpeed])
    return () => window.clearTimeout(timer)
  }, [aiSpeed, autoplay, canGoForward, goNext])

  /**
   * Assigned on every render so the global keydown handler, installed well
   * before `requestThreat` is declared, can reach the current one without
   * listing it as a dependency. The same shape `gameTreeRef` uses, and for the
   * same reason: re-installing the handler on every render of a component that
   * re-renders several times a second is not free.
   */
  const requestThreatRef = useRef<() => void>(() => {})
  /** Same reason as `requestThreatRef`: the keydown handler predates it. */
  const takebackMoveRef = useRef<() => void>(() => {})
  /** Same again: New Game is declared with the other dialog openers, below. */
  const openNewGameDialogRef = useRef<() => void>(() => {})

  /**
   * The palette is a pointer-opened dialog like the other three, and has to
   * come back to its button like the other three.
   *
   * `rememberModalTrigger` exists for this and says why in its own comment --
   * "Safari can activate a button without focusing it" -- and New Game, PGN
   * and Library all use it. The palette did not, so it fell back to whatever
   * `useModalFocus` captured, which in Safari is the document body: click the
   * Commands button, close the palette, and a keyboard reader is back at the
   * top of the page. **Measured** in WebKit, where the suite's own assertion
   * -- "palette did not return focus to its opener" -- had never run.
   *
   * Opened by the chord instead, there is no event and the fallback keeps the
   * active element, which is what the comment on `rememberModalTrigger` asks
   * for.
   */
  const closeCommandPalette = useCallback(() => {
    setShowCommandPalette(false)
    restoreModalTriggerFocusRef.current()
  }, [])
  const openCommandPalette = useCallback((event?: SyntheticEvent<HTMLElement>) => {
    rememberModalTriggerRef.current(event)
    setShowCommandPalette(true)
  }, [])

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || isCompositionKey(e)) return
      // The palette's own chord may close it; ordinary board shortcuts stay
      // suspended even when focus has moved from its search to a command.
      if (shortcutsSuspended && !showCommandPalette) return
      const target = e.target as HTMLElement | null
      const tag = target?.tagName
      // The one chord this app claims. Command/Control+K is the near-universal
      // binding for a command palette, and no browser owns it. Declared before
      // the typing-target check on purpose: it should open from a text field
      // too, which is where a reader often is when they reach for it.
      if (isCommandPaletteChord(e)) {
        e.preventDefault()
        if (e.repeat) return
        // Through the same pair the button uses, so the chord remembers and
        // restores what the button remembers and restores. Toggling the state
        // straight from here skipped both, which left Safari with a closed
        // palette and focus on the body.
        if (showCommandPalette) closeCommandPalette()
        else openCommandPalette()
        return
      }
      if (shortcutsSuspended) return
      if (isTypingTarget(target)) return
      // "?" is where most keyboard-driven apps keep their shortcut list, and
      // this app's is at the top of Settings. It is a shifted key on every
      // layout, so it is taken before the plain-key rule below turns Shift away.
      if (e.key === '?' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault()
        rememberModalTriggerRef.current()
        settingsOpenedForShortcutsRef.current = true
        setSettingsOpen(true)
        return
      }
      // Every other shortcut below is a bare key, so a chord belongs to the browser.
      // Without this, Command+F flipped the board and swallowed Find, and
      // Alt/Command with an arrow stepped through the game instead of going
      // back. web-katrain's registry matches modifiers per binding; this is the
      // same rule for an app with six shortcuts.
      if (!isPlainShortcut(e)) return

      // Dialogs claim Escape first, so dismissing one does not also discard
      // a selected piece or a queued premove underneath it.
      if (e.key === 'Escape') {
        setSelectedSquare(null)
        setPremove(null)
        if (touchDrawing) {
          e.preventDefault()
          endTouchDrawing()
        }
        return
      }
      if (e.key === 'ArrowLeft') { e.preventDefault(); goPrev() }
      if (e.key === 'ArrowRight') { e.preventDefault(); goNext() }
      // Claimed only at a fork; see goSiblingVariation for why.
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        if (goSiblingVariation(e.key === 'ArrowUp' ? -1 : 1)) e.preventDefault()
      }
      if (e.key === 'Home') { e.preventDefault(); goFirst() }
      if (e.key === 'End') { e.preventDefault(); goLast() }
      if (e.key.toLowerCase() === 'f') {
        e.preventDefault()
        if (!e.repeat) setOrientation(value => value === 'white' ? 'black' : 'white')
      }
      // The command palette printed "N" beside New game from the day it landed
      // and nothing here answered it. A shortcut a reader is shown and cannot
      // press is worse than one that is not offered: the palette, this handler
      // and the Settings list are the app's three answers to "what can I
      // press", and they have to agree. It opens a dialog with a Cancel, which
      // is the whole reason it is safe to bind a bare letter to.
      if (e.key.toLowerCase() === 'n') {
        e.preventDefault()
        openNewGameDialogRef.current()
      }
      if (e.key.toLowerCase() === 't' && workspaceMode === 'analysis') {
        e.preventDefault()
        if (!e.repeat) requestThreatRef.current()
      }
      // Z rather than Ctrl+Z: the chord belongs to the browser, and
      // `isPlainShortcut` above is what keeps it there.
      if (e.key.toLowerCase() === 'z' && workspaceMode === 'play') {
        e.preventDefault()
        takebackMoveRef.current()
      }
      if (e.key.toLowerCase() === 'h' && workspaceMode === 'play') {
        e.preventDefault()
        if (!e.repeat) requestHintRef.current()
      }
      if (e.key === ' ') {
        if (tag === 'BUTTON' || tag === 'SUMMARY') return
        e.preventDefault()
        // A held toggle acts once; move-navigation arrows still repeat.
        if (e.repeat) return
        if (workspaceMode === 'play') {
          // Step holds the AI between replies while a human clock can still
          // run. A running clock must pause on the first Space press.
          if (pausedRef.current && !clockRef.current?.running) resume()
          else pause()
          return
        }
        // Nothing is on move in Analysis, so Space walks the moves that are
        // already there.
        setAutoplay(value => !value)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [closeCommandPalette, endTouchDrawing, goFirst, goLast, goPrev, goNext, goSiblingVariation, openCommandPalette, pause, resume,
    shortcutsSuspended, showCommandPalette, touchDrawing, workspaceMode])

  const closeSettings = useCallback(() => {
    setSettingsOpen(false)
    restoreModalTriggerFocusRef.current()
  }, [])
  useModalFocus(settingsOpen, settingsBodyRef, closeSettings)
  // "?" says "show these shortcuts", but the dialog's own first focus is its
  // first enabled switch, which sits below the list: scrolling to it carried
  // the heading out of view, so the key opened Settings on everything except
  // what it was pressed for. Runs after the hook above, so it has the last
  // word, and only for "?"; Tab from the heading still reaches the switches.
  useEffect(() => {
    const forShortcuts = settingsOpenedForShortcutsRef.current
    settingsOpenedForShortcutsRef.current = false
    if (!settingsOpen || !forShortcuts) return
    settingsBodyRef.current?.querySelector<HTMLElement>('.shortcut-heading')?.focus()
  }, [settingsOpen])

  // No wheel-to-navigate; it conflicts with trackpads and touch.

  // ── Engine ───────────────────────────────────────────
  const {
    status,
    engineName,
    options,
    lines,
    lastBestMove,
    lastPonderMove,
    activeGoCommand,
    consoleSearchPaused,
    queueLength,
    capabilities,
    activeProfile,
    profileMessage,
    releaseEngine,
    loadEngine,
    retryEngine,
    retryCount: engineRetryCount,
    analyze,
    sendCommand,
    newGame,
    stop,
    setOption,
    lastBestMoveFen,
    lastPonderMoveFen,
  } = useStockfishEngine(engineProfile, engineEnabled)
  // These three UCI options are also inputs to every app analysis request.
  // Show and edit their persisted values in both places so a later search
  // cannot silently restore a different setting.
  const labOptions = useMemo(() => options.map(option => {
    const appliedValue = option.currentValue ?? option.defaultValue ?? ''
    if (option.name === 'Hash') return { ...option, appliedValue, min: 16, max: 512, currentValue: String(hashMb) }
    if (option.name === 'MultiPV') return { ...option, appliedValue, min: 1, max: 5, currentValue: String(multiPv) }
    if (option.name === 'UCI_ShowWDL') return { ...option, appliedValue, currentValue: String(showWdl) }
    return option
  }), [hashMb, multiPv, options, showWdl])

  const setLabOption = useCallback((name: string, value?: string | number | boolean, sendToEngine = true) => {
    let applied = value
    if (name === 'Hash' || name === 'MultiPV') {
      const option = labOptions.find(option => option.name === name)
      applied = normalizeSpinOptionInput({ ...option, defaultValue: option?.currentValue }, String(value ?? ''))
      if (name === 'Hash') setHashMb(applied)
      else {
        setMultiPv(applied)
        setActivePreset(null)
      }
    } else if (name === 'UCI_ShowWDL') {
      applied = value === true || value === 'true'
      setShowWdl(applied)
    }
    if (sendToEngine) setOption(name, applied, true)
    return applied
  }, [labOptions, setOption])

  const analysisStatusText = consoleSearchPaused ? 'paused' : status
  const analysisStatusAnnouncement = `${engineName}. ${analysisStatusText}. ${analysisExperience === 'beginner' ? 'Coach view' : 'Pro view'}.`
  const reviewThreadBudget = Number(options.find(option => option.name === 'Threads')?.currentValue) || undefined
  const reviewResourcePlan = planReviewPool({
    profile: activeProfile, capabilities, queueLength: 12, hashMb,
    threadBudget: reviewThreadBudget, maxWorkers: reviewMaxWorkers,
  })

  // ── Batch Review ─────────────────────────────────────
  const [isBatchReviewing, setIsBatchReviewing] = useState(false)
  /**
   * The evaluations a finished review was scored from, and the line it scored.
   *
   * A review is a report of a pass, and a report whose numbers move while you
   * read it is not one. They did move: stepping through the faults of a
   * finished review turned nought blunders into two and took 1.9 points off the
   * accuracy, without a move being played.
   *
   * The cause is not that a later search is worse. It is that a grade is the
   * difference between two evaluations, and browsing replaces one of the pair.
   * `buildReviewRows` computes `-after - before`; visit the position after the
   * move and its reading is re-taken far deeper than the one before it, so the
   * difference is then mostly the gap in depth rather than anything the move
   * did. Comparing a depth-16 reading with a depth-30 one manufactures faults.
   *
   * So the report is built from readings collected for that pass, independently
   * of deeper readings that may remain in the shared position map.
   * Only the report: the eval bar, the Coach card and both graphs still read
   * the live map, because deepening those is the whole point of browsing.
   *
   * Held with the line it was taken for. Walk into a different line and the
   * freeze does not apply to it -- that line was not the one reviewed, and its
   * rows should read live until it is.
   */
  const [frozenReview, setFrozenReview] = useState<ReviewSnapshot | null>(null)
  const [failedReviewExport, setFailedReviewExport] = useState<ReviewSnapshot | null>(null)
  const reviewExportErrorId = useId()
  const [runningReviewEvaluations, setRunningReviewEvaluations] = useState<Map<string, EvalSnapshot>>(new Map())
  const [batchReviewProgress, setBatchReviewProgress] = useState({ done: 0, total: 0 })
  // A percentage, because the Evaluated tile beside it shows a fraction of a
  // different thing — moves on the visible side, against this button's engine
  // searches — and two bare n/m readouts that disagree read as a bug.
  const batchReviewPercent = batchReviewProgress.total > 0
    ? Math.round((batchReviewProgress.done / batchReviewProgress.total) * 100)
    : 0
  /**
   * Bumped to re-enter the single-engine review effect when something outside
   * its dependencies has changed what it should do. Only the pool's fallback
   * needs it: that hands the queue back in a promise callback, and the effect
   * depends on the engine's status and the search settings, none of which move
   * at that moment -- so without this the queue sat full, the engine sat ready,
   * and the button sat at "Reviewing 0%" for as long as anyone waited.
   * Same shape as `aiReadyTick` and `stepRequestTick`.
   */
  const [batchReviewTick, setBatchReviewTick] = useState(0)
  const batchReviewQueueRef = useRef<BatchReviewTarget[]>([])
  const activeBatchReviewRef = useRef<BatchReviewTarget | null>(null)
  /**
   * The pooled review in flight, when there is one. While this is set the
   * single-engine effect below stands down entirely: the pool owns its own
   * engines and the shared one is free for the panel.
   */
  const reviewPoolRunRef = useRef<ReviewPoolRun | null>(null)
  const tablebaseStatusRef = useRef<HTMLParagraphElement>(null)
  const cloudEvalStatusRef = useRef<HTMLParagraphElement>(null)
  const tablebase = useTablebase({
    fen,
    enabled: workspaceMode === 'analysis',
  })
  const {
    error: cloudEvalError,
    multiPv: cloudEvalMultiPv,
    result: currentCloudEval,
    retry: retryCloudEvaluation,
    status: cloudEvalStatus,
  } = useCloudEvaluation({
    fen,
    multiPv,
    enabled: shouldFetchCloudEvaluation({
      engineEnabled,
      isBatchReviewing,
      isImportingGame,
      tablebaseEligible: tablebase.eligible,
      tablebaseStatus: tablebase.status,
    }),
  })
  useLayoutEffect(() => {
    // Retry hands focus to a persistent status. Its text changes height as the
    // request settles; keep it exposed only while the reader is still on it.
    for (const ref of [analysisStatusRef, tablebaseStatusRef, cloudEvalStatusRef, openingExplorerStatusRef]) {
      const target = ref.current
      if (target && document.activeElement === target) {
        target.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' })
      }
    }
  }, [cloudEvalStatus, currentCloudEval, engineName, openingExplorer.data, openingExplorer.error, openingExplorer.loading, status, tablebase.result, tablebase.status])

  const finishBatchReview = useCallback(() => {
    flushReviewResults()
    if (reviewSessionRef.current) setFrozenReview(snapshotReviewSession(reviewSessionRef.current))
    reviewSessionRef.current = null
    setIsBatchReviewing(false)
  }, [flushReviewResults])

  const clearBatchReview = useCallback(() => {
    reviewPoolRunRef.current?.cancel()
    reviewPoolRunRef.current = null
    finishBatchReview()
    batchReviewQueueRef.current = []
    activeBatchReviewRef.current = null
    setBatchReviewProgress({ done: 0, total: 0 })
  }, [finishBatchReview])

  const stopBatchReview = useCallback(() => {
    clearBatchReview()
    stop()
  }, [clearBatchReview, stop])

  // A pool holds real engines. Leaving them running past an unmount would leak
  // four WASM instances and every thread under them.
  useEffect(() => () => {
    reviewPoolRunRef.current?.cancel()
    reviewPoolRunRef.current = null
    flushReviewResults()
  }, [flushReviewResults])

  const cancelStaleBackgroundAnalysis = useCallback(() => {
    const hadImportSweep = importSweepProgress.total > 0
      || importSweepQueueRef.current.length > 0
      || activeImportSweepRef.current !== null
    const hadBatchReview = isBatchReviewing
      || batchReviewQueueRef.current.length > 0
      || activeBatchReviewRef.current !== null

    if (hadImportSweep) clearImportSweep()
    if (hadBatchReview) clearBatchReview()
    if (hadImportSweep || hadBatchReview) stop()
  }, [clearBatchReview, clearImportSweep, importSweepProgress.total, isBatchReviewing, stop])

  const handleRetryEngine = useCallback(() => {
    if (!retryEngine()) return
    cancelStaleBackgroundAnalysis()
    skipFullAnalyzeFenRef.current = null
    // Hand focus over before this action disappears. A delayed handoff could
    // lose a race with the board's own move-focus restoration.
    analysisStatusRef.current?.focus()
  }, [cancelStaleBackgroundAnalysis, retryEngine])

  const startBatchReview = useCallback((options?: { fresh?: boolean; depth?: number }) => {
    if (!engineEnabled || reviewLineNodesRef.current.length <= 1) return
    if (engineEnabled && status === 'unloaded') {
      pendingReviewOptionsRef.current = options
      setPendingGameReview(true)
      loadEngine()
      return
    }
    if (!engineEnabled || (status !== 'ready' && status !== 'analyzing')) return
    // A review already in flight is replaced, not doubled. The button turns
    // into Stop while one runs, but the command palette's "Review game" does
    // not, and running it again started a second pool on top of the first:
    // eight engines, four of them unreachable, and the older pool later
    // reporting the review finished while the newer one was still working.
    // Measured at 8 live workers and 0 terminated before this line existed.
    reviewPoolRunRef.current?.cancel()
    reviewPoolRunRef.current = null
    flushReviewResults()
    // The line being read, not the game's main line -- see `reviewLineNodes`.
    const nodes = reviewLineNodesRef.current
    if (nodes.length <= 1) return

    const rootFen = gameTreeRef.current.root.fen
    const previous = reviewSessionRef.current ? snapshotReviewSession(reviewSessionRef.current) : frozenReview
    const session = createReviewSession(nodes, rootFen, {
      engine: evaluationEngine(activeProfile, engineName), depth: options?.depth ?? searchDepth, hashMb, showWdl,
    }, evaluationsByFenRef.current, previous, Date.now(), !options?.fresh)
    reviewSessionRef.current = session
    const targets = session.queue
    clearImportSweep()
    setBatchReviewProgress({ done: session.reused, total: session.total })
    setRunningReviewEvaluations(new Map(session.evaluations))
    // The rows read live while a pass is running, so they fill in as it goes.
    setFrozenReview(null)
    if (!targets.length) {
      batchReviewQueueRef.current = []
      activeBatchReviewRef.current = null
      // Every position was already evaluated, so the pass is over before it
      // began -- and a report that never ran is still a report.
      finishBatchReview()
      stop()
      return
    }

    activeBatchReviewRef.current = null
    setIsBatchReviewing(true)
    setBatchReviewTick(tick => tick + 1)
    stop()

    /**
     * Several engines at once where the device can afford them.
     *
     * A review is the slowest thing this app does and every position in it is
     * independent, so the wall clock is a scheduling choice. `planReviewPool`
     * decides whether the trade is worth making on this machine -- it divides
     * the reader's Hash rather than multiplying it, and falls back to one
     * engine on a phone, a short queue, or anything it cannot size.
     */
    const poolPlan = planReviewPool({
      profile: activeProfile,
      capabilities,
      queueLength: targets.length,
      hashMb,
      threadBudget: reviewThreadBudget,
      maxWorkers: reviewMaxWorkers,
    })
    if (poolPlan.workers <= 1) {
      batchReviewQueueRef.current = targets
      return
    }

    flushReviewResults()
    // Nothing is queued for the shared engine: while the pool runs, the effect
    // below sees an empty queue and a live pool and stands down.
    batchReviewQueueRef.current = []
    const run = runReviewPool({
      targets,
      plan: poolPlan,
      profile: activeProfile,
      depth: session.settings.depth,
      showWdl: session.settings.showWdl,
      callbacks: {
        onResult: (fen, snapshot) => {
          if (reviewSessionRef.current !== session) return
          reviewFlushRef.current.results.push([fen, snapshot])
          scheduleReviewFlush()
        },
        onProgress: () => {
          if (reviewSessionRef.current !== session) return
          reviewFlushRef.current.done += 1
          scheduleReviewFlush()
        },
      },
    })
    reviewPoolRunRef.current = run
    run.done
      .then(() => {
        if (reviewPoolRunRef.current !== run) return
        reviewPoolRunRef.current = null
        finishBatchReview()
      })
      .catch(() => {
        // Resume from this session's accepted results, including the final
        // buffered ones. The shared map may still prefer a deeper foreign
        // reading, and cannot tell which targets this review completed.
        if (reviewPoolRunRef.current !== run) return
        flushReviewResults()
        run.cancel()
        reviewPoolRunRef.current = null
        const remaining = planBatchReview(
          session.nodes,
          session.rootFen,
          session.evaluations,
          session.settings.depth,
          session.settings.engine,
        )
        batchReviewQueueRef.current = remaining.queue
        setBatchReviewProgress({ done: remaining.done, total: remaining.total })
        setBatchReviewTick(tick => tick + 1)
      })
  }, [activeProfile, capabilities, clearImportSweep, engineEnabled, engineName, finishBatchReview, flushReviewResults, frozenReview, hashMb, loadEngine, reviewMaxWorkers, reviewThreadBudget, scheduleReviewFlush, searchDepth, showWdl, status, stop])

  useEffect(() => {
    if (!isBatchReviewing) return
    const session = reviewSessionRef.current
    if (!session) return
    if ((status === 'ready' || status === 'analyzing')
      && !sameEvaluationEngine(session.settings.engine, evaluationEngine(activeProfile, engineName))) {
      clearBatchReview()
      stop()
      announce('Review stopped because the engine changed. Run Review Game again to use the new engine.', NOTICE_EXPLAIN_MS)
      return
    }
    // The pool owns its own engines and reports its own progress.
    if (reviewPoolRunRef.current) return
    // Read only to re-enter this effect; see `batchReviewTick`.
    void batchReviewTick

    if (!engineEnabled || status === 'disabled' || status === 'error') {
      batchReviewQueueRef.current = []
      activeBatchReviewRef.current = null
      finishBatchReview()
      return
    }

    if (activeBatchReviewRef.current && status === 'ready') {
      const target = activeBatchReviewRef.current
      const line = lines.find(line => line.multipv === 1 && line.fen === target.fen && line.purpose === 'batch-review')
      const recorded = engineLineToSnapshot(line, target.fen, Date.now())
      if (recorded) reviewFlushRef.current.results.push([recorded.fen, recorded.snapshot])
      reviewFlushRef.current.done += 1
      flushReviewResults()
      activeBatchReviewRef.current = null
    }

    if (status !== 'ready') return
    if (activeBatchReviewRef.current) return

    const nextTarget = batchReviewQueueRef.current.shift()
    if (!nextTarget) {
      finishBatchReview()
      return
    }

    activeBatchReviewRef.current = nextTarget
    analyze({
      fen: nextTarget.fen,
      purpose: 'batch-review',
      mode: 'review',
      limits: { depth: session.settings.depth },
      multiPv: 1,
      hashMb: session.settings.hashMb,
      showWdl: session.settings.showWdl,
      rootFen: nextTarget.rootFen,
      historyMoves: nextTarget.historyMoves,
    })
  }, [
    analyze,
    activeProfile,
    announce,
    batchReviewTick,
    clearBatchReview,
    engineEnabled,
    engineName,
    finishBatchReview,
    flushReviewResults,
    isBatchReviewing,
    lines,
    status,
    stop,
  ])

  const aiEnabled = workspaceMode === 'play' && (gameMode === 'human-vs-ai' || gameMode === 'ai-vs-ai')
  // The engine taking the board is the end of a replay.
  useEffect(() => {
    if (aiEnabled) setAutoplay(false)
  }, [aiEnabled])
  const aiPlayer = useAiPlayer(aiEnabled)
  const aiPlayerStatus = aiPlayer.status
  const cancelAiRequest = aiPlayer.cancelRequest
  const requestAiMove = aiPlayer.requestMove
  const retryAiPlayer = aiPlayer.retry
  const setAiPlayerDifficulty = aiPlayer.setDifficulty
  const readAiSearch = aiPlayer.readLastSearch
  const opponentRetryButtonRef = useRef<HTMLButtonElement | null>(null)
  const attachOpponentRetry = useCallback((button: HTMLButtonElement | null) => {
    const previous = opponentRetryButtonRef.current
    if (!button && previous && document.activeElement === previous) {
      boardStageRef.current?.focus({ preventScroll: true })
    }
    opponentRetryButtonRef.current = button
  }, [])
  const aiPlayerStatusRef = useRef(aiPlayerStatus)
  const [aiReadyTick, setAiReadyTick] = useState(0)

  /**
   * What the side to move in `searchFen` has on the clock, or null in an
   * untimed game. Read at the moment the search is asked for, so the speed
   * throttle's delay -- which is real time off that side's clock -- has already
   * come out of it.
   */
  const readClockForSearch = useCallback((searchFen: string) => {
    const clock = clockRef.current
    if (!clock) return null
    const side = searchFen.split(/\s+/)[1] === 'b' ? 'b' : 'w'
    return {
      remainingMs: remainingMs(clock, side, Date.now()),
      incrementMs: clock.control.incrementMs,
    }
  }, [])

  const cancelPendingAiMove = useCallback(() => {
    stepPendingNodeRef.current = null
    cancelAiRequest()
    aiMoveScheduledRef.current = false
    setIsAiThinking(false)
  }, [cancelAiRequest])

  /**
   * "How did I do?" — the question at the end of every game, which the app made
   * you answer in three steps: switch to Analysis, find the Review tab, press
   * Review Game. Play mode showed the result in the meta strip and offered
   * nothing to do about it.
   *
   * The review cannot start here: the engine is off in Play mode, and
   * `engineEnabled` only becomes true once the workspace switch has rendered.
   * So this asks, and the effect below starts it when the engine is actually up.
   */
  /**
   * Undo back to the last position the human was asked to move from.
   *
   * Reachable before this only as: left arrow, left arrow, play, space -- and
   * only correct at all since a played move started replacing the one it was
   * taken back over. Four keystrokes and a rule about variations is not a
   * takeback; a beginner who has just hung a queen needs a button.
   *
   * The clock is not refunded. Time spent is spent, which is what a takeback
   * does everywhere else it exists.
   */
  const takebackMove = useCallback(() => {
    const tree = gameTreeRef.current
    // The path to where the board *is*, not the whole main line: a takeback
    // undoes from the position in front of you, and after one the moves ahead
    // of the cursor are a line you already left.
    const line = tree.currentPath()
    const plies = takebackPlyCount({
      gameMode,
      playerColor,
      pliesPlayed: line.length - 1,
      turn: game.turn() === 'w' ? 'white' : 'black',
    })
    if (plies <= 0) return
    // A flag or a resignation ended the game; see takebackDisabledReason.
    if (endedOffBoardRef.current) return

    const target = line[line.length - 1 - plies]
    if (!target) return

    cancelPendingAiMove()
    const chess = tree.navigateTo(target.id)
    syncGameToNode(chess)
    // A takeback leaves the undone move ahead of the cursor, so the
    // end-of-line rule that turns the board after a move cannot see it.
    if (autoFlipBoard && gameMode === 'human-vs-human') setOrientation(chess.turn() === 'b' ? 'black' : 'white')
    // Straight back to playing: a takeback that leaves the game paused makes
    // the reader find the pause control before they can try again.
    pausedRef.current = false
    setPaused(false)
    // The clock follows the turn. A move hands the clock to the opponent and a
    // takeback hands the turn back, but nothing here told the clock: measured
    // in a 3+2 pass-and-play game, "White to move" over Black's clock counting
    // down. Same handover `resume` makes, and no refund -- the think that was
    // spent stays spent, the way a takeback works everywhere else.
    if (!endedOffBoardRef.current) {
      const now = Date.now(), turn = chess.turn()
      setClock(previous => (previous && !previous.flagged ? startSide(previous, turn, now) : previous))
    }
  }, [autoFlipBoard, cancelPendingAiMove, game, gameMode, playerColor, syncGameToNode])
  takebackMoveRef.current = takebackMove

  /**
   * "What should I play here?", answered without leaving the game.
   *
   * At full strength rather than at the opponent's: the question is what the
   * best move is, not what a 1500 would find. `requestMove` re-applies the
   * difficulty whenever it changes, so the engine is back at the opponent's
   * setting by its own next move — no restore needed here, and none that could
   * be missed.
   */
  const requestHint = useCallback(() => {
    if (hintDisabledReason({
      workspaceMode,
      gameMode,
      turn: game.turn() === 'w' ? 'white' : 'black',
      playerColor,
      gameOver: Boolean(readBoardEnding()) || Boolean(endedOffBoardRef.current),
      engineReady: aiPlayerStatusRef.current === 'ready',
      busy: isHinting,
    })) return

    const askedFor = game.fen()
    setIsHinting(true)
    setHintMove(null)
    const tree = gameTreeRef.current
    const history = aiSearchHistory(
      askedFor,
      tree.current.fen,
      tree.root.fen,
      tree.currentPath().slice(1).map(node => node.uci),
    )
    // The clock is passed here too: a hint asked with eight seconds left
    // should answer in well under eight seconds, and it is your clock running
    // while it thinks.
    void requestAiMove(askedFor, HINT_DIFFICULTY, history, readClockForSearch(askedFor))
      .then(uci => {
        setIsHinting(false)
        // The board may have moved on while the engine was looking.
        if (!uci || game.fen() !== askedFor) return
        setHintMove(uci)
      })
      .catch(() => setIsHinting(false))
  }, [game, gameMode, isHinting, playerColor, readBoardEnding, readClockForSearch, requestAiMove, workspaceMode])
  const requestHintRef = useRef(requestHint)
  requestHintRef.current = requestHint

  /**
   * A hint is drawn on the board, and on a phone the Hint button sits below
   * it: by the time the answer arrived the reader had scrolled down to press
   * it, and the green arrow was drawn out of sight while the panel said to
   * look at the board. Bring the board back when it is not already whole on
   * screen -- which beside the panels, on a desktop, it always is.
   */
  useEffect(() => {
    if (!hintMove || !showBoardArrows) return
    const board = boardStageRef.current?.querySelector<HTMLElement>('.board-area')
    if (!board) return
    // Measured against the scrolling area, not the window: on a phone the
    // bottom bar is fixed over the window's last few hundred pixels.
    const rect = board.getBoundingClientRect()
    const frame = board.closest('.main-container')?.getBoundingClientRect()
    const top = Math.max(0, frame?.top ?? 0)
    const bottom = Math.min(window.innerHeight, frame?.bottom ?? window.innerHeight)
    if (rect.top >= top - 1 && rect.bottom <= bottom + 1) return
    board.scrollIntoView({ block: 'nearest', behavior: reduceMotion ? 'instant' : 'smooth' })
  }, [hintMove, reduceMotion, showBoardArrows])

  const hintReason = hintDisabledReason({
    workspaceMode,
    gameMode,
    turn: game.turn() === 'w' ? 'white' : 'black',
    playerColor,
    gameOver: isGameOver || Boolean(endedOffBoard),
    engineReady: aiPlayerStatus === 'ready',
    busy: isHinting,
  })
  const hintSan = hintMove ? uciToSan(fen, hintMove) : null

  const takebackPlies = takebackPlyCount({
    gameMode,
    playerColor,
    pliesPlayed: currentPathNodes.length - 1,
    turn: game.turn() === 'w' ? 'white' : 'black',
  })
  const takebackReason = takebackDisabledReason({
    gameMode,
    pliesPlayed: currentPathNodes.length - 1,
    plies: takebackPlies,
    endedOffBoard: Boolean(endedOffBoard),
  })


  const reviewFinishedGame = useCallback(() => {
    cancelPendingAiMove()
    pause()
    setSettingsOpen(false)
    setWorkspaceMode('analysis')
    setAnalysisTab('review')
    setRightWidth(width => width || preferredRightWidthRef.current)
    setAnalysisPanelRevealTick(tick => tick + 1)
    pendingReviewOptionsRef.current = undefined
    setPendingGameReview(true)
  }, [cancelPendingAiMove, pause])

  useEffect(() => {
    if (!pendingGameReview) return
    // Going back to Play, or anywhere the engine is not, cancels the request
    // rather than leaving it armed for the next time Analysis is opened.
    if (!engineEnabled) {
      pendingReviewOptionsRef.current = undefined
      setPendingGameReview(false)
      return
    }
    if (status === 'error') {
      pendingReviewOptionsRef.current = undefined
      setPendingGameReview(false)
      return
    }
    if (status === 'unloaded') {
      loadEngine()
      return
    }
    // 'disabled' is precisely what the engine reports on the way out of Play
    // mode: the worker for Analysis has not booted yet. Treating it as a
    // failure -- which this did -- cancelled every request on the render right
    // after the click, so the button switched tabs and silently reviewed
    // nothing. Waiting through 'disabled' and 'loading' is the whole job.
    if (status !== 'ready') return
    const pendingOptions = pendingReviewOptionsRef.current
    pendingReviewOptionsRef.current = undefined
    setPendingGameReview(false)
    startBatchReview(pendingOptions)
  }, [engineEnabled, loadEngine, pendingGameReview, startBatchReview, status])


  useEffect(() => {
    aiPlayerStatusRef.current = aiPlayerStatus
    if (aiPlayerStatus === 'ready') {
      setAiReadyTick(tick => tick + 1)
    }
  }, [aiPlayerStatus])

  useEffect(() => {
    if (workspaceMode !== 'play') return
    // Stop in-flight engine work, but keep the results. Evaluations are keyed by
    // FEN and the position has not changed — only the view has. Discarding them
    // threw away a whole game review the moment someone glanced at Play.
    stop()
    clearImportSweep()
    clearBatchReview()
    setPendingShallowAnalyzeFen(null)
  }, [clearBatchReview, clearImportSweep, stop, workspaceMode])

  const primaryLine = lines.find(l => l.multipv === 1) ?? lines[0]
  const currentLastBestMove = lastBestMoveFen === fen ? lastBestMove : null
  const currentLastPonderMove = lastPonderMoveFen === fen ? lastPonderMove : null

  // ── Capture evaluations ──────────────────────────────
  useEffect(() => {
    if (!engineEnabled) return
    // A threat search is a null-move position that is not in the game, so its
    // reading does not belong in a map keyed by positions that are.
    if (primaryLine?.purpose === 'threat') return
    const recorded = engineLineToSnapshot(primaryLine, fen, Date.now())
    if (!recorded) return

    setEvaluationsByFen(prev => recordEvaluation(prev, recorded.fen, recorded.snapshot))
    // Depends on the whole line rather than a dozen of its fields. That runs the
    // effect on every flush instead of only on a relevant change, and it is
    // safe because `recordEvaluation` returns the very same map when nothing
    // improves -- `sameEvaluationSnapshot` ignores `searchedAt`, so a repeated
    // reading is a no-op rather than a new identity. The map identity is what
    // auto-save debounces on, and there is a test for exactly that burst.
  }, [engineEnabled, fen, primaryLine])

  useEffect(() => {
    if (!engineEnabled || !currentCloudEval) return
    const snapshot = cloudEvalToSnapshot(fen, currentCloudEval)
    if (!snapshot) return

    setEvaluationsByFen(previous => recordEvaluation(previous, fen, snapshot))
  }, [currentCloudEval, engineEnabled, fen])

  // ── Viewport ─────────────────────────────────────────
  useEffect(() => {
    let resizeFrame: number | null = null
    let resizePending = false
    const activePointers = new Set<number>()
    const onResize = () => {
      if (activePointers.size) {
        resizePending = true
        return
      }
      if (resizeFrame !== null) return
      resizeFrame = window.requestAnimationFrame(() => {
        resizeFrame = null
        // A rem observation can arrive between pointer-down and pointer-up.
        // Keep the pressed control in place until that gesture completes.
        if (activePointers.size) {
          resizePending = true
          return
        }
        resizePending = false
        const next = readViewport()
        // Finish in this frame: a deferred React commit could otherwise land
        // inside the next press, after the pointer guard was checked.
        flushSync(() => {
          setViewport(previous => previous.width === next.width && previous.height === next.height
            && previous.rem === next.rem && previous.scrollbar === next.scrollbar ? previous : next)
        })
      })
    }
    const onPointerDown = (event: PointerEvent) => { activePointers.add(event.pointerId) }
    const onPointerEnd = (event: PointerEvent) => {
      activePointers.delete(event.pointerId)
      if (!activePointers.size && resizePending) onResize()
    }
    const onPointerOut = (event: PointerEvent) => {
      if (event.relatedTarget === null) onPointerEnd(event)
    }
    const onBlur = () => {
      activePointers.clear()
      if (resizePending) onResize()
    }
    window.addEventListener('resize', onResize)
    window.addEventListener('pointerdown', onPointerDown, { capture: true, passive: true })
    window.addEventListener('pointerup', onPointerEnd, true)
    window.addEventListener('pointercancel', onPointerEnd, true)
    window.addEventListener('pointerout', onPointerOut, true)
    window.addEventListener('blur', onBlur)
    // Text-only enlargement can change rem units without a window resize.
    // Observe a unit-sized box, independent of the board we are sizing.
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(onResize)
    if (remProbeRef.current) observer?.observe(remProbeRef.current)
    return () => {
      observer?.disconnect()
      if (resizeFrame !== null) window.cancelAnimationFrame(resizeFrame)
      window.removeEventListener('resize', onResize)
      window.removeEventListener('pointerdown', onPointerDown, true)
      window.removeEventListener('pointerup', onPointerEnd, true)
      window.removeEventListener('pointercancel', onPointerEnd, true)
      window.removeEventListener('pointerout', onPointerOut, true)
      window.removeEventListener('blur', onBlur)
    }
  }, [])

  // ── Auto-analyze ─────────────────────────────────────
  // A profile change or retry requeues automatic work once. Status changes do not
  // restart a search, and the Auto toggle still decides whether to run one.
  const keepSearching = continuousAnalysis && analysisExperience === 'pro'
  const automaticPositionRef = useRef<AnalysisTarget | null>(null)
  useEffect(() => {
    const previous = automaticPositionRef.current
    const positionChanged = !previous || previous.fen !== fen || previous.rootFen !== currentRootFen
      || previous.pathMovesKey !== currentPathMovesKey
    automaticPositionRef.current = { fen, rootFen: currentRootFen, pathMovesKey: currentPathMovesKey }
    if (!engineEnabled) return
    if (isImportingGame) return
    if (isBatchReviewing) return
    if (isGameOver) {
      // Navigation must stop the old position's search as well as avoid a new
      // one. Once here, settings changes must not cancel an explicit Analyze.
      if (positionChanged || pendingShallowAnalyzeFen || pendingPonderFen) stop()
      setPendingShallowAnalyzeFen(null)
      setPendingPonderFen(null)
      return
    }
    if (skipFullAnalyzeFenRef.current && skipFullAnalyzeFenRef.current !== fen) {
      skipFullAnalyzeFenRef.current = null
    }

    if (pendingShallowAnalyzeFen && pendingShallowAnalyzeFen === fen) {
      analyze({
        fen,
        purpose: 'import-load',
        mode: 'custom',
        limits: { movetime: IMPORT_LOAD_MOVETIME_MS },
        multiPv: IMPORT_SHALLOW_MULTIPV,
        hashMb,
        showWdl,
        rootFen: currentRootFen,
        historyMoves: currentPathMovesKey ? currentPathMovesKey.split(' ') : [],
      })
      // Prevent immediately kicking off a full-depth pass on the same imported position.
      skipFullAnalyzeFenRef.current = fen
      setPendingShallowAnalyzeFen(null)
      return
    }

    // Until the board moves, or to the slider's depth: see `continuousAnalysis`.
    const autoLimits: UciGoLimits = keepSearching
      ? { infinite: true }
      : { depth: searchDepth }

    if (pendingPonderFen && pendingPonderFen === fen) {
      analyze({
        fen,
        purpose: 'review-ponder',
        mode: keepSearching ? 'infinite' : 'custom',
        limits: keepSearching ? autoLimits : { depth: Math.max(searchDepth, MOVE_PONDER_MIN_DEPTH) },
        multiPv,
        hashMb,
        showWdl,
        rootFen: currentRootFen,
        historyMoves: currentPathMovesKey ? currentPathMovesKey.split(' ') : [],
      })
      skipFullAnalyzeFenRef.current = fen
      setPendingPonderFen(null)
      return
    }

    if (!autoAnalyze) return
    if (settledAnalysisTarget.fen !== fen) return
    if (settledAnalysisTarget.rootFen !== currentRootFen) return
    if (settledAnalysisTarget.pathMovesKey !== currentPathMovesKey) return
    if (skipFullAnalyzeFenRef.current === settledAnalysisTarget.fen) return

    analyze({
      fen: settledAnalysisTarget.fen,
      purpose: 'auto',
      mode: keepSearching ? 'infinite' : 'custom',
      limits: autoLimits,
      multiPv,
      hashMb,
      showWdl,
      rootFen: settledAnalysisTarget.rootFen,
      historyMoves: settledAnalysisTarget.pathMovesKey ? settledAnalysisTarget.pathMovesKey.split(' ') : [],
    })
  }, [
    analyze,
    autoAnalyze,
    currentPathMovesKey,
    currentRootFen,
    engineEnabled,
    engineProfile,
    engineRetryCount,
    fen,
    hashMb,
    isBatchReviewing,
    isGameOver,
    isImportingGame,
    keepSearching,
    multiPv,
    pendingPonderFen,
    pendingShallowAnalyzeFen,
    searchDepth,
    settledAnalysisTarget,
    showWdl,
    stop,
  ])

  // ── Imported game background sweep ───────────────────
  useEffect(() => {
    if (!engineEnabled) return
    if (isImportingGame) return
    if (isBatchReviewing) return

    if (activeImportSweepRef.current && status === 'ready') {
      activeImportSweepRef.current = null
      setImportSweepProgress(previous => ({
        total: previous.total,
        sampledFrom: previous.sampledFrom,
        done: Math.min(previous.total, previous.done + 1),
      }))
    }

    if (status !== 'ready') return
    if (pendingPonderFen) return
    if (pendingShallowAnalyzeFen) return
    if (activeImportSweepRef.current) return

    const nextTarget = importSweepQueueRef.current.shift()
    if (!nextTarget) return

    activeImportSweepRef.current = nextTarget
    analyze({
      fen: nextTarget.fen,
      purpose: 'import-sweep',
      mode: 'custom',
      limits: { movetime: IMPORT_SWEEP_MOVETIME_MS },
      multiPv: IMPORT_SWEEP_MULTIPV,
      hashMb,
      showWdl,
      rootFen: nextTarget.rootFen,
      historyMoves: nextTarget.historyMoves,
    })
  }, [
    analyze,
    engineEnabled,
    hashMb,
    isBatchReviewing,
    isImportingGame,
    pendingPonderFen,
    pendingShallowAnalyzeFen,
    showWdl,
    status,
  ])

  const parsedSearchMoveInput = useMemo(() => parseCandidateMoveInput(searchMovesInput, fen), [fen, searchMovesInput])
  const parsedSearchMoves = parsedSearchMoveInput.validMoves
  const invalidSearchMoveTokens = parsedSearchMoveInput.invalidTokens
  const invalidSearchMovePreview = invalidSearchMoveTokens.slice(0, 3).join(', ')
  const openingTotals = openingExplorer.data
    ? {
      white: openingExplorer.data.white,
      draws: openingExplorer.data.draws,
      black: openingExplorer.data.black,
    }
    : null
  const openingTotalGames = openingTotals
    ? openingTotals.white + openingTotals.draws + openingTotals.black
    : 0
  const openingTopMoves = useMemo(() => (openingExplorer.data?.moves ?? []).slice(0, 5), [openingExplorer.data?.moves])
  const openingTopBookMove = openingTopMoves[0]
  const currentFenLines = useMemo(() => lines.filter(line => !line.fen || line.fen === fen), [fen, lines])
  const coachLine = currentFenLines.find(line => line.multipv === 1) ?? currentFenLines[0] ?? null
  const candidateSearchMoves = coachLine?.searchMoves ?? []
  const isCandidateSearch = candidateSearchMoves.length > 0
  const unrestrictedCoachLine = isCandidateSearch ? null : coachLine
  const coachCloudScore = currentCloudEval?.pvs[0]
    ? cloudLineToSideToMoveScore(fen, currentCloudEval.pvs[0])
    : null
  /**
   * The stored reading for the board position, or the result when there is
   * none because the game is over.
   *
   * The engine answers a mated position with `score mate 0`, which is not a
   * score, so the last position of a game never reached the map: the eval bar
   * sat at an even split under the mated king and the Coach card read "...".
   * The review rows had a fallback for exactly this; the bar and the card
   * read the map directly and did not.
   */
  const currentEvaluation = useMemo<EvalSnapshot | undefined>(
    () => boardEnding?.result === '1/2-1/2'
      ? { cp: 0, wdl: { w: 0, d: 1000, l: 0 } }
      : boardEnding ? terminalSnapshotForFen(fen) ?? undefined : evaluationsByFen.get(fen),
    [boardEnding, evaluationsByFen, fen],
  )
  /**
   * The score to print where a number would be. The terminal snapshot above
   * carries the mate sentinel, which formats as "-100.00" -- a number, but
   * not one anybody means under a checkmate.
   */
  const endingScore = boardEnding ? gameResultScore(boardEnding.result) : null
  // The position has one authoritative reading, shared with the bar and graph.
  // A shallower local search may still offer a useful candidate line below.
  const coachPositionScore = currentEvaluation ?? unrestrictedCoachLine ?? coachCloudScore
  const positionSource = currentEvaluation ?? unrestrictedCoachLine
  const positionEngineChanged = Boolean(positionSource?.engine && positionSource.engine.profile !== activeProfile.id)
  const coachEvaluation = endingScore ?? (coachPositionScore
    ? formatWhitePovEvaluation(fen, coachPositionScore.cp, coachPositionScore.mate)
    : tablebase.result ? tablebaseSummary(tablebase.result) : '...')
  /**
   * The same reading as `coachEvaluation`, in words.
   *
   * Coach mode exists to say things in plain language, and the one number at
   * the top of it was the least plain thing on the panel. Whichever source the
   * evaluation came from, this is that reading turned White-relative and
   * described, with the percentage the White score graph plots for it, so
   * the sentence cannot disagree with the graph beside it.
   */
  const coachVerdict = (() => {
    // A finished game is described by how it finished. "White is completely
    // winning · 100% for White" under a checkmate is true and beside the point.
    if (boardEnding) return boardEnding.label
    const source = coachPositionScore
    if (!source) return null
    return describeAdvantage(
      typeof source.cp === 'number' ? normalizeWhitePovCp(fen, source.cp) : undefined,
      typeof source.mate === 'number' ? normalizeWhitePovMate(fen, source.mate) : undefined,
      whiteScoreEstimate(fen, source),
    )
  })()

  const tablebaseTopMove = tablebase.result?.moves[0]?.uci ?? null
  const coachBestMove = boardEnding ? null : selectCoachBestMove({
    engine: coachLine?.pv[0],
    cloud: currentCloudEval?.pvs[0]?.moves[0],
    stored: currentEvaluation?.bestMove,
    last: currentLastBestMove,
    tablebase: tablebaseTopMove,
  })
  const coachBestMoveIsTablebase = isExactTablebaseCoachMove(coachBestMove, tablebaseTopMove)
  /**
   * A drill asks for the next move of a line from memory, and the engine's
   * best move is very often that move: drilling 1.e4 e5 2.Nf3 drew Nf3 in
   * green on the board and named it in the Coach card. Review practice already
   * keeps its answer off the board for the same reason; while the drill waits
   * for the reader's move, so does this, until a miss reveals it.
   */
  const drillAwaitingAnswer = Boolean(
    drill && !drill.revealed && drill.expectedFen === fen && isDrillTurn(drill.line, drill.ply),
  )
  const coachBestMoveText = boardEnding ? 'None' : drillAwaitingAnswer ? 'Hidden' : bestMoveLabel(fen, coachBestMove)
  const coachReplyMove = boardEnding || coachBestMoveIsTablebase
    ? null
    : coachLine?.pv[1] ?? currentCloudEval?.pvs[0]?.moves[1] ?? currentLastPonderMove ?? null
  const coachReplyMoveText = boardEnding ? 'None' : drillAwaitingAnswer ? 'Hidden' : ponderMoveLabel(fen, coachBestMove, coachReplyMove)
  const coachDepth = currentEvaluation ? currentEvaluation.depth : unrestrictedCoachLine?.depth ?? currentCloudEval?.depth
  // A tile labelled Depth reports a depth or nothing. It used to fall back to
  // the engine status, so it read "analyzing" in a row of numbers -- and then,
  // once cloud evals arrived, it reported theirs as though this app had reached
  // 75 plies. It says whose depth it is.
  const coachSource = coachReadingSource({
    gameOver: Boolean(boardEnding),
    hasEngineLine: !currentEvaluation && Boolean(unrestrictedCoachLine),
    hasCloudScore: !currentEvaluation && Boolean(coachCloudScore),
    hasStored: Boolean(currentEvaluation),
    storedPurpose: currentEvaluation?.purpose,
    hasTablebase: Boolean(tablebase.result),
  })
  const coachDepthReading = describeCoachDepth(
    coachSource,
    coachDepth,
    !coachPositionScore && Boolean(tablebase.result),
  )
  const engineTelemetry = engineTelemetryLabel(coachLine)
  const coachTablebaseLine = tablebaseTopMove
    ? [
      bestMoveLabel(fen, tablebaseTopMove),
      tablebase.result?.moves[0] ? tablebaseMoveSummary(tablebase.result.moves[0]) : null,
    ].filter(Boolean).join(' · ')
    : ''
  const coachLineSan = boardEnding ? '' : coachBestMoveIsTablebase
    ? coachTablebaseLine
    : coachLine
      ? pvToSan(coachLine.fen ?? fen, coachLine, 6)
      : currentCloudEval?.pvs[0]
        ? pvToSan(fen, { multipv: 1, depth: currentCloudEval.depth, pv: currentCloudEval.pvs[0].moves }, 6)
        : coachTablebaseLine
  /**
   * "What is the opponent threatening?" — a null-move search, which is how
   * every GUI answers it: hand the engine the same position with the other side
   * to move and its best move is the thing you have to stop.
   *
   * Run on demand rather than live, because there is one engine and one queue:
   * a standing threat search would be fighting the analysis of the position the
   * reader is actually looking at.
   */
  const requestThreat = useCallback(() => {
    if (!engineEnabled || threatRequest) return

    const probe = nullMoveProbe(fen)
    if (!probe.ok) {
      setThreatError(probe.reason)
      setThreatRequest(null)
      setThreatResult(null)
      return
    }

    setThreatError(null)
    setThreatResult(null)
    threatSettledRef.current = null
    setThreatRequest({ boardFen: fen, probeFen: probe.fen })
    cancelStaleBackgroundAnalysis()
    analyze({
      fen: probe.fen,
      purpose: 'threat',
      mode: 'custom',
      limits: { movetime: THREAT_MOVETIME_MS },
      multiPv: 1,
      hashMb,
      showWdl: false,
    })
  }, [analyze, cancelStaleBackgroundAnalysis, engineEnabled, fen, hashMb, threatRequest])
  requestThreatRef.current = requestThreat

  /**
   * Take the answer as it lands, then put the engine back on the position the
   * reader is looking at.
   *
   * Keyed off `lastBestMoveFen` rather than the engine status: it is set
   * exactly when a `bestmove` arrives for a given search, so there is no window
   * where a not-yet-started search looks finished.
   */
  useEffect(() => {
    if (!threatRequest) return
    if (lastBestMoveFen !== threatRequest.probeFen) return
    if (threatSettledRef.current === threatRequest.probeFen) return
    threatSettledRef.current = threatRequest.probeFen

    const line = lines.find(item => item.fen === threatRequest.probeFen && item.multipv === 1)
    const uci = line?.pv[0] ?? lastBestMove

    if (uci) {
      setThreatResult({
        boardFen: threatRequest.boardFen,
        uci,
        san: uciToSan(threatRequest.probeFen, uci) ?? uci,
        evaluation: formatWhitePovEvaluation(threatRequest.probeFen, line?.cp, line?.mate),
      })
    } else {
      setThreatError('The engine did not name a threat in this position.')
    }

    setThreatRequest(null)
    // The threat search replaced whatever was running, so hand the engine back
    // the board position rather than leaving the Coach card reading "...".
    if (threatRequest.boardFen === fen) setPendingPonderFen(threatRequest.boardFen)
  }, [fen, lastBestMove, lastBestMoveFen, lines, threatRequest])

  // A threat belongs to the position it was asked about, and nothing else.
  useEffect(() => {
    setThreatResult(previous => (previous && previous.boardFen !== fen ? null : previous))
    setThreatError(null)
    setThreatRequest(null)
  }, [fen])

  // A worker replacement discards its pending search. Returning to Analysis
  // or selecting another engine must leave the question available to ask again.
  useEffect(() => {
    setThreatRequest(null)
    setThreatError(null)
  }, [engineEnabled, engineProfile])

  useEffect(() => {
    if (status !== 'error' || !threatRequest) return
    setThreatRequest(null)
    setThreatError('The engine could not finish reading the threat. Ask again when the engine is ready.')
  }, [status, threatRequest])

  const activeThreat = threatResult && threatResult.boardFen === fen ? threatResult : null
  const isProbingThreat = threatRequest !== null

  const currentEngineBestUci = unrestrictedCoachLine?.pv[0] ?? null
  const engineBookAgreement = currentEngineBestUci && openingTopBookMove
    ? currentEngineBestUci === openingTopBookMove.uci
    : null
  const coachMoveInsight = describeBestMove(
    fen,
    coachBestMove,
    currentFenLines,
    openingTopBookMove?.uci,
    tablebaseTopMove,
  )

  const toggleOpeningSpeed = useCallback((speed: OpeningSpeed) => {
    setOpeningSpeeds(previous => {
      const alreadySelected = previous.includes(speed)
      if (alreadySelected) {
        const next = previous.filter(item => item !== speed)
        return next.length ? next : previous
      }

      const ordered = [...previous, speed]
      return OPENING_SPEEDS.filter(item => ordered.includes(item))
    })
  }, [])

  const openOpeningIntel = useCallback(() => {
    revealOpeningIntelRef.current = { source: document.activeElement }
    setAnalysisExperience('pro')
    setAnalysisTab('analyze')
  }, [])

  useEffect(() => {
    const request = revealOpeningIntelRef.current
    if (!request) return
    if (backgroundUiHidden || workspaceMode !== 'analysis') {
      revealOpeningIntelRef.current = null
      return
    }
    if (analysisTab !== 'analyze' || analysisExperience !== 'pro') return
    revealOpeningIntelRef.current = null
    if (document.activeElement !== document.body && document.activeElement !== request.source) return
    const token = openingIntelRef.current?.querySelector<HTMLInputElement>('.opening-token-input')
    if (!token) return
    token.focus({ preventScroll: true })

    const revealOpeningIntel = () => {
      if (document.activeElement !== token) return
      const openingIntel = openingIntelRef.current
      if (!openingIntel) return
      const panel = openingIntel.closest('.panel-inner') as HTMLElement | null
      const scrollContainer = isMobileLayout ? mainContainerRef.current : panel
      if (!scrollContainer) {
        openingIntel.scrollIntoView({ block: 'start', behavior: 'instant' })
      } else {
        const containerRect = scrollContainer.getBoundingClientRect()
        const targetRect = openingIntel.getBoundingClientRect()
        const style = getComputedStyle(scrollContainer)
        const pinnedInset = Number.parseFloat(style.scrollPaddingTop) || 0
        const top = scrollContainer.scrollTop + targetRect.top - containerRect.top - pinnedInset - 12
        scrollContainer.scrollTo({ top: Math.max(0, top), behavior: 'instant' })
        const visibleTop = Math.max(0, containerRect.top + pinnedInset)
        const visibleBottom = Math.min(innerHeight, containerRect.bottom)
        if (visibleBottom > visibleTop && scrollContainer.scrollHeight > scrollContainer.clientHeight
          && ['auto', 'scroll', 'hidden'].includes(style.overflowY)) {
          const field = token.getBoundingClientRect()
          const delta = field.bottom > visibleBottom ? field.bottom - visibleBottom
            : field.top < visibleTop ? field.top - visibleTop : 0
          scrollContainer.scrollBy({ top: delta, behavior: 'instant' })
          return
        }
      }
      // A short viewport may fit the heading but cover the field. Native
      // scrolling also reaches the outer page when workspace chrome scrolls.
      token.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' })
    }

    revealOpeningIntel()
    return scheduleRevealRetries(revealOpeningIntel, [120, 320])
  }, [analysisExperience, analysisTab, backgroundUiHidden, isMobileLayout, workspaceMode])

  const resetSavedWorkspace = useCallback(() => {
    try {
      window.localStorage.removeItem(ANALYSIS_SETTINGS_STORAGE_KEY)
    } catch {
      // Ignore localStorage failures (private mode / quota).
    }

    setWorkspaceMode(DEFAULT_PERSISTED_SETTINGS.workspaceMode)
    hasAutoOpenedAnalysisLeftRef.current = false
    // The layout is the workspace too: panels that were dragged wide come back
    // at their defaults, rather than the reset writing the old widths back.
    preferredLeftWidthRef.current = DEFAULT_PERSISTED_SETTINGS.leftPanelWidth
    preferredRightWidthRef.current = DEFAULT_PERSISTED_SETTINGS.rightPanelWidth
    setRightWidth(DEFAULT_PERSISTED_SETTINGS.rightPanelWidth)
    setLeftWidth(0)
    setSearchDepth(DEFAULT_PERSISTED_SETTINGS.searchDepth)
    setMultiPv(defaultMultiPv())
    setHashMb(defaultHashMb())
    setReviewMaxWorkers(DEFAULT_PERSISTED_SETTINGS.reviewMaxWorkers)
    setShowWdl(DEFAULT_PERSISTED_SETTINGS.showWdl)
    setAutoAnalyze(DEFAULT_PERSISTED_SETTINGS.autoAnalyze)
    setEngineProfile(DEFAULT_PERSISTED_SETTINGS.engineProfile)
    setAnalysisTab(DEFAULT_PERSISTED_SETTINGS.analysisTab)
    setAnalysisExperience(DEFAULT_PERSISTED_SETTINGS.analysisExperience)
    setActivePreset(DEFAULT_PERSISTED_SETTINGS.activePreset)
    setAnalyzeMode(DEFAULT_PERSISTED_SETTINGS.analyzeMode)
    setShowAdvancedAnalyze(DEFAULT_PERSISTED_SETTINGS.showAdvancedAnalyze)
    setQuickMovetimeMs(DEFAULT_PERSISTED_SETTINGS.quickMovetimeMs)
    setMateTarget(DEFAULT_PERSISTED_SETTINGS.mateTarget)
    setLimitNodes(DEFAULT_PERSISTED_SETTINGS.limitNodes ?? '')
    setSearchMovesInput(DEFAULT_PERSISTED_SETTINGS.searchMovesInput)
    setUseClockLimits(DEFAULT_PERSISTED_SETTINGS.useClockLimits)
    setWhiteTimeMs(DEFAULT_PERSISTED_SETTINGS.whiteTimeMs)
    setBlackTimeMs(DEFAULT_PERSISTED_SETTINGS.blackTimeMs)
    setWhiteIncMs(DEFAULT_PERSISTED_SETTINGS.whiteIncMs)
    setBlackIncMs(DEFAULT_PERSISTED_SETTINGS.blackIncMs)
    setMovesToGo(DEFAULT_PERSISTED_SETTINGS.movesToGo ?? '')
    setExpertModeEnabled(DEFAULT_PERSISTED_SETTINGS.expertModeEnabled)
    setLabCommandHistory(DEFAULT_PERSISTED_SETTINGS.labCommandHistory)
    setOpeningSource(DEFAULT_PERSISTED_SETTINGS.openingSource)
    setOpeningSpeeds(DEFAULT_PERSISTED_SETTINGS.openingSpeeds)
    setOpeningRatingPreset(DEFAULT_PERSISTED_SETTINGS.openingRatingPreset)
    setOpeningAuthToken('')
    setReviewBookError(null)
    setReviewBookTerminalPly(null)
    setShowBoardArrows(DEFAULT_PERSISTED_SETTINGS.showBoardArrows)
    setShowTopMoveArrows(DEFAULT_PERSISTED_SETTINGS.showTopMoveArrows)
    setTopMoveArrowCount(DEFAULT_PERSISTED_SETTINGS.topMoveArrowCount)
    setContinuousAnalysis(DEFAULT_PERSISTED_SETTINGS.continuousAnalysis)
    setBlunderNudges(DEFAULT_PERSISTED_SETTINGS.blunderNudges)
    setBlindfold(DEFAULT_PERSISTED_SETTINGS.blindfold)
    // Not the theme. This button says "Clears persisted analyze/lab controls
    // for this browser", and light/dark is neither -- it is the whole app's
    // appearance. It was added to this list by the commit that introduced the
    // light theme, alongside every other new field, and it is the only
    // non-analyze setting here: `boardThemeId`, `soundEnabled`,
    // `timeControlId`, `lastDifficulty` and `lastSideChoice` are all
    // deliberately absent. So a reader on Light who cleared their analyze
    // controls had the app go dark on them, with nothing offering to.
    setOpeningPrefetchTick(0)
    labConsoleCopyVersionRef.current += 1
    setEngineLabError(null)
    labCommandDraftVersionRef.current += 1
    labHistoryCursorRef.current = null
    setEngineLabCommand('')
    cancelLabConsolePublication()
    labConsoleBufferRef.current = []
    setEngineLabOutputLines([])
    setLabConsoleSession(0)
    setEngineLabCopiedText(null)
    setLastLabRun(null)
    setPendingPromotion(null)
    clearBatchReview()
  }, [cancelLabConsolePublication, clearBatchReview])

  const applyPreset = useCallback((presetId: AnalyzePresetId) => {
    setActivePreset(presetId)
    setShowAdvancedAnalyze(false)
    setUseClockLimits(false)
    setLimitNodes('')
    setSearchMovesInput('')
    setMovesToGo('')

    if (presetId === 'blunder-check') {
      setAnalyzeMode('quick')
      setQuickMovetimeMs(350)
      setSearchDepth(12)
      setMultiPv(1)
      return
    }

    if (presetId === 'game-review') {
      setAnalyzeMode('review')
      setSearchDepth(16)
      setMultiPv(2)
      return
    }

    if (presetId === 'deep-candidate') {
      setAnalyzeMode('deep')
      setSearchDepth(24)
      setMultiPv(4)
      setShowAdvancedAnalyze(true)
      setLimitNodes(2_000_000)
      return
    }

    setAnalyzeMode('mate')
    setMateTarget(6)
    setMultiPv(1)
  }, [])

  const runAnalyze = useCallback((candidateMoves?: string[]) => {
    if (!engineEnabled) return
    cancelStaleBackgroundAnalysis()
    const limits: UciGoLimits = {}
    if (analyzeMode === 'quick') {
      limits.movetime = normalizeRequiredIntegerInput(quickMovetimeMs, QUICK_MOVETIME_BOUNDS)
    }
    if (analyzeMode === 'deep' || analyzeMode === 'review') limits.depth = searchDepth
    if (analyzeMode === 'mate') {
      limits.mate = normalizeRequiredIntegerInput(mateTarget, MATE_TARGET_BOUNDS)
    }
    if (analyzeMode === 'infinite') limits.infinite = true

    const normalizedLimitNodes = normalizeOptionalIntegerInput(limitNodes, LIMIT_NODES_BOUNDS)
    const useAdvancedLimits = showAdvancedAnalyze || candidateMoves !== undefined
    if (useAdvancedLimits && typeof normalizedLimitNodes === 'number') {
      limits.nodes = normalizedLimitNodes
    }
    if (useAdvancedLimits && useClockLimits) {
      limits.wtime = normalizeRequiredIntegerInput(whiteTimeMs, CLOCK_TIME_BOUNDS)
      limits.btime = normalizeRequiredIntegerInput(blackTimeMs, CLOCK_TIME_BOUNDS)
      limits.winc = normalizeRequiredIntegerInput(whiteIncMs, CLOCK_INCREMENT_BOUNDS)
      limits.binc = normalizeRequiredIntegerInput(blackIncMs, CLOCK_INCREMENT_BOUNDS)
      const normalizedMovesToGo = normalizeOptionalIntegerInput(movesToGo, MOVES_TO_GO_BOUNDS)
      if (typeof normalizedMovesToGo === 'number') limits.movestogo = normalizedMovesToGo
    }

    analyze({
      fen,
      purpose: 'manual',
      mode: analyzeMode,
      limits,
      multiPv,
      hashMb,
      showWdl,
      rootFen: currentRootFen,
      searchMoves: candidateMoves ?? (showAdvancedAnalyze ? parsedSearchMoves : []),
      historyMoves: currentPathMovesKey ? currentPathMovesKey.split(' ') : [],
    })
  }, [
    analyze,
    analyzeMode,
    blackIncMs,
    blackTimeMs,
    fen,
    hashMb,
    limitNodes,
    mateTarget,
    movesToGo,
    multiPv,
    parsedSearchMoves,
    quickMovetimeMs,
    searchDepth,
    showAdvancedAnalyze,
    showWdl,
    engineEnabled,
    useClockLimits,
    whiteIncMs,
    whiteTimeMs,
    currentPathMovesKey,
    currentRootFen,
    cancelStaleBackgroundAnalysis,
  ])

  const releaseAnalysisEngine = useCallback(() => {
    // A review pool can be busy while the foreground worker is Ready. Protect
    // the whole analysis workflow, including work waiting between positions.
    if (isBatchReviewing || pendingGameReview || isImportingGame
      || reviewPoolRunRef.current || batchReviewQueueRef.current.length || activeBatchReviewRef.current
      || importSweepQueueRef.current.length || activeImportSweepRef.current) return
    if (!releaseEngine()) announce('Finish the current engine command before releasing the engine.', NOTICE_EXPLAIN_MS)
  }, [announce, isBatchReviewing, isImportingGame, pendingGameReview, releaseEngine])

  /**
   * The mode strip scrolls sideways on a narrow screen; keep the pill you just
   * chose inside it, so the mode you are in is never parked off the edge.
   *
   * Two things had to be true for this to work, and neither was.
   *
   * The ref belongs on `.mobile-modes-wrapper`, which is the element the
   * stylesheet gives `overflow-x: auto`. It was attached to nothing, so
   * `scroller` was always null and this returned on its first line.
   *
   * And the pill to scroll to is the one in the group that *changed*. There
   * are two active pills in the strip at all times -- one per group -- and
   * asking the scroller for `.gc-pill-active` returns the first, which is
   * always the workspace pill at the far left. It is already in view, so even
   * with the ref attached this scrolled nowhere: on a landscape phone,
   * choosing AI vs AI left the pill saying so 62px past the right edge.
   *
   * Both halves are checked in the browser harness at 844x390 rather than
   * believed, because a ref that is not attached looks exactly like one that
   * is, and a scroll of zero looks exactly like a strip that already fits.
   *
   * `smooth` only while the page is on screen. A smooth scroll is an animation
   * and a hidden document runs none: measured at 0px moved with `smooth` and
   * 63px with `auto`, in the same tab, one line apart. This is a layout
   * correction rather than a flourish -- the mode you chose has to be legible
   * whenever you next look -- so it is not left to something the browser is
   * free to skip. Every other reveal in this file scrolls with `auto` already.
   */
  const modeScrollerRef = useRef<HTMLDivElement | null>(null)
  const previousModesRef = useRef({ workspaceMode, gameMode })
  useEffect(() => {
    const previous = previousModesRef.current
    const changedGroup = previous.workspaceMode !== workspaceMode
      ? 'workspace'
      : previous.gameMode !== gameMode
        ? 'game'
        : null
    previousModesRef.current = { workspaceMode, gameMode }

    const scroller = modeScrollerRef.current
    if (!scroller || scroller.scrollWidth <= scroller.clientWidth) return
    // On the first run nothing has changed yet, and the reader is looking at
    // the strip as it loaded: the game mode is the half that can be off-screen.
    const group = scroller.querySelector(`[data-mode-group="${changedGroup ?? 'game'}"]`)
    const active = (group ?? scroller).querySelector('.gc-pill-active')
    const animate = !reduceMotion && typeof document !== 'undefined' && document.visibilityState === 'visible'
    active?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: animate ? 'smooth' : 'auto' })
  }, [gameMode, reduceMotion, workspaceMode])

  const handleWorkspaceModeChange = useCallback((mode: WorkspaceMode) => {
    if (mode !== 'play') cancelPendingAiMove()
    if (mode === 'play') cancelStaleBackgroundAnalysis()
    if (mode === 'analysis') pause()
    setSettingsOpen(false)
    setWorkspaceMode(mode)
  }, [cancelPendingAiMove, cancelStaleBackgroundAnalysis, pause])

  /**
   * Show an analysis tab, from wherever the reader asked for it.
   *
   * The tab strip is only drawn in Analysis mode, so setting the tab from
   * Play mode changed a value nobody could see: the command palette offers
   * "Engine Lab" during a game and the screen stayed exactly as it was. The
   * label is a destination, so this goes there -- the same thing the review
   * offer does when it switches mode and lands on Review, and the same
   * pausing the mode command beside it in the palette already does.
   *
   * The tab buttons themselves only exist in Analysis mode, so for them the
   * mode change is a no-op and this is the palette's fix alone.
   */
  const handleAnalysisTabChange = useCallback((tab: AnalysisTab) => {
    if (workspaceMode !== 'analysis') handleWorkspaceModeChange('analysis')
    pause()
    setAnalysisTab(tab)
    setRightWidth(width => width || preferredRightWidthRef.current)
    setAnalysisPanelRevealTick(tick => tick + 1)
  }, [handleWorkspaceModeChange, pause, workspaceMode])

  const analyzeCandidateMoves = useCallback((moves: string[]) => {
    if (!moves.length) return
    setShowAdvancedAnalyze(true)
    setSearchMovesInput(moves.join(' '))
    setActivePreset(null)
    revealCandidateAnalysisRef.current = true
    handleAnalysisTabChange('analyze')
    // Pass the selection directly: the field's state still holds the previous
    // candidates until React commits, and Auto-analyze only follows board moves.
    runAnalyze(moves)
  }, [handleAnalysisTabChange, runAnalyze])

  const analyzeTopBookMoves = useCallback(() => {
    analyzeCandidateMoves(openingTopMoves.slice(0, 3).map(move => move.uci))
  }, [analyzeCandidateMoves, openingTopMoves])

  const runLabCommand = useCallback(
    async (command: string) => {
      labConsoleCopyVersionRef.current += 1
      labHistoryCursorRef.current = null
      if (!engineEnabled) {
        setEngineLabError('Engine Lab is available only in Analysis mode.')
        return
      }
      // Stop is an app action as well as a UCI command. Match the busy guard's
      // case-insensitive intent before handing it to the lowercase protocol.
      const trimmed = command.trim().replace(/^stop$/i, 'stop')
      if (!trimmed) return
      setEngineLabError(null)
      if (status === 'unloaded') {
        setEngineLabError('Load the engine before sending console commands. Its console position and session options reset when reloaded.')
        return
      }
      if (status === 'analyzing' && trimmed === 'stop') {
        // Stop ends the current stream. Replacing its buffer here would hide
        // the final info/bestmove that still belongs to the running command.
        stop()
        setEngineLabCommand('')
        setLabCommandHistory(previous => [trimmed, ...previous.filter(item => item !== trimmed)].slice(0, 20))
        return
      }
      if (status === 'analyzing' && trimmed.toLowerCase() !== 'stop') {
        setEngineLabError('Stop the active analysis before sending Engine Lab commands.')
        return
      }
      if (trimmed !== 'stop' && (status !== 'ready' || queueLength > 0)) {
        setEngineLabError(status !== 'ready'
          ? 'Wait for the engine to finish starting before sending commands.'
          : 'Stop the active search or wait for the pending command before sending another command.')
        return
      }
      const blockMessage = engineLabCommandBlockMessage(trimmed)
      if (blockMessage) {
        setEngineLabError(blockMessage)
        return
      }
      const safetyMessage = !expertModeEnabled ? engineLabCommandSafetyMessage(trimmed) : null
      if (safetyMessage) {
        setEngineLabError(safetyMessage)
        return
      }

      let dispatchedCommand = normalizeEngineLabCommand(trimmed)
      let settingNotice: string | undefined
      const managedOption = trimmed.match(/^setoption\s+name\s+(Hash|MultiPV|UCI_ShowWDL)\s+value\s+(.+)$/i)
      if (managedOption) {
        const name = labOptions.find(option => option.name.toLowerCase() === managedOption[1].toLowerCase())?.name
        const value = managedOption[2].trim().toLowerCase()
        if (!name || (name === 'UCI_ShowWDL' ? !['true', 'false'].includes(value) : !Number.isFinite(Number(value)))) {
          setEngineLabError('Use a number for Hash/MultiPV, or true/false for UCI_ShowWDL.')
          return
        }
        const applied = setLabOption(name, value, false)
        dispatchedCommand = `setoption name ${name} value ${String(applied)}`
        settingNotice = `Saved analysis setting: ${name} = ${String(applied)}`
      }

      const optionCommand = parseSetOptionCommand(dispatchedCommand)
      const optionName = optionCommand?.name.replace(/\s+/g, ' ').toLowerCase()
      const matchedOption = labOptions.find(option => option.name.toLowerCase() === optionName)
      if (matchedOption?.type === 'check') {
        const value = optionCommand?.value?.toLowerCase()
        if (value !== 'true' && value !== 'false') {
          setEngineLabError(`Use true or false for ${matchedOption.name}.`)
          return
        }
        dispatchedCommand = `setoption name ${matchedOption.name} value ${value}`
      } else if (matchedOption?.type === 'spin') {
        const value = engineLabSpinOptionValue(optionCommand?.value, matchedOption)
        if (value === null) {
          setEngineLabError(`Use a whole decimal integer from ${matchedOption.min ?? -2147483648} to ${matchedOption.max ?? 2147483647} for ${matchedOption.name}.`)
          return
        }
        dispatchedCommand = `setoption name ${matchedOption.name} value ${value}`
      }
      setLabCommandHistory(previous => [trimmed, ...previous.filter(item => item !== trimmed)].slice(0, 20))
      const startTime = performance.now()
      const draftVersion = labCommandDraftVersionRef.current
      const outputLines = [`> ${trimmed}`]
      cancelLabConsolePublication()
      labConsoleBufferRef.current = outputLines
      setLabConsoleSession(session => session + 1)
      setEngineLabOutputLines(outputLines.slice())
      setEngineLabCopiedText(null)
      try {
        const lines = await sendCommand(dispatchedCommand, {
          stream: line => {
            if (labConsoleBufferRef.current !== outputLines) return
            outputLines.push(line)
            if (outputLines.length > ENGINE_CONSOLE_LINE_LIMIT) outputLines.splice(0, outputLines.length - ENGINE_CONSOLE_LINE_LIMIT)
            // Keep every retained line immediately; publish at most once per
            // frame while native multi-PV output arrives in bursts.
            if (labConsoleFrameRef.current === null) {
              labConsoleFrameRef.current = window.requestAnimationFrame(() => {
                labConsoleFrameRef.current = null
                if (labConsoleBufferRef.current === outputLines) setEngineLabOutputLines(outputLines.slice())
              })
            }
          },
        })
        if (labConsoleBufferRef.current !== outputLines) return
        cancelLabConsolePublication()
        if (settingNotice) {
          outputLines.push(settingNotice)
          if (outputLines.length > ENGINE_CONSOLE_LINE_LIMIT) outputLines.splice(0, outputLines.length - ENGINE_CONSOLE_LINE_LIMIT)
        }
        // A command can finish while the document cannot paint frames.
        setEngineLabOutputLines(lines.length || settingNotice ? outputLines.slice() : [`> ${trimmed}`, '(no direct response)'])
        setLastLabRun({ command: trimmed, durationMs: Math.round(performance.now() - startTime) })
        if (labCommandDraftVersionRef.current === draftVersion) setEngineLabCommand('')
      } catch (error) {
        if (labConsoleBufferRef.current !== outputLines) return
        labConsoleCopyVersionRef.current += 1
        cancelLabConsolePublication()
        setEngineLabOutputLines(outputLines.length === 1 ? [`> ${trimmed}`, '(no response before error)'] : outputLines.slice())
        setLastLabRun({ command: trimmed, durationMs: Math.round(performance.now() - startTime) })
        setEngineLabError(error instanceof Error ? error.message : String(error))
      }
    },
    [cancelLabConsolePublication, engineEnabled, expertModeEnabled, labOptions, queueLength, sendCommand, setLabOption, status, stop],
  )

  const clearLabHistory = useCallback(() => {
    const recalling = labHistoryCursorRef.current !== null
    const draft = recalling ? labHistoryDraftRef.current : engineLabCommand
    if (recalling) updateLabCommandDraft(draft)
    labHistoryCursorRef.current = null
    labHistoryDraftRef.current = draft
    labHistorySelectRef.current = false
    setLabCommandHistory([])
    const input = labCommandInputRef.current
    if (recalling) {
      setLabHistoryRecallTick(tick => tick + 1)
    } else if (input) {
      const { selectionStart, selectionEnd, selectionDirection } = input
      input.focus()
      if (selectionStart !== null && selectionEnd !== null) input.setSelectionRange(selectionStart, selectionEnd, selectionDirection ?? undefined)
    }
    announce(recalling ? 'Command history cleared. Draft restored.' : 'Command history cleared')
  }, [announce, engineLabCommand, updateLabCommandDraft])

  const clearLabConsole = useCallback(() => {
    labConsoleCopyVersionRef.current += 1
    cancelLabConsolePublication()
    labConsoleBufferRef.current.length = 0
    setEngineLabOutputLines([])
    setEngineLabError(null)
    setEngineLabCopiedText(null)
  }, [cancelLabConsolePublication])

  const copyLabConsole = useCallback(async () => {
    if (!engineLabOutputLines.length) return
    const version = ++labConsoleCopyVersionRef.current
    const text = engineLabOutputLines.join('\n')
    setEngineLabCopiedText(null)
    try {
      await navigator.clipboard.writeText(text)
      if (version !== labConsoleCopyVersionRef.current) return
      setEngineLabError(null)
      setEngineLabCopiedText(text)
    } catch {
      if (version !== labConsoleCopyVersionRef.current) return
      setEngineLabCopiedText(null)
      setEngineLabError('Clipboard access failed. Download the output or select it and copy manually.')
    }
  }, [engineLabOutputLines])

  const startLichessLogin = useCallback(() => {
    // Opened inside the click, or the browser treats it as an unasked popup;
    // the address follows once the challenge is hashed.
    const popup = window.open('', 'webchess-lichess-login', 'popup,width=520,height=720')
    if (!popup) {
      setLichessLogin({ status: 'idle', error: 'The browser blocked the Lichess window. Allow pop-ups for this site, or paste an API token below.' })
      return
    }
    const verifier = randomUrlSafe()
    const state = randomUrlSafe(16)
    const redirectUri = lichessRedirectUri(location.origin, import.meta.env.BASE_URL)
    lichessPendingRef.current = { verifier, state, redirectUri }
    setLichessLogin({ status: 'waiting', error: null })
    pkceChallenge(verifier)
      .then(challenge => { popup.location.href = lichessAuthorizeUrl({ redirectUri, challenge, state }) })
      .catch(() => {
        popup.close()
        lichessPendingRef.current = null
        // crypto.subtle exists only on HTTPS and localhost.
        setLichessLogin({ status: 'idle', error: 'Logging in needs the secure (https://) address of this page. Paste an API token below instead.' })
      })
  }, [])

  const cancelLichessLogin = useCallback(() => {
    lichessPendingRef.current = null
    setLichessLogin({ status: 'idle', error: null })
  }, [])

  const logOutOfLichess = useCallback(() => {
    if (lichessOAuthToken) void revokeLichessToken(lichessOAuthToken)
    setLichessOAuthToken(null)
    setOpeningAuthToken('')
    setLichessLogin({ status: 'idle', error: null })
    announce('Logged out of Lichess')
  }, [announce, lichessOAuthToken])

  useEffect(() => {
    if (lichessLogin.status !== 'waiting' || typeof BroadcastChannel === 'undefined') return
    const channel = new BroadcastChannel(LICHESS_OAUTH_CHANNEL)
    channel.onmessage = event => {
      const message = readCallbackMessage(event.data)
      const pending = lichessPendingRef.current
      // Only the answer to this login: a stale or forged state is ignored.
      if (!message || !pending || message.state !== pending.state) return
      lichessPendingRef.current = null
      if ('error' in message) {
        setLichessLogin({ status: 'idle', error: message.error === 'access_denied' ? 'Lichess login cancelled.' : 'The Lichess login did not complete. Try again, or paste an API token below.' })
        return
      }
      exchangeLichessCode({ code: message.code, verifier: pending.verifier, redirectUri: pending.redirectUri })
        .then(token => {
          setLichessOAuthToken(token)
          setOpeningAuthToken(token)
          setLichessLogin({ status: 'idle', error: null })
          announce('Logged in with Lichess')
        })
        .catch(error => setLichessLogin({
          status: 'idle',
          error: error instanceof LichessLoginError ? error.message : 'The Lichess login did not complete.',
        }))
    }
    return () => channel.close()
  }, [announce, lichessLogin.status])

  const copyDiagnostics = useCallback(async () => {
    const text = formatDiagnostics({
      build: import.meta.env.VITE_WEB_CHESS_BUILD || 'development',
      page: { origin: location.origin, pathname: location.pathname },
      userAgent: navigator.userAgent,
      capabilities,
      serviceWorker: await serviceWorkerState(),
      engine: {
        chosenProfile: engineProfile,
        loadedProfile: activeProfile.name,
        status,
        name: engineName,
        message: profileMessage,
        threads: reviewThreadBudget,
        hashMb,
        reviewEngines: reviewMaxWorkers,
      },
      storage: await storageState(),
      view: analysisExperience,
      now: new Date(),
    })
    try {
      await navigator.clipboard.writeText(text)
      setDiagnosticsText(null)
      setDiagnosticsCopied(true)
      announce('Diagnostics copied')
    } catch {
      setDiagnosticsCopied(false)
      setDiagnosticsText(text)
    }
  }, [activeProfile.name, analysisExperience, announce, capabilities, engineName, engineProfile, hashMb, profileMessage, reviewMaxWorkers, reviewThreadBudget, status])

  const downloadLabConsole = useCallback(() => {
    if (!engineLabOutputLines.length) return
    labConsoleCopyVersionRef.current += 1
    setEngineLabCopiedText(null)
    let downloadUrl: string | undefined
    let link: HTMLAnchorElement | undefined
    try {
      downloadUrl = URL.createObjectURL(new Blob([engineLabOutputLines.join('\n')], { type: 'text/plain;charset=utf-8' }))
      link = document.createElement('a')
      link.href = downloadUrl
      link.download = `web-chess-console-${formatLocalDate()}.txt`
      document.body.append(link)
      link.click()
      setEngineLabError(previous => previous === ENGINE_CONSOLE_DOWNLOAD_ERROR ? null : previous)
      announce('Console download started')
    } catch {
      setEngineLabError(ENGINE_CONSOLE_DOWNLOAD_ERROR)
    } finally {
      link?.remove()
      if (downloadUrl) {
        const url = downloadUrl
        window.setTimeout(() => URL.revokeObjectURL(url), 0)
      }
    }
  }, [announce, engineLabOutputLines])

  useEffect(() => {
    setSettingsAreKept(persistSettings({
      workspaceMode,
      autoAnalyze,
      engineProfile,
      analysisTab,
      analysisExperience,
      activePreset,
      analyzeMode,
      showAdvancedAnalyze,
      searchDepth,
      quickMovetimeMs: normalizeRequiredIntegerInput(quickMovetimeMs, QUICK_MOVETIME_BOUNDS),
      mateTarget: normalizeRequiredIntegerInput(mateTarget, MATE_TARGET_BOUNDS),
      multiPv,
      hashMb,
      showWdl,
      limitNodes: optionalIntegerInputToNullable(limitNodes, LIMIT_NODES_BOUNDS),
      reviewMaxWorkers,
      searchMovesInput: DEFAULT_PERSISTED_SETTINGS.searchMovesInput,
      useClockLimits,
      whiteTimeMs: normalizeRequiredIntegerInput(whiteTimeMs, CLOCK_TIME_BOUNDS),
      blackTimeMs: normalizeRequiredIntegerInput(blackTimeMs, CLOCK_TIME_BOUNDS),
      whiteIncMs: normalizeRequiredIntegerInput(whiteIncMs, CLOCK_INCREMENT_BOUNDS),
      blackIncMs: normalizeRequiredIntegerInput(blackIncMs, CLOCK_INCREMENT_BOUNDS),
      movesToGo: optionalIntegerInputToNullable(movesToGo, MOVES_TO_GO_BOUNDS),
      expertModeEnabled,
      labCommandHistory,
      openingSource,
      openingSpeeds,
      openingRatingPreset,
      showBoardArrows,
      showTopMoveArrows,
      topMoveArrowCount,
      continuousAnalysis,
      soundEnabled,
      blunderNudges,
      blindfold,
      autoFlipBoard,
      timeControlId,
      boardThemeId,
      theme,
      lastDifficulty: aiDifficulty,
      lastSideChoice: sideChoice,
      leftPanelWidth: leftWidth > 0 ? leftWidth : preferredLeftWidthRef.current,
      rightPanelWidth: rightWidth > 0 ? rightWidth : preferredRightWidthRef.current,
    }))
  }, [
    leftWidth,
    rightWidth,
    aiDifficulty,
    continuousAnalysis,
    sideChoice,
    workspaceMode,
    activePreset,
    analysisTab,
    analysisExperience,
    analyzeMode,
    autoAnalyze,
    blackIncMs,
    blackTimeMs,
    engineProfile,
    expertModeEnabled,
    hashMb,
    reviewMaxWorkers,
    labCommandHistory,
    limitNodes,
    mateTarget,
    movesToGo,
    multiPv,
    openingRatingPreset,
    openingSource,
    openingSpeeds,
    showBoardArrows,
    showTopMoveArrows,
    topMoveArrowCount,
    soundEnabled,
    blunderNudges,
    blindfold,
    autoFlipBoard,
    timeControlId,
    boardThemeId,
    theme,
    quickMovetimeMs,
    searchDepth,
    showAdvancedAnalyze,
    showWdl,
    useClockLimits,
    whiteIncMs,
    whiteTimeMs,
  ])

  useEffect(() => {
    if (searchMovesFenRef.current === fen) return
    searchMovesFenRef.current = fen
    setSearchMovesInput(value => value ? '' : value)
  }, [fen])

  useEffect(() => {
    setReviewPractice(previous => {
      if (!previous) return previous
      if (fen === previous.beforeFen || fen === previous.solvedFen) return previous
      return null
    })
  }, [fen])

  useEffect(() => {
    if (workspaceMode === 'analysis' && analysisTab === 'review') return
    setReviewPractice(previous => previous ? null : previous)
  }, [analysisTab, workspaceMode])

  // ── Derived move data ─────────────────────────────────
  const mainLineNodes = useStableNodeList(useMemo(() => gameTree.mainLine(), [gameTree]))
  /**
   * The game's opening, as far as its main line reaches -- what names it in
   * the library and its downloads. The board's own opening is the position on
   * it: stepped back to the start (a drill ends there), a Queen's Gambit saved
   * as "Game · <date>".
   */
  const mainLineFenPath = useMemo(() => mainLineNodes.map(node => node.fen), [mainLineNodes])
  const gameOpening = useOpening(mainLineFenPath, mainLineNodes.length > 1)

  // The whole branch the board is standing in: the path down to the current
  // node, then its first-child chain to the tip. Equal to the main line
  // whenever the current node is on it, which is most of the time.
  const currentLineNodes = useStableNodeList(useMemo(() => {
    const nodes = [...currentPathNodes]
    let cur = nodes[nodes.length - 1]
    while (cur && cur.children.length > 0) {
      const firstChild = gameTree.nodesSnapshot.get(cur.children[0]!)
      if (firstChild) {
        nodes.push(firstChild)
        cur = firstChild
      } else {
        break
      }
    }
    return nodes
  }, [currentPathNodes, gameTree.nodesSnapshot]))

  const currentLineMoves = useMemo(
    () => currentLineNodes.slice(1).map(n => n.move!).filter(Boolean),
    [currentLineNodes],
  )
  const graphPositionLabels = useMemo(
    () => currentLineNodes.map((node, index) => index === 0 ? 'Start'
      : `${moveNumberPrefix(node.fen) ?? ''} ${node.san}`.trim()),
    [currentLineNodes],
  )

  /**
   * The line the review reports on.
   *
   * It used to be the main line, always, while both trend graphs plotted
   * `currentLineNodes` -- so standing in a variation gave a graph of the branch
   * you were looking at, an accuracy summary of a different line, and critical
   * moments pointing at moves that were not on the board. Nothing said which
   * was which.
   *
   * They are one line now, and it is the branch you are standing in. That also
   * makes a variation reviewable at all, which it was not: `Review Game` would
   * quietly search the main line instead. Evaluations are keyed by position, so
   * moving between branches re-uses everything already searched rather than
   * starting again.
   *
   * What stays on the main line is everything that is about the *game* rather
   * than about what is being read: the PGN export, the auto-save, the library,
   * and the result in the header.
   */
  const reviewLineNodes = currentLineNodes
  const reviewLineMoves = currentLineMoves
  const reviewLineFenPath = useMemo(
    () => workspaceMode === 'analysis' && analysisTab === 'review' ? reviewLineNodes.map(node => node.fen) : [],
    [analysisTab, reviewLineNodes, workspaceMode],
  )
  const reviewOpening = useOpening(reviewLineFenPath, reviewLineFenPath.length > 1)
  const reviewLineUciMoves = useMemo(
    () => reviewLineNodes.slice(1).map(node => node.uci).filter(Boolean),
    [reviewLineNodes],
  )
  // Read by `startBatchReview`, which is reached from an effect and from the
  // command palette and must not take a new identity on every navigation.
  const reviewLineNodesRef = useRef(reviewLineNodes)
  reviewLineNodesRef.current = reviewLineNodes
  /**
   * The rows the review is reporting, for the fault stepping. Same shape and
   * same reason as `reviewLineNodesRef`: the command palette memoises a list
   * that reaches it, so the callback must not take a new identity per render.
   */
  const reviewRowsRef = useRef<ReviewRow[]>([])
  const reviewsAVariation = reviewLineNodes.length > 1
    && mainLineNodes.length > 1
    && reviewLineNodes[reviewLineNodes.length - 1]!.id !== mainLineNodes[mainLineNodes.length - 1]!.id
  // How the game ended, as opposed to what is on the board right now: a mate
  // found while exploring a variation is not the game's result, and neither is
  // the quiet position you navigated back to. Its stored positions preserve
  // repetition without replaying every move when a node's annotations change.
  const mainLineEnd = useMemo(
    () => mainLineNodes.length < 2 ? null : describeGameEndFromPath(mainLineNodes),
    [mainLineNodes],
  )
  /**
   * Whether the side that did *not* flag could still have mated — FIDE 6.9.
   *
   * A flag is the one ending that the position does not decide on its own, and
   * the one exception to that: a clock running out loses, unless the opponent
   * "cannot checkmate by any possible series of legal moves", which makes it a
   * draw. Every other board enforces this, so a bare king awarded the win on
   * time here would be a result no other program agrees with.
   *
   * Read from the end of the main line rather than from `game`: the flag falls
   * at the live position, and by the time anyone reads this label the board may
   * have been navigated somewhere else entirely.
   */
  const flagSurvivorCanMate = useMemo(() => {
    if (!clockFlagged) return true
    const finalFen = mainLineNodes[mainLineNodes.length - 1]?.fen
    if (!finalFen) return true
    return hasMatingMaterial(finalFen, clockFlagged === 'w' ? 'b' : 'w')
  }, [clockFlagged, mainLineNodes])
  // How far into the game the opening book is consulted: the prefetch loop, the
  // row list and the summary line all have to agree on this number.
  const reviewBookPrefixLength = Math.min(reviewLineUciMoves.length, REVIEW_BOOK_PREFETCH_LIMIT)

  const currentReviewReport = frozenReview?.lineEndId === reviewLineNodes.at(-1)?.id ? frozenReview : null
  const reviewExportFailed = analysisExperience === 'pro' && !isBatchReviewing && currentReviewReport !== null
    && failedReviewExport === currentReviewReport

  /**
   * The map the report is scored from: the frozen one when it belongs to the
   * line on screen, the live one otherwise.
   *
   * `currentLineNodes` walks the path forward along first children, so its last
   * node is stable while the reader navigates *within* the reviewed line and
   * changes as soon as they leave it. That is exactly the identity wanted here.
   */
  const reviewEvaluations = useMemo(() => {
    if (isBatchReviewing && reviewSessionRef.current?.lineEndId === reviewLineNodes.at(-1)?.id) return runningReviewEvaluations
    return currentReviewReport
      ? currentReviewReport.evaluations
      : evaluationsByFen
  }, [currentReviewReport, evaluationsByFen, isBatchReviewing, reviewLineNodes, runningReviewEvaluations])

  const reviewSourceLabels = useMemo(() => [...new Set(reviewLineNodes.flatMap(node => {
    const evaluation = reviewEvaluations.get(node.fen)
    return evaluation ? [evaluationSourceLabel(evaluation)] : []
  }))], [reviewEvaluations, reviewLineNodes])

  const reviewSearchSummary = useMemo(
    () => summarizeReviewSearch(reviewLineNodes.map(node => reviewEvaluations.get(node.fen))),
    [reviewEvaluations, reviewLineNodes],
  )
  const reviewRows = useMemo(
    () => buildReviewRows(reviewLineMoves, reviewEvaluations, currentRootFen, { isBookPosition }),
    [currentRootFen, isBookPosition, reviewEvaluations, reviewLineMoves],
  )
  const downloadReview = useCallback(() => {
    if (!currentReviewReport) return
    let url: string | undefined
    let link: HTMLAnchorElement | undefined
    try {
      const pgn = exportReviewPgn(reviewLineNodes, currentReviewReport, {
        ...pgnHeaders, Result: reviewsAVariation ? '*' : pgnHeaders.Result ?? '*',
      }, reviewRows.map(row => row.quality))
      if (!pgn) throw new Error('No review PGN was produced.')
      url = URL.createObjectURL(new Blob([pgn], { type: 'application/x-chess-pgn;charset=utf-8' }))
      link = document.createElement('a')
      link.href = url
      // Use this reviewed branch's opening and the game's date when known,
      // otherwise the day the review finished.
      link.download = pgnDownloadFilename(pgnHeaders, reviewOpening?.name, new Date(currentReviewReport.finishedAt))
        .replace(/\.pgn$/, '-review.pgn')
      document.body.append(link)
      link.click()
      setFailedReviewExport(null)
    } catch {
      setFailedReviewExport(currentReviewReport)
    } finally {
      link?.remove()
      if (url) {
        const downloadUrl = url
        window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 0)
      }
    }
  }, [currentReviewReport, reviewOpening?.name, pgnHeaders, reviewLineNodes, reviewRows, reviewsAVariation])
  const visibleReviewRows = useMemo(
    () => filterReviewRowsBySide(reviewRows, reviewSideFilter),
    [reviewRows, reviewSideFilter],
  )
  /**
   * What the review actually reports on. The phase breakdown deliberately reads
   * the unfiltered rows instead, so every phase stays visible and switchable —
   * the same split katrain's report makes.
   */
  const reportedReviewRows = useMemo(
    () => filterReviewRowsByPhase(visibleReviewRows, reviewPhaseFilter),
    [visibleReviewRows, reviewPhaseFilter],
  )
  reviewRowsRef.current = reportedReviewRows
  const reviewSummary = useMemo(() => summarizeReview(reportedReviewRows), [reportedReviewRows])
  // Coach view's notes, read from the whole line so that a filter hiding the
  // opponent's moves cannot hide the mistake a Great or a Miss answers. Pro
  // view has none: the grades there stay neutral.
  const reviewCoachNotes = useMemo(
    () => analysisExperience === 'beginner' ? readCoachNotes(reviewRows, ply => reviewLineNodes[ply]?.fen) : null,
    [analysisExperience, reviewLineNodes, reviewRows],
  )
  const reportedCoachNoteCounts = useMemo(() => {
    if (!reviewCoachNotes) return null
    const shown = new Map<number, CoachNote>()
    for (const row of reportedReviewRows) {
      const note = reviewCoachNotes.get(row.ply)
      if (note) shown.set(row.ply, note)
    }
    return countCoachNotes(shown)
  }, [reportedReviewRows, reviewCoachNotes])
  const reviewAccuracy = useMemo(() => summarizeAccuracy(reportedReviewRows), [reportedReviewRows])
  // A review records the identity of the worker, which must have finished booting.
  const reviewGameDisabledReason = reviewLineNodes.length <= 1
    ? 'Add moves or import a PGN before running review.'
    : status === 'loading' || status === 'disabled'
      ? 'Wait for the engine to finish loading.'
      : status === 'error' ? 'The engine could not start. Choose another engine in Engine Lab.' : null
  const reviewFromPlay = workspaceMode === 'play' && status === 'disabled' && mainLineNodes.length > 1
  const reviewOffered = !reviewGameDisabledReason && !isBatchReviewing && !frozenReview
  const analyzeIsPrimary = !reviewOffered && !currentEvaluation && status !== 'analyzing' && status !== 'loading'
  // Same shape as the reason above: shown rather than hidden, so a reader
  // looking for the button learns why it will not do anything.
  const playFromHereDisabledReason = isGameOver
    ? 'This game is already over.'
    : null
  // Explain every state that prevents an engine command from being applied.
  const engineBusyDisabledReason = status === 'analyzing'
    ? 'The engine is mid-search. Stop the analysis first.'
    : status === 'unloaded' ? 'Load the engine before sending console commands.'
      : status !== 'ready' ? 'Wait for the engine to finish loading.'
        : queueLength > 0 ? 'Wait for the pending engine command to finish.' : null
  const engineReleaseDisabledReason = isBatchReviewing || pendingGameReview || isImportingGame
    || importSweepProgress.done < importSweepProgress.total
    ? 'Finish or stop the current review or import analysis before releasing the engine.'
    : status !== 'ready' || queueLength > 0
      ? 'Finish loading or stop the current engine command before releasing the engine.'
      : null
  const expertCommandDisabledReason = expertModeEnabled
    ? engineBusyDisabledReason
    : 'Expert mode only: these commands take the engine over for a while.'
  const reviewGameButtonText = isBatchReviewing ? `Stop review (${batchReviewPercent}%)` : 'Review Game'
  const reviewGameButtonLabel = isBatchReviewing
    ? `${reviewGameButtonText}. ${batchReviewProgress.done} of ${batchReviewProgress.total} positions reviewed.`
    : reviewGameDisabledReason
      ? `Review Game unavailable. ${reviewGameDisabledReason}`
      : 'Review Game'
  const criticalReviewRows = useMemo(
    () => rankCriticalMoments(reportedReviewRows, 5),
    [reportedReviewRows],
  )
  /**
   * Stepping through every fault the review found, not only the five Critical
   * Moments ranks. A 116-move game can hold twenty inaccuracies and the sixth
   * was reachable only by scrolling the move list for a coloured dot.
   *
   * Node index rather than ply: a fault at ply p was played from node p-1, and
   * that is where the reader wants to stand -- the position with the decision
   * still in it, which is also where a Critical Moment lands them.
   */
  const boardNodeIndex = currentPathNodes.length - 1
  const reviewFaultCount = useMemo(() => reviewFaults(reportedReviewRows).length, [reportedReviewRows])
  const nextReviewFaultRow = useMemo(
    () => stepToReviewFault(reportedReviewRows, boardNodeIndex, 1),
    [boardNodeIndex, reportedReviewRows],
  )
  const previousReviewFaultRow = useMemo(
    () => stepToReviewFault(reportedReviewRows, boardNodeIndex, -1),
    [boardNodeIndex, reportedReviewRows],
  )
  const reviewFaultAt = useMemo(
    () => reviewFaultPosition(reportedReviewRows, boardNodeIndex),
    [boardNodeIndex, reportedReviewRows],
  )
  // The review row for the move that led to the board's position, when the
  // board is on the reviewed line; for the phone's pinned review board.
  const pinnedReviewIndex = reviewLineNodes.findIndex(node => node.id === currentPathNodes[boardNodeIndex]?.id)
  const pinnedReviewRow = pinnedReviewIndex > 0 ? reviewRows[pinnedReviewIndex - 1] : undefined
  // The stepper lands *before* a costly move, so the move that led here is
  // usually a good one; the costly move itself is the reply about to be shown.
  const pinnedNextRow = pinnedReviewIndex >= 0 ? reviewRows[pinnedReviewIndex] : undefined
  const pinnedNextFault = pinnedNextRow && isReviewFault(pinnedNextRow) ? pinnedNextRow : undefined
  const reviewMoveLabel = (row: ReviewRow) => `${row.moveNumber}${row.sideToMove === 'w' ? '.' : '...'} ${row.san}`
  const pinnedReviewMove = pinnedReviewRow ? reviewMoveLabel(pinnedReviewRow) : null
  // On a phone the Review tab pins a small copy of the board above its list
  // while there is a review to read. Stepping through that list used to
  // scroll the full board to the top, which pushed the stepper and the list
  // off-screen after every press; the pinned copy already shows the position.
  const pinnedReviewBoardShown = isMobileLayout && workspaceMode === 'analysis' && analysisTab === 'review' && reviewRows.length > 0
  // It pins only while it leaves most of the scroller to the review. At 200%
  // text a 375x812 phone has a 330px scroller and the band is 230px of it:
  // pinned, it covered the control the reader had just tabbed to. Unpinned it
  // still heads the tab, and review presses reveal the real board as before.
  const pinnedReviewBoardRef = useRef<HTMLDivElement>(null)
  const [pinnedReviewBoardSticks, setPinnedReviewBoardSticks] = useState(true)
  useLayoutEffect(() => {
    const band = pinnedReviewBoardRef.current
    const scroller = mainContainerRef.current
    if (!pinnedReviewBoardShown || !band || !scroller) return
    const measure = () => setPinnedReviewBoardSticks(band.offsetHeight <= scroller.clientHeight * PINNED_REVIEW_BOARD_MAX_SHARE)
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(band)
    observer.observe(scroller)
    return () => observer.disconnect()
  }, [pinnedReviewBoardShown])
  const pinnedReviewBoardPinned = pinnedReviewBoardShown && pinnedReviewBoardSticks
  const pinnedReviewBoardShownRef = useRef(pinnedReviewBoardPinned)
  pinnedReviewBoardShownRef.current = pinnedReviewBoardPinned
  const goToReviewFault = useCallback((direction: 1 | -1) => {
    const tree = gameTreeRef.current
    const target = stepToReviewFault(reviewRowsRef.current, tree.currentPath().length - 1, direction)
    if (!target) return
    const beforeNode = reviewLineNodesRef.current[target.ply - 1]
    if (!beforeNode) return
    setReviewPractice(null)
    navigateAndPonder(tree.navigateTo(beforeNode.id))
    // The stacked layout puts the board above this panel; jumping to a mistake
    // that stays off-screen is a jump the reader cannot see, unless the pinned
    // copy is showing it. The setter rather than `requestBoardReveal`, which
    // is declared further down.
    if (!pinnedReviewBoardShownRef.current) setBoardRevealTick(tick => tick + 1)
  }, [navigateAndPonder])
  /**
   * The move list's empty state has two quite different causes and used to give
   * one answer. `reportedReviewRows` is `reviewRows` narrowed by the side and
   * phase filters, and the phase chips read the *unfiltered* rows on purpose —
   * so a phase that exists for White can be selected while Black filters to
   * nothing, and a reader who has just imported a game is told to import one.
   */
  const reviewListEmptyCopy = reviewRows.length === 0
    ? 'Add moves or import a PGN, then run Review Game.'
    : `Nothing to show for ${describeReviewScope(reviewSideFilter, reviewPhaseFilter)}.`
  const criticalMomentsEmptyCopy = reportedReviewRows.length === 0
    ? 'Run Review Game after a line is analyzed to surface the biggest turning points.'
    : reviewAccuracy.pendingMoves > 0
      ? 'Review Game is still collecting enough depth to identify the biggest turning points.'
      // Says what is actually on screen: with a filter on, "this reviewed line"
      // would claim more than the review is showing.
      : `No major swings found in ${describeReviewScope(reviewSideFilter, reviewPhaseFilter)}.`

  useEffect(() => {
    setReviewBookError(null)
    setReviewBookTerminalPly(null)
    if (workspaceMode !== 'analysis') return
    if (analysisTab !== 'review') return
    // Coach mode does not render the card these rows fill, so a review there
    // was walking thirty positions past Lichess for nothing.
    if (analysisExperience !== 'pro') return
    if (!reviewLineUciMoves.length) return
    if (!hasOpeningExplorerToken) return

    let cancelled = false
    const controller = new AbortController()
    const maxPlyToPrefetch = reviewBookPrefixLength

    const run = async () => {
      for (let idx = 0; idx < maxPlyToPrefetch; idx += 1) {
        if (cancelled) return
        try {
          const bookPosition = await fetchOpeningExplorer({
            source: openingSource,
            fen: currentRootFen,
            moves: reviewLineUciMoves.slice(0, idx),
            speeds: openingSource === 'lichess' ? openingSpeeds : undefined,
            ratings: openingSource === 'lichess' ? openingRatings : undefined,
            authToken: openingAuthToken,
          }, controller.signal)
          if (!shouldContinueOpeningBookLine(bookPosition, reviewLineUciMoves[idx] ?? '')) {
            setReviewBookTerminalPly(idx + 1)
            setOpeningPrefetchTick(tick => tick + 1)
            return
          }
        } catch (error) {
          if (cancelled || controller.signal.aborted) return
          const message = error instanceof Error ? error.message : String(error)
          setReviewBookError(message)
          setOpeningPrefetchTick(tick => tick + 1)
          return
        }
        if (cancelled) return
        setOpeningPrefetchTick(tick => tick + 1)
      }
    }

    void run()
    return () => {
      cancelled = true
      controller.abort()
    }
  }, [analysisExperience, analysisTab, currentRootFen, hasOpeningExplorerToken, openingAuthToken, openingRatings, openingSource, openingSpeeds, reviewBookPrefixLength, reviewLineUciMoves, workspaceMode])

  const reviewBookRows = useMemo(() => {
    void openingPrefetchTick
    const maxRows = reviewBookPrefixLength
    return reviewLineUciMoves.slice(0, maxRows).map((uci, index) => {
      const beforeMoves = reviewLineUciMoves.slice(0, index)
      const fromCache = getCachedOpeningExplorer({
        source: openingSource,
        fen: currentRootFen,
        moves: beforeMoves,
        speeds: openingSource === 'lichess' ? openingSpeeds : undefined,
        ratings: openingSource === 'lichess' ? openingRatings : undefined,
      })
      const san = reviewLineNodes[index + 1]?.san ?? uci
      const sideToMove = reviewLineNodes[index]?.fen.split(/\s+/g)[1] === 'b' ? 'b' : 'w'

      if (reviewBookTerminalPly !== null && index + 1 > reviewBookTerminalPly) {
        return {
          ply: index + 1,
          sideToMove,
          san,
          uci,
          status: 'after-novelty' as const,
        }
      }

      if (!fromCache) {
        return {
          ply: index + 1,
          sideToMove,
          san,
          uci,
          status: hasOpeningExplorerToken
            ? reviewBookError
              ? 'error' as const
              : 'loading' as const
            : 'auth-required' as const,
        }
      }

      const totalGames = openingExplorerGameCount(fromCache)
      if (!totalGames) {
        return {
          ply: index + 1,
          sideToMove,
          san,
          uci,
          status: 'unknown' as const,
        }
      }

      const move = fromCache.moves.find(item => item.uci === uci)
      if (!move) {
        return {
          ply: index + 1,
          sideToMove,
          san,
          uci,
          status: 'out-of-book' as const,
          games: 0,
          popularityPct: 0,
        }
      }

      const moveGames = openingMoveGameCount(move)
      return {
        ply: index + 1,
        sideToMove,
        san,
        uci,
        status: 'in-book' as const,
        games: moveGames,
        popularityPct: percentage(moveGames, totalGames),
      }
    })
  }, [
    reviewLineUciMoves,
    reviewLineNodes,
    currentRootFen,
    hasOpeningExplorerToken,
    openingPrefetchTick,
    openingRatings,
    openingSource,
    openingSpeeds,
    reviewBookPrefixLength,
    reviewBookTerminalPly,
    reviewBookError,
  ])

  const visibleReviewBookRows = useMemo(() => {
    if (reviewSideFilter === 'both') return reviewBookRows
    const side = reviewSideFilter === 'white' ? 'w' : 'b'
    return reviewBookRows.filter(row => row.sideToMove === side)
  }, [reviewBookRows, reviewSideFilter])
  const reviewBookRowsAllAwaitingToken = visibleReviewBookRows.length > 0
    && visibleReviewBookRows.slice(0, REVIEW_BOOK_VISIBLE_LIMIT).every(row => row.status === 'auth-required')

  const reviewBookSummary = useMemo(() => {
    const inBook = visibleReviewBookRows.filter(row => row.status === 'in-book').length
    const outOfBook = visibleReviewBookRows.filter(row => row.status === 'out-of-book').length
    const loading = visibleReviewBookRows.filter(row => row.status === 'loading').length
    const afterNovelty = visibleReviewBookRows.filter(row => row.status === 'after-novelty').length
    const authRequired = visibleReviewBookRows.filter(row => row.status === 'auth-required').length
    const failed = visibleReviewBookRows.filter(row => row.status === 'error').length
    const firstOutOfBook = visibleReviewBookRows.find(row => row.status === 'out-of-book') ?? null
    return { inBook, outOfBook, loading, afterNovelty, authRequired, failed, firstOutOfBook }
  }, [visibleReviewBookRows])

  // Both trend graphs navigate identically; they had a character-identical copy
  // of this closure each.
  const navigateToGraphPoint = useCallback((idx: number) => {
    const targetNode = currentLineNodes[idx] || currentLineNodes[currentLineNodes.length - 1]
    if (!targetNode) return
    const chess = gameTree.navigateTo(targetNode.id)
    if (workspaceMode === 'analysis') {
      navigateAndPonder(chess)
      return
    }
    navigateAndPause(chess)
  }, [currentLineNodes, gameTree, navigateAndPause, navigateAndPonder, workspaceMode])

  // Review charts and grades must describe the same run. Analyze keeps the
  // live readings, which may be deeper or come from another engine.
  const graphsUseReview = workspaceMode === 'analysis' && analysisTab === 'review'
  const graphEvaluations = graphsUseReview ? reviewEvaluations : evaluationsByFen
  const winratePoints = useMemo(
    () => buildWinrateSeries(currentLineMoves, graphEvaluations, currentRootFen),
    [currentLineMoves, currentRootFen, graphEvaluations],
  )

  // A missing reading at the cursor must not display a different ply's score.
  const currentWinratePoint = useMemo(() => {
    const index = currentPathNodes.length - 1
    return winratePoints.find(point => point.index === index)
  }, [winratePoints, currentPathNodes.length])

  const gameNarrativeTags = useMemo(
    () => narrativeTags(winratePoints, pgnHeaders.Result),
    [winratePoints, pgnHeaders.Result],
  )

  // In Play mode the engine is off, so an empty winrate/WDL card can never fill —
  // it is 250px of permanent blank. They stay whenever there is data to plot.
  const wdlPoints = useMemo(
    () => buildWdlSeries(currentLineMoves, graphEvaluations, currentRootFen),
    [currentLineMoves, currentRootFen, graphEvaluations],
  )
  const currentWdlPoint = useMemo(
    () => wdlPoints.find(point => point.index === currentPathNodes.length - 1),
    [wdlPoints, currentPathNodes.length],
  )

  const showEvaluationGraphs = engineEnabled || winratePoints.length > 0 || wdlPoints.length > 0

  /**
   * How long each move took, from the clock readings the line carries -- a
   * timed game here, or a PGN's [%clk]. Drawn wherever there is something to
   * draw, in either workspace: the shape of a game's clock is as much a fact
   * about it as the shape of its evaluation, and unlike the evaluation it
   * needs no engine.
   */
  const moveTimePoints = useMemo(
    () => buildMoveTimeSeries(currentLineNodes, parseTimeControlTag(pgnHeaders.TimeControl)),
    [currentLineNodes, pgnHeaders.TimeControl],
  )
  const longestThink = useMemo(
    () => moveTimePoints.reduce<(typeof moveTimePoints)[number] | null>(
      (longest, point) => (!longest || point.seconds > longest.seconds ? point : longest),
      null,
    ),
    [moveTimePoints],
  )

  // ── Move quality → annotate tree nodes ───────────────
  const setTreeNodeQualities = gameTree.setNodeQualities
  useEffect(() => {
    const qualityUpdates = reviewRows.flatMap((row, idx): Array<{ id: string; quality?: ReviewLabel }> => {
      const node = reviewLineNodes[idx + 1]
      if (!node) return []
      return [{
        id: node.id,
        quality: row.quality === 'pending' ? undefined : row.quality,
      }]
    })
    setTreeNodeQualities(qualityUpdates)
  }, [reviewLineNodes, reviewRows, setTreeNodeQualities])

  // The board is told to clear its drawn arrows when the position changes; the
  // squares have to follow, or a mark from two moves ago outlives the arrow it
  // was drawn beside. Arrows drawn with a finger are ours to clear for the same
  // reason -- the library never knew about them, so it cannot clear them either.
  useEffect(() => {
    setMarkedSquares(marks => (hasSquareMarks(marks) ? {} : marks))
    setDrawnArrows(arrows => (arrows.length ? [] : arrows))
    setDrawInProgress(null)
  }, [fen])

  // Entering Play gives the board back to pieces. Starting/restarting a
  // drill handles that handoff directly, including an already active drill.
  // Deliberately enabling drawing within either mode remains available.
  useEffect(() => {
    if (workspaceMode === 'play') endTouchDrawing()
  }, [workspaceMode, endTouchDrawing])

  /**
   * Notice a flag.
   *
   * Nothing else can: the display is derived from `Date.now()` inside the clock
   * component, so running out of time produces no state change on its own. The
   * check is `settleFlag`, which returns the very same object while there is
   * nothing to report — so this interval costs one comparison four times a
   * second and re-renders exactly once, when the flag falls.
   */
  useEffect(() => {
    if (!clock || clock.flagged || clock.running === null) return
    const id = window.setInterval(() => {
      const now = Date.now()
      setClock(previous => (previous ? settleFlag(previous, now) : previous))
    }, 250)
    return () => window.clearInterval(id)
  }, [clock])

  clockRef.current = clock
  playSessionRef.current = workspaceMode === 'play'
    ? { gameMode, playerColor, difficulty: aiDifficulty, resignedBy: resignedBy ?? undefined }
    : undefined

  /**
   * Whether the board is taking a premove right now.
   *
   * The board is locked while the engine moves, which is exactly when a premove
   * is made, so this is what lets dragging back for that one case.
   */
  const premoveAllowed = canPremove({
    workspaceMode,
    gameMode,
    turn: game.turn(),
    playerColor: playerColorToTurn(playerColor),
    gameOver: isGameOver,
    endedOffBoard: Boolean(endedOffBoard),
    paused,
  })

  // Derive this from the rendered position: an engine reply can turn a
  // selected premove piece into an ordinary move without another selection.
  const legalTargets = useMemo(() => {
    if (!selectedSquare || premoveAllowed || (workspaceMode === 'play' && (isGameOver || endedOffBoard))) return []
    return uniqueSquares(new Chess(fen).moves({ square: selectedSquare, verbose: true }).map(move => move.to as Square))
  }, [endedOffBoard, fen, isGameOver, premoveAllowed, selectedSquare, workspaceMode])

  /**
   * Stepping out to Analysis stops the clock, and says so.
   *
   * The alternative is a clock that runs while you consult the engine, which is
   * either cheating or a lost game depending on how you look at it. Coming back
   * leaves it paused: resuming is a decision, and Space makes it.
   */
  useEffect(() => {
    if (workspaceMode === 'play') return
    if (!clock || clock.running === null) return
    setClock(pauseClock(clock, Date.now()))
    pausedRef.current = true
    setPaused(true)
  }, [clock, workspaceMode])

  // A flag stops the AI as surely as a checkmate does, and it is how the game
  // ended -- so it goes into the headers the PGN, the auto-save and the library
  // all read, rather than living only in the panel's result line.
  useEffect(() => {
    if (!clockFlagged) return
    cancelPendingAiMove()
    const result = flagPgnResult(clockFlagged, flagSurvivorCanMate)
    setPgnHeaders(previous => (previous.Result === result ? previous : { ...previous, Result: result }))
  }, [cancelPendingAiMove, clockFlagged, flagSurvivorCanMate, setPgnHeaders])

  const resignGame = useCallback(() => {
    const side = resigningSide({ gameMode, playerColor, turn: game.turn() })
    if (!side) return
    setResignedBy(side)
    // Everything a finished game stops doing. The clock is paused for the same
    // reason a checkmate pauses it: the game is over, so nobody is on move.
    const now = Date.now()
    setClock(previous => (previous ? pauseClock(previous, now) : previous))
    cancelPendingAiMove()
    setPremove(null)
    setHintMove(null)
  }, [cancelPendingAiMove, game, gameMode, playerColor])

  // The result a resignation earns, written the way a flag's is.
  useEffect(() => {
    if (clockFlagged || !resignedBy) return
    const result = resignPgnResult(resignedBy)
    setPgnHeaders(previous => (previous.Result === result ? previous : { ...previous, Result: result }))
  }, [clockFlagged, resignedBy, setPgnHeaders])

  /**
   * The Result a finished board earns -- and takes back.
   *
   * Checkmate, stalemate and the three drawing rules end a game just as
   * finally as a flag, and until this existed only the clock ever wrote a
   * Result. Every other ending exported as `*`, which every other program
   * reads as "unfinished" -- and the review's narrative tags, which take the
   * winner from this header, could not tell a won game from a drawn one. A
   * flag wins if both happen, because it is the later of the two.
   *
   * The reverse had the same hole. Take a mate back, play something else, and
   * the mate is a variation while the game goes on -- but the header still
   * said `0-1`, so the PGN, the auto-save and the library all filed a game in
   * progress as one Black had won. Only a Result this effect wrote is cleared,
   * and only for the game it wrote it about: an imported `1-0` that no mate on
   * the board accounts for (a resignation, an adjudication) is the header's
   * own claim about a game played elsewhere, and must survive both a takeback
   * here and a remembered result from whatever was loaded before it. The root
   * node's id is what makes those two games different -- every new game and
   * every import builds a fresh tree.
   */
  const boardResultRef = useRef<{ rootId: string; result: string } | null>(null)
  useEffect(() => {
    if (endedOffBoard) return
    const rootId = mainLineNodes[0]?.id
    if (!rootId) return
    if (mainLineEnd) {
      boardResultRef.current = { rootId, result: mainLineEnd.result }
      setPgnHeaders(previous => (
        previous.Result === mainLineEnd.result ? previous : { ...previous, Result: mainLineEnd.result }
      ))
      return
    }
    const written = boardResultRef.current
    if (!written || written.rootId !== rootId) return
    boardResultRef.current = null
    // Anything else in the header is someone's later edit, and stands.
    setPgnHeaders(previous => (
      previous.Result === written.result ? { ...previous, Result: '*' } : previous
    ))
  }, [endedOffBoard, mainLineEnd, mainLineNodes, setPgnHeaders])

  // ── Engine arrows ────────────────────────────────────
  const currentBoardMove = gameTree.current.move
  const arrows = useMemo(() => {
    if (!showBoardArrows) return []

    const list: Array<{ startSquare: string; endSquare: string; color: string }> = []

    // Every arrow below is about the position on the game board, and none of
    // them is true of the one being previewed. The move that got there is.
    if (linePreview) {
      return [{
        startSquare: linePreview.uci.slice(0, 2),
        endSquare: linePreview.uci.slice(2, 4),
        color: 'rgba(63, 185, 80, 0.9)',
      }]
    }

    if (currentBoardMove) {
      // Lighter than the arrows below it, because it is the only one drawn over
      // a square that already says the same thing. At 0.8 it crossed whatever
      // stood between the two squares -- a knight move to d7 hid the bishop on
      // c8 and the queen on d8 -- to repeat a reading the two rings had already
      // given. It still carries the direction; it no longer costs two pieces.
      list.push({ startSquare: currentBoardMove.from, endSquare: currentBoardMove.to, color: 'rgba(255, 170, 0, 0.55)' })
    }

    // A retry that draws the engine answer on the board is only theatre. Keep
    // the move that reached the position for orientation, but hide every hint
    // and candidate until help is requested, two misses reveal it, or it is solved.
    if (reviewPracticeAwaitingAnswer) {
      return list
    }
    if (drillAwaitingAnswer) return list

    // Violet, so it reads as neither the move that was played (amber) nor a move
    // the engine recommends (the red-to-green candidate scale). It is the move
    // the *other* side wants to make.
    if (activeThreat) {
      list.push({
        startSquare: activeThreat.uci.slice(0, 2),
        endSquare: activeThreat.uci.slice(2, 4),
        color: 'rgba(167, 139, 250, 0.85)',
      })
    }

    // A hint is the engine recommending a move, so it takes the colour the
    // analysis board already uses for exactly that -- the top of the candidate
    // scale -- rather than inventing a sixth meaning.
    if (hintMove && hintMove.length >= 4) {
      list.push({
        startSquare: hintMove.slice(0, 2),
        endSquare: hintMove.slice(2, 4),
        color: 'rgba(63, 185, 80, 0.9)',
      })
    }

    if (!engineEnabled || !showTopMoveArrows) return list

    const currentLines = lines
      .filter(line => !line.fen || line.fen === fen)
      .filter(line => typeof line.pv[0] === 'string' && line.pv[0]!.length >= 4)

    if (!currentLines.length) return list

    const bestByMove = new Map<string, { uci: string; score: number }>()
    for (const line of currentLines) {
      const uci = line.pv[0]
      if (!uci || uci.length < 4) continue
      const score = scoreToCp(line.cp, line.mate) ?? -12_000
      const existing = bestByMove.get(uci)
      if (!existing || score > existing.score) {
        bestByMove.set(uci, { uci, score })
      }
    }

    const ranked = [...bestByMove.values()]
      .sort((a, b) => b.score - a.score)
      .slice(0, topMoveArrowCount)

    if (!ranked.length) return list

    const bestScore = ranked[0]!.score

    for (const candidate of ranked) {
      list.push({
        startSquare: candidate.uci.slice(0, 2),
        endSquare: candidate.uci.slice(2, 4),
        color: topArrowColor(bestScore - candidate.score),
      })
    }

    return list
  }, [activeThreat, currentBoardMove, drillAwaitingAnswer, engineEnabled, fen, hintMove, linePreview, lines, reviewPracticeAwaitingAnswer, showBoardArrows, showTopMoveArrows, topMoveArrowCount])

  /**
   * What the board is handed: everything the engine has to say, and then the
   * reader's own arrows over it.
   *
   * Theirs are not gated on the board-arrows switch. That switch is about what
   * the app draws unasked; an arrow the reader drew themselves is not that, and
   * on a mouse it is not gated either, because it lives inside the library.
   *
   * The one being dragged is drawn with them, so the gesture shows where it is
   * going rather than only where it went.
   */
  const boardArrows = useMemo(() => {
    const dragging = drawInProgress?.to && drawInProgress.to !== drawInProgress.from
      ? [{ startSquare: drawInProgress.from, endSquare: drawInProgress.to, color: MARK_COLORS.primary }]
      : []
    if (!drawnArrows.length && !dragging.length) return arrows
    return [...arrows, ...drawnArrows, ...dragging]
  }, [arrows, drawInProgress, drawnArrows])

  const playSound = useMoveSound(soundEnabled)
  /**
   * Sound a move that has *already* been applied to `game` — the flags and SAN
   * come from the move, and whether the game ended has to be read from the
   * position it created.
   *
   * Only moves that are made, not moves that are navigated to. Stepping through
   * a review with the arrow keys is a scrub, and key repeat over a 60-move game
   * would be a hundred knocks in three seconds.
   */
  const playMoveSound = useCallback((move: Move) => {
    playSound(moveSoundFor({ flags: move.flags, san: move.san, isGameOver: Boolean(readBoardEnding()) }))
  }, [playSound, readBoardEnding])

  /**
   * Two blips when a player's own clock turns low -- the moment the faces go
   * amber, for a player whose eyes are on the board rather than the clock.
   * Once per crossing: armed for the instant it happens and re-armed only when
   * the clock changes hands, so it costs one timer, not a tick. Never for the
   * engine's clock, which cannot hear it.
   */
  useEffect(() => {
    if (!clock?.running || workspaceMode !== 'play' || gameMode === 'ai-vs-ai') return
    if (gameMode === 'human-vs-ai' && clock.running !== playerColorToTurn(playerColor)) return
    const delay = msUntilLowTime(clock, clock.running, Date.now())
    if (delay === null) return
    const timer = window.setTimeout(() => {
      playSound('low-time')
      // A phone on silent plays no blips, so it buzzes as well -- under the
      // same switch, and a no-op wherever vibration is not offered.
      if (soundEnabled) navigator.vibrate?.([60, 90, 60])
    }, delay)
    return () => window.clearTimeout(timer)
  }, [clock, gameMode, playSound, playerColor, soundEnabled, workspaceMode])

  /**
   * Everything that happens because a move landed on the board: it makes a
   * noise and it presses the clock. One function so the two cannot drift apart,
   * and so the AI loop has one thing to reach for.
   */
  /**
   * The engine's last move, in words, for a screen reader. A player who moves
   * by typing or by keyboard had no way to hear the reply: nothing announced
   * it, and the board is sixty-four squares to walk to find out. The move
   * number keeps two identical replies in a row from reading as no change.
   */
  const [engineMoveSpoken, setEngineMoveSpoken] = useState('')
  const registerMovePlayed = useCallback((move: Move, now = Date.now()) => {
    playMoveSound(move)
    const byEngine = workspaceMode === 'play'
      && (gameMode === 'ai-vs-ai' || (gameMode === 'human-vs-ai' && move.color !== playerColorToTurn(playerColor)))
    if (byEngine) {
      const moveNumber = move.before.split(' ')[5] ?? ''
      setEngineMoveSpoken(`${move.color === 'w' ? 'White' : 'Black'}, move ${moveNumber}: ${spokenMove(move)}.`)
    }
    setHintMove(null)
    // Read once, from the position the move created: a move that mates or
    // stalemates hands over to nobody, and the clock has to be told.
    const ended = Boolean(readBoardEnding())
    const nextAiTurn = workspaceMode === 'play' && (gameMode === 'ai-vs-ai'
      || (gameMode === 'human-vs-ai' && move.color === playerColorToTurn(playerColor)))
    const holdNextClock = nextAiTurn && (aiSpeedRef.current === 'step'
      || (!byEngine && aiPlayerStatusRef.current !== 'ready'))
    setClock(previous => {
      if (!previous) return previous
      const next = ended ? moveEndedGame(previous, move.color, now) : moveMade(previous, move.color, now)
      // Bank the move and increment, then hold an opponent who cannot move at
      // that same instant. Waiting for a later effect would charge boot time.
      return holdNextClock ? pauseClock(next, now) : next
    })
  }, [gameMode, playMoveSound, playerColor, readBoardEnding, workspaceMode])
  // Reached from the AI loop, which is an effect that must not re-install
  // whenever the sound setting changes mid-game. Same shape as requestThreatRef.
  const playMoveSoundRef = useRef(registerMovePlayed)
  playMoveSoundRef.current = registerMovePlayed

  /**
   * Pass and play on one screen: the board turns to face whoever is on move.
   * Only at the end of the line -- a move, a take-back or a new game -- so
   * stepping back through the game leaves the board where the reader put it,
   * and a flip by hand holds until the next move.
   */
  useEffect(() => {
    if (!autoFlipBoard || workspaceMode !== 'play' || gameMode !== 'human-vs-human') return
    if (canGoForward) return
    setOrientation(fen.split(' ')[1] === 'b' ? 'black' : 'white')
  }, [autoFlipBoard, canGoForward, fen, gameMode, workspaceMode])

  // ── AI move loop (with speed throttle) ───────────────
  useEffect(() => {
    if (workspaceMode !== 'play') return
    if (readBoardEnding()) return
    if (endedOffBoardRef.current) return
    void aiReadyTick
    void stepRequestTick
    if (aiPlayerStatusRef.current !== 'ready') return
    if (aiMoveScheduledRef.current) return
    if (pausedRef.current) return

    const currentTurn = game.turn()
    const isAiTurn =
      gameMode === 'ai-vs-ai' ||
      (gameMode === 'human-vs-ai' && currentTurn !== playerColor[0])

    if (!isAiTurn) return

    // In Step mode wait for user to request a move
    if (aiSpeedRef.current === 'step' && (stepPendingNodeRef.current === null
      || stepPendingNodeRef.current !== gameTreeRef.current.currentPath().at(-1)?.id)) return
    stepPendingNodeRef.current = null

    aiMoveScheduledRef.current = true
    setIsAiThinking(true)
    /*
     * The clock this search will be charged to.
     *
     * In an ordinary game it is already running for this side and `startSide`
     * returns the state untouched. This is for a search that begins after the
     * engine has been *held* -- by Step, by a pause, or by its own boot --
     * because a hold stops its clock, and `moveMade` pays an increment only
     * for a move made on the clock. `handleStep` does this for its own
     * release; the engine has more than one way to be let go, and they all
     * arrive here.
     */
    const searchStartedAt = Date.now()
    setClock(previous => (previous && !previous.flagged ? startSide(previous, currentTurn, searchStartedAt) : previous))

    const stepModeMove = aiSpeedRef.current === 'step'
    const delayMs = AI_SPEED_MS[aiSpeedRef.current]
    const requestFen = fen

    let cancelled = false
    let timer: ReturnType<typeof setTimeout> | null = null

    const finishAiMove = () => {
      aiMoveScheduledRef.current = false
      setIsAiThinking(false)
    }

    // Read from the tree rather than from a dependency, the way addMove below
    // does: the tree ref is current, and aiSearchHistory checks the path
    // actually leads to the position being searched before it is sent.
    const treeAtRequest = gameTreeRef.current
    const searchHistory = aiSearchHistory(
      requestFen,
      treeAtRequest.current.fen,
      treeAtRequest.root.fen,
      treeAtRequest.currentPath().slice(1).map(node => node.uci),
    )

    const doMove = () => {
      // Read here rather than above: the speed throttle's delay has run by now,
      // and it came off this side's clock.
      requestAiMove(requestFen, aiDifficulty, searchHistory, readClockForSearch(requestFen)).then(uciMove => {
        if (cancelled) return
        finishAiMove()

        const liveGameMode = gameModeRef.current
        const livePlayerColor = playerColorRef.current
        const stillAiTurn =
          liveGameMode === 'ai-vs-ai' ||
          (liveGameMode === 'human-vs-ai' && game.turn() !== livePlayerColor[0])
        if (!uciMove || readBoardEnding() || pausedRef.current || game.fen() !== requestFen || !stillAiTurn) {
          return
        }

        const from = uciMove.slice(0, 2) as Square
        const to = uciMove.slice(2, 4) as Square
        const promo = uciMove[4] as 'q' | 'r' | 'b' | 'n' | undefined

        let move: Move | null
        try {
          move = game.move({ from, to, promotion: promo })
        } catch {
          return
        }
        if (move) {
          const newFen = game.fen()
          setFen(newFen)
          // One `now` for the reading and for the press, so the node carries
          // the clock the press is about to produce and not one a millisecond
          // of React scheduling older.
          const now = Date.now()
          // The AI loop only runs in Play mode, so its moves are always the game.
          gameTreeRef.current.addMove(move, newFen, {
            mainLine: true,
            clockMs: clockRef.current ? clockMsAfterMove(clockRef.current, move.color, now) : undefined,
          })
          playMoveSoundRef.current(move, now)

          // What the engine's search of this position says about the human
          // move that reached it, against its search before its last move.
          // The node the search started from is the human's move.
          const reading = readAiSearch()
          const humanNode = treeAtRequest.current
          if (reading && reading.fen === requestFen) {
            const previous = lastAiSearchRef.current
            const verdict = previous && liveGameMode === 'human-vs-ai' && blunderNudgesRef.current && humanNode.move
              ? judgeMoveBetweenSearches(previous, reading)
              : null
            setBlunderNudge(verdict ? { ...verdict, san: humanNode.san, fen: humanNode.fen } : null)
            lastAiSearchRef.current = reading
          }
        }

        if (stepModeMove && aiSpeedRef.current === 'step') {
          pausedRef.current = true
          setPaused(true)
        }
      }).catch(() => {
        if (!cancelled) finishAiMove()
      })
    }

    if (delayMs > 0) {
      timer = setTimeout(doMove, delayMs)
    } else {
      doMove()
    }

    return () => {
      cancelled = true
      if (timer) clearTimeout(timer)
      cancelAiRequest()
      finishAiMove()
    }
  }, [aiDifficulty, aiReadyTick, cancelAiRequest, fen, game, gameMode, paused, playerColor, readAiSearch, readBoardEnding, readClockForSearch, requestAiMove, stepRequestTick, workspaceMode])

  // ── Human move ────────────────────────────────────────
  const clearBoardSelection = useCallback(() => {
    setSelectedSquare(null)
  }, [])

  /**
   * Walk a run of UCI moves onto the board, the way `playPvLine` does.
   *
   * `addMove` de-dupes by UCI, so replaying moves that are already in the tree
   * navigates the existing line rather than growing a second copy of it — which
   * is what makes a drill of a saved line leave that line exactly as it was.
   */
  const playDrillMoves = useCallback((moves: string[]) => {
    let landed: Move | null = null
    for (const uci of moves) {
      let move: Move | null
      try {
        move = game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
      } catch {
        break
      }
      if (!move) break
      gameTree.addMove(move, game.fen())
      landed = move
    }
    if (landed) playMoveSound(landed)
    setFen(game.fen())
    return landed
  }, [game, gameTree, playMoveSound])

  /**
   * The line on the board, as something that can be drilled.
   *
   * The line the reader is standing in rather than the game's main line, for
   * the same reason the review follows that line: a variation is a repertoire
   * line as much as the game is.
   */
  const drillableLine = useMemo(() => {
    const root = currentLineNodes[0]
    if (!root) return null
    const moves = currentLineNodes.slice(1).map(node => node.uci).filter((uci): uci is string => Boolean(uci))
    let rootTurn: 'w' | 'b' = 'w'
    try {
      rootTurn = new Chess(root.fen).turn()
    } catch {
      return null
    }
    return { rootFen: root.fen, moves, rootTurn }
  }, [currentLineNodes])

  const startDrill = useCallback((side: 'white' | 'black', recorded?: { line: DrillLine; rootFen: string }) => {
    // Restart belongs to the captured line, even after visiting another branch.
    const source = recorded ? { ...recorded.line, rootFen: recorded.rootFen } : drillableLine
    if (!source || source.rootFen !== gameTree.root.fen) return
    const line: DrillLine = { moves: source.moves, side, rootTurn: source.rootTurn }
    if (drillUnavailableReason(line)) return

    // Every start takes the board back, including Restart while a drill is
    // already active. A boolean drill-running effect cannot catch that case.
    setAutoplay(false)
    endTouchDrawing()
    cancelStaleBackgroundAnalysis()
    stop()
    setReviewPractice(null)
    setHintMove(null)
    // Face the side being drilled. Producing Black's moves from White's side of
    // the board is a second puzzle on top of the one being practised, and every
    // trainer turns it round. Left turned round afterwards: having studied
    // Black's repertoire, Black's view is the one to keep.
    setOrientation(side)
    // Back to the top of the line, then play whatever the opponent owns before
    // the first question.
    gameTree.navigateTo(gameTree.root.id)
    game.load(source.rootFen)
    const opening = opponentMovesFrom(line, 0)
    playDrillMoves(opening)
    setDrill({
      line,
      rootFen: source.rootFen,
      expectedFen: game.fen(),
      expectedNodeId: gameTree.currentPath().at(-1)?.id,
      ply: opening.length,
      misses: 0,
      revealed: false,
    })
    clearBoardSelection()
    // A drill asks the reader for a move. Measured at 375x812: the Drill button
    // is far enough down the panel that reaching it leaves the board 889px
    // above the top of the container with none of it on the screen, and
    // starting from there scrolled further away -- so the board turned round,
    // played the opponent's first moves and waited, out of sight. Every sibling
    // that hands the board back to the reader already does this: `Play from
    // here`, the practice button, and the review list. The setter rather than
    // `requestBoardReveal`, which is declared further down.
    setBoardRevealTick(tick => tick + 1)
  }, [cancelStaleBackgroundAnalysis, clearBoardSelection, drillableLine, endTouchDrawing, game, gameTree, playDrillMoves, stop])

  const returnToDrill = useCallback(() => {
    const question = drill?.expectedNodeId ? gameTree.getNode(drill.expectedNodeId) : undefined
    if (!drill || !question || question.fen !== drill.expectedFen || gameTree.root.fen !== drill.rootFen
      || !isDrillTurn(drill.line, drill.ply)) return
    setAutoplay(false)
    cancelStaleBackgroundAnalysis()
    stop()
    setReviewPractice(null)
    endTouchDrawing()
    setOrientation(drill.line.side)
    navigateAndPause(gameTree.navigateTo(question.id))
    setBoardRevealTick(tick => tick + 1)
    setAnalysisTab(previous => previous === 'engine-lab' ? 'analyze' : previous)
    exerciseQuestionFocusRef.current = { kind: 'drill', fen: drill.expectedFen }
  }, [cancelStaleBackgroundAnalysis, drill, endTouchDrawing, gameTree, navigateAndPause, stop])

  const endDrill = useCallback(() => {
    setDrill(null)
    clearBoardSelection()
  }, [clearBoardSelection])

  /**
   * A drill belongs to the analysis board and does not follow you out of it.
   *
   * Its card is only drawn there, but the interception in `applyHumanMove` is
   * not mode-aware — so a drill left running while you started a game would sit
   * invisibly behind the board rejecting moves that were not the line. Leaving
   * Analysis is as clear an "I am done with this" as pressing Stop.
   */
  useEffect(() => {
    if (workspaceMode === 'analysis') return
    setDrill(null)
  }, [workspaceMode])

  const drillLineForSide = (side: 'white' | 'black'): DrillLine | null =>
    drillableLine ? { moves: drillableLine.moves, side, rootTurn: drillableLine.rootTurn } : null
  const drillWhiteReason = drillableLine
    ? drillUnavailableReason(drillLineForSide('white')!)
    : 'There is no line on the board to drill.'
  const drillBlackReason = drillableLine
    ? drillUnavailableReason(drillLineForSide('black')!)
    : 'There is no line on the board to drill.'
  const drillQuestion = drill?.expectedNodeId ? gameTree.getNode(drill.expectedNodeId) : undefined
  const canReturnToDrill = Boolean(drill && drillQuestion?.fen === drill.expectedFen && gameTree.root.fen === drill.rootFen)
  const drillReturnReason = !drill ? 'No drill is running'
    : !isDrillTurn(drill.line, drill.ply) ? 'The drill is complete'
      : !canReturnToDrill ? 'That question is no longer in this study; restart the drill'
        : drill.expectedFen === fen ? 'Already at the drill question' : null
  const drillRevealReason = !drill ? 'No drill is running'
    : !isDrillTurn(drill.line, drill.ply) ? 'The drill is complete'
      : drill.expectedFen !== fen ? 'Return to the drill question first'
        : drill.revealed ? 'The move is already shown' : null
  const practiceRevealReason = !reviewPractice ? 'Start a review practice question first'
    : reviewPractice.status === 'correct' ? 'This practice question is already solved'
      : reviewPractice.beforeFen !== fen ? 'The practice position has changed'
        : !reviewPracticeAwaitingAnswer ? 'The practice move is already shown' : null

  const applyHumanMove = useCallback(
    (from: Square, to: Square, promotion?: PromotionPiece) => {
      if (workspaceMode === 'play' && readBoardEnding()) return false
      const beforeFen = game.fen()
      let move: Move | null
      try {
        move = game.move({ from, to, promotion })
      } catch {
        return false
      }
      if (!move) return false

      // A drill judges before anything is recorded, for the same reason review
      // practice does: a move that is not the line should leave no trace.
      // Judged against the position the drill is *asking from*, exactly as
      // review practice keys on its own `beforeFen`. Navigate away mid-drill and
      // the moves you play there are ordinary moves again, not wrong answers.
      const activeDrill = drill && drill.expectedFen === beforeFen && isDrillTurn(drill.line, drill.ply)
        ? drill
        : null
      if (activeDrill) {
        const judged = judgeDrillMove(activeDrill.line, activeDrill.ply, activeDrill.misses, move)
        if (!judged.correct) {
          game.undo()
          setDrill(previous => (previous ? { ...previous, misses: judged.misses, revealed: previous.revealed || judged.revealed } : previous))
          clearBoardSelection()
          setPendingPromotion(null)
          return false
        }
      }

      const activePractice = reviewPractice
        && reviewPractice.beforeFen === beforeFen
        && reviewPractice.status !== 'correct'
        ? reviewPractice
        : null
      if (activePractice && !isReviewPracticeAnswer(activePractice.expectedUci, move)) {
        game.undo()
        setReviewPractice(previous => previous && previous.beforeFen === beforeFen
          ? { ...previous, attempts: previous.attempts + 1, status: 'retry' }
          : previous)
        clearBoardSelection()
        setPendingPromotion(null)
        return false
      }

      // An empty square is only focusable while it is a legal target, so the
      // square the reader just pressed Enter on stops being focusable the
      // moment the move lands and focus drops to <body>. Play a move from the
      // keyboard and you were back at the top of the document, 32 piece stops
      // away from the board.
      restoreBoardFocusRef.current = { square: to, origin: document.activeElement, fen: game.fen() }
      // A new move answers the nudge about the last one, whichever way.
      setBlunderNudge(null)
      // And takes the board back from a replay.
      setAutoplay(false)

      cancelStaleBackgroundAnalysis()
      stop()
      const newFen = game.fen()
      setFen(newFen)
      // In a game the move you just played is the game, even if you took one
      // back to play it. In analysis it is a variation, which is the point.
      //
      // The node carries what the mover's clock reads once the move is made,
      // increment and all, because that is what `[%clk]` means everywhere
      // else. `registerMovePlayed` presses the clock at the same `now`, so the
      // recorded reading is the one the player then sees.
      const now = Date.now()
      gameTree.addMove(move, newFen, {
        mainLine: workspaceMode === 'play',
        clockMs: clockRef.current ? clockMsAfterMove(clockRef.current, move.color, now) : undefined,
      })
      registerMovePlayed(move, now)
      if (activePractice) {
        setReviewPractice(previous => previous && previous.beforeFen === beforeFen
          ? {
            ...previous,
            attempts: previous.attempts + 1,
            status: 'correct',
            solvedFen: newFen,
          }
          : previous)
      }
      if (activeDrill) {
        const judged = judgeDrillMove(activeDrill.line, activeDrill.ply, activeDrill.misses, move)
        // The line answers back, so the reader is asked their next move rather
        // than their opponent's reply.
        const reply = opponentMovesFrom(activeDrill.line, activeDrill.ply + 1)
        if (reply.length) playDrillMoves(reply)
        const expectedFen = game.fen()
        const expectedNodeId = gameTree.currentPath().at(-1)?.id
        setDrill(previous => (previous
          ? { ...previous, ply: judged.ply, expectedFen, expectedNodeId, misses: 0, revealed: false }
          : previous))
      }
      clearBoardSelection()
      setPendingPromotion(null)
      return true
    },
    [cancelStaleBackgroundAnalysis, clearBoardSelection, drill, game, gameTree, playDrillMoves, readBoardEnding, registerMovePlayed, reviewPractice, stop, workspaceMode],
  )

  /**
   * Play the queued premove, the moment the position it was waiting for exists.
   *
   * Legality is settled here and nowhere earlier: the premove was made against
   * a guess about the reply, and a guess that turned out wrong is dropped
   * without comment. That is what every board with premoves does — the
   * alternative is holding it and playing it two moves later, into a position
   * it was never meant for.
   */
  useEffect(() => {
    if (!premove) return
    if (workspaceMode !== 'play' || gameMode !== 'human-vs-ai') { setPremove(null); return }
    if (game.turn() !== playerColorToTurn(playerColor)) return
    if (readBoardEnding() || endedOffBoard || pausedRef.current) { setPremove(null); return }

    setPremove(null)
    const probe = new Chess(game.fen())
    const active = document.activeElement as HTMLElement | null
    const activeSquare = active?.closest('[id^="chessboard-square-"]')?.id.replace('chessboard-square-', '')
    if (!applyPremove(probe, premove)) {
      if (active === document.body || activeSquare === premove.from || activeSquare === premove.to) {
        restoreBoardFocusRef.current = null
        const source = game.get(premove.from)?.color === playerColorToTurn(playerColor)
          ? document.getElementById(`chessboard-square-${premove.from}`)?.querySelector<HTMLElement>('button, [role="button"]')
          : null
        if (source) source.focus()
        else boardStageRef.current?.focus({ preventScroll: true })
      }
      return
    }
    applyHumanMove(premove.from, premove.to, premove.promotion)
    // An automatic move must respect a newer piece the reader has focused.
    if (activeSquare && activeSquare !== premove.from && activeSquare !== premove.to) restoreBoardFocusRef.current = null
  }, [applyHumanMove, endedOffBoard, fen, game, gameMode, playerColor, premove, readBoardEnding, workspaceMode])


  /**
   * Walk into an engine line, up to and including the move that was clicked.
   *
   * The panel used to render the principal variation as a sentence, which left
   * the reader replaying it on the board by hand to see the position it was
   * describing. The moves become tree nodes like any other, so the line lands
   * as a variation that can be reviewed, promoted to the main line, or
   * discarded — rather than as a preview with nowhere to go.
   *
   * `lineFen` is checked against the board rather than assumed: a flush can
   * arrive for a position the reader has already navigated away from, and the
   * moves would then be applied to the wrong one.
   */
  const playPvLine = useCallback(
    (lineFen: string, pv: string[], throughIndex: number) => {
      if (lineFen !== game.fen()) return
      const moves = pvLineMoves(lineFen, pv, throughIndex + 1)
      if (!moves.length) return

      cancelStaleBackgroundAnalysis()
      stop()

      let landed: Move | null = null
      for (const step of moves) {
        let move: Move | null
        try {
          move = game.move({ from: step.uci.slice(0, 2), to: step.uci.slice(2, 4), promotion: step.uci[4] })
        } catch {
          break
        }
        if (!move) break
        gameTree.addMove(move, game.fen())
        landed = move
      }

      const reached = game.fen()
      // One sound for the walk, not one per ply: six knocks in as many
      // milliseconds is a noise, not six moves.
      if (landed) playMoveSound(landed)
      setFen(reached)
      clearBoardSelection()
      setPendingPromotion(null)
      // Analyse where we landed, the same way stepping through the move list does.
      if (engineEnabled) setPendingPonderFen(reached)
    },
    [cancelStaleBackgroundAnalysis, clearBoardSelection, engineEnabled, game, gameTree, playMoveSound, stop],
  )

  /**
   * Hover or focus a move in a line: show where it lands.
   *
   * `fenAfter` is already on the step -- `pvLineMoves` replays the line to
   * build the SAN, so the position after each move is a by-product rather than
   * work this repeats.
   */
  const showLinePreview = useCallback((step: PvMove, steps: readonly PvMove[]) => {
    setLinePreview({
      fen: step.fenAfter, uci: step.uci, label: step.numbered,
      // Keep the complete preview path. Committing changes the current tree
      // before the preview disappears, so appending to that tree would count twice.
      moves: [
        ...gameTreeRef.current.currentPath().flatMap(node => node.move ? [node.move] : []),
        ...steps.slice(0, step.index + 1),
      ],
    })
  }, [])
  const clearLinePreview = useCallback(() => setLinePreview(null), [])

  // A preview belongs to the position it was previewed from. Same rule as the
  // premove, the hint and the drawn marks.
  useEffect(() => {
    setLinePreview(null)
  }, [fen])

  const previewChess = useMemo(() => {
    if (!linePreview) return null
    try {
      return new Chess(linePreview.fen)
    } catch {
      return null
    }
  }, [linePreview])
  const isPreviewingLine = previewChess !== null
  const previewEnding = useMemo(() => previewChess ? describeGameEnd(previewChess) : null, [previewChess])

  const beginPromotion = useCallback(
    (from: Square, to: Square) => {
      setPendingPromotion({ from, to })
      clearBoardSelection()
    },
    [clearBoardSelection],
  )

  const onPieceDrop = useCallback((sourceSquare: Square, targetSquare: Square, pieceType: string) => {
    if (pendingPromotion) return false
    if (sourceSquare === targetSquare) return false
    if (premoveAllowed) {
      // Not a move: the position it belongs to has not happened yet. Held, and
      // played the moment it does.
      setPremove(premoveFromSquares(game.fen(), sourceSquare, targetSquare, playerColorToTurn(playerColor)))
      return false
    }
    if (isBoardInputLocked({
      gameOver: isGameOver,
      workspaceMode,
      gameMode,
      isAiThinking,
      paused,
      turn: game.turn(),
      playerColor: playerColorToTurn(playerColor),
      endedOffBoard: Boolean(endedOffBoard),
    })) return false

    if (pieceType.toLowerCase().endsWith('p') && isPromotionMove(game, sourceSquare, targetSquare)) {
      beginPromotion(sourceSquare, targetSquare)
      return false
    }

    return applyHumanMove(sourceSquare, targetSquare)
  }, [applyHumanMove, beginPromotion, endedOffBoard, game, gameMode, isAiThinking, paused, pendingPromotion, playerColor, premoveAllowed, isGameOver, workspaceMode])

  const handleBoardDrop = useCallback(({ sourceSquare, targetSquare, piece }: PieceDropHandlerArgs) => {
    if (!targetSquare) return false
    setSelectedSquare(null)
    return onPieceDrop(sourceSquare as Square, targetSquare as Square, piece.pieceType)
  }, [onPieceDrop])

  /**
   * The reader's own square marks, on the right button.
   *
   * A right press and release on the *same* square is a mark; anywhere else is
   * the start of an arrow, which the board draws itself. The anchor is what
   * tells the two apart, so it has to be recorded on the way down.
   */
  const handleSquareMouseDown = useCallback(
    ({ square }: { square: string }, event: { button: number }) => {
      if (event.button === 2) {
        rightClickAnchorRef.current = square
        return
      }
      // The board clears its own drawn arrows on a left press; the squares are
      // ours to clear, and leaving them behind would strand half the annotation.
      if (event.button === 0) {
        setMarkedSquares(marks => (hasSquareMarks(marks) ? {} : marks))
      }
    },
    [],
  )

  const handleSquareMouseUp = useCallback(
    ({ square }: { square: string }, event: { button: number } & Parameters<typeof markColorForModifiers>[0]) => {
      if (event.button !== 2) return
      const anchor = rightClickAnchorRef.current
      rightClickAnchorRef.current = null
      if (anchor !== square) return
      setMarkedSquares(marks => toggleSquareMark(marks, square, markColorForModifiers(event)))
    },
    [],
  )

  /**
   * The same two gestures with a finger, inside the drawing mode.
   *
   * The layer these run on covers the board exactly, so it takes the press
   * before the library sees it -- which is what keeps a drag from picking a
   * piece up -- and its own rectangle is what the square is read out of. The
   * pointer is captured on the way down so a finger that leaves the board still
   * reports where it went up, which is how the gesture can be abandoned.
   */
  const drawSquareFrom = useCallback((event: React.PointerEvent<HTMLDivElement>) => (
    squareAtPoint(
      { x: event.clientX, y: event.clientY },
      event.currentTarget.getBoundingClientRect(),
      orientation,
    )
  ), [orientation])

  const handleDrawPointerDown = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    const square = drawSquareFrom(event)
    if (!square) return
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    setDrawInProgress({ from: square, to: square })
  }, [drawSquareFrom])

  // The square is read here, in the handler, and not in the updater: React
  // may run an updater later, during render, and by then the event's
  // `currentTarget` is null. Reading it in there threw on the second move of
  // a drag and took the whole app down to its error screen -- drawing any
  // arrow with a finger crashed the board.
  const handleDrawPointerMove = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    const square = drawSquareFrom(event)
    setDrawInProgress(current => {
      if (!current) return current
      return square === current.to ? current : { ...current, to: square }
    })
  }, [drawSquareFrom])

  const handleDrawPointerUp = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    const started = drawInProgress
    setDrawInProgress(null)
    if (!started) return
    const gesture = resolveTouchDraw(started.from, drawSquareFrom(event))
    if (!gesture) return
    if (gesture.kind === 'mark') {
      setMarkedSquares(marks => toggleSquareMark(marks, gesture.square, MARK_COLORS.primary))
      return
    }
    setDrawnArrows(arrows => toggleDrawnArrow(arrows, gesture.from, gesture.to, MARK_COLORS.primary))
  }, [drawInProgress, drawSquareFrom])

  /** A finger lifted outside the window, or the gesture taken over by the OS. */
  const handleDrawPointerCancel = useCallback(() => setDrawInProgress(null), [])

  const clearDrawings = useCallback(() => {
    setMarkedSquares(marks => (hasSquareMarks(marks) ? {} : marks))
    setDrawnArrows(arrows => (arrows.length ? [] : arrows))
    setDrawInProgress(null)
  }, [])

  const hasDrawings = drawnArrows.length > 0 || hasSquareMarks(markedSquares)

  const onSquareClick = useCallback((square: Square) => {
    if (pendingPromotion) return
    if (premoveAllowed) {
      // Same two-tap shape as an ordinary move, so the gesture does not change
      // just because it is the engine's turn.
      if (selectedSquare) {
        setPremove(premoveFromSquares(game.fen(), selectedSquare, square, playerColorToTurn(playerColor)))
        clearBoardSelection()
        return
      }
      if (isPremoveablePiece(game.fen(), square, playerColorToTurn(playerColor))) {
        setSelectedSquare(square)
      } else {
        // Anywhere else cancels, the way it does on every other board.
        setPremove(null)
      }
      return
    }
    if (isBoardInputLocked({
      gameOver: isGameOver,
      workspaceMode,
      gameMode,
      isAiThinking,
      paused,
      turn: game.turn(),
      playerColor: playerColorToTurn(playerColor),
      endedOffBoard: Boolean(endedOffBoard),
    })) return

    // If a source square is already selected, try to move there
    if (selectedSquare) {
      // Deselect if same square clicked
      if (square === selectedSquare) {
        clearBoardSelection()
        return
      }
      // If clicking another own piece, re-select it
      const clickedPiece = game.get(square)
      if (clickedPiece && clickedPiece.color === game.turn()) {
        setSelectedSquare(square)
        return
      }
      // Attempt the move
      if (isPromotionMove(game, selectedSquare, square)) {
        beginPromotion(selectedSquare, square)
        return
      }
      applyHumanMove(selectedSquare, square)
      clearBoardSelection()
      return
    }

    // First tap: select if it's a piece of the current player
    const piece = game.get(square)
    if (!piece || piece.color !== game.turn()) return
    setSelectedSquare(square)
  }, [
    applyHumanMove,
    beginPromotion,
    clearBoardSelection,
    game,
    gameMode,
    endedOffBoard,
    isAiThinking,
    isGameOver,
    paused,
    pendingPromotion,
    playerColor,
    premoveAllowed,
    selectedSquare,
    workspaceMode,
  ])

  useEffect(() => {
    // Reclaim only focus the move disturbed. Another board square is also a
    // deliberate choice, even while the arriving piece is still rendering.
    // Navigation or previewing a different position ends this handoff too.
    const restoreBoardFocus = (settled: boolean) => {
      const pending = restoreBoardFocusRef.current
      if (!pending) return
      const { square, origin, fen: movedFen } = pending
      const active = document.activeElement as HTMLElement | null
      const squareEl = document.getElementById(`chessboard-square-${square}`)
      const stillOnBoard = Boolean(active?.closest?.('.board-surface'))
      const ownsFocus = active === document.body || (stillOnBoard
        && (active === origin || Boolean(active && squareEl?.contains(active))))
      if (!ownsFocus || (previewChess ?? game).fen() !== movedFen) {
        restoreBoardFocusRef.current = null
        return
      }
      // Use the named piece control once it exists. During animation the
      // passive square is a named fallback; the structural observer retries
      // when the board replaces it with the arriving piece.
      if (!squareEl) return
      const pieceControl = squareEl.querySelector<HTMLElement>('button, [role="button"]')
      const focusTarget = pieceControl ?? squareEl
      if (!focusTarget.hasAttribute('tabindex')) focusTarget.setAttribute('tabindex', '-1')
      focusTarget.focus()
      if (settled && (pieceControl || !(previewChess ?? game).get(square))) {
        restoreBoardFocusRef.current = null
      }
    }

    const sync = (settled = false) => {
      // The board as drawn, which is the previewed position while one is up:
      // labelling e4 "empty" under a pawn the reader can see is worse than no
      // label. A preview has no selection and no legal targets, because
      // nothing can be moved in a position that is not the game.
      const focusedBefore = document.activeElement as HTMLElement | null
      const applied = syncRenderedBoardAccessibility(
        previewChess ?? game,
        previewChess ? null : selectedSquare,
        previewChess ? [] : legalTargets,
        blindfold,
        { keyboardHelpId: 'board-keyboard-help', premove: !previewChess && premoveAllowed, queuedPremove: previewChess ? null : premove },
      )
      // Preserve a focused coordinate when an arriving piece replaces its
      // temporary square control with the library's named piece control.
      const active = document.activeElement as HTMLElement | null
      if (focusedBefore?.matches('[id^="chessboard-square-"]') && (active === document.body || active === focusedBefore)) {
        const control = focusedBefore.querySelector<HTMLElement>('button, [role="button"]')
          ?? (focusedBefore.matches('[role="img"]') ? focusedBefore : null)
        if (control) {
          const neededTabIndex = control.tabIndex < 0 && !control.hasAttribute('tabindex')
          if (neededTabIndex) control.setAttribute('tabindex', '-1')
          // Some browsers defer blur after tabindex removal. Keep the active
          // coordinate focusable before that deferred fixup can send it away.
          if (control !== active || neededTabIndex) control.focus({ preventScroll: true })
        }
      }
      restoreBoardFocus(settled)
      return applied
    }

    // Keep looking until there is a board to label. The three fixed attempts
    // this used to make were all spent before `<Chessboard>` mounted on a cold
    // load, and nothing here re-runs until the reader moves -- so the board
    // stayed unlabelled for exactly the reader who cannot move it.
    let retryFrame: number | null = null
    let retries = 0
    const syncUntilBoardExists = () => {
      retryFrame = null
      if (sync() || retries >= BOARD_A11Y_SYNC_MAX_RETRIES) return
      retries += 1
      retryFrame = window.requestAnimationFrame(syncUntilBoardExists)
    }

    // Piece children arrive after the position update, and the board can
    // remount without changing the position (for example after resizing).
    // Observe structure only: our own label/role writes must not reschedule us.
    let structureFrame: number | null = null
    const observer = new MutationObserver(() => {
      if (structureFrame !== null) return
      structureFrame = window.requestAnimationFrame(() => {
        structureFrame = null
        sync()
      })
    })
    const boardArea = boardStageRef.current?.querySelector('.board-area')
    if (boardArea) observer.observe(boardArea, { childList: true, subtree: true })

    const frame = window.requestAnimationFrame(syncUntilBoardExists)
    const settleTimer = window.setTimeout(() => sync(true), 360)

    sync()

    return () => {
      observer.disconnect()
      window.cancelAnimationFrame(frame)
      if (retryFrame !== null) window.cancelAnimationFrame(retryFrame)
      if (structureFrame !== null) window.cancelAnimationFrame(structureFrame)
      window.clearTimeout(settleTimer)
    }
  }, [blindfold, fen, game, legalTargets, premove, premoveAllowed, previewChess, selectedSquare])

  const handleBoardKeyDown = useCallback(
    (event: ReactKeyboardEvent<HTMLDivElement>) => {
      if (!isPlainShortcut(event.nativeEvent) || isCompositionKey(event.nativeEvent)) return
      const target = event.target as HTMLElement | null
      const squareEl = target?.closest<HTMLElement>('[id^="chessboard-square-"]')
      if (!squareEl) return
      const square = squareEl.id.replace('chessboard-square-', '')
      if (!isBoardSquare(square)) return

      const focusPiece = (from: Square) => {
        const source = game.get(from) ? document.getElementById(`chessboard-square-${from}`) : null
        const control = source?.querySelector<HTMLElement>('button, [role="button"]')
          ?? (source?.matches('button, [role="button"]') ? source : null)
        if (control) control.focus()
        else boardStageRef.current?.focus({ preventScroll: true })
      }
      if (event.key === 'Escape' && (selectedSquare || premove)) {
        // The pointer drag sensor also needs Escape; the global app handler
        // already yields to defaultPrevented events.
        event.preventDefault()
        const from = selectedSquare ?? premove!.from
        const returnToSource = Boolean(selectedSquare) || square === premove?.from || square === premove?.to
        restoreBoardFocusRef.current = null
        clearBoardSelection()
        setPremove(null)
        if (returnToSource) focusPiece(from)
        return
      }
      const canChoose = selectedSquare && (workspaceMode !== 'play' || (!isGameOver && !endedOffBoard))
      const next = canChoose ? boardKeyboardDestination(square, event.key, orientation) : null
      if (next) {
        event.preventDefault()
        event.stopPropagation()
        const destination = document.getElementById(`chessboard-square-${next}`)
        const control = destination?.querySelector<HTMLElement>('button, [role="button"]') ?? destination
        if (control) {
          if (!control.hasAttribute('tabindex')) control.setAttribute('tabindex', '-1')
          control.focus()
        }
        return
      }
      if (event.key !== 'Enter' && event.key !== ' ') return
      const isEmptyTarget = squareEl.getAttribute('data-webchess-a11y-target') === 'true'
      const isInteractiveSquare = Boolean(target?.closest('button, [role="button"]')) || isEmptyTarget
      if (!isInteractiveSquare) {
        // A selected piece may be inspected through passive empty squares.
        // Their activation keys must not fall through to the game clock.
        if (selectedSquare) { event.preventDefault(); event.stopPropagation() }
        return
      }

      // Our square controls own these keys, ahead of the drag keyboard sensor.
      event.preventDefault()
      event.stopPropagation()
      const queuedFrom = premoveAllowed ? selectedSquare : null
      onSquareClick(square)
      if (queuedFrom) focusPiece(queuedFrom)
    },
    [clearBoardSelection, endedOffBoard, game, isGameOver, onSquareClick, orientation, premove, premoveAllowed, selectedSquare, workspaceMode],
  )

  const promotionColor = pendingPromotion
    ? game.get(pendingPromotion.from)?.color ?? game.turn()
    : game.turn()

  const completePromotion = useCallback(
    (piece: PromotionPiece) => {
      if (!pendingPromotion) return
      if (!applyHumanMove(pendingPromotion.from, pendingPromotion.to, piece)) {
        setPendingPromotion(null)
      }
    },
    [applyHumanMove, pendingPromotion],
  )

  const cancelPromotion = useCallback(() => {
    setPendingPromotion(null)
  }, [])

  useModalFocus(promotionDialogOpen, promotionDialogRef, cancelPromotion)

  // The chooser prints a key on every option, and those keys reached the global
  // shortcut handler only after it had already returned — `shortcutsSuspended`
  // covers `promotionDialogOpen`, so Q/R/B/N did nothing at all. They belong to
  // the dialog anyway, which is the only thing that can act on them.
  useEffect(() => {
    if (!pendingPromotion) return

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || isCompositionKey(event)) return
      const piece = PROMOTION_KEYS[event.key.toLowerCase()]
      if (!piece) return
      event.preventDefault()
      completePromotion(piece)
    }

    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [completePromotion, pendingPromotion])

  // ── New game ──────────────────────────────────────────
  const rememberModalTrigger = useCallback((event?: SyntheticEvent<HTMLElement>) => {
    // Safari can activate a button without focusing it. Pointer-opened dialogs
    // must return to that button; shortcuts and drops retain the active element.
    const active = document.activeElement instanceof HTMLElement || document.activeElement instanceof SVGElement
      ? document.activeElement : null
    const candidate = event?.currentTarget ?? active
    const previousOwner = modalTriggerRef.current
    const previous = previousOwner?.element
    // Commands can replace themselves with another dialog before their close
    // frame. Carry the original opener instead of a command that will detach.
    const trigger = previous?.isConnected
      && (candidate?.closest('[aria-modal="true"]') || (!event && active === document.body && previousOwner?.restoring))
      ? previous : candidate
    // Give the focus hook the explicit opener even in browsers whose pointer
    // activation leaves focus on the previous control.
    if (event && trigger && document.activeElement !== trigger) trigger.focus({ preventScroll: true })
    modalTriggerRef.current = trigger ? { element: trigger, restoring: false } : null
  }, [])

  rememberModalTriggerRef.current = rememberModalTrigger

  const restoreModalTriggerFocus = useCallback(() => {
    const owner = modalTriggerRef.current
    if (!owner) return
    owner.restoring = true

    window.requestAnimationFrame(() => {
      if (modalTriggerRef.current !== owner) return
      modalTriggerRef.current = null
      const trigger = owner.element
      // The reader may already have focused a preview or opened another modal
      // before this frame. Restore only when focus still needs a destination.
      if (document.activeElement === document.body && document.contains(trigger)) {
        trigger.focus()
      }
    })
  }, [])
  restoreModalTriggerFocusRef.current = restoreModalTriggerFocus

  // Wrapped rather than plain functions because the command palette memoises a
  // list that calls them; a new identity each render made that memo useless.
  const openNewGameDialogForMode = useCallback((mode: GameMode, event?: SyntheticEvent<HTMLElement>) => {
    rememberModalTrigger(event)
    setNewGameMode(mode)
    setSettingsOpen(false)
    setShowPgnDialog(false)
    setShowLibraryDialog(false)
    setShowNewGameDialog(true)
  }, [rememberModalTrigger])
  const openNewGameDialog = useCallback((event?: SyntheticEvent<HTMLElement>) => {
    openNewGameDialogForMode(gameMode, event)
  }, [gameMode, openNewGameDialogForMode])
  openNewGameDialogRef.current = openNewGameDialog
  const clearDroppedPgnFile = useCallback(() => setDroppedPgnFile(null), [])
  const openPgnDialog = useCallback((event?: SyntheticEvent<HTMLElement>, initialTab: 'import' | 'fen' | 'export' = 'import') => {
    rememberModalTrigger(event)
    setPgnDialogInitialTab(initialTab)
    setPgnDialogArchiveLink(null)
    setSettingsOpen(false)
    setShowNewGameDialog(false)
    setShowLibraryDialog(false)
    setShowPgnDialog(true)
  }, [rememberModalTrigger])
  const openLibraryDialog = useCallback((event?: SyntheticEvent<HTMLElement>) => {
    rememberModalTrigger(event)
    setSettingsOpen(false)
    setShowNewGameDialog(false)
    setShowPgnDialog(false)
    setShowLibraryDialog(true)
  }, [rememberModalTrigger])

  // ── A PGN dragged onto the window ────────────────────
  /**
   * Without this the browser keeps the file and leaves.
   *
   * Measured: dragging a `.pgn` over the board delivers a cancelable
   * `dragover` that nothing cancels, so the drop is refused and no `drop`
   * event is ever delivered -- the browser then does what it does with a file
   * no page wanted, which is open it in place of the app. A reader who tried
   * the obvious thing lost the screen they were on.
   *
   * The dialog is opened with the file in hand rather than the board being
   * changed behind their back: a drop is a proposal, and the dialog is where
   * proposals are looked at -- and where the size limits, the "this file holds
   * several" notice and the offer to keep them all already live.
   *
   * Only drags carrying files are taken. Anything else -- text, a link, a
   * piece being dragged across the board -- is left exactly as it was.
   */
  useEffect(() => {
    const carriesFiles = (event: DragEvent) =>
      Array.from(event.dataTransfer?.types ?? []).includes('Files')
    const onDragOver = (event: DragEvent) => {
      if (!carriesFiles(event)) return
      // Cancelling `dragover` is the whole of it: an uncancelled one means the
      // page has refused, and the drop never arrives to be prevented.
      event.preventDefault()
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy'
    }
    const onDrop = (event: DragEvent) => {
      if (!carriesFiles(event)) return
      event.preventDefault()
      const file = event.dataTransfer?.files?.[0]
      if (!file) return
      setDroppedPgnFile(file)
      openPgnDialog()
    }
    window.addEventListener('dragover', onDragOver)
    window.addEventListener('drop', onDrop)
    return () => {
      window.removeEventListener('dragover', onDragOver)
      window.removeEventListener('drop', onDrop)
    }
  }, [openPgnDialog])


  const closeNewGameDialog = useCallback(() => {
    setShowNewGameDialog(false)
    restoreModalTriggerFocus()
  }, [restoreModalTriggerFocus])
  const closePgnDialog = useCallback(() => {
    setShowPgnDialog(false)
    restoreModalTriggerFocus()
  }, [restoreModalTriggerFocus])
  const library = useGameLibrary()
  const isPositionStudy = mainLineNodes.length === 1 && currentRootFen !== DEFAULT_POSITION
  // Built only while the dialog is open; exportAnnotatedPgn walks the whole tree.
  const libraryPgn = useMemo(
    () => (showLibraryDialog && (mainLineNodes.length > 1 || isPositionStudy)
      ? exportAnnotatedPgn(mainLineNodes, evaluationsByFen, pgnHeaders, gameTree.nodesSnapshot)
      : ''),
    [showLibraryDialog, mainLineNodes, isPositionStudy, evaluationsByFen, pgnHeaders, gameTree.nodesSnapshot],
  )
  const librarySuggestedName = useMemo(
    () => (libraryPgn ? suggestGameName(libraryPgn, gameOpening?.name ?? (isPositionStudy ? 'Position study' : undefined)) : ''),
    [gameOpening?.name, isPositionStudy, libraryPgn],
  )
  const closeLibraryDialog = useCallback(() => {
    setShowLibraryDialog(false)
    restoreModalTriggerFocus()
  }, [restoreModalTriggerFocus])

  // ── Back closes what is open ─────────────────────────
  /**
   * On a phone, Back is how a sheet is dismissed.
   *
   * Measured before this: with the PGN dialog, the library or the command
   * palette open, Back left the app altogether -- the previous page, the game
   * gone from the screen, and coming Forward again met the auto-save recovery
   * prompt rather than the board. These sheets fill a phone's screen and read
   * as pages, so the gesture that dismisses a page is the one that gets tried.
   *
   * One entry is pushed when the first sheet opens and taken back when the
   * last one closes, so the count never grows: one more Back after that still
   * leaves the app, which is the behaviour a trap would take away. The entry
   * is only taken back if it is still the current one -- anything that pushed
   * over it (a shared link followed from inside the app) keeps its own place.
   *
   * The auto-save prompt is deliberately not in this set. It is a question
   * asked before the reader has done anything, not a sheet they opened.
   */
  const overlayIsOpen = showNewGameDialog || showPgnDialog || showLibraryDialog ||
    showCommandPalette || settingsOpen
  const closeEveryOverlay = useCallback(() => {
    setShowNewGameDialog(false)
    setShowPgnDialog(false)
    setShowLibraryDialog(false)
    setShowCommandPalette(false)
    setSettingsOpen(false)
    restoreModalTriggerFocus()
  }, [restoreModalTriggerFocus])
  const handleDialogLoadError = useCallback(() => {
    closeEveryOverlay()
    announce('That dialog could not be loaded. Reload the page to try again. Your game is still available.', 10000)
  }, [announce, closeEveryOverlay])
  const overlayHistoryRef = useRef(false)

  useEffect(() => {
    if (overlayIsOpen === overlayHistoryRef.current) return
    if (overlayIsOpen) {
      overlayHistoryRef.current = true
      window.history.pushState({ webChessOverlay: true }, '')
      return
    }
    overlayHistoryRef.current = false
    if ((window.history.state as { webChessOverlay?: boolean } | null)?.webChessOverlay) {
      window.history.back()
    }
  }, [overlayIsOpen])

  useEffect(() => {
    const onPopState = () => {
      // Cleared first: closing the sheets runs the effect above, which must
      // see that this entry has already been spent rather than spend another.
      if (!overlayHistoryRef.current) return
      overlayHistoryRef.current = false
      closeEveryOverlay()
    }
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [closeEveryOverlay])
  const handleSettingsToggle = (event: SyntheticEvent<HTMLDetailsElement>) => {
    const nextOpen = event.currentTarget.open
    // A controlled open/close also dispatches toggle. Only a native toggle
    // starts or consumes an opener; a successor dialog already owns its own.
    if (nextOpen === settingsOpen) return
    if (!nextOpen) { closeSettings(); return }
    event.currentTarget.querySelector('summary')?.focus({ preventScroll: true })
    rememberModalTriggerRef.current()
    setSettingsOpen(true)
    setShowNewGameDialog(false)
    setShowPgnDialog(false)
    setShowLibraryDialog(false)
  }

  const abortSampleFetch = useCallback(() => {
    sampleFetchControllerRef.current?.abort()
    sampleFetchControllerRef.current = null
  }, [])

  useEffect(() => {
    return () => {
      sampleLoadSeqRef.current += 1
      abortSampleFetch()
    }
  }, [abortSampleFetch])

  const cancelSampleLoad = useCallback(() => {
    sampleLoadSeqRef.current += 1
    abortSampleFetch()
    setSampleLoadingId(null)
  }, [abortSampleFetch])

  const requestBoardReveal = useCallback((target: 'stage' | 'board' = 'stage') => {
    boardRevealTargetRef.current = target
    setBoardRevealTick(tick => tick + 1)
  }, [])

  const replayFinishedGame = useCallback(() => {
    cancelPendingAiMove()
    pause()
    setSettingsOpen(false)
    setWorkspaceMode('analysis')
    setAnalysisTab('analyze')
    setBottomPanelOpen(true)
    goFirst()
    setAutoplay(true)
    boardStageRef.current?.focus({ preventScroll: true })
    requestBoardReveal('board')
  }, [cancelPendingAiMove, goFirst, pause, requestBoardReveal])

  const revealDrillMove = useCallback(() => {
    if (drillRevealReason || !drill) return
    setDrill(previous => previous && previous === drill ? { ...previous, revealed: true } : previous)
    setAutoplay(false)
    endTouchDrawing()
    clearBoardSelection()
    exerciseQuestionFocusRef.current = { kind: 'drill', fen: drill.expectedFen }
    requestBoardReveal()
  }, [clearBoardSelection, drill, drillRevealReason, endTouchDrawing, requestBoardReveal])

  const revealPracticeMove = useCallback(() => {
    if (practiceRevealReason || !reviewPractice) return
    setReviewPractice(previous => previous === reviewPractice ? { ...previous, hintRequested: true } : previous)
    setAutoplay(false)
    endTouchDrawing()
    clearBoardSelection()
    exerciseQuestionFocusRef.current = { kind: 'practice', fen: reviewPractice.beforeFen }
    requestBoardReveal()
  }, [clearBoardSelection, endTouchDrawing, practiceRevealReason, requestBoardReveal, reviewPractice])

  useEffect(() => {
    const request = exerciseQuestionFocusRef.current
    if (!request) return
    const currentQuestion = request.kind === 'drill' ? drill?.expectedFen : reviewPractice?.beforeFen
    if (request.fen !== fen || currentQuestion !== fen) {
      exerciseQuestionFocusRef.current = null
      return
    }
    if (backgroundUiHidden) return
    // A command runs while its closing palette still makes the board inert.
    // Wait for that commit before handing focus to the requested question.
    exerciseQuestionFocusRef.current = null
    boardStageRef.current?.focus({ preventScroll: true })
  }, [backgroundUiHidden, drill, fen, reviewPractice])

  useLayoutEffect(() => {
    if (!newGameBoardFocusRef.current) return
    newGameBoardFocusRef.current = false
    // Wait for the new game to remove the dialog's background inertness.
    // A newer modal owns focus if it has already replaced that dialog.
    if (!backgroundUiHidden) boardStageRef.current?.focus({ preventScroll: true })
  }, [backgroundUiHidden, boardRevealTick])

  // Each reveal owns its settle timers. New input, a modal, or the other
  // reveal supersedes them. Consumed requests never replay after cleanup.
  useEffect(() => {
    if (boardRevealTick === 0 || backgroundUiHidden || handledBoardRevealRef.current === boardRevealTick) return
    handledBoardRevealRef.current = boardRevealTick
    const target = boardRevealTargetRef.current
    boardRevealTargetRef.current = 'stage'
    if (scrollWorkspaceChrome) {
      const stage = boardStageRef.current
      stage?.focus({ preventScroll: true })
      stage?.querySelector('.board-surface')?.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' })
      return
    }
    if (!isMobileLayout) return

    const scrollBoardToTop = (focus = false) => {
      const mainContainer = mainContainerRef.current
      const boardStage = boardStageRef.current
      if (!mainContainer || !boardStage) return
      if (focus) boardStage.focus({ preventScroll: true })
      mainContainer.scrollTo({
        top: boardStage.offsetTop,
        behavior: 'auto',
      })
      if (target === 'board' && document.activeElement === boardStage) {
        const surface = boardStage.querySelector<HTMLElement>('.board-surface')
        if (surface) revealInViewport(surface)
      }
    }

    // Focus belongs to the explicit request. Later layout retries only scroll.
    scrollBoardToTop(true)
    return scheduleRevealRetries(scrollBoardToTop, [160, 360, 1200])
  }, [analysisPanelRevealTick, backgroundUiHidden, boardRevealTick, isMobileLayout, moveEntryFocusTick, scrollWorkspaceChrome])

  useEffect(() => {
    if (backgroundUiHidden) {
      revealCandidateAnalysisRef.current = false
      return
    }
    if (analysisPanelRevealTick === 0 || handledAnalysisRevealRef.current === analysisPanelRevealTick) return
    handledAnalysisRevealRef.current = analysisPanelRevealTick
    const revealCandidate = revealCandidateAnalysisRef.current
    revealCandidateAnalysisRef.current = false
    if (workspaceMode !== 'analysis') return
    if (revealCandidate) {
      // The header can fill the viewport with enlarged text. Land beside Stop
      // and the results, rather than leaving the new search below the fold.
      const target = analysisPanelRef.current?.querySelector<HTMLButtonElement>('.analysis-actions .btn-primary')
      if (!target) return
      target.focus({ preventScroll: true })
      const reveal = () => {
        if (document.activeElement === target) target.scrollIntoView({ block: 'start', inline: 'nearest', behavior: 'instant' })
      }
      reveal()
      return scheduleRevealRetries(reveal, [120, 320])
    }
    if (!isMobileLayout) {
      // Review offers disappear when they open this panel. Recover that lost
      // focus on desktop too; an existing tab or a newer control keeps it.
      if (document.activeElement === document.body) analysisPanelRef.current?.focus({ preventScroll: true })
      return
    }

    const scrollAnalysisPanelToTop = (focus = false) => {
      const mainContainer = mainContainerRef.current
      const analysisPanel = analysisPanelRef.current
      if (!mainContainer || !analysisPanel) return
      if (focus) analysisPanel.focus({ preventScroll: true })
      mainContainer.scrollTo({
        top: analysisPanel.offsetTop,
        behavior: 'auto',
      })
    }

    scrollAnalysisPanelToTop(true)
    return scheduleRevealRetries(scrollAnalysisPanelToTop, [120, 320])
  }, [analysisPanelRevealTick, backgroundUiHidden, boardRevealTick, isMobileLayout, moveEntryFocusTick, workspaceMode])

  const readCachedSamplePgn = useCallback((sampleId: string): string | null => {
    const cached = samplePgnCacheRef.current.get(sampleId)
    if (!cached) return null
    samplePgnCacheRef.current.delete(sampleId)
    samplePgnCacheRef.current.set(sampleId, cached)
    return cached
  }, [])

  const writeCachedSamplePgn = useCallback((sampleId: string, pgnText: string) => {
    const cache = samplePgnCacheRef.current
    cache.delete(sampleId)
    cache.set(sampleId, pgnText)

    while (cache.size > SAMPLE_PGN_CACHE_LIMIT) {
      const oldestKey = cache.keys().next().value
      if (typeof oldestKey !== 'string') break
      cache.delete(oldestKey)
    }
  }, [])

  const handlePgnImport = useCallback((pgnText: string, options?: PgnImportOptions) => {
    try {
      const importedGame = parsePgnMoveTree(pgnText)
      if (!options?.fromSample) {
        cancelSampleLoad()
      }
      const shouldAnalyzeAfterLoad = options?.analyzeAfterLoad ?? engineEnabled
      if (shouldAnalyzeAfterLoad) {
        setWorkspaceMode('analysis')
        setAnalysisTab('analyze')
        setRightWidth(width => width || preferredRightWidthRef.current)
      }

      setIsImportingGame(true)
      clearImportSweep()
      clearBatchReview()
      cancelPendingAiMove()
      const rootFen = importedGame.rootFen
      newGame()
      game.load(rootFen)
      setFen(game.fen())
      setEvaluationsByFen(new Map())
      setFrozenReview(null)
      setDrill(null)
      setAutoplay(false)
      setClock(null)
      setResignedBy(null)
      setPremove(null)
      setHintMove(null)
      setPendingShallowAnalyzeFen(null)
      setSampleLoadError(null)
      setPendingPromotion(null)
      clearBoardSelection()
      setPgnHeaders(importedGame.headers)

      const mainLineEntries = flattenPgnMainLine(importedGame.moves)
      const selectedId = gameTree.loadTree(importedGame.moves, rootFen, importedGame.rootCommands, importedGame.rootComment, options?.cursor)

      const finalFen = gameTree.getNode(selectedId)?.fen ?? rootFen
      game.load(finalFen)
      setFen(finalFen)
      setEvaluationsByFen(importedGame.evaluations)
      if (shouldAnalyzeAfterLoad) {
        setPendingShallowAnalyzeFen(finalFen)
        const sweepTargets = buildImportSweepTargets(mainLineEntries, rootFen, IMPORT_SWEEP_TARGET_LIMIT)
        const sweepCandidateCount = countImportSweepCandidates(mainLineEntries)
        importSweepQueueRef.current = sweepTargets
        setImportSweepProgress({
          done: 0,
          total: sweepTargets.length,
          sampledFrom: sweepCandidateCount > sweepTargets.length ? sweepCandidateCount : undefined,
        })
      } else {
        setPendingShallowAnalyzeFen(null)
        clearImportSweep()
      }

      setPaused(true)
      pausedRef.current = true
      cancelPendingAiMove()
      setIsImportingGame(false)
      requestBoardReveal()
      // A study chapter or puzzle export carries a position and no moves. It is
      // loaded rather than refused, and said out loud, because an empty move
      // list after pressing Import otherwise reads as an import that failed.
      if (!mainLineEntries.length) announce(PGN_POSITION_ONLY_NOTICE, NOTICE_EXPLAIN_MS)
      return { ok: true }
    } catch (error) {
      setIsImportingGame(false)
      /*
       * The fallback is advice, and advice has to be about something the
       * reader did.
       *
       * "Check the move text, headers, and move numbers" is the right thing to
       * say to somebody who pasted a game. Said to somebody who pressed Load
       * on a historical game it is about text they never wrote and cannot
       * check -- **measured** by answering the game fetch with a login page,
       * which is what a captive portal sends: the card asked them to check
       * their move numbers.
       */
      const unreadable = options?.fromSample
        ? 'That game did not arrive in a readable form. Try again shortly.'
        : 'Failed to parse PGN. Check the move text, headers, and move numbers.'
      return { ok: false, error: pgnImportUserErrorMessage(error) ?? unreadable }
    }
  }, [announce, cancelPendingAiMove, cancelSampleLoad, clearBatchReview, clearBoardSelection, clearImportSweep, engineEnabled, game, gameTree, newGame, requestBoardReveal, setPgnHeaders])

  const openSavedReview = useCallback((saved: SavedReview) => {
    const sameLine = saved.lineKey === reviewLineKey(reviewLineNodesRef.current)
    if (!sameLine) {
      const result = handlePgnImport(saved.pgn, { analyzeAfterLoad: false })
      if (!result.ok) throw new Error(result.error)
    }
    const line = sameLine ? reviewLineNodesRef.current : gameTree.mainLine()
    const restored = restoreSavedReview(saved, line)
    if (!restored) throw new Error('The saved review does not match the loaded line.')
    setFrozenReview(restored)
    setReviewPractice(null)
    setWorkspaceMode('analysis')
    setAnalysisTab('review')
  }, [gameTree, handlePgnImport])

  const handleAnalysisPgnImport = useCallback(
    (pgnText: string, options?: { review?: boolean }) => {
      if (!options?.review) return handlePgnImport(pgnText, { analyzeAfterLoad: true })
      // Not analysed on the way in: the review evaluates every position anyway,
      // and the shallow import sweep would only hold the engine it needs.
      const result = handlePgnImport(pgnText, { analyzeAfterLoad: false })
      if (!result.ok) return result
      // A PGN with no moves -- a position, a header block -- has nothing to
      // review, so it is opened the way Import & Analyze opens it.
      if (gameTree.mainLine().length <= 1) return handlePgnImport(pgnText, { analyzeAfterLoad: true })
      reviewFinishedGame()
      return result
    },
    [gameTree, handlePgnImport, reviewFinishedGame],
  )

  const handleLibraryLoad = useCallback(
    (game: LibraryGame): LibraryWriteResult => {
      const result = handleAnalysisPgnImport(game.pgn)
      if (result.ok) {
        closeLibraryDialog()
        return { ok: true }
      }
      return { ok: false, error: result.error ?? 'That saved game could not be loaded.' }
    },
    [handleAnalysisPgnImport, closeLibraryDialog],
  )

  // ── Auto-save ──────────────────────────────────────────
  // Offer whatever the last session left behind, then keep the slot current.
  // The check is mount-only and runs before the first debounced write, so a
  // fresh board cannot clear the snapshot it is about to offer.
  const autoSaveCheckedRef = useRef(false)
  const resumeSharedRecoveryRef = useRef(false)

  useEffect(() => {
    if (autoSaveCheckedRef.current) return
    autoSaveCheckedRef.current = true
    const snapshot = readAutoSavedGame()
    setAutoSaveReady(true)
    if (!snapshot) return
    const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined
    const resumeSharedRecovery = shouldResumeSharedRecovery(snapshot.savedAt, window.location.hash, navigation?.type ?? 'navigate')
    resumeSharedRecoveryRef.current = resumeSharedRecovery
    if (!resumeSharedRecovery && (mainLineNodes.length > 1 || currentRootFen !== DEFAULT_POSITION)) {
      // A share link already put a game on the board, so the snapshot is stale.
      clearAutoSavedGame()
      return
    }
    setAutoSaveRecovery(snapshot)
    // Deliberately mount-only: a one-shot check against the board as it loaded.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Evaluations are a dependency on purpose: as the engine improves them the
  // snapshot is rewritten, so a recovered game carries the analysis it had
  // rather than whatever was known 700ms after the last move.
  //
  // Which is also why the delay is not a plain debounce. The evaluation map
  // takes a new identity on every engine flush, so while a search runs this
  // effect re-runs about ten times a second and a 700ms timer never elapses:
  // a game review could grind through a hundred positions with nothing
  // written. autoSaveDelayMs keeps the debounce for the quiet case and adds a
  // deadline for the noisy one.
  const autoSaveLastWriteAtRef = useRef<number | null>(null)
  const autoSaveOwnedRevisionRef = useRef<AutoSaveRevision | null>(null)

  useLayoutEffect(() => {
    // Read recovery before installing a writer: an early pagehide must not
    // replace an unopened snapshot with the initial empty board.
    if (!autoSaveReady || autoSaveRecovery) return
    const saveNow = () => {
      const savedAt = Date.now()
      autoSaveLastWriteAtRef.current = savedAt
      const plies = mainLineNodes.length - 1
      if (plies <= 0 && !isPositionStudy) {
        // Another tab may have saved since this board became empty.
        clearAutoSavedGame(undefined, autoSaveOwnedRevisionRef.current)
        autoSaveOwnedRevisionRef.current = null
        clearSharedRecovery()
        setAutoSaveResult('empty')
        return
      }
      const pgn = exportAnnotatedPgn(mainLineNodes, evaluationsByFen, pgnHeaders, gameTree.nodesSnapshot)
      // Keep the exact metadata this write owns; another tab can save the same
      // PGN in the same millisecond at a different position or clock reading.
      const savedClock = clockRef.current ? {
        control: clockRef.current.control,
        whiteMs: remainingMs(clockRef.current, 'w', savedAt),
        blackMs: remainingMs(clockRef.current, 'b', savedAt),
        flagged: clockRef.current.flagged,
      } : undefined
      const savedPlay = playSessionRef.current
      const savedCursor = gameTreeCursor(gameTreeRef.current.currentPath()) ?? undefined
      const result = writeAutoSavedGame(
        pgn,
        plies,
        undefined,
        savedAt,
        // Banked times, read at the moment of writing, so a clock that is
        // running is stored as what it would show if it stopped now.
        savedClock,
        // Only for a game being played. An imported PGN under analysis has no
        // side to take, and restoring one into Play mode would invent one.
        savedPlay,
        isPositionStudy,
        savedCursor,
      )
      if (result === 'saved') {
        autoSaveOwnedRevisionRef.current = {
          savedAt, pgn, clock: savedClock, play: savedPlay, cursor: savedCursor,
          positionStudy: isPositionStudy || undefined,
        }
        recordSharedRecovery(savedAt, window.location.hash)
      }
      setAutoSaveResult(result)
    }
    const delay = autoSaveDelayMs(Date.now(), autoSaveLastWriteAtRef.current, AUTO_SAVE_DEBOUNCE_MS)
    const timeout = window.setTimeout(saveNow, delay)
    const flush = () => {
      window.clearTimeout(timeout)
      // Even after the timer fired, a running clock has spent more time.
      saveNow()
    }
    const flushWhenHidden = () => { if (document.visibilityState === 'hidden') flush() }
    window.addEventListener('pagehide', flush)
    document.addEventListener('visibilitychange', flushWhenHidden)
    return () => {
      window.clearTimeout(timeout)
      window.removeEventListener('pagehide', flush)
      document.removeEventListener('visibilitychange', flushWhenHidden)
    }
  }, [autoSaveReady, autoSaveRecovery, autoSaveRetry, mainLineNodes, isPositionStudy, evaluationsByFen, pgnHeaders, gameTree.nodesSnapshot, gameTree.current.id])

  const downloadRecoveryPgn = useCallback(() => {
    let url: string | undefined
    let link: HTMLAnchorElement | undefined
    try {
      const pgn = autoSaveRecovery?.pgn ?? exportAnnotatedPgn(mainLineNodes, evaluationsByFen, pgnHeaders, gameTree.nodesSnapshot)
      url = URL.createObjectURL(new Blob([pgn], { type: 'application/x-chess-pgn;charset=utf-8' }))
      link = document.createElement('a')
      link.href = url
      link.download = `web-chess-recovery-${formatLocalDate()}.pgn`
      document.body.append(link)
      link.click()
      return true
    } catch {
      return false
    } finally {
      link?.remove()
      if (url) {
        const downloadUrl = url
        window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 0)
      }
    }
  }, [autoSaveRecovery, mainLineNodes, evaluationsByFen, pgnHeaders, gameTree.nodesSnapshot])

  const dismissAutoSaveRecovery = useCallback(() => {
    autoSaveCopyGeneration.current++
    clearAutoSavedGame()
    autoSaveOwnedRevisionRef.current = null
    clearSharedRecovery()
    setAutoSaveCopyState('idle')
    setAutoSaveRestoreError(null)
    setAutoSaveRecovery(null)
  }, [])

  useEffect(() => {
    if (!pendingArchiveLink || !autoSaveReady || autoSaveRecovery) return
    setPendingArchiveLink(null)
    setShowCommandPalette(false)
    setShowNewGameDialog(false)
    setShowLibraryDialog(false)
    setSettingsOpen(false)
    setPgnDialogInitialTab('import')
    setPgnDialogArchiveLink(pendingArchiveLink)
    setShowPgnDialog(true)
  }, [autoSaveReady, autoSaveRecovery, pendingArchiveLink])

  /**
   * A failed restore used to delete the slot and close the dialog without a
   * word, so the reader pressed Restore and watched their unfinished game
   * vanish into an empty board. Nothing here is recoverable once the slot is
   * gone, so the failure now says what went wrong, keeps the snapshot, and
   * offers the original text to copy or download before anything is discarded.
   */
  const restoreAutoSavedGame = useCallback(() => {
    if (!autoSaveRecovery) return
    const result = handlePgnImport(autoSaveRecovery.pgn, { analyzeAfterLoad: true, cursor: autoSaveRecovery.cursor })
    if (!result.ok) {
      setAutoSaveRestoreError(result.error ?? 'The saved moves could not be read.')
      return
    }
    autoSaveOwnedRevisionRef.current = autoSaveRecovery
    setAutoSaveRestoreError(null)
    setAutoSaveRecovery(null)
    // Everything below runs after the import, which resets the board and the
    // clock and sends the workspace to Analysis.
    const session = autoSaveRecovery.play
    if (session) {
      // It was a game. Restoring it into the analysis board loses the opponent,
      // which is most of what was in progress.
      setWorkspaceMode('play')
      setGameMode(session.gameMode)
      setPlayerColor(session.playerColor)
      setAiDifficulty(session.difficulty as AiDifficulty)
      setAiPlayerDifficulty(session.difficulty as AiDifficulty)
      setOrientation(defaultOrientationForGameMode(session.gameMode, session.playerColor))
      pausedRef.current = true
      setPaused(true)
      // Restored after the import, which cleared it along with the board.
      if (session.resignedBy) setResignedBy(session.resignedBy)
    }
    // Stopped, not running: the reader was not thinking while the page was
    // closed, and starting a countdown under a board they have not looked at
    // yet would take time off them for the reload.
    const saved = autoSaveRecovery.clock
    if (saved) {
      setClock({
        control: saved.control,
        whiteMs: saved.whiteMs,
        blackMs: saved.blackMs,
        running: null,
        since: null,
        flagged: saved.flagged,
      })
    }
  }, [autoSaveRecovery, handlePgnImport, setAiPlayerDifficulty])

  const copyAutoSavedPgn = useCallback(async () => {
    const pgn = autoSaveRecovery?.pgn
    if (!pgn) return
    const generation = ++autoSaveCopyGeneration.current
    setAutoSaveCopyState('copying')
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable')
      await navigator.clipboard.writeText(pgn)
      if (autoSaveCopyGeneration.current === generation) setAutoSaveCopyState('copied')
    } catch {
      if (autoSaveCopyGeneration.current === generation) setAutoSaveCopyState('failed')
    }
  }, [autoSaveRecovery])

  const handleFenLoad = useCallback((fenText: string, options?: FenLoadOptions) => {
    const validation = validateFenForAnalysis(fenText)
    if (!validation.ok) {
      return { ok: false, error: validation.error }
    }

    try {
      cancelSampleLoad()
      const rootFen = validation.fen

      const shouldAnalyzeAfterLoad = options?.forceAnalysis ?? engineEnabled
      if (options?.forceAnalysis) {
        setWorkspaceMode('analysis')
        setAnalysisTab('analyze')
        setRightWidth(width => width || preferredRightWidthRef.current)
      }

      cancelPendingAiMove()
      newGame()
      game.load(rootFen)
      setFen(rootFen)
      gameTree.reset(rootFen)
      setPgnHeaders({})
      setEvaluationsByFen(new Map())
      setFrozenReview(null)
      setDrill(null)
      setAutoplay(false)
      setClock(null)
      setResignedBy(null)
      setPremove(null)
      setHintMove(null)
      setPgnHeaders({})
      clearImportSweep()
      clearBatchReview()
      setPendingShallowAnalyzeFen(shouldAnalyzeAfterLoad ? rootFen : null)
      setSampleLoadError(null)
      setPendingPromotion(null)
      setSelectedSquare(null)
      setIsImportingGame(false)
      pausedRef.current = true
      setPaused(true)
      cancelPendingAiMove()
      requestBoardReveal()
      return { ok: true }
    } catch {
      return { ok: false, error: FEN_PARSE_ERROR }
    }
  }, [cancelPendingAiMove, cancelSampleLoad, clearBatchReview, clearImportSweep, engineEnabled, game, gameTree, newGame, requestBoardReveal, setPgnHeaders])

  const handleAnalysisFenLoad = useCallback(
    (fenText: string) => handleFenLoad(fenText, { forceAnalysis: true }),
    [handleFenLoad],
  )

  /**
   * Open a game somebody sent as a link.
   *
   * The FEN share below carries where a game got to; this carries how it got
   * there. Built through `loadMainLine` rather than move by move, for the same
   * reason a PGN import is: one tree publish instead of one per ply.
   *
   * A link that has been truncated or edited plays as far as it really goes —
   * `replaySharedGame` stops at the first move the position will not take —
   * rather than being thrown away whole.
   */
  const loadSharedGame = useCallback((shared: { rootFen: string; moves: string[]; carried?: number; ply?: number }): boolean => {
    const played = replaySharedGame(shared)
    const carried = Math.max(shared.carried ?? shared.moves.length, shared.moves.length)
    // An intentional empty game still carries a position. A damaged or
    // illegal first move must not silently turn into an empty study.
    if (!played.length && (carried > 0 || !validateFenForAnalysis(shared.rootFen).ok)) return false
    // Two ways to lose the end of a link: a token the decoder could not read
    // (a cut lands mid-move) and a move the position will not take.
    const lost = carried - played.length

    cancelSampleLoad()
    cancelPendingAiMove()
    cancelStaleBackgroundAnalysis()
    setShowPgnDialog(false)
    setShowNewGameDialog(false)
    setShowLibraryDialog(false)
    setSettingsOpen(false)
    setWorkspaceMode('analysis')

    newGame()
    setEvaluationsByFen(new Map())
    setFrozenReview(null)
    setDrill(null)
    setReviewPractice(null)
    setAutoplay(false)
    setClock(null)
    setResignedBy(null)
    setPremove(null)
    setPgnHeaders({})
    clearImportSweep()
    clearBatchReview()
    setPendingPromotion(null)
    clearBoardSelection()

    // Where the sender was standing, when the link says: the whole game is
    // loaded either way, so the rest of it is one step forward.
    const landAt = typeof shared.ply === 'number' && shared.ply < played.length ? shared.ply : played.length
    gameTree.loadMainLine(played.map(entry => ({ move: entry.move, fen: entry.fen })), shared.rootFen, landAt)
    const landingFen = landAt === 0 ? new Chess(shared.rootFen).fen() : played[landAt - 1]!.fen
    game.load(landingFen)
    setFen(landingFen)
    setPendingPonderFen(landingFen)
    requestBoardReveal()
    // After the load, or the load clears it.
    if (lost > 0) announce(sharedLinkTruncated(played.length), NOTICE_EXPLAIN_MS)
    return true
  }, [
    announce, cancelPendingAiMove, cancelSampleLoad, cancelStaleBackgroundAnalysis, clearBatchReview,
    clearBoardSelection, clearImportSweep, game, gameTree, newGame, requestBoardReveal, setPgnHeaders,
  ])

  useEffect(() => {
    const loadSharedHash = (event?: HashChangeEvent) => {
      if (!event && resumeSharedRecoveryRef.current) return
      const sharedGame = parseGameShareHash(window.location.hash)
      if (sharedGame && loadSharedGame(sharedGame)) {
        dismissAutoSaveRecovery()
        setShowCommandPalette(false)
        return
      }
      // `#lichess=NAME`: a bookmark for "my recent games". It opens the import
      // with the player filled in and Fetch focused, and leaves the board as
      // it was -- nothing is loaded until a game is chosen.
      const archiveLink = parseArchiveLinkHash(window.location.hash)
      if (archiveLink) {
        setPendingArchiveLink(archiveLink)
        return
      }
      if (hashCarriesArchiveLink(window.location.hash)) {
        announce(ARCHIVE_LINK_UNREADABLE, NOTICE_EXPLAIN_MS)
        return
      }
      const sharedFen = loadSharedFenFromUrl()
      if (!sharedFen) {
        // A link that carried something and gave nothing. Measured on a
        // truncated `#fen=`, which is what a chat app makes of a long link:
        // the board dropped to the starting position in Play mode and said
        // nothing, so the reader is left thinking the sender got it wrong.
        if (hashCarriesShare(window.location.hash)) {
          announce(event ? SHARED_LINK_UNREADABLE_CURRENT : SHARED_LINK_UNREADABLE, NOTICE_EXPLAIN_MS)
        }
        return
      }
      setShowPgnDialog(false)
      setShowNewGameDialog(false)
      setShowLibraryDialog(false)
      setSettingsOpen(false)
      if (handleFenLoad(sharedFen, { forceAnalysis: true }).ok) {
        dismissAutoSaveRecovery()
        setShowCommandPalette(false)
      }
    }

    // Also on mount: a link opened cold has its hash before the first render,
    // and only the FEN half was read there.
    loadSharedHash()

    window.addEventListener('hashchange', loadSharedHash)
    return () => window.removeEventListener('hashchange', loadSharedHash)
    // Mount-and-hashchange only. Re-running this on every render of the
    // callbacks it uses would re-open the link under whatever the reader has
    // since done with the board.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const loadHistoricalSample = useCallback(
    async (sample: HistoricalSampleGame) => {
      abortSampleFetch()
      const requestId = sampleLoadSeqRef.current + 1
      sampleLoadSeqRef.current = requestId
      const controller = new AbortController()
      sampleFetchControllerRef.current = controller
      setSampleLoadingId(sample.id)
      setSampleLoadError(null)
      try {
        let pgnText = readCachedSamplePgn(sample.id)
        if (!pgnText) {
          pgnText = await fetchSamplePgn(sample, controller.signal)
          if (controller.signal.aborted || requestId !== sampleLoadSeqRef.current) return
          writeCachedSamplePgn(sample.id, pgnText)
        }
        if (requestId !== sampleLoadSeqRef.current) return
        const result = handlePgnImport(pgnText, { analyzeAfterLoad: true, fromSample: true })
        if (!result.ok) {
          setSampleLoadError(result.error ?? 'Failed to load sample game.')
        }
      } catch (error) {
        if (requestId !== sampleLoadSeqRef.current) return
        setSampleLoadError(error instanceof Error ? error.message : 'Failed to load sample game.')
      } finally {
        if (requestId === sampleLoadSeqRef.current) {
          sampleFetchControllerRef.current = null
          setSampleLoadingId(null)
        }
      }
    },
    [abortSampleFetch, handlePgnImport, readCachedSamplePgn, writeCachedSamplePgn],
  )

  const handleNewGameStart = useCallback(
    ({ mode, playerColor: color, sideChoice: chosenSide, difficulty, timeControlId: chosenTimeControlId }: {
      mode: GameMode
      playerColor: PlayerColor
      sideChoice: SideChoice
      difficulty: AiDifficulty
      timeControlId: string
    }) => {
      cancelSampleLoad()
      setShowNewGameDialog(false)
      cancelPendingAiMove()
      setGameStarted(true)
      setWorkspaceMode('play')
      setGameMode(mode)
      setPlayerColor(color)
      // What was asked for, not what it rolled: a reader who wants Random wants
      // it again next game, and re-selecting it every time is the whole reason
      // a "random" button that forgets is worse than none.
      setSideChoice(chosenSide)
      setAiDifficulty(difficulty)
      setAiPlayerDifficulty(difficulty)
      if (mode !== 'human-vs-human') retryAiPlayer()

      newGame()
      game.reset()
      const startFen = game.fen()
      setFen(startFen)
      cancelPendingAiMove()
      setEvaluationsByFen(new Map())
      setFrozenReview(null)
      setDrill(null)
      setAutoplay(false)
      setClock(null)
      setResignedBy(null)
      setPremove(null)
      setHintMove(null)
      setPgnHeaders({})
      clearImportSweep()
      clearBatchReview()
      setPendingShallowAnalyzeFen(null)
      setIsImportingGame(false)
      setPendingPromotion(null)
      clearBoardSelection()
      // Beside the selection, for the same reason: a fresh game is a board to
      // move in, and Draw would eat the first tap. The effect that ends the
      // mode on a change of purpose cannot see this one -- a new game started
      // from Play stays in Play, so there is no transition for it to watch.
      setTouchDrawing(false)
      pausedRef.current = false
      setPaused(false)
      gameTree.reset()

      setTimeControlId(chosenTimeControlId)
      const control = timeControlPresetById(chosenTimeControlId)?.control ?? null
      // A human's first think starts now. An engine's clock starts in the AI
      // loop once it can search, including when it is waiting for a first Step.
      const humanStarts = mode === 'human-vs-human' || (mode === 'human-vs-ai' && color === 'white')
      const initialClock = control ? createClock(control) : null
      setClock(initialClock && humanStarts ? startSide(initialClock, 'w', Date.now()) : initialClock)
      setResignedBy(null)
      // The header the per-move `[%clk]` readings count down from. Without it
      // an exported timed game says how much time was left and never what of.
      if (control) setPgnHeaders({ TimeControl: timeControlTag(control) })

      setOrientation(defaultOrientationForGameMode(mode, color))
      newGameBoardFocusRef.current = true
      requestBoardReveal('board')
    },
    [cancelPendingAiMove, cancelSampleLoad, clearBatchReview, clearBoardSelection, clearImportSweep, game, gameTree, newGame, requestBoardReveal, retryAiPlayer, setAiPlayerDifficulty, setPgnHeaders],
  )

  /**
   * A game against the engine on the settings used last time, with no dialog.
   *
   * The first screen was an empty pass-and-play board and a paragraph saying
   * the engine was on standby. A returning player wants the game they had
   * yesterday -- same level, same side, same clock -- and had to open the
   * dialog and pick all three again to get it. The dialog is one click away
   * for anyone who wants something else.
   */
  const quickStartAgainstEngine = useCallback(() => {
    handleNewGameStart({
      mode: 'human-vs-ai',
      playerColor: resolveSideChoice(sideChoice),
      sideChoice,
      difficulty: aiDifficulty,
      timeControlId,
    })
  }, [aiDifficulty, handleNewGameStart, sideChoice, timeControlId])
  const quickStartPassAndPlay = useCallback(() => {
    handleNewGameStart({
      mode: 'human-vs-human',
      playerColor: 'white',
      sideChoice,
      difficulty: aiDifficulty,
      timeControlId,
    })
  }, [aiDifficulty, handleNewGameStart, sideChoice, timeControlId])
  /**
   * Another game on the same terms: the mode that just finished, the level,
   * side and clock as chosen. The result card offered a review and nothing
   * else, so the rematch every other board puts beside the result meant a
   * trip through the dialog.
   */
  const playAgain = useCallback(() => {
    handleNewGameStart({
      mode: gameMode,
      playerColor: resolveSideChoice(sideChoice),
      sideChoice,
      difficulty: aiDifficulty,
      timeControlId,
    })
  }, [aiDifficulty, gameMode, handleNewGameStart, sideChoice, timeControlId])
  const quickStartSummary = [
    DIFFICULTY_LABELS[aiDifficulty],
    `as ${SIDE_CHOICES.find(choice => choice.id === sideChoice)?.label ?? 'White'}`,
    timeControlPresetById(timeControlId)?.control ? timeControlPresetById(timeControlId)!.label : 'no clock',
  ].join(' · ')

  /**
   * Hand the position on the board to Play mode and take the move.
   *
   * The gap this closes: New Game always resets to the starting position, so
   * there was no way to try a critical moment again, or to convert an endgame
   * the review just called a mistake. Both siblings of this app and every
   * desktop GUI have it -- Nibbler calls it playing from any position -- and it
   * is the one place beginners and players who are actually studying want the
   * same button.
   *
   * The human takes whichever side is on move, because the point is to find
   * *that* move rather than watch the reply. Evaluations are deliberately kept:
   * they are keyed by position, not by game, so a line that comes back to a
   * position already searched keeps its reading.
   */
  const playFromCurrentPosition = useCallback(() => {
    const startFen = game.fen()
    const humanColor = sideToMoveColor(startFen)
    if (!humanColor) return
    if (readBoardEnding()) return

    cancelSampleLoad()
    cancelPendingAiMove()
    cancelStaleBackgroundAnalysis()
    setSettingsOpen(false)

    setGameStarted(true)
    setWorkspaceMode('play')
    setGameMode('human-vs-ai')
    setPlayerColor(humanColor)
    setAiPlayerDifficulty(aiDifficulty)
    retryAiPlayer()

    newGame()
    game.load(startFen)
    setFen(startFen)
    gameTree.reset(startFen)
    // The readings are kept -- see above -- but the *report* is not. It is
    // held against the id of the line it graded, so it stops being shown the
    // moment this line is replaced; what outlives that is the offer to run
    // one, which is withheld while a review is in hand. Without this line the
    // game played from here came back to Analysis with its review offer
    // already spent by a game that is no longer on the board. The four
    // siblings that start a game all clear it; this was the fifth.
    setFrozenReview(null)
    setPgnHeaders({})
    clearImportSweep()
    clearBatchReview()
    setPendingShallowAnalyzeFen(null)
    setPendingPonderFen(null)
    setIsImportingGame(false)
    setPendingPromotion(null)
    clearBoardSelection()
    pausedRef.current = false
    setPaused(false)

    // A game against the engine from here is still a game, so it gets the
    // clock the reader last chose -- and the side to move starts on it.
    const control = timeControlPresetById(timeControlIdRef.current)?.control ?? null
    setClock(control
      ? startSide(createClock(control), sideToMoveColor(startFen) === 'white' ? 'w' : 'b', Date.now())
      : null)
    setResignedBy(null)
    if (control) setPgnHeaders({ TimeControl: timeControlTag(control) })

    setOrientation(defaultOrientationForGameMode('human-vs-ai', humanColor))
    requestBoardReveal()
  }, [
    aiDifficulty,
    cancelPendingAiMove,
    cancelSampleLoad,
    cancelStaleBackgroundAnalysis,
    clearBatchReview,
    clearBoardSelection,
    clearImportSweep,
    game,
    gameTree,
    newGame,
    readBoardEnding,
    requestBoardReveal,
    retryAiPlayer,
    setAiPlayerDifficulty,
    setPgnHeaders,
  ])

  // A permission prompt can resolve after another copy. Only the latest
  // command owns the feedback, regardless of which payload it copied.
  const commandCopyVersion = useRef(0)
  const copyCommandText = useCallback(async (text: string, label: 'FEN' | 'PGN' | 'Game link' | 'Position link') => {
    const version = ++commandCopyVersion.current
    const fallback = label === 'Position link'
      ? 'position link from the PGN dialog’s FEN tab'
      : `${label === 'Game link' ? 'link' : label} from the PGN dialog`
    try {
      const clipboard = navigator.clipboard
      if (!clipboard?.writeText) {
        announce(`Clipboard unavailable — copy the ${fallback}`)
        return
      }
      await clipboard.writeText(text)
      if (commandCopyVersion.current === version) announce(`${label} copied`)
    } catch {
      if (commandCopyVersion.current === version) announce(`Clipboard blocked — copy the ${fallback}`)
    }
  }, [announce])
  const copyFen = useCallback(() => {
    void copyCommandText(fen, 'FEN')
  }, [copyCommandText, fen])
  const copyPositionLink = useCallback(() => {
    void copyCommandText(buildFenShareUrl(fen, window.location.href), 'Position link')
  }, [copyCommandText, fen])
  const copyPgn = useCallback(() => {
    if (mainLineNodes.length <= 1 && !isPositionStudy) return
    const pgn = exportAnnotatedPgn(mainLineNodes, evaluationsByFen, pgnHeaders, gameTree.nodesSnapshot)
    void copyCommandText(pgn, 'PGN')
  }, [copyCommandText, evaluationsByFen, gameTree.nodesSnapshot, isPositionStudy, mainLineNodes, pgnHeaders])
  /**
   * The game-link button, where the other two copies already were. It lived
   * only on the PGN dialog's Export tab, so the palette could copy the FEN and
   * the PGN but not the one thing made for sending to a person. Same link as
   * the dialog's: the whole game, open at the main-line move on the board.
   */
  const copyGameLink = useCallback(() => {
    if (mainLineNodes.length <= 1) return
    const ply = mainLineNodes.findIndex(node => node.id === gameTree.current.id)
    const url = buildGameShareUrl(
      mainLineNodes[0]!.fen,
      mainLineNodes.slice(1).map(node => node.uci).filter(Boolean),
      window.location.href,
      ply >= 0 ? ply : undefined,
    )
    if (url.length > MAX_SHARED_GAME_CHARS) {
      announce('This game is too long for a link — copy the PGN instead')
      return
    }
    void copyCommandText(url, 'Game link')
  }, [announce, copyCommandText, gameTree, mainLineNodes])
  const openInLichess = useCallback(() => {
    // The line the reader is standing in, up to where they stand -- not the
    // main line, which may be a different game by now.
    const url = lichessAnalysisUrl({
      rootFen: currentRootFen,
      sanMoves: currentPathNodes.slice(1).map(node => node.san),
      fen,
    })
    window.open(url, '_blank', 'noopener,noreferrer')
  }, [currentPathNodes, currentRootFen, fen])
  /** The position only: chess.com's route has no documented way to carry a line. */
  const openInChessCom = useCallback(() => {
    window.open(chessComPositionUrl(fen), '_blank', 'noopener,noreferrer')
  }, [fen])

  const toggleAutoplay = useCallback(() => setAutoplay(value => !value), [])
  const autoplayReason = aiEnabled
    ? 'The engine is playing; pause it instead.'
    : !canGoForward && !autoplay
      ? 'No moves ahead of this position.'
      : null

  // Mate and stalemate leave no move to name. Read from the FEN, not the
  // mutable `game`, so move generation runs per position, not every render.
  const hasLegalMove = useMemo(() => {
    const position = new Chess(fen)
    return !position.isCheckmate() && !position.isStalemate()
  }, [fen])
  const boardInputLocked = isBoardInputLocked({
    gameOver: isGameOver,
    workspaceMode,
    gameMode,
    isAiThinking,
    paused,
    turn: game.turn(),
    playerColor: playerColorToTurn(playerColor),
    endedOffBoard: Boolean(endedOffBoard),
  })
  const moveEntryDisabledReason = pendingPromotion ? 'Choose a promotion piece on the board.'
    : isAiThinking ? 'Waiting for the engine’s move.'
      : aiPlayerStatus === 'error' ? 'The opponent is unavailable. Retry the opponent below, start a new game or switch to Analysis.'
        : aiPlayerStatus === 'loading' ? 'The opponent is loading. Move entry opens on your turn.'
          : aiSpeed === 'step' ? 'Press Step for the engine’s move.'
            : 'Waiting for the engine’s move.'

  const moveEntryCommandReason = workspaceMode === 'play' && gameMode === 'ai-vs-ai'
    ? 'Start a human game or switch to Analysis to enter moves.'
    : workspaceMode === 'play' && (isGameOver || endedOffBoard)
      ? 'The game has ended. Switch to Analysis to explore.'
      : !hasLegalMove ? 'This position has no legal moves.'
        : boardInputLocked || pendingPromotion ? moveEntryDisabledReason : null
  const requestMoveEntry = useCallback(() => {
    // This explicit destination supersedes pending board/panel reveals.
    handledBoardRevealRef.current = boardRevealTick
    handledAnalysisRevealRef.current = analysisPanelRevealTick
    endTouchDrawing()
    if (workspaceMode === 'analysis' && analysisTab === 'engine-lab') setAnalysisTab('analyze')
    setRightWidth(width => width || preferredRightWidthRef.current)
    setMoveEntryFocusTick(tick => tick + 1)
  }, [analysisPanelRevealTick, analysisTab, boardRevealTick, endTouchDrawing, workspaceMode])
  useEffect(() => {
    if (!moveEntryFocusTick || handledMoveEntryFocusRef.current === moveEntryFocusTick) return
    handledMoveEntryFocusRef.current = moveEntryFocusTick
    if (backgroundUiHidden) return
    const entry = analysisPanelRef.current?.querySelector<HTMLDetailsElement>('.move-entry')
    const input = entry?.querySelector<HTMLInputElement>('input')
    if (!entry || !input) return
    entry.open = true
    input.focus({ preventScroll: true })
    const reveal = () => {
      if (document.activeElement === input) input.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' })
    }
    reveal()
    return scheduleRevealRetries(reveal, [120, 320])
  }, [analysisPanelRevealTick, backgroundUiHidden, boardRevealTick, moveEntryFocusTick])

  const analysisRetryReason = !engineEnabled ? 'Switch to Analysis to retry its engine.'
    : status === 'error' ? null
      : status === 'unloaded' ? 'The analysis engine is released. Load it first.'
        : status === 'loading' ? 'The analysis engine is starting.'
          : 'The analysis engine is already available.'
  const opponentRetryReason = !aiEnabled ? 'Start an AI game to use an opponent.'
    : aiPlayerStatus === 'error' ? null
      : aiPlayer.retrying ? 'The opponent is restarting.'
        : aiPlayerStatus === 'loading' ? 'The opponent is starting.'
          : 'The opponent is already available.'
  const paletteCommands = useMemo<Command[]>(() => [
    { id: 'new-game', label: 'New game', shortcut: 'N', keywords: ['restart', 'reset'], run: openNewGameDialog },
    { id: 'enter-move', label: 'Enter a move by name',
      hint: moveEntryCommandReason ?? 'Focus the field for Nf3, e4 or e2e4',
      keywords: ['type', 'keyboard', 'san', 'coordinates', 'notation'], disabled: Boolean(moveEntryCommandReason), run: requestMoveEntry },
    { id: 'flip-board', label: 'Flip board', shortcut: 'F', keywords: ['orientation', 'rotate', 'side'],
      run: () => setOrientation(value => (value === 'white' ? 'black' : 'white')) },
    { id: 'pgn', label: 'PGN and FEN', hint: 'Import, export, share', keywords: ['paste', 'copy', 'link', 'position'],
      run: openPgnDialog },
    { id: 'setup-position', label: 'Set up position', hint: 'Edit the pieces and rules of the current position',
      keywords: ['fen', 'diagram', 'board', 'pieces', 'editor'], run: () => openPgnDialog(undefined, 'fen') },
    { id: 'export-pgn', label: 'Export PGN',
      hint: mainLineNodes.length <= 1 && !isPositionStudy ? 'No game or position study to export yet'
        : isPositionStudy ? 'Save the starting position and its notes'
          : 'Download or copy the whole game with notes and variations',
      keywords: ['download', 'file', 'notes', 'variations'],
      disabled: mainLineNodes.length <= 1 && !isPositionStudy,
      run: () => openPgnDialog(undefined, 'export') },
    { id: 'copy-fen', label: 'Copy FEN', hint: 'The position on the board', keywords: ['clipboard', 'position', 'share'],
      run: copyFen },
    { id: 'copy-position-link', label: 'Copy position link', hint: 'A link to the exact position on the board',
      keywords: ['clipboard', 'fen', 'share', 'url', 'send', 'board'], run: copyPositionLink },
    {
      id: 'copy-pgn',
      label: 'Copy PGN',
      hint: isPositionStudy ? 'The starting position and its notes'
        : mainLineNodes.length > 1 ? 'The whole game, variations and all' : 'No moves to copy yet',
      keywords: ['clipboard', 'game', 'export', 'share'],
      disabled: mainLineNodes.length <= 1 && !isPositionStudy,
      run: copyPgn,
    },
    {
      id: 'copy-game-link',
      label: 'Copy game link',
      hint: mainLineNodes.length > 1 ? 'A link to this game’s main line' : 'No moves to share yet',
      keywords: ['clipboard', 'share', 'url', 'send', 'link'],
      disabled: mainLineNodes.length <= 1,
      run: copyGameLink,
    },
    {
      id: 'open-lichess',
      label: 'Open in Lichess',
      hint: 'This line, on the Lichess analysis board',
      keywords: ['lichess', 'external', 'explorer', 'study', 'second opinion'],
      run: openInLichess,
    },
    {
      id: 'open-chess-com',
      label: 'Open in chess.com',
      hint: 'This position, on the chess.com analysis board',
      keywords: ['chess.com', 'chesscom', 'external', 'second opinion'],
      run: openInChessCom,
    },
    { id: 'library', label: 'Library', hint: 'Saved games', keywords: ['save', 'open', 'backup'],
      run: openLibraryDialog },
    { id: 'save-library', label: 'Save game to Library',
      hint: mainLineNodes.length <= 1 && !isPositionStudy ? 'Make a move or load a position study before saving'
        : isPositionStudy ? 'Name and save this position study' : 'Name and save this game with its notes and variations',
      keywords: ['keep', 'store', 'position', 'study', 'notes', 'variations'],
      disabled: mainLineNodes.length <= 1 && !isPositionStudy,
      run: openLibraryDialog },
    { id: 'mode-play', label: 'Play mode', keywords: ['workspace'], run: () => handleWorkspaceModeChange('play') },
    { id: 'mode-analysis', label: 'Analysis mode', keywords: ['workspace', 'engine'],
      run: () => handleWorkspaceModeChange('analysis') },
    { id: 'tab-analyze', label: 'Analyze', keywords: ['engine', 'evaluation'], run: () => handleAnalysisTabChange('analyze') },
    { id: 'tab-review', label: 'Review', keywords: ['accuracy', 'mistakes'], run: () => handleAnalysisTabChange('review') },
    { id: 'tab-lab', label: 'Engine Lab', keywords: ['uci', 'options'], run: () => handleAnalysisTabChange('engine-lab') },
    {
      id: 'review-game',
      label: 'Review game',
      // From Play the engine is off, not loading, so "Wait for the engine to
      // finish loading" was a wait with no end. The result card's offer
      // already knows the way: switch to Analysis and review once the engine
      // is up. The palette takes the same road.
      hint: reviewFromPlay ? 'Opens Analysis and reviews the game' : reviewGameDisabledReason ?? undefined,
      keywords: ['accuracy', 'blunders', 'report'],
      // Shown disabled rather than hidden, with the reason as the hint: a
      // reader looking for it should learn what it needs, not wonder whether
      // they misremembered the name.
      disabled: !reviewFromPlay && Boolean(reviewGameDisabledReason),
      run: reviewFromPlay ? reviewFinishedGame : () => {
        handleAnalysisTabChange('review')
        startBatchReview()
      },
    },
    {
      id: 'take-back',
      label: 'Take back',
      shortcut: 'Z',
      hint: takebackReason ?? 'Undo back to your last turn',
      keywords: ['undo', 'takeback', 'revert', 'oops'],
      disabled: Boolean(takebackReason),
      run: takebackMove,
    },
    {
      id: 'retry-analysis-engine',
      label: 'Retry analysis engine',
      hint: analysisRetryReason ?? 'Keep this position and restart the unavailable analysis engine',
      keywords: ['recover', 'failed', 'unavailable', 'restart', 'stockfish'],
      disabled: Boolean(analysisRetryReason),
      run: handleRetryEngine,
    },
    {
      id: 'retry-opponent',
      label: 'Retry opponent',
      hint: opponentRetryReason ?? 'Keep this game and restart the unavailable opponent',
      keywords: ['engine', 'recover', 'failed', 'unavailable', 'restart'],
      disabled: Boolean(opponentRetryReason),
      run: retryAiPlayer,
    },
    {
      id: 'hint',
      label: 'Hint',
      shortcut: 'H',
      hint: hintReason ?? 'Ask the engine what it would play',
      keywords: ['help', 'suggest', 'stuck', 'best move', 'advice'],
      disabled: Boolean(hintReason),
      run: requestHint,
    },
    {
      id: 'threats',
      label: 'What is threatened?',
      shortcut: 'T',
      hint: workspaceMode === 'analysis' ? undefined : 'Analysis mode only',
      keywords: ['threat', 'danger', 'null move', 'opponent'],
      disabled: workspaceMode !== 'analysis' || isProbingThreat,
      run: () => requestThreatRef.current(),
    },
    {
      id: 'toggle-keep-searching',
      label: continuousAnalysis ? 'Stop searching once the depth is reached' : 'Keep searching until the board moves',
      hint: analysisExperience === 'pro' ? 'Automatic analysis, in the Pro view' : 'Pro view only',
      keywords: ['infinite', 'engine', 'depth', 'continuous', 'analysis'],
      disabled: analysisExperience !== 'pro',
      run: () => setContinuousAnalysis(value => !value),
    },
    {
      id: 'toggle-sound',
      label: soundEnabled ? 'Turn move sounds off' : 'Turn move sounds on',
      keywords: ['audio', 'sound', 'mute', 'quiet'],
      run: () => setSoundEnabled(value => !value),
    },
    {
      id: 'toggle-auto-flip',
      label: autoFlipBoard ? 'Stop turning the board for each player' : 'Turn the board for each player',
      hint: 'Pass and play: face whoever is on move',
      keywords: ['flip', 'rotate', 'orientation', 'pass and play', 'two players', 'auto'],
      run: () => setAutoFlipBoard(value => !value),
    },
    {
      id: 'autoplay',
      label: autoplay ? 'Stop autoplay' : 'Autoplay the moves',
      shortcut: 'Space',
      hint: autoplayReason ?? 'Step through the moves on a timer',
      keywords: ['replay', 'play through', 'watch', 'animate', 'auto'],
      disabled: Boolean(autoplayReason),
      run: toggleAutoplay,
    },
    { id: 'go-first', label: 'Go to first position', shortcut: 'Home', keywords: ['start', 'beginning'], run: goFirst },
    { id: 'go-last', label: 'Go to last position', shortcut: 'End', keywords: ['end', 'latest'], run: goLast },
    {
      id: 'prev-variation',
      label: 'Previous variation',
      shortcut: '↑',
      hint: atVariationFork ? undefined : 'No other line at this move',
      keywords: ['line', 'branch', 'alternative', 'sibling'],
      disabled: !atVariationFork,
      run: () => goSiblingVariation(-1),
    },
    {
      id: 'next-variation',
      label: 'Next variation',
      shortcut: '↓',
      hint: atVariationFork ? undefined : 'No other line at this move',
      keywords: ['line', 'branch', 'alternative', 'sibling'],
      disabled: !atVariationFork,
      run: () => goSiblingVariation(1),
    },
    {
      id: 'next-mistake',
      label: 'Next costly move',
      hint: reviewFaultCount > 0
        ? `${countLabel(reviewFaultCount, 'costly move')} in the reviewed line`
        : 'Run Review Game first',
      // `mistake` stays a keyword: it is what a reader will type, even though
      // it is not what the set is.
      keywords: ['mistake', 'blunder', 'inaccuracy', 'error', 'jump', 'skip', 'review'],
      disabled: !nextReviewFaultRow,
      run: () => goToReviewFault(1),
    },
    {
      id: 'previous-mistake',
      label: 'Previous costly move',
      hint: reviewFaultCount > 0
        ? `${countLabel(reviewFaultCount, 'costly move')} in the reviewed line`
        : 'Run Review Game first',
      keywords: ['mistake', 'blunder', 'inaccuracy', 'error', 'jump', 'back', 'review'],
      disabled: !previousReviewFaultRow,
      run: () => goToReviewFault(-1),
    },
    {
      id: 'play-from-here',
      label: 'Play from this position',
      hint: playFromHereDisabledReason ?? 'Take the move against the engine',
      keywords: ['practice', 'train', 'convert', 'try again', 'engine'],
      disabled: Boolean(playFromHereDisabledReason),
      run: playFromCurrentPosition,
    },
    {
      id: 'drill-white',
      label: 'Drill this line as White',
      hint: drillWhiteReason ?? 'Play the line back from memory',
      keywords: ['repertoire', 'opening', 'memory', 'practice', 'train', 'prepare'],
      disabled: Boolean(drillWhiteReason),
      run: () => startDrill('white'),
    },
    {
      id: 'drill-black',
      label: 'Drill this line as Black',
      hint: drillBlackReason ?? 'Play the line back from memory',
      keywords: ['repertoire', 'opening', 'memory', 'practice', 'train', 'prepare'],
      disabled: Boolean(drillBlackReason),
      run: () => startDrill('black'),
    },
    {
      id: 'drill-return',
      label: 'Return to the drill question',
      hint: drillReturnReason ?? 'Resume the exact question with your progress and hints intact',
      keywords: ['repertoire', 'resume', 'continue', 'back', 'paused', 'practice'],
      disabled: Boolean(drillReturnReason),
      run: returnToDrill,
    },
    {
      id: 'drill-reveal',
      label: 'Show the drill move',
      hint: drillRevealReason ?? 'Reveal the prepared move without counting a wrong attempt',
      keywords: ['repertoire', 'hint', 'help', 'answer', 'stuck', 'reveal'],
      disabled: Boolean(drillRevealReason),
      run: revealDrillMove,
    },
    {
      id: 'practice-reveal',
      label: 'Show the practice move',
      hint: practiceRevealReason ?? 'Reveal the reviewed best move without counting a wrong attempt',
      keywords: ['review', 'hint', 'answer', 'help', 'stuck', 'reveal'],
      disabled: Boolean(practiceRevealReason),
      run: revealPracticeMove,
    },
    {
      id: 'drill-stop',
      label: 'Stop drilling',
      hint: drill ? 'Leave the line where it is' : 'No drill is running',
      keywords: ['repertoire', 'exit', 'end', 'memory'],
      disabled: !drill,
      run: endDrill,
    },
    /*
     * The two bars are the only things in the app whose one and only control is
     * a 14px strip -- no shortcut, no menu item, and a 32x3px pill as the whole
     * of the affordance. The strip is a real button (named, focusable, and
     * activated from the keyboard), so this is not about reach; it is that a
     * feature whose only handle is a hairline between two panels is a feature
     * most readers will never find, and the one they most want when the board
     * is short of height.
     *
     * Named the way the strip names itself, so searching "top bar" finds the
     * same words the handle carries. Disabled rather than hidden on a phone,
     * where the bars have no handle at all (`display: none !important`) and
     * cannot be collapsed -- the same courtesy the Pro-only commands get.
     *
     * The reason avoids the word "desktop", which reads well and searches
     * badly: it carries "top", so on a phone -- where every row wears its
     * reason -- typing "top bar" matched the bottom bar's row too. It is also
     * the truer word, because the condition is the window's width and a narrow
     * one on a desktop folds nothing either.
     */
    {
      id: 'toggle-top-bar',
      label: topPanelOpen ? 'Collapse top bar' : 'Expand top bar',
      hint: isMobileLayout ? 'Needs a wider window' : 'The modes and actions above the board',
      keywords: ['hide', 'show', 'bar', 'collapse', 'expand', 'room', 'space', 'chrome', 'fullscreen'],
      disabled: isMobileLayout,
      run: () => setTopPanelOpen(value => !value),
    },
    {
      id: 'toggle-bottom-bar',
      label: bottomPanelOpen ? 'Collapse bottom bar' : 'Expand bottom bar',
      hint: isMobileLayout ? 'Needs a wider window' : 'The move navigation and status below the board',
      keywords: ['hide', 'show', 'bar', 'collapse', 'expand', 'room', 'space', 'chrome', 'fullscreen'],
      disabled: isMobileLayout,
      run: () => setBottomPanelOpen(value => !value),
    },
    { id: 'settings', label: 'Settings', keywords: ['preferences', 'engine', 'options'],
      run: () => { rememberModalTrigger(); setSettingsOpen(true) } },
  ], [analysisExperience, atVariationFork, autoFlipBoard, autoplay, autoplayReason, bottomPanelOpen, continuousAnalysis, copyFen, copyGameLink, copyPgn, copyPositionLink, drill, reviewFinishedGame, reviewFromPlay, drillBlackReason, drillWhiteReason, endDrill, isMobileLayout, startDrill, topPanelOpen,
    goToReviewFault, handleAnalysisTabChange, handleWorkspaceModeChange, goFirst, goLast, moveEntryCommandReason, requestMoveEntry,
      goSiblingVariation, hintReason, isProbingThreat, isPositionStudy, mainLineNodes.length, nextReviewFaultRow, openInChessCom, openInLichess,
      previousReviewFaultRow, requestHint, openLibraryDialog, toggleAutoplay, drillRevealReason, revealDrillMove, drillReturnReason, returnToDrill, practiceRevealReason, revealPracticeMove,
      openNewGameDialog, openPgnDialog, playFromCurrentPosition, playFromHereDisabledReason, rememberModalTrigger, opponentRetryReason, retryAiPlayer, analysisRetryReason, handleRetryEngine,
      reviewFaultCount, reviewGameDisabledReason, soundEnabled, startBatchReview, takebackMove, takebackReason, workspaceMode])

  /*
   * Every one of these is a press on a list *inside* the panel, and the stacked
   * layout puts the board above the panel -- so the thing the press changes is
   * the one thing off the screen while it is made. `goToReviewFault` already
   * says this ("jumping to a mistake that stays off-screen is a jump the reader
   * cannot see") and so does the practice button; these three did not, which is
   * what made the review list useless on a phone. Measured at 375x812 after a
   * review: tapping a move left the board 816px above the fold with none of it
   * visible, and scrolled *further* from it, because the only thing that moved
   * was the list. On a desktop the reveal returns before it does anything.
   */
  const navigateMoveListAndPause = useCallback((chess: Chess) => {
    navigateAndPause(chess)
    requestBoardReveal()
  }, [navigateAndPause, requestBoardReveal])

  const navigateMoveListAndPonder = useCallback((chess: Chess) => {
    navigateAndPonder(chess)
    requestBoardReveal()
  }, [navigateAndPonder, requestBoardReveal])

  const navigateReviewNode = useCallback((node: GameNode) => {
    setReviewPractice(null)
    navigateAndPonder(gameTreeRef.current.navigateTo(node.id))
    if (!pinnedReviewBoardShownRef.current) requestBoardReveal()
  }, [navigateAndPonder, requestBoardReveal])

  const startReviewPractice = useCallback((
    beforeNode: GameNode,
    expectedUci: string,
    expectedSan: string,
    moveLabel: string,
  ) => {
    // The new exercise owns the board; a prepared line must not judge its
    // answers, and replay/drawing must not take its input away.
    setDrill(null)
    setAutoplay(false)
    endTouchDrawing()
    const chess = gameTreeRef.current.navigateTo(beforeNode.id)
    setReviewPractice({
      beforeFen: beforeNode.fen,
      beforeNodeId: beforeNode.id,
      expectedUci,
      expectedSan,
      moveLabel,
      attempts: 0,
      hintRequested: false,
      status: 'ready',
    })
    navigateAndPonder(chess)
    requestBoardReveal()
    boardStageRef.current?.focus({ preventScroll: true })
  }, [endTouchDrawing, navigateAndPonder, requestBoardReveal])

  /**
   * Leave the exercise.
   *
   * A solved one leaves the board inside the variation the answer became,
   * and the review follows the line you are standing in -- so the panel read
   * "No major swings found in this reviewed line" with no Practice button on
   * it, while the game's critical moments, and the next one to practise, sat
   * one node back on the main line. Done goes back to the position the
   * exercise began from, which is on the game. The solved line stays in the
   * tree for anyone who wants to walk it.
   */
  const exitReviewPractice = useCallback(() => {
    const active = reviewPractice
    setReviewPractice(null)
    if (active?.status !== 'correct') return
    const tree = gameTreeRef.current
    if (!tree.getNode(active.beforeNodeId)) return
    navigateAndPonder(tree.navigateTo(active.beforeNodeId))
  }, [navigateAndPonder, reviewPractice])

  const tryReviewBestMove = useCallback((beforeNode: GameNode, bestMove?: string) => {
    setReviewPractice(null)
    const chess = gameTreeRef.current.navigateTo(beforeNode.id)
    if (!bestMove || bestMove.length < 4) {
      navigateAndPonder(chess)
      return
    }

    let move: Move | null
    try {
      move = chess.move({
        from: bestMove.slice(0, 2) as Square,
        to: bestMove.slice(2, 4) as Square,
        promotion: bestMove[4] as PromotionPiece | undefined,
      })
    } catch {
      navigateAndPonder(chess)
      return
    }

    if (!move) {
      navigateAndPonder(chess)
      return
    }

    clearImportSweep()
    gameTreeRef.current.addMove(move, chess.fen())
    navigateAndPonder(chess)
  }, [clearImportSweep, navigateAndPonder])

  // ── Step: advance one AI move ─────────────────────────
  const handleStep = useCallback(() => {
    if (readBoardEnding() || aiMoveScheduledRef.current || aiPlayerStatusRef.current === 'error') return
    const currentTurn = game.turn()
    const isAiTurn =
      gameMode === 'ai-vs-ai' ||
      (gameMode === 'human-vs-ai' && currentTurn !== playerColor[0])
    if (!isAiTurn) return

    stepPendingNodeRef.current = gameTreeRef.current.currentPath().at(-1)?.id ?? null
    pausedRef.current = false
    setPaused(false)
    aiMoveScheduledRef.current = false
    // The clock was held while the engine waited to be let go; give the time
    // back before it searches, so the search is on its own clock and the move
    // it makes still earns its increment. A queued Step during boot cannot
    // search yet; the AI loop starts its clock when readiness actually arrives.
    const now = Date.now()
    const ready = aiPlayerStatusRef.current === 'ready'
    setClock(previous => {
      if (!previous || previous.flagged) return previous
      return ready ? startSide(previous, currentTurn, now) : pauseClock(previous, now)
    })
    setStepRequestTick(tick => tick + 1)
  }, [game, gameMode, playerColor, readBoardEnding])

  // ── Flip ──────────────────────────────────────────────
  const flipBoard = () => setOrientation(v => v === 'white' ? 'black' : 'white')

  // ── Resize ────────────────────────────────────────────
  const DEFAULT_LEFT = DEFAULT_LEFT_PANEL_WIDTH
  const DEFAULT_RIGHT = 320
  const keyboardResizeStep = 40

  const activateOnKeyboard = (event: ReactKeyboardEvent<HTMLElement>, action: () => void) => {
    if (event.defaultPrevented || !isPlainShortcut(event.nativeEvent) || isCompositionKey(event.nativeEvent)
      || (event.key !== 'Enter' && event.key !== ' ')) return
    event.preventDefault()
    if (!event.repeat) action()
  }

  const applyPanelResize = (side: keyof PanelWidths, width: number) => {
    const next = resizeSidePanel(fittedPanels, side, width)
    if (!leftPanelUnavailable) setLeftWidth(next.left)
    setRightWidth(next.right)
  }

  const toggleTopPanel = () => setTopPanelOpen(value => !value)
  const toggleBottomPanel = () => setBottomPanelOpen(value => !value)
  const toggleLeftPanel = () => setLeftWidth(value => (value === 0 ? preferredLeftWidthRef.current : 0))
  const toggleRightPanel = () => setRightWidth(value => (value === 0 ? preferredRightWidthRef.current : 0))

  const handleLeftResizeKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.defaultPrevented || !isPlainShortcut(event.nativeEvent) || isCompositionKey(event.nativeEvent)) return
    if (event.key === 'Enter' || event.key === ' ') {
      activateOnKeyboard(event, toggleLeftPanel)
      return
    }
    if (event.key === 'Home') {
      event.preventDefault()
      setLeftWidth(0)
      return
    }
    if (event.key === 'End') {
      event.preventDefault()
      applyPanelResize('left', DEFAULT_LEFT)
      return
    }
    if (event.key === 'ArrowLeft') {
      event.preventDefault()
      applyPanelResize('left', layoutLeftWidth - keyboardResizeStep)
      return
    }
    if (event.key === 'ArrowRight') {
      event.preventDefault()
      applyPanelResize('left', layoutLeftWidth + keyboardResizeStep)
    }
  }

  const handleRightResizeKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.defaultPrevented || !isPlainShortcut(event.nativeEvent) || isCompositionKey(event.nativeEvent)) return
    if (event.key === 'Enter' || event.key === ' ') {
      activateOnKeyboard(event, toggleRightPanel)
      return
    }
    if (event.key === 'Home') {
      event.preventDefault()
      setRightWidth(0)
      return
    }
    if (event.key === 'End') {
      event.preventDefault()
      applyPanelResize('right', DEFAULT_RIGHT)
      return
    }
    if (event.key === 'ArrowLeft') {
      event.preventDefault()
      applyPanelResize('right', layoutRightWidth + keyboardResizeStep)
      return
    }
    if (event.key === 'ArrowRight') {
      event.preventDefault()
      applyPanelResize('right', layoutRightWidth - keyboardResizeStep)
    }
  }

  const startLeftResize = (e: React.MouseEvent) => {
    e.preventDefault()
    document.body.classList.add('resizing')
    const startX = e.clientX
    const startW = layoutLeftWidth
    const onMove = (mv: MouseEvent) => {
      const w = startW + mv.clientX - startX
      applyPanelResize('left', w)
    }
    const onUp = () => {
      document.body.classList.remove('resizing')
      document.removeEventListener('mousemove', onMove)
      document.removeEventListener('mouseup', onUp)
    }
    document.addEventListener('mousemove', onMove)
    document.addEventListener('mouseup', onUp)
  }

  const startRightResize = (e: React.MouseEvent) => {
    e.preventDefault()
    document.body.classList.add('resizing')
    const startX = e.clientX
    const startW = layoutRightWidth
    const onMove = (mv: MouseEvent) => {
      const w = startW - (mv.clientX - startX)
      applyPanelResize('right', w)
    }
    const onUp = () => {
      document.body.classList.remove('resizing')
      document.removeEventListener('mousemove', onMove)
      document.removeEventListener('mouseup', onUp)
    }
    document.addEventListener('mousemove', onMove)
    document.addEventListener('mouseup', onUp)
  }

  const { rendered: renderedBoardWidth, notationFontSizePx } = boardSizing({
    viewport,
    stageHeight,
    containerHeight,
    leftPanelWidth: layoutLeftWidth,
    rightPanelWidth: layoutRightWidth,
    showEvalColumn: engineEnabled,
    extraStackHeight: openingOnItsOwnRow ? openingRowHeight + viewport.rem * 0.55 : 0,
  })
  const notationFontSize = `${notationFontSizePx}px`
  // The strip says what the position is. Once the game is over there is no side
  // to move, and "Black to move" under a mated king was the loudest wrong thing
  // on the page.
  // Use the same active-branch result as Coach and the play controls, including
  // repetitions inside variations and after navigating away and back.
  const gameResultLabel = clockFlagged
    ? flagResultLabel(clockFlagged, flagSurvivorCanMate)
    : resignedBy
    ? resignResultLabel(resignedBy)
    : boardEnding?.label ?? null
  const resignReason = resignDisabledReason({
    workspaceMode,
    gameMode,
    pliesPlayed: mainLineNodes.length - 1,
    gameAlreadyOver: Boolean(gameResultLabel),
  })
  // The strip describes the board, and while a line is being previewed the
  // board is the previewed position -- so "White to move" over a position where
  // it is Black's turn would be the one thing on screen that is simply wrong.
  // The Preview pill beside it says the position is not the game's.
  const displayedResultLabel = previewChess ? previewEnding?.label : gameResultLabel
  const displayedPosition = previewChess ?? game
  const displayedFen = linePreview?.fen ?? fen
  const turnLabel = displayedResultLabel
    ?? `${displayedPosition.turn() === 'w' ? 'White' : 'Black'} to move${displayedPosition.isCheck() ? ' · Check' : ''}`
  // An imported game already carries who played it. The app parsed those
  // headers, re-exported them, and never once showed them.
  // Not this app's own "Player 1" and "Player 2", which every saved game
  // carries: restored after a reload, a pass-and-play game was titled
  // "Player 1 vs Player 2 · Web Chess" as though someone had imported it.
  const importedWhite = knownPgnHeader(pgnHeaders.White, APP_PLACEHOLDER_HEADERS.White)
  const importedBlack = knownPgnHeader(pgnHeaders.Black, APP_PLACEHOLDER_HEADERS.Black)
  const importedPlayers = importedWhite && importedBlack
    ? `${importedWhite} vs ${importedBlack}`
    : null
  const importedResult = knownPgnHeader(pgnHeaders.Result)
  const importedGameTitle = [importedPlayers, knownPgnHeader(pgnHeaders.Event, APP_PLACEHOLDER_HEADERS.Event), importedResult]
    .filter(Boolean).join(' · ')
  const labelFenFields = displayedFen.split(/\s+/)
  const labelFullmove = Number(labelFenFields[5]) || 1
  // Once the game is over there is no move to come, so name the move it ended
  // on: Fool's mate is over on move 2, but the FEN already counts White's 3rd.
  // Only on the final position: a resignation or a flag stays the game's
  // result while the reader steps back through it, and there the FEN's count
  // is the right one.
  const gameEndedOnBlackMove = Boolean(displayedResultLabel) && (isPreviewingLine || !canGoForward) && labelFenFields[1] === 'w'
  const moveNumberLabel = `Move ${gameEndedOnBlackMove && labelFullmove > 1 ? labelFullmove - 1 : labelFullmove}`
  /**
   * The tab's title says what the tab is doing. It read "Web Chess" whatever
   * was on the board, so a reader who had switched away to wait for the
   * engine could not see it had moved, and a tab holding Aronian--Carlsen
   * was indistinguishable from one holding a blank board. The result first,
   * because a finished game is what a tab left open is most likely holding.
   */
  useEffect(() => {
    const parts: string[] = []
    if (gameResultLabel) {
      parts.push(gameResultLabel.split(' · ').pop() ?? gameResultLabel)
    } else if (workspaceMode === 'play' && gameMode !== 'human-vs-human') {
      if (gameMode === 'human-vs-ai' && game.turn() === playerColorToTurn(playerColor)) parts.push('Your move')
      else if (aiPlayerStatus === 'error') parts.push('Engine unavailable')
      else if (aiPlayerStatus === 'loading') parts.push('Engine loading')
      else if (aiSpeed === 'step' && !isAiThinking) parts.push('AI waiting for Step')
      else if (paused) parts.push('AI paused')
      else parts.push('Engine thinking')
    }
    if (importedPlayers) parts.push(importedPlayers)
    parts.push('Web Chess')
    document.title = parts.join(' · ')
  }, [aiPlayerStatus, aiSpeed, fen, game, gameMode, gameResultLabel, importedPlayers, isAiThinking, paused, playerColor, workspaceMode])
  // Counted from the game's own root rather than the standard array, so a
  // position pasted in as a FEN does not open fourteen captures down.
  const material = useMemo(
    () => materialBalance(mainLineNodes[0]?.fen ?? '', displayedFen,
      linePreview?.moves ?? currentPathNodes.flatMap(node => node.move ? [node.move] : [])),
    [currentPathNodes, displayedFen, linePreview, mainLineNodes],
  )
  const materialLeader: 'w' | 'b' | null = material.delta > 0 ? 'w' : material.delta < 0 ? 'b' : null
  const materialDetail = useMemo(() => {
    if (!materialLeader) return null
    const lead = `${materialLeader === 'w' ? 'White' : 'Black'} is up ${Math.abs(material.delta)}.`
    const taken = describeCaptures(material.capturedByWhite)
    const lost = describeCaptures(material.capturedByBlack)
    // A position set up from a FEN can start uneven with nothing captured, and
    // "up 5, having taken nothing" reads as a contradiction rather than a fact
    // about where the game began.
    if (!taken && !lost) return lead
    return `${lead} White has taken ${taken || 'nothing'}; Black has taken ${lost || 'nothing'}.`
  }, [material, materialLeader])
  const currentMoveQuality = gameTree.current.quality
  /**
   * The same control on both analysis tabs.
   *
   * It only lived on Analyze, and the reader who most wants it is on Review:
   * they have just been shown the move that lost the game, and "try that again
   * properly" meant navigating to the moment, switching tab, and finding a
   * button. "Try best" beside each critical moment plays the engine's answer;
   * this is the other half, where the reader plays it.
   */
  /**
   * The Coach/Pro switch, on both tabs it governs.
   *
   * It only ever rendered on Analyze, and it decides what Review shows too --
   * the engine columns in the move list, the ACPL tile, the Book vs Engine
   * card. So a reader on Review could see the pro detail appear and disappear
   * with no control in front of them to explain it.
   */
  const experienceToggle = (
    <div className="analysis-experience-toggle" role="group" aria-label="Analysis experience">
      {([
        { id: 'beginner', label: 'Coach' },
        { id: 'pro', label: 'Pro' },
      ] as const).map(option => (
        <button
          key={option.id}
          type="button"
          className={`mode-pill ${analysisExperience === option.id ? 'active' : ''}`}
          aria-pressed={analysisExperience === option.id}
          onClick={() => setAnalysisExperience(option.id)}
        >
          {option.label}
        </button>
      ))}
    </div>
  )


  /**
   * The switch behind `continuousAnalysis`, drawn under the Coach/Pro toggle
   * on both analysis tabs and only in Pro, for the reason given there.
   */
  const keepSearchingSwitch = analysisExperience === 'pro' && (
    <label
      className="switch-control keep-searching-switch"
      title="Search the position until the board moves, instead of stopping at the depth slider. Stop still stops it, and a hidden tab pauses it."
    >
      <input
        type="checkbox"
        checked={continuousAnalysis}
        onChange={event => setContinuousAnalysis(event.target.checked)}
        data-testid="keep-searching"
      />
      <span>Keep searching until the board moves</span>
    </label>
  )

  const drillFeedback = drill && (() => {
    const { done, total } = drillProgress(drill.line, drill.ply)
    const finished = done >= total
    const awayFromLine = !finished && drill.expectedFen !== fen
    const expected = expectedDrillMove(drill.line, drill.ply)
    const answerSan = drill.revealed && expected ? uciToSan(drill.expectedFen, expected) ?? expected : null
    const canReturn = canReturnToDrill
    const progress = finished
      ? `Line complete — ${total} ${total === 1 ? 'move' : 'moves'} practised.`
      : awayFromLine
        ? `Paused at move ${done + 1} of ${total} — the board has moved off the line.`
        : `Playing ${drill.line.side === 'white' ? 'White' : 'Black'} · move ${done + 1} of ${total}`
    const detail = awayFromLine
      ? canReturn
        ? 'Return to the question you left, or restart from the beginning.'
        : 'That question is no longer in this study. Restart to practise the line again.'
      : !finished && answerSan
        ? drill.misses > 0 ? `Not the line. It plays ${answerSan}.` : `The line plays ${answerSan}.`
        : !finished && drill.misses > 0 ? 'Not the line. Try again.' : null
    // Every rejected answer needs a fresh live update, including attempts
    // after the hint has already been revealed and its wording stays the same.
    const attempt = !finished && !awayFromLine && drill.misses > 0 ? `Attempt ${drill.misses}.` : null
    const spoken = `Drill. ${[progress, ...(detail ? [detail] : []), ...(attempt ? [attempt] : [])]
      .map(text => text.endsWith('.') ? text : `${text}.`).join(' ')}`
    return { done, total, finished, awayFromLine, answerSan, canReturn, progress, detail, spoken }
  })()

  const drillCard = drill && drillFeedback && (() => {
    const { finished, awayFromLine, canReturn, progress, detail } = drillFeedback
    return (
      <section className="panel-card drill-card" aria-label="Line drill">
        <h3><span className="section-icon"><IconSwords /></span> Drill</h3>
        {/* The board strip owns automatic announcements. Keep this detail
            readable without repeating the same live result from two places. */}
        <div className="drill-feedback" role="status" aria-live="off" aria-atomic="true">
          <p className="drill-progress">{progress}</p>
          {detail && <p className="drill-miss panel-copy small">{detail}</p>}
        </div>
        <div className="inline-actions">
          {!finished && !awayFromLine && !drill.revealed && (
            <button type="button" className="btn-cancel" onClick={revealDrillMove}>
              Show move
            </button>
          )}
          {awayFromLine && <button type="button" className="btn-cancel" onClick={returnToDrill}
            onFocus={event => {
              const button = event.currentTarget
              requestAnimationFrame(() => {
                // Nested native focus scrolling can leave part of this action
                // above the viewport. Correct only the control still focused.
                if (document.activeElement !== button) return
                const bounds = button.getBoundingClientRect()
                if (bounds.top < 0 || bounds.bottom > window.innerHeight) {
                  button.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' })
                }
              })
            }}
            disabled={!canReturn} title={canReturn ? 'Continue without resetting your progress.' : 'Restart to practise this line again.'}>
            Return to drill
          </button>}
          <button type="button" className="btn-cancel" onClick={() => startDrill(drill.line.side, drill)}>
            Restart
          </button>
          <button type="button" className="btn-cancel" onClick={endDrill}>
            {finished ? 'Done' : 'Stop drilling'}
          </button>
        </div>
      </section>
    )
  })()

  /**
   * What the strip says while a drill is running, from the same three numbers
   * the card reads. Short, because the strip is a row of pills and this one
   * has to fit beside the turn: the card below carries the whole sentence and
   * the buttons.
   */
  const drillStripStatus = (() => {
    if (!drill || !drillFeedback) return null
    const { done, total, finished, awayFromLine, answerSan, spoken } = drillFeedback
    if (finished) return { tone: 'correct', label: 'Drill · done', spoken }
    if (awayFromLine) return { tone: 'away', label: `Drill · paused ${done + 1}/${total}`, spoken }
    if (answerSan) return { tone: drill.misses > 0 ? 'retry' : 'ready', label: `Answer ${answerSan} · ${done + 1}/${total}`, spoken }
    if (drill.misses > 0) return { tone: 'retry', label: `Not the line · ${done + 1}/${total}`, spoken }
    return { tone: 'ready', label: `Drill · ${done + 1}/${total}`, spoken }
  })()

  const playFromHereRow = (
    <div className="inline-actions play-from-here-row">
      <button
        type="button"
        className="play-from-here-btn"
        onClick={playFromCurrentPosition}
        disabled={Boolean(playFromHereDisabledReason)}
        title={playFromHereDisabledReason ?? 'Take the move against the engine from this position'}
        aria-label={playFromHereDisabledReason
          ? `Play from here unavailable. ${playFromHereDisabledReason}`
          : 'Play from here against the engine'}
      >
        <IconSwords /> Play from here
      </button>
    </div>
  )

  {/* Its own row: three buttons across squeezed "Play from here" to its
      minimum, and the two are different offers -- take this position against
      the engine, or play this whole line back from memory. */}
  /**
   * The two rows that leave the analysis rather than read it.
   *
   * On a desktop they sit under the tab's own button, where there is room for
   * everything. On a phone they sit under the reading instead. Measured at
   * 375x812 with a game loaded: the Analyze tab put 391px of shared controls
   * between the tab a reader had just pressed and the content it is for, and
   * the Review tab 285px -- against a container about 526px tall, so the Coach
   * card opened with 135px of itself showing. Engine Lab, which has no shared
   * controls at all, starts its content at 13px.
   *
   * Chosen here rather than with `order` in the stylesheet, which would leave
   * the focus order following the old one and trade a density problem for an
   * accessibility one.
   */
  const drillRow = (
    <div className="inline-actions drill-row">
      <span className="drill-row-label">Drill this line</span>
      {/* Per side, because a repertoire is: the same line is one thing to know
          as White and a different thing to know as Black. */}
      <button
        type="button"
        className="drill-btn"
        onClick={() => startDrill('white')}
        disabled={Boolean(drillWhiteReason)}
        title={drillWhiteReason ?? 'Play this line from memory as White'}
        aria-label={drillWhiteReason ? `Drill as White unavailable. ${drillWhiteReason}` : 'Drill this line as White'}
      >
        White
      </button>
      <button
        type="button"
        className="drill-btn"
        onClick={() => startDrill('black')}
        disabled={Boolean(drillBlackReason)}
        title={drillBlackReason ?? 'Play this line from memory as Black'}
        aria-label={drillBlackReason ? `Drill as Black unavailable. ${drillBlackReason}` : 'Drill this line as Black'}
      >
        Black
      </button>
    </div>
  )

  const gameModeLabel = gameMode === 'human-vs-human'
    ? 'Human vs Human'
    : gameMode === 'human-vs-ai'
      ? 'Human vs AI'
      : 'AI vs AI'
  const leftPanelCollapsed = leftPanelUnavailable || leftWidth === 0
  const rightPanelCollapsed = rightWidth === 0
  const playEngineActive = workspaceMode === 'play' && gameMode !== 'human-vs-human'
  // The first screen: nothing chosen yet, whatever gameMode defaults to.
  const startCardShown = mainLineNodes.length <= 1 && !gameResultLabel && !playEngineActive && !gameStarted
  // A game-mode pill is lit only for a game that was actually chosen. The
  // default mode lit "Human vs Human" beside the Start card's "Play Stockfish"
  // -- two answers to "what am I about to play?" on the first screen -- and
  // stayed lit across Analysis, where there is no opponent at all.
  const gameModeChosen = workspaceMode === 'play' && !startCardShown
  const playEngineStatus = isAiThinking ? 'thinking' : aiPlayer.status
  const aiDifficultyLabel = DIFFICULTY_LABELS[aiDifficulty]
  const playEngineReport = describePlayEngine({
    profileName: aiPlayer.profileName,
    status: playEngineStatus,
    difficultyLabel: aiDifficultyLabel,
    threadCount: aiPlayer.threadCount,
  })
  const bottomStatusTitle = engineEnabled
    ? profileMessage
    : playEngineActive
      ? `${aiPlayer.profileName} play engine · ${aiDifficultyLabel} difficulty`
      : 'Engine is on standby in Play mode. Switch to Analysis mode for Stockfish analysis.'
  const bottomStatusPrefix = engineEnabled
    ? `${activeProfile.name} ·`
    : playEngineActive
      ? `${gameModeLabel} · ${aiDifficultyLabel} AI`
      : `${gameModeLabel} · Engine`
  const bottomStatusText = engineEnabled
    ? analysisStatusText
    : playEngineActive && playEngineStatus !== 'disabled'
      ? playEngineStatus
      : 'standby'
  const bottomStatusClass = engineEnabled
    ? analysisStatusText
    : playEngineActive
      ? (playEngineStatus === 'thinking' ? 'analyzing' : playEngineStatus)
      : 'standby'
  const canStepAiMove = playEngineActive && !isGameOver && !endedOffBoard && (
    gameMode === 'ai-vs-ai' || (gameMode === 'human-vs-ai' && game.turn() !== playerColor[0])
  )
  // Step holds the engine, but the human turn still spends time. Use the
  // waiting Step slot to let touch users pause/resume that clock too.
  const showHumanClockControl = workspaceMode === 'play' && Boolean(clock) && (
    gameMode === 'human-vs-human'
    || (gameMode === 'human-vs-ai' && aiSpeed === 'step' && game.turn() === playerColor[0])
  )
  /**
   * The engine is on move and something is holding it there.
   *
   * `isAiThinking` separates "waiting to be let go" from "already searching":
   * once Step has been pressed, the engine owns its time again.
   *
   * `paused` is part of the hold rather than an exception to it. Step sets it
   * after every engine move, so a condition reading `&& !paused` was true on
   * the engine's first turn of a game and false on every turn after it --
   * which is how the hold below came to work once and then stop. **Measured**
   * in a 3+2 game: held at 2:59 through a five-second wait on the engine's
   * first turn, and 2:59 to 2:54 through five seconds on its second. Pausing
   * a clock that `pause` has already stopped is a no-op, so covering the
   * ordinary pause here as well costs nothing.
   *
   * An engine that has not finished loading is held too, and by something it
   * did not choose. `isBoardInputLocked` does not look at engine readiness --
   * on your own turn the board takes your move whether or not the opponent
   * exists yet -- so a timed game played the moment it starts handed the
   * clock to an opponent that could not move and counted the WASM load
   * against it. **Measured** with the handshake stopped one message short of
   * ready: 2:59 to 2:54 across five seconds. What a real boot costs depends
   * on the build and the cache; `engineStartupTimeoutMs` allows 30s local and
   * 120s for a CDN build before giving up on it.
   */
  const engineCannotSearchYet = playEngineStatus !== 'ready' && playEngineStatus !== 'thinking'
  const awaitingAiStep = canStepAiMove && !isAiThinking
    && (aiSpeed === 'step' || paused || engineCannotSearchYet)

  /**
   * Step mode holds the game, so it has to hold the clock.
   *
   * Otherwise the side waiting to be stepped is charged for time it is not
   * allowed to use: play a move in a timed game against the engine, choose
   * Step, and do nothing — its clock runs out and you win a game you never
   * played. Measured before the fix at six seconds lost in six seconds waited.
   *
   * The same rule `pause` already follows, and for the reason written there: a
   * pause that left the clock running would be worse than no pause at all.
   * `handleStep` hands the time back, so the engine's own search is still on
   * its own clock and its increment still lands -- an increment is only paid
   * for a move made *on* the clock, so restarting it before the search rather
   * than after the move is what keeps that true.
   */
  useEffect(() => {
    if (!awaitingAiStep) return
    /*
     * Step has been pressed and the loop has not picked it up yet.
     *
     * `handleStep` starts the clock and then hands over; `isAiThinking` does
     * not go up until the loop runs, and this effect re-runs in between --
     * on the clock it was just given. Stopping it there is what took the
     * engine's increment: `moveMade` pays one only for a move made *on* the
     * clock, which is the thing `handleStep` restarts it to protect.
     * **Measured**: 2:59 before the step and 2:59 after a move worth two
     * seconds.
     *
     * Two markers, because one commit is not enough. `stepPendingNodeRef` covers
     * the render `handleStep` causes, before the loop has looked. The loop
     * then clears it and sets `aiMoveScheduledRef` -- and it is declared
     * above this effect, so within that same commit it runs first and this
     * one would see a cleared flag and a search that has not raised
     * `isAiThinking` yet. Measured exactly there: the guard on
     * `stepPendingNodeRef` alone changed nothing at all.
     */
    // A pending Step protects an engine's own search time, never its loading
    // time. Boot/fallback can still hold the request before any search starts.
    const stepForCurrentNode = stepPendingNodeRef.current !== null
      && stepPendingNodeRef.current === gameTreeRef.current.currentPath().at(-1)?.id
    if (!engineCannotSearchYet && (stepForCurrentNode || aiMoveScheduledRef.current)) return
    const now = Date.now()
    setClock(previous => (previous && previous.running !== null ? pauseClock(previous, now) : previous))
  }, [awaitingAiStep, clock, engineCannotSearchYet])
  /**
   * Sideways on a phone, height is the scarce axis, and this pair made the
   * strip above the board two lines tall: the 44px Arrows target beside one
   * line of text, which it was already cutting to "White to mo". The bottom
   * bar there is one row with room to spare, so the pair moves into it and
   * the board takes the height back. The same element, placed once.
   */
  const drawControlsInBottomBar = isLandscapePhoneViewport(viewport)
  // The review says this afterwards; a learner needs it now, while the
  // take-back is one click away. Judged from the opponent's own two searches,
  // so it costs no search of its own and can miss a mistake but not invent one.
  // The switch is read here as well as in the move loop: there it decides
  // whether a nudge is ever made, and without it here one already on screen
  // stayed on screen -- take-back button and all -- answering a reader who had
  // just asked for exactly this to stop.
  const blunderNudgeCard = blunderNudges && blunderNudge && !gameResultLabel ? (
    <div className={`blunder-nudge ${blunderNudge.quality}`} role="status">
      <p>
        <strong>{blunderNudge.san}</strong>
        {blunderNudge.intoMate
          ? ' walks into a forced mate.'
          : ` looks like a ${blunderNudge.quality}: it gave up about ${(reportedCentipawnLoss(blunderNudge.deltaCp) / 100).toFixed(1)} pawns.`}
      </p>
      <div className="blunder-nudge-actions">
        <button
          type="button"
          className="takeback-btn"
          onClick={takebackMove}
          disabled={Boolean(takebackReason)}
          aria-label={`Take back ${blunderNudge.san} and the reply`}
        >
          <IconRefresh /> Take it back
        </button>
        <button type="button" onClick={() => setBlunderNudge(null)}>
          Play on
        </button>
      </div>
    </div>
  ) : null
  /**
   * Stacked on a phone, the Opponent card sits under the move list, and the
   * move list under the board: **measured** at 390x844, a nudge about a hung
   * queen landed at y=952 behind a bottom bar starting at 684, so "Take it
   * back" was offered where nobody playing could see it. There it goes to the
   * top of the panel, directly under the board the reader is looking at.
   */
  const blunderNudgeAboveMoves = isMobileLayout

  // Only where there is no right button to put these on. A mouse has both
  // gestures already and would gain a mode that costs it the ability to move
  // a piece.
  const drawControls = (
    <span className="board-draw-controls">
      {hasDrawings && (
        <button
          type="button"
          className="board-draw-clear"
          onClick={event => {
            clearDrawings()
            event.currentTarget.parentElement?.querySelector<HTMLButtonElement>('.board-draw-toggle')?.focus({ preventScroll: true })
          }}
          title="Clear your arrows and marks"
        >
          Clear
        </button>
      )}
      <button
        type="button"
        className={`board-draw-toggle${touchDrawing ? ' active' : ''}`}
        aria-pressed={touchDrawing}
        aria-keyshortcuts={touchDrawing ? 'Escape' : undefined}
        onClick={() => {
          setTouchDrawing(value => !value)
          setDrawInProgress(null)
        }}
        title={touchDrawing
          ? 'Drawing: drag for an arrow, tap to mark. Turn off or press Escape to move pieces again.'
          : 'Draw arrows and mark squares with your finger'}
      >
        <IconDraw aria-hidden="true" />
        {/* Not "Draw": beside the game's status, in a chess app,
            that reads as offering one. */}
        <span>{touchDrawing ? 'Marking' : 'Arrows'}</span>
      </button>
    </span>
  )

  const bottomStatusContent = (
    <>
      <span className="bottom-engine-info" title={bottomStatusTitle}>
        {bottomStatusPrefix} <strong className={`status ${bottomStatusClass}`}>{bottomStatusText}</strong>
      </span>
      {analysisExperience === 'pro' && activeGoCommand && (
        <span className="engine-command-inline">{activeGoCommand}</span>
      )}
      {analysisExperience === 'pro' && engineTelemetry && (
        <span className="engine-telemetry-inline">{status === 'unloaded' && 'Last search · '}{engineTelemetry}</span>
      )}

      {currentLastBestMove
        && !isGameOver
        && !reviewPracticeAwaitingAnswer
        && !drillAwaitingAnswer
        && (
          <p className="best-move" title={currentLastBestMove}>{isCandidateSearch ? 'Candidate' : 'Best'}: {bestMoveLabel(fen, currentLastBestMove)}</p>
        )}
    </>
  )

  // ─────────────────────────────────────────────────────
  return (
    <main className="app-shell" data-workspace-mode={workspaceMode} data-compact-chrome={compactDesktopChrome || undefined}
      data-scroll-chrome={scrollWorkspaceChrome || undefined} data-scroll-dialogs={scrollDialogs || undefined}
      onKeyDownCapture={event => {
        // WebKit can ignore Select All and Copy in read-only native fields.
        const field = event.target
        if (!event.defaultPrevented && (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement)
          && field.readOnly && field === document.activeElement && event.ctrlKey !== event.metaKey
          && !event.altKey && !event.shiftKey && !isCompositionKey(event.nativeEvent)) {
          if (event.key.toLowerCase() === 'a') {
            event.preventDefault()
            field.select()
          } else if (event.key.toLowerCase() === 'c' && field.selectionStart !== null
            && field.selectionEnd !== null && field.selectionEnd > field.selectionStart) {
            try {
              if (document.execCommand('copy')) event.preventDefault()
            } catch { /* Leave the browser's default Copy available. */ }
          }
        }
        // A held Enter must not undo a toggle or reopen a dialog after focus returns.
        if (event.key === 'Enter' && event.repeat && event.target instanceof Element
          && event.target.closest('button[aria-pressed], button[aria-haspopup="dialog"], summary[aria-haspopup="dialog"]')) event.preventDefault()
      }}>
      <span className="rem-probe" ref={remProbeRef} aria-hidden="true" />
      <nav
        className="skip-links"
        aria-label="Skip links"
        aria-hidden={backgroundUiHidden ? true : undefined}
        inert={backgroundUiHidden ? true : undefined}
      >
        {/*
          `tabIndex` on a link that is already focusable, because Safari does
          not agree that it is.

          With "Press Tab to highlight each item on a webpage" off -- its
          default, and there is no other engine on iOS -- Safari tabs to form
          controls and skips links and buttons. Measured: the first Tab stop on
          this page was "Open settings", and these two were never reached, so
          the one mechanism the page offers for getting past the chrome could
          not be used by the readers it is for. WCAG 2.4.1 asks that the
          mechanism work, not that it exist.

          The attribute is what changes it; the property was already 0. With it
          set, "Skip to board" is the first Tab stop in WebKit, as it already
          was in Chromium and Firefox, where this changes nothing -- an anchor
          with an href sits in the same place in the order either way.
        */}
        <a href="#chessboard-stage" tabIndex={0}>Skip to board</a>
        <a href="#analysis-panel" tabIndex={0}>Skip to analysis</a>
      </nav>

      {/* Always in the tree, so a screen reader is told when it fills. */}
      <div className="app-notice-region" role="status" aria-live="polite">
        {notice && <span className="app-notice">{notice}</span>}
      </div>
      {/* The engine's replies, spoken and not shown: the board and the move
          list already show them. */}
      <p className="visually-hidden" aria-live="polite">{engineMoveSpoken}</p>

      {/* ── Top bar ── */}
      <section
        className={`panel top ${topPanelOpen ? '' : 'hidden'}`}
        aria-hidden={topChromeHidden ? true : undefined}
        inert={topChromeHidden ? true : undefined}
      >
        <div className="panel-inner">
          <div className="panel-content compact-grid">
            {/* The page's one top-level heading. The stylesheet has said so in
                three places since long before this -- it resets the UA heading
                size and margins here, drops the brand column on a phone because
                "the <h1> is visually hidden", and hides it there with a
                clip-path rather than `display: none` precisely so a phone is
                not "left with no top-level heading at all". None of that was
                true: the element was a <div>, so the document had no h1 and its
                outline opened on an h3. */}
            <h1 className="app-brand" aria-hidden={settingsOpen ? true : undefined}>
              <span className="app-brand-icon"><IconKing /></span>
              <span className="app-brand-text">Web Chess</span>
            </h1>
            <div
              className="mobile-actions"
              aria-hidden={settingsOpen ? true : undefined}
              inert={settingsOpen ? true : undefined}
            >
              <button type="button" onClick={openNewGameDialog} aria-label="Start new game" aria-haspopup="dialog" aria-keyshortcuts="N" title="New game">
                <span className="btn-icon"><IconRefresh /></span> <span className="btn-label">New game</span>
              </button>
              <button type="button" onClick={flipBoard} aria-label="Flip board" aria-keyshortcuts="F" title="Flip board">
                <span className="btn-icon"><IconFlip /></span> <span className="btn-label">Flip</span>
              </button>
              <button type="button" onClick={openPgnDialog} aria-label="Open PGN and FEN dialog" aria-haspopup="dialog" title="PGN and FEN">
                <span className="btn-icon"><IconDownload /></span> <span className="btn-label">PGN</span>
              </button>
              <button type="button" onClick={openLibraryDialog} aria-label="Open saved games library" aria-haspopup="dialog" title="Library">
                <span className="btn-icon"><IconClipboard /></span> <span className="btn-label">Library</span>
              </button>
              {/* The palette was keyboard-only until now, which on a phone means
                  unreachable: there is no Cmd+K on a touch keyboard, and nothing
                  anywhere in the UI said the chord existed. web-katrain surfaces
                  its palette in three places and names the shortcut in each. */}
              <button
                type="button"
                onClick={openCommandPalette}
                /* The word on the button has to be in the name too: a voice
                   control user says what they read, and "Commands" appears
                   nowhere in "Open command palette". Measured by sweeping every
                   visible control on eight surfaces -- this was the only one,
                   and the Library button beside it already gets it right. */
                aria-label="Open the Commands palette"
                aria-haspopup="dialog"
                aria-keyshortcuts={COMMAND_PALETTE_ARIA_KEYSHORTCUTS}
                title={`Commands (${commandPaletteShortcutLabel()})`}
                data-testid="command-palette-btn"
              >
                <span className="btn-icon"><IconSearch /></span> <span className="btn-label">Commands</span>
              </button>
            </div>

            {/* Workspace & Game Mode wrappers */}
            <span className="toolbar-divider desktop-only" />
            <div
              className="mobile-modes-wrapper"
              ref={modeScrollerRef}
              aria-hidden={settingsOpen ? true : undefined}
              inert={settingsOpen ? true : undefined}
            >
              <div className="top-mode-pills" data-mode-group="workspace" role="group" aria-label="Workspace mode">
                {([
                  { id: 'play', label: 'Play', icon: <IconSwords /> },
                  { id: 'analysis', label: 'Analysis', icon: <IconSearch /> },
                ] as const).map(({ id, label, icon }) => (
                  <button
                    key={id}
                    type="button"
                    className={`gc-pill ${workspaceMode === id ? 'gc-pill-active' : ''}`}
                    aria-pressed={workspaceMode === id}
                    onClick={() => handleWorkspaceModeChange(id)}
                  >
                    <span className="gc-pill-icon">{icon}</span>
                    <span className="gc-pill-label">{label}</span>
                  </button>
                ))}
              </div>

              {/* Game mode switcher */}
              <span className="toolbar-divider desktop-only" />
              <div className="top-mode-pills" data-mode-group="game" role="group" aria-label="Game mode">
                {([
                  { id: 'human-vs-human', label: 'Human vs Human', title: 'Local board for two players', icon: <IconUsers /> },
                  { id: 'human-vs-ai', label: 'Human vs AI', title: 'Play against the engine', icon: <IconBot /> },
                  { id: 'ai-vs-ai', label: 'AI vs AI', title: 'Watch two engines play', icon: <IconZap /> },
                ] as const).map(({ id, label, title, icon }) => (
                  <button
                    key={id}
                    type="button"
                    className={`gc-pill ${gameModeChosen && gameMode === id ? 'gc-pill-active' : ''}`}
                    aria-pressed={gameModeChosen && gameMode === id}
                    aria-haspopup="dialog"
                    title={title}
                    onClick={event => openNewGameDialogForMode(id, event)}
                  >
                    <span className="gc-pill-icon">{icon}</span>
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <details
              className="settings-menu"
              open={settingsOpen}
              onToggle={handleSettingsToggle}
            >
              <summary
                role="button"
                aria-label={settingsOpen ? 'Close settings' : 'Open settings'}
                aria-expanded={settingsOpen}
                aria-haspopup="dialog"
              >
                <span className="btn-icon"><IconSettings /></span> <span className="btn-label">Settings</span>
              </summary>
              {settingsOpen && (
                <>
                  <div className="settings-backdrop" onClick={(e) => {
                    e.preventDefault()
                    closeSettings()
                  }}></div>
                  <div
                    className="settings-body"
                    ref={settingsBodyRef}
                    role="dialog"
                    aria-modal="true"
                    aria-label="Settings"
                  >
                <div className="settings-header">
                  <h2>Settings</h2>
                  <button type="button" className="settings-close-btn" onClick={(e) => {
                    e.preventDefault()
                    closeSettings()
                  }}>
                    Done
                  </button>
                </div>
                {!settingsAreKept && (
                  <p className="dialog-note settings-not-durable" role="status">
                    This browser is not letting the page store data, so these settings last only
                    until this tab closes.
                  </p>
                )}
                <p className="panel-copy small command-summary">
                  Workspace: <strong>{workspaceMode === 'play' ? 'Play mode' : 'Analysis mode'}</strong>
                </p>
                {engineEnabled && (
                  <p className="panel-copy small command-summary" title={profileMessage}>
                    Engine: <strong>{activeProfile.name}</strong>
                  </p>
                )}
                <h4 className="settings-subhead shortcut-heading pointer-fine-only" tabIndex={-1}>Keyboard shortcuts</h4>
                <dl className="shortcut-list pointer-fine-only">
                  {KEYBOARD_SHORTCUTS.map(({ keys, action }) => (
                    <div key={action}>
                      <dt>{keys.map(key => <kbd key={key}>{key}</kbd>)}</dt>
                      <dd>{action}</dd>
                    </div>
                  ))}
                </dl>
                <label
                  className="switch-control"
                  title={engineEnabled ? undefined : 'Switch to Analysis mode to analyze automatically.'}
                >
                  <input
                    type="checkbox"
                    checked={autoAnalyze}
                    disabled={!engineEnabled}
                    onChange={e => setAutoAnalyze(e.target.checked)}
                  />
                  <span>Auto-analyze after every move</span>
                </label>
                {/* The title says why it is off, but a touch screen never shows
                    a title, so a phone saw a grey box with no reason. */}
                {!engineEnabled && (
                  <p className="panel-copy small">Available in Analysis mode.</p>
                )}
                <label className="switch-control">
                  <input
                    type="checkbox"
                    checked={showBoardArrows}
                    onChange={e => setShowBoardArrows(e.target.checked)}
                  />
                  <span>Show board arrow overlays</span>
                </label>
                {/* Sound and the drawing gestures both work in Play mode, so they
                    sit with the switches that are always here rather than inside
                    the Analyze controls, which Play mode does not render at all. */}
                <label className="switch-control">
                  <input
                    type="checkbox"
                    checked={soundEnabled}
                    onChange={event => setSoundEnabled(event.target.checked)}
                  />
                  <span>Move sounds</span>
                </label>
                {/* Under its own switch: below the board colours it read as a
                    description of those. */}
                <p className="panel-copy small">
                  {soundEnabled
                    ? 'A knock for a move, heavier for a capture, and a tone for check, promotion and the end of the game. Moves you navigate to are silent.'
                    : 'Moves are silent.'}
                </p>
                <label
                  className="switch-control"
                  title="Hide the pieces and play from memory. The move list, the coordinates and the last move stay."
                >
                  <input
                    type="checkbox"
                    checked={blindfold}
                    onChange={event => setBlindfold(event.target.checked)}
                  />
                  <span>Blindfold</span>
                </label>
                <label
                  className="switch-control"
                  title="In a game against the engine, say so when a move gives up a lot, with the take-back one click away."
                >
                  <input
                    type="checkbox"
                    checked={blunderNudges}
                    onChange={event => setBlunderNudges(event.target.checked)}
                  />
                  <span>Point out my mistakes while playing</span>
                </label>
                <label
                  className="switch-control"
                  title="In pass and play, turn the board after each move so the player on move sees it from their side."
                >
                  <input
                    type="checkbox"
                    checked={autoFlipBoard}
                    onChange={event => setAutoFlipBoard(event.target.checked)}
                  />
                  <span>Turn the board for each player in pass and play</span>
                </label>
                <div className="board-theme-row">
                  <span className="board-theme-label" id="board-theme-label">Board</span>
                  <div className="board-theme-swatches" role="group" aria-labelledby="board-theme-label">
                    {BOARD_THEMES.map(theme => (
                      <button
                        key={theme.id}
                        type="button"
                        className={`board-theme-swatch ${boardThemeId === theme.id ? 'selected' : ''}`}
                        aria-pressed={boardThemeId === theme.id}
                        aria-label={`${theme.label} board`}
                        title={theme.label}
                        onClick={() => setBoardThemeId(theme.id)}
                      >
                        {/* Two squares and a coordinate: the swatch shows the
                            thing that actually varies, including whether the
                            notation is readable on the dark square. */}
                        <span className="board-theme-chip" aria-hidden="true">
                          <span style={{ background: theme.light }} />
                          <span style={{ background: theme.dark, color: theme.ink }}>a</span>
                        </span>
                        <span className="board-theme-name">{theme.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
                <div className="board-theme-row">
                  <span className="board-theme-label" id="app-theme-label">Theme</span>
                  <div className="analysis-mode-pills" role="group" aria-labelledby="app-theme-label">
                    {([
                      { id: 'dark', label: 'Dark' },
                      { id: 'light', label: 'Light' },
                      { id: 'system', label: 'System' },
                    ] as const).map(option => (
                      <button
                        key={option.id}
                        type="button"
                        className={`mode-pill ${theme === option.id ? 'active' : ''}`}
                        aria-pressed={theme === option.id}
                        onClick={() => setTheme(option.id)}
                      >
                        {option.label}
                      </button>
                    ))}
                  </div>
                </div>
                {/* A mouse gesture, so it cannot go in the keyboard list, and an
                    undiscoverable feature is not a feature. The second copy is
                    for a touch device, where the first would promise a gesture
                    that cannot be performed. */}
                <p className="panel-copy small pointer-fine-only">
                  Right-drag on the board to draw your own arrow, right-click a square to mark it.
                  Hold <kbd>Shift</kbd> or <kbd>Ctrl</kbd> for the other two colours. Your marks are
                  blue, so nothing the engine draws can be mistaken for them; they clear on your next
                  move or left click.
                </p>
                <p className="panel-copy small pointer-coarse-only">
                  Press <strong>Arrows</strong> beside the board, then drag from square to square for an
                  arrow or tap a square to mark it. Drawing the same one again takes it away, and lifting
                  your finger off the board abandons it. Your marks are blue, so nothing the engine draws
                  can be mistaken for them; they clear on your next move. Press it again to move pieces.
                  The other two colours are on a mouse, where they are modifier keys.
                </p>
                {/* Hover has no touch equivalent either, but the click it
                    replaces does, so the coarse-pointer copy says what to press
                    rather than describing a gesture the screen cannot make. */}
                <p className="panel-copy small pointer-fine-only">
                  Point at any move in an engine line to see that position on the board without playing
                  it. Click it to play the line into the game as a variation.
                </p>
                <p className="panel-copy small pointer-coarse-only">
                  Tap any move in an engine line to play the line into the game as a variation.
                </p>
                {engineEnabled && workspaceMode === 'analysis' && (
                  <details className="advanced-settings" open>
                    <summary>Analyze controls</summary>
                    <div className="advanced-section">
                      <div className="analysis-mode-pills" role="group" aria-label="Analysis search mode">
                        {([
                          { id: 'quick', label: 'Quick' },
                          { id: 'deep', label: 'Deep' },
                          { id: 'infinite', label: 'Infinite' },
                          { id: 'mate', label: 'Mate' },
                          { id: 'review', label: 'Review' },
                        ] as const).map(mode => (
                          <button
                            key={mode.id}
                            type="button"
                            className={`mode-pill ${analyzeMode === mode.id ? 'active' : ''}`}
                            aria-pressed={analyzeMode === mode.id}
                            onClick={() => {
                              setActivePreset(null)
                              setAnalyzeMode(mode.id)
                            }}
                          >
                            {mode.label}
                          </button>
                        ))}
                      </div>
                      {(analyzeMode === 'deep' || analyzeMode === 'review') && (
                        <label className="control">
                          <span>Depth</span>
                          <input
                            type="range"
                            min={6}
                            max={32}
                            step={1}
                            value={searchDepth}
                            aria-label="Search depth"
                            aria-valuetext={`${searchDepth} plies`}
                            onChange={e => {
                              setActivePreset(null)
                              setSearchDepth(Number(e.target.value))
                            }}
                          />
                          <strong>{searchDepth}</strong>
                        </label>
                      )}
                      {analyzeMode === 'quick' && (
                        <label className="engine-option-row">
                          <span>Move time (ms)</span>
                          <input
                            type="number"
                            min={50}
                            max={30000}
                            step={50}
                            value={quickMovetimeMs}
                            onChange={e => {
                              setActivePreset(null)
                              setQuickMovetimeMs(parseIntegerInputValue(e.target.value))
                            }}
                            onBlur={() => setQuickMovetimeMs(value => normalizeRequiredIntegerInput(value, QUICK_MOVETIME_BOUNDS))}
                          />
                        </label>
                      )}
                      {analyzeMode === 'mate' && (
                        <>
                          <label className="engine-option-row">
                            <span>Mate target (moves)</span>
                            <input
                              type="number"
                              min={1}
                              max={30}
                              step={1}
                              value={mateTarget}
                              aria-describedby="mate-target-help"
                              onChange={e => {
                                setActivePreset(null)
                                setMateTarget(parseIntegerInputValue(e.target.value))
                              }}
                              onBlur={() => setMateTarget(value => normalizeRequiredIntegerInput(value, MATE_TARGET_BOUNDS))}
                            />
                          </label>
                          <p id="mate-target-help" className="panel-copy small mate-target-help">
                            Search for mate within this many moves. If none is found, the search can
                            keep running; press Stop to end it.
                          </p>
                        </>
                      )}
                      <label className="control">
                        <span>MultiPV</span>
                        <input
                          type="range"
                          min={1}
                          max={5}
                          step={1}
                          value={multiPv}
                          aria-label="MultiPV analysis lines"
                          aria-valuetext={`${multiPv} principal ${multiPv === 1 ? 'variation' : 'variations'}`}
                          onChange={e => {
                            setActivePreset(null)
                            setMultiPv(Number(e.target.value))
                          }}
                        />
                        <strong>{multiPv} {multiPv === 1 ? 'line' : 'lines'}</strong>
                      </label>
                      <label
                        className="switch-control"
                        title={showBoardArrows ? undefined : 'Turn on board arrows first.'}
                      >
                        <input
                          type="checkbox"
                          checked={showTopMoveArrows}
                          disabled={!showBoardArrows}
                          onChange={e => setShowTopMoveArrows(e.target.checked)}
                        />
                        <span>Show top move arrows (live score colors)</span>
                      </label>
                      {showBoardArrows && showTopMoveArrows && (
                        <label className="control">
                          <span>Top arrows</span>
                          <input
                            type="range"
                            min={1}
                            max={5}
                            step={1}
                            value={topMoveArrowCount}
                            aria-label="Top move arrow count"
                            aria-valuetext={`${topMoveArrowCount} ${topMoveArrowCount === 1 ? 'arrow' : 'arrows'}`}
                            onChange={e => setTopMoveArrowCount(Number(e.target.value))}
                          />
                          <strong>{topMoveArrowCount}</strong>
                        </label>
                      )}
                      {/* The arrows are the engine's lines, sliced: the board
                          draws the smaller of these two numbers and the
                          slider shows the larger. Out of the box they
                          disagree -- MultiPV 2, top arrows 3 -- so a reader
                          who has changed nothing has a control promising one
                          more arrow than the board draws, and dragging it to
                          5 does nothing at all. Said rather than clamped:
                          the count is remembered, and a slider that rewrote
                          itself when MultiPV dropped would lose a setting
                          the reader chose. The two controls beside this one
                          already explain themselves the same way. */}
                      {showBoardArrows && showTopMoveArrows && topMoveArrowCount > multiPv && (
                        <p className="panel-copy small">
                          MultiPV is {multiPv}, so the board draws {multiPv} of them.
                        </p>
                      )}
                      <p className="panel-copy small">
                        {showBoardArrows
                          ? `Better lines render greener and worse lines redder${analyzeMode === 'infinite' ? ' (updates live in infinite mode).' : '.'}`
                          : 'Board arrows are hidden in all game modes.'}
                      </p>
                      <label className="switch-control">
                        <input
                          type="checkbox"
                          checked={showAdvancedAnalyze}
                          onChange={e => {
                            setActivePreset(null)
                            setShowAdvancedAnalyze(e.target.checked)
                          }}
                        />
                        <span>Advanced search limits</span>
                      </label>
                      {showAdvancedAnalyze && (
                        <div className="engine-lab-card">
                          <label className="engine-option-row">
                            <span>Nodes limit</span>
                            <input
                              type="number"
                              min={1}
                              max={LIMIT_NODES_BOUNDS.max}
                              step={1000}
                              value={limitNodes}
                              onChange={e => setLimitNodes(parseIntegerInputValue(e.target.value))}
                              onBlur={() => setLimitNodes(value => normalizeOptionalIntegerInput(value, LIMIT_NODES_BOUNDS))}
                            />
                          </label>
                          <label className="engine-option-row">
                            <span>Candidate moves</span>
                            <input
                              type="text"
                              value={searchMovesInput}
                              onChange={e => setSearchMovesInput(e.target.value)}
                              placeholder="e4 Nf3 e2e4"
                              aria-describedby={SEARCH_MOVES_HELP_ID}
                              aria-invalid={invalidSearchMoveTokens.length ? true : undefined}
                            />
                          </label>
                          <p
                            id={SEARCH_MOVES_HELP_ID}
                            className={`panel-copy small ${invalidSearchMoveTokens.length ? 'warning-copy' : 'command-summary'}`}
                            role={invalidSearchMoveTokens.length ? 'alert' : undefined}
                          >
                            {invalidSearchMoveTokens.length
                              ? `Ignoring invalid or illegal ${invalidSearchMoveTokens.length === 1 ? 'move' : 'moves'}: ${invalidSearchMovePreview}${invalidSearchMoveTokens.length > 3 ? '...' : ''}`
                              : parsedSearchMoves.length
                                ? `Search limited to ${parsedSearchMoves.join(' ')}.`
                                : 'Optional: limit Stockfish to legal candidates like e4, Nf3, or e2e4.'}
                          </p>
                          <label className="switch-control">
                            <input
                              type="checkbox"
                              checked={useClockLimits}
                              onChange={e => setUseClockLimits(e.target.checked)}
                            />
                            <span>Use clock-style limits</span>
                          </label>
                          {useClockLimits && (
                            <>
                              <label className="engine-option-row">
                                <span>White time (ms)</span>
                                <input type="number" min={0} max={CLOCK_TIME_BOUNDS.max} step={100} value={whiteTimeMs}
                                  onChange={e => setWhiteTimeMs(parseIntegerInputValue(e.target.value))}
                                  onBlur={() => setWhiteTimeMs(value => normalizeRequiredIntegerInput(value, CLOCK_TIME_BOUNDS))} />
                              </label>
                              <label className="engine-option-row">
                                <span>Black time (ms)</span>
                                <input type="number" min={0} max={CLOCK_TIME_BOUNDS.max} step={100} value={blackTimeMs}
                                  onChange={e => setBlackTimeMs(parseIntegerInputValue(e.target.value))}
                                  onBlur={() => setBlackTimeMs(value => normalizeRequiredIntegerInput(value, CLOCK_TIME_BOUNDS))} />
                              </label>
                              <label className="engine-option-row">
                                <span>White increment (ms)</span>
                                <input type="number" min={0} max={CLOCK_INCREMENT_BOUNDS.max} step={50} value={whiteIncMs}
                                  onChange={e => setWhiteIncMs(parseIntegerInputValue(e.target.value))}
                                  onBlur={() => setWhiteIncMs(value => normalizeRequiredIntegerInput(value, CLOCK_INCREMENT_BOUNDS))} />
                              </label>
                              <label className="engine-option-row">
                                <span>Black increment (ms)</span>
                                <input type="number" min={0} max={CLOCK_INCREMENT_BOUNDS.max} step={50} value={blackIncMs}
                                  onChange={e => setBlackIncMs(parseIntegerInputValue(e.target.value))}
                                  onBlur={() => setBlackIncMs(value => normalizeRequiredIntegerInput(value, CLOCK_INCREMENT_BOUNDS))} />
                              </label>
                              <label className="engine-option-row">
                                <span>Moves to go</span>
                                <input
                                  type="number"
                                  min={1}
                                  max={MOVES_TO_GO_BOUNDS.max}
                                  step={1}
                                  value={movesToGo}
                                  onChange={e => setMovesToGo(parseIntegerInputValue(e.target.value))}
                                  onBlur={() => setMovesToGo(value => normalizeOptionalIntegerInput(value, MOVES_TO_GO_BOUNDS))}
                                />
                              </label>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  </details>
                )}
                {!engineEnabled && (
                  <p className="panel-copy small">
                    Engine tools are disabled in Play mode. Switch to Analysis mode for engine settings and deep analysis.
                  </p>
                )}
                {engineEnabled && (
                  <details className="advanced-settings">
                    <summary>Advanced engine options</summary>
                    <div className="advanced-section">
                      <label className="control">
                        <span>Hash</span>
                        <input type="range" min={16} max={512} step={1} value={hashMb}
                          aria-label="Engine hash size"
                          aria-valuetext={`${hashMb} megabytes`}
                          onChange={e => setHashMb(Number(e.target.value))} />
                        <strong>{hashMb} MB</strong>
                      </label>
                      <label className="engine-option-row">
                        <span>Review engines</span>
                        <select aria-label="Maximum review engines" value={reviewMaxWorkers}
                          disabled={isBatchReviewing}
                          onChange={e => setReviewMaxWorkers(Number(e.target.value))}>
                          <option value={1}>1 · sequential</option>
                          <option value={2}>Up to 2</option>
                          <option value={3}>Up to 3</option>
                          <option value={4}>Up to 4 · automatic</option>
                        </select>
                      </label>
                      <p className="panel-copy small review-resource-plan">
                        Long reviews: up to {reviewResourcePlan.workers} {reviewResourcePlan.workers === 1 ? 'engine' : 'engines'},
                        {' '}{reviewResourcePlan.threadsPerWorker} {reviewResourcePlan.threadsPerWorker === 1 ? 'thread' : 'threads'} each,
                        {' '}{reviewResourcePlan.hashMbPerWorker} MB hash each. Short reviews use one engine.
                        {' '}Each extra engine also needs memory for its network and board state.
                        {activeProfile.requiresIsolation && ' The total stays within Threads in Engine Lab.'}
                      </p>
                      <label className="switch-control">
                        <input type="checkbox" checked={showWdl}
                          onChange={e => setShowWdl(e.target.checked)} />
                        <span>Show win/draw/loss splits (UCI_ShowWDL)</span>
                      </label>
                      <p className="panel-copy small">
                        The evaluation bar stays either way, and always reads the score; this
                        marks the drawn share on it, adds the split under each engine line,
                        and draws the WDL trend graph.
                      </p>
                      <p className="panel-copy small">
                        The engine profile, what the browser supports, and the UCI
                        options live together in Analysis → Engine Lab.
                      </p>
                      <button type="button" onClick={resetSavedWorkspace}>
                        Reset saved workspace
                      </button>
                      <p className="panel-copy small">
                        Clears persisted analyze/lab controls and panel sizes for this browser.
                      </p>
                    </div>
                  </details>
                )}
                  </div>
                </>
              )}
            </details>
          </div>
        </div>
        <div
          className="resize-handle resize-handle-bottom"
          role="button"
          tabIndex={0}
          aria-expanded={topPanelOpen}
          aria-label={topPanelOpen ? 'Collapse top bar' : 'Expand top bar'}
          aria-hidden={settingsOpen || promotionDialogOpen ? true : undefined}
          inert={settingsOpen || promotionDialogOpen ? true : undefined}
          onClick={toggleTopPanel}
          onKeyDown={event => activateOnKeyboard(event, toggleTopPanel)}
          title="Toggle top bar"
        >
          <span className="resize-pill horizontal" />
        </div>
      </section>

      <div inert={backgroundUiHidden ? true : undefined} aria-hidden={backgroundUiHidden ? true : undefined}>
        <AutoSaveStatus result={autoSaveResult} onDownload={downloadRecoveryPgn}
          onOpenPgn={openPgnDialog}
          onRetry={() => setAutoSaveRetry(value => value + 1)} />
      </div>

      <div
        className="main-container"
        ref={mainContainerRef}
        aria-hidden={settingsOpen ? true : undefined}
        inert={settingsOpen ? true : undefined}
      >
        {/* ── Left panel (score, outcome trends, and library) ── */}
        <section
          className={`panel left ${leftPanelCollapsed ? 'panel-collapsed' : ''}`}
          ref={insightsPanelRef}
          aria-hidden={leftPanelUnavailable || appModalOpen || promotionDialogOpen ? true : undefined}
          inert={leftPanelUnavailable || appModalOpen || promotionDialogOpen ? true : undefined}
          style={{ width: layoutLeftWidth }}
        >
          <div
            className="resize-handle resize-handle-right"
            role="separator"
            tabIndex={0}
            aria-label="Resize left panel"
            aria-orientation="vertical"
            aria-valuemin={0}
            aria-valuemax={maximumSidePanelWidth(fittedPanels, 'left')}
            aria-valuenow={layoutLeftWidth}
            onMouseDown={startLeftResize}
            onClick={() => { if (leftWidth === 0) setLeftWidth(preferredLeftWidthRef.current) }}
            onKeyDown={handleLeftResizeKeyDown}
            title="Drag to resize · click to expand"
          >
            <span className="resize-pill" />
          </div>
          <div
            className="panel-inner"
            aria-hidden={leftPanelCollapsed ? true : undefined}
            inert={leftPanelCollapsed ? true : undefined}
            style={{ opacity: leftPanelCollapsed ? 0 : 1 }}
          >
            <div className="panel-content">
              {showEvaluationGraphs && (<>
              {graphsUseReview && <p className="panel-copy small" data-testid="graph-evaluation-source">Review evaluations</p>}
              <GraphEstimateGuide />
              <section className="analytics-card">
                <header className="section-heading">
                  <h2><span className="section-icon"><IconTrendingUp /></span> White score</h2>
                  {winratePoints.length > 1 && currentWinratePoint && (
                    <strong>{currentWinratePoint.whiteWinrate.toFixed(1)}%</strong>
                  )}
                </header>
                {winratePoints.length < 2 ? (
                  <div className="graph-summary">
                    {currentWinratePoint ? (
                      <><strong>{currentWinratePoint.whiteWinrate.toFixed(1)}%</strong><span>White expected score at this position</span></>
                    ) : <span>Analyze this position to see White's expected score.</span>}
                    <small>Analyze another move to see a trend.</small>
                  </div>
                ) : <WinrateGraph
                  points={winratePoints}
                  positionLabels={graphPositionLabels}
                  currentIndex={currentPathNodes.length - 1}
                  lastPlyIndex={currentLineMoves.length}
                  onNavigate={navigateToGraphPoint}
                />}
                {winratePoints.length > 1 && currentWinratePoint && (
                  <div className="graph-legend">
                    <span title="Wins plus half of draws; estimated from the score when WDL is unavailable">White expected score</span>
                    <strong>{currentWinratePoint.whiteWinrate.toFixed(1)}%</strong>
                  </div>
                )}
              </section>
              <section className="analytics-card">
                <header className="section-heading">
                  <h2><span className="section-icon"><IconBarChart /></span> WDL Trend</h2>
                  {wdlPoints.length > 1 && <strong>{countLabel(wdlPoints.length, 'point')}</strong>}
                </header>
                {wdlPoints.length < 2 ? (
                  <div className="graph-summary">
                    {currentWdlPoint ? (
                      <span>White {currentWdlPoint.white.toFixed(1)}% · Draw {currentWdlPoint.draw.toFixed(1)}% · Black {currentWdlPoint.black.toFixed(1)}%</span>
                    ) : <span>Analyze this position to see win, draw, and loss chances.</span>}
                    <small>Analyze another move to see a trend.</small>
                  </div>
                ) : <WdlProgressGraph
                  points={wdlPoints}
                  positionLabels={graphPositionLabels}
                  currentIndex={currentPathNodes.length - 1}
                  lastPlyIndex={currentLineMoves.length}
                  onNavigate={navigateToGraphPoint}
                />}
                {wdlPoints.length > 1 && currentWdlPoint && (
                  <div className="graph-legend wdl">
                    <span className="wdl-white-label">White {currentWdlPoint.white.toFixed(1)}%</span>
                    <span className="wdl-draw-label">Draw {currentWdlPoint.draw.toFixed(1)}%</span>
                    <span className="wdl-black-label">Black {currentWdlPoint.black.toFixed(1)}%</span>
                  </div>
                )}
              </section>
              </>)}
              {moveTimePoints.length > 0 && (
                <section className="analytics-card">
                  <header className="section-heading">
                    <h2><span className="section-icon"><IconClock /></span> Move Times</h2>
                    {longestThink && (
                      <strong title={`Longest think: ${longestThink.label}`}>{formatMoveTime(longestThink.seconds)}</strong>
                    )}
                  </header>
                  <MoveTimesGraph
                    points={moveTimePoints}
                    positionLabels={graphPositionLabels}
                    currentIndex={currentPathNodes.length - 1}
                    lastPlyIndex={currentLineMoves.length}
                    onNavigate={navigateToGraphPoint}
                  />
                  <div className="graph-legend wdl">
                    <span className="wdl-white-label">White up</span>
                    <span className="wdl-black-label">Black down</span>
                    {longestThink && <strong>Longest {longestThink.label}</strong>}
                  </div>
                </section>
              )}
              <section className="sample-library-card">
                <header className="sample-library-head">
                  <h2><span className="section-icon"><IconKing /></span> Historical Library</h2>
                  <span>{filteredSampleGames.length} games</span>
                </header>
                <div className="sample-filter-row" role="group" aria-label="Historical game filter">
                  {([
                    { id: 'all', label: 'All' },
                    { id: 'classical', label: 'Classical' },
                    { id: 'rapid-blitz', label: 'Rapid/Blitz' },
                  ] as const).map(filter => (
                    <button
                      key={filter.id}
                      type="button"
                      className={`mode-pill ${sampleFilter === filter.id ? 'active' : ''}`}
                      aria-pressed={sampleFilter === filter.id}
                      onClick={() => setSampleFilter(filter.id)}
                    >
                      {filter.label}
                    </button>
                  ))}
                </div>
                {sampleLoadError && <p className="panel-copy small error-copy">{sampleLoadError}</p>}
                {isImportSweepActive && (
                  <p className="panel-copy small sample-sweep-copy">
                    Background graph sampling: {importSweepProgress.done}/{importSweepProgress.total}
                    {importSweepProgress.sampledFrom
                      ? ` sampled from ${importSweepProgress.sampledFrom} positions`
                      : ''}
                  </p>
                )}
                <div className="sample-game-list">
                  {filteredSampleGames.map(sample => {
                    const isLoading = sampleLoadingId === sample.id
                    return (
                      <article key={sample.id} className="sample-game-row">
                        <header>
                          <strong>{sample.white} vs {sample.black}</strong>
                          <span>{sample.year}</span>
                        </header>
                        <p>{sample.event}</p>
                        <p className="sample-game-opening">{sample.eco} · {sample.opening}</p>
                        <div className="sample-game-actions">
                          <p className="panel-copy small">
                            {sample.format === 'classical' ? 'Classical' : 'Rapid/Blitz'} · {resultLabel(sample.result)}
                          </p>
                          <button
                            type="button"
                            onClick={() => void loadHistoricalSample(sample)}
                            disabled={isLoading}
                            aria-label={`${isLoading ? 'Loading' : 'Load'} ${sample.white} vs ${sample.black}, ${sample.event}`}
                            title={`${sample.white} vs ${sample.black}, ${sample.event}`}
                          >
                            {isLoading ? 'Loading…' : 'Load'}
                          </button>
                        </div>
                      </article>
                    )
                  })}
                </div>
              </section>
            </div>
          </div>
        </section>

        {/* ── Board ── */}
        <section
          id="chessboard-stage"
          className={`board-stage ${blindfold ? 'blindfold' : ''} ${pendingPromotion ? 'promoting' : ''}`}
          onFocus={event => {
            const stage = event.currentTarget
            if (!event.target.closest('[data-square]')
              || (stage.scrollHeight <= stage.clientHeight && stage.scrollWidth <= stage.clientWidth)) return
            const square = event.target.getBoundingClientRect()
            const bounds = stage.getBoundingClientRect()
            // Some browsers consider a partly visible piece already in view.
            // Reveal its whole keyboard target above the persistent footer.
            if (square.top < bounds.top || square.bottom > bounds.bottom
              || square.left < bounds.left || square.right > bounds.right) {
              event.target.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' })
            }
          }}
          aria-label="Chessboard"
          aria-hidden={appModalOpen ? true : undefined}
          inert={appModalOpen ? true : undefined}
          ref={boardStageRef}
          tabIndex={-1}
        >
          <div className="board-layout">
            <div className="board-meta-strip" role="group" aria-label="Current game state">
              {/* What the strip says scrolls; what it offers to press does not.
                  The same split the top bar makes, and for the same reason: at
                  375px this row already holds six things, and a flex row with
                  nowhere to put the seventh takes the width out of whichever
                  item will give it up -- which is how the result of an imported
                  game came to be drawn as "·0" and, at 320px, how a button
                  ended up 0px wide. */}
              <div className="board-meta-flow">
              <span className={`turn-pill ${displayedResultLabel ? 'final' : displayedPosition.turn() === 'w' ? 'white' : 'black'}`}>
                {turnLabel}
                {/* The engine's turn, said where whose turn it is is already
                    said. It was a badge on the board, over the middle of the
                    near rank -- the player's own queen and king. */}
                {isAiThinking && !previewChess && (
                  <span className="turn-thinking" title="The engine is thinking">
                    <span className="visually-hidden"> · engine thinking</span>
                    <span className="thinking-dots" aria-hidden="true"><span /><span /><span /></span>
                  </span>
                )}
              </span>
              <span className="board-meta-move">{moveNumberLabel}</span>
              {reviewPractice && (
                <div
                  className={`board-meta-practice ${reviewPractice.status}`}
                  data-review-practice
                >
                  <span
                    role="status"
                    aria-live="polite"
                    aria-label={reviewPractice.status === 'correct'
                      ? `Correct. The best move was ${reviewPractice.expectedSan}.`
                      : !reviewPracticeAwaitingAnswer
                        ? reviewPractice.status === 'retry'
                          ? `Try again. The best move is ${reviewPractice.expectedSan}. Attempt ${reviewPractice.attempts}.`
                          : `The best move is ${reviewPractice.expectedSan}. Play it on the board.`
                        : reviewPractice.status === 'retry'
                          ? `Not quite. The position was reset; try another move. Attempt ${reviewPractice.attempts}.`
                          : `Practice the position before ${reviewPractice.moveLabel}. Find a better move.`}
                  >
                    {reviewPractice.status === 'correct'
                      ? `Correct · ${reviewPractice.expectedSan}`
                      : !reviewPracticeAwaitingAnswer
                        ? `Answer · ${reviewPractice.expectedSan}`
                        : reviewPractice.status === 'retry'
                          ? 'Not quite · try again'
                          : `Practice · improve on ${reviewPractice.moveLabel}`}
                  </span>
                  {reviewPracticeAwaitingAnswer && (
                    <button type="button" onClick={revealPracticeMove}>
                      Show move
                    </button>
                  )}
                  <button type="button" onClick={exitReviewPractice}>
                    {reviewPractice.status === 'correct' ? 'Done' : 'Exit'}
                  </button>
                </div>
              )}
              {/* A drill says everything it has to say in a card down the
                  panel, which on a phone is below the fold. Measured at
                  375x812: a wrong move was refused with "Not the line. Try
                  again." in a card nobody could see, so the piece snapped back
                  and the strip still read "White to move · Move 1" -- exactly
                  what it said before the move. A rejection with no reason on
                  the screen is the app refusing to say why.

                  The same slot the review's practice uses, and for the same
                  reason: a mode that judges the reader's moves has to report
                  from where the moves are made. The card keeps the controls
                  and the detail; this is the verdict. */}
              {drill && drillStripStatus && (
                <span
                  className={`board-meta-drill ${drillStripStatus.tone}`}
                  role="status"
                  aria-live="polite"
                  aria-atomic="true"
                  aria-label={drillStripStatus.spoken}
                >
                  {drillStripStatus.label}
                </span>
              )}
              {/* The board is showing a position the game has not reached, and
                  it has to say so: without this the only difference between a
                  preview and the game is that the reader remembers hovering. */}
              {linePreview && (
                <span className="board-meta-preview" role="status">
                  Preview · {linePreview.label}
                </span>
              )}
              {!reviewPractice && materialLeader && materialDetail && (
                <span className="board-meta-material" title={materialDetail}>
                  <span aria-hidden="true">
                    {materialLeader === 'w' ? 'White' : 'Black'} {materialAdvantageLabel(material.delta, materialLeader)}
                  </span>
                  <span className="visually-hidden">{materialDetail}</span>
                </span>
              )}
              {!reviewPractice && importedPlayers && (
                <span className="board-meta-game" title={importedGameTitle}>
                  {importedResult && <strong>{importedResult}</strong>}
                  <span>{importedPlayers}</span>
                </span>
              )}
              {clock && workspaceMode === 'play' && (
                <ChessClock state={clock} paused={paused} orientation={orientation} />
              )}
              <span className="board-meta-status">{workspaceMode === 'analysis' ? analysisStatusText : gameModeLabel}</span>
              {/* An empty board with nothing saying why is a bug report. This
                  is the one thing standing between "a training mode" and
                  "the pieces have gone". */}
              {blindfold && (
                <span className="board-blindfold-pill" title="The pieces are hidden. Turn Blindfold off in Settings.">
                  Blindfold
                </span>
              )}
              {!reviewPractice && currentMoveQuality && (
                <span className={`board-quality-pill quality-${currentMoveQuality}`}>
                  {REVIEW_LABELS[currentMoveQuality]}
                </span>
              )}
              {/* The opening's name, for a phone held upright, where it joins
                  this row instead of taking one of its own. A row of its own
                  costs 32px there, which is the difference between the panel
                  under the board showing its one button whole and showing the
                  top half of it; this row was already going to exist, already
                  scrolls, and is already where the readings about the position
                  are. The centred row below is the desktop's, and only one of
                  the two is ever in the document. */}
              {opening && openingInStrip && (
                <button
                  type="button"
                  className={`board-meta-opening${expandedOpeningName === opening.name ? ' is-expanded' : ''}`}
                  aria-label={`Opening ${opening.eco}: ${opening.name}`}
                  aria-expanded={expandedOpeningName === opening.name}
                  title={`${opening.eco} ${opening.name}`}
                  onClick={(event) => {
                    const expanding = expandedOpeningName !== opening.name
                    setExpandedOpeningName(expanding ? opening.name : null)
                    if (expanding) {
                      const target = event.currentTarget
                      // After the cap is lifted, bring the end of the name into
                      // the strip's view; `nearest` keeps the page itself still.
                      requestAnimationFrame(() => target.scrollIntoView({ block: 'nearest', inline: 'nearest' }))
                    }
                  }}
                >
                  <strong>{opening.eco}</strong>
                  <span>{opening.name}</span>
                </button>
              )}
              </div>
              {!drawControlsInBottomBar && drawControls}
            </div>
            {/* The row is here from the first paint, named or not.
                Rendered only once an opening had a name, it arrived between a
                player's first move and their second and pushed the board 29px
                down the screen at 375x812 -- under the finger already reaching
                for it, two thirds of a square -- 19px at 1440x900, and on a
                landscape phone 4px past the bottom of the stage it had been
                measured for, where the container clips rather than scrolls.
                Held open it costs no board on any of the three: the stage had
                the room all along, and now it is spent at the first paint
                instead of on the second move. */}
            {openingOnItsOwnRow && (
            <div
              className={`board-opening-label${opening ? ' fade-in-slide' : ' is-empty'}`}
              ref={boardOpeningRef}
              role="group"
              aria-label={opening ? `Opening ${opening.eco}: ${opening.name}` : undefined}
              title={opening ? `${opening.eco} ${opening.name}` : undefined}
              aria-hidden={opening ? undefined : true}
            >
              <div className="opening-pill">
                <strong>{opening ? opening.eco : ' '}</strong>
                <span>{opening ? opening.name : ''}</span>
              </div>
            </div>
            )}
            <div
              className="board-wrap"
              /* The board's own ink, so the focus ring can be drawn in it. Every
                 scheme in `boardThemes` is held to 4.5:1 for its ink against its
                 own dark square, which is the one colour proven to show on both
                 squares of whichever board the reader picked. */
              style={{ '--board-ink': boardTheme.ink } as CSSProperties}
            >
              {/* Whenever the engine is on, whatever the WDL switch says. The
                  column used to go with that switch, so turning off the
                  win/draw/loss detail -- a Pro reading -- took the evaluation
                  bar itself away, which is the one reading a beginner has. */}
              {engineEnabled && (() => {
                const evalSnap = currentEvaluation
                const evalLabel = endingScore ?? (evalSnap
                  ? formatCompactWhitePovEvaluation(fen, evalSnap.cp, evalSnap.mate)
                  : null)
                return (
                  <div className="eval-column" aria-hidden="true">
                    <WdlBar fen={fen} evaluation={evalSnap} orientation={orientation} />
                    {evalLabel && <span className="eval-bar-label">{evalLabel}</span>}
                  </div>
                )
              })()}
              <div className="board-area" onKeyDownCapture={handleBoardKeyDown}>
                <p id="board-keyboard-help" className="visually-hidden">
                  {premoveAllowed
                    ? 'Select your piece with Enter or Space. Use arrow keys or Tab to a premove destination, then Enter or Space to queue it. It plays only if legal after the reply.'
                    : 'Press Enter or Space to select a piece. Use arrow keys or Tab to a legal move, then Enter or Space to play it.'}
                  {' '}Home and End move along a rank. Escape cancels the selection or queued premove.
                </p>
                {workspaceMode === 'play' && gameMode === 'human-vs-ai' && (
                  <span className="visually-hidden" role="status" aria-live="polite" aria-atomic="true" data-premove-status>
                    {premove ? `Premove queued from ${premove.from} to ${premove.to}. It plays only if legal after the reply. Escape cancels.` : ''}
                  </span>
                )}
                <div
                  className={`board-surface${isPreviewingLine ? ' previewing' : ''}${touchDrawing ? ' drawing' : ''}`}
                  aria-hidden={promotionDialogOpen ? true : undefined}
                  inert={promotionDialogOpen ? true : undefined}
                >
                  {/* Over the board exactly, so it takes the press before the
                      library can start dragging a piece with it, and so its own
                      rectangle is the one the square is read out of. Only while
                      the mode is on: at every other moment the board is a board.
                      Not previewing a line, where nothing the reader draws
                      belongs to the position on the screen. */}
                  {touchDrawing && !isPreviewingLine && renderedBoardWidth > 0 && (
                    <div
                      className="board-draw-layer"
                      onPointerDown={handleDrawPointerDown}
                      onPointerMove={handleDrawPointerMove}
                      onPointerUp={handleDrawPointerUp}
                      onPointerCancel={handleDrawPointerCancel}
                      onContextMenu={event => event.preventDefault()}
                    />
                  )}
                  {/* react-chessboard measures its own container and throws
                      "Square width not found" from <Piece2> when that container
                      has no width, which takes the whole app to the error
                      boundary. The trigger is a viewport of literally 0x0 -- a
                      hidden or collapsed window, a display:none container, an
                      automation pane that is not on screen. Only the mobile
                      branch of the width maths can reach 0; the desktop branch
                      has a 260px floor. Hit for real while resizing this app's
                      preview, which is what turned a documented curiosity into
                      a guard. */}
                  {renderedBoardWidth > 0 && (
                  <BoardCanvas
                    position={linePreview ? linePreview.fen : fen}
                    orientation={orientation}
                    width={renderedBoardWidth}
                    notationFontSize={notationFontSize}
                    theme={boardTheme}
                    previewMove={linePreview?.uci}
                    lastMove={currentBoardMove}
                    premove={premove}
                    markedSquares={markedSquares}
                    selectedSquare={selectedSquare}
                    legalTargets={legalTargets}
                    showCheck={!blindfold}
                    arrows={boardArrows}
                    allowDrawingArrows={!isPreviewingLine}
                    allowDragging={!isPreviewingLine && (!boardInputLocked || premoveAllowed)}
                    reduceMotion={reduceMotion}
                    onPieceDrop={handleBoardDrop}
                    onSquareClick={onSquareClick}
                    onSquareMouseDown={handleSquareMouseDown}
                    onSquareMouseUp={handleSquareMouseUp}
                  />
                  )}
                </div>
                {pendingPromotion && (
                  <div
                    className="promotion-overlay"
                    role="dialog"
                    aria-modal="true"
                    aria-label="Choose promotion piece"
                    onClick={cancelPromotion}
                  >
                    <div ref={promotionDialogRef} className="promotion-chooser" onClick={event => event.stopPropagation()}>
                      <h2 className="promotion-title">Promote pawn</h2>
                      {PROMOTION_OPTIONS.map(option => (
                        <button
                          key={option.piece}
                          type="button"
                          className="promotion-choice"
                          onClick={() => completePromotion(option.piece)}
                          aria-label={`Promote to ${option.label}`}
                          title={`Promote to ${option.label} (${option.piece.toUpperCase()})`}
                        >
                          <span className="promotion-glyph" aria-hidden="true">
                            {PROMOTION_GLYPHS[promotionColor][option.piece]}
                          </span>
                          <span className="promotion-label">{option.label}</span>
                          <kbd aria-hidden="true">{option.piece.toUpperCase()}</kbd>
                        </button>
                      ))}
                      <button type="button" className="promotion-cancel" onClick={cancelPromotion}>
                        Cancel <kbd aria-hidden="true">Esc</kbd>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        <LazyDialogBoundary
          key={`${showNewGameDialog}:${showPgnDialog}:${showLibraryDialog}:${autoSaveRecovery !== null}`}
          onError={handleDialogLoadError}
        >
        <Suspense fallback={<DialogLoadingFallback label={dialogLoadingLabel}
          onClose={showNewGameDialog ? closeNewGameDialog
            : showPgnDialog ? closePgnDialog
              : showLibraryDialog ? closeLibraryDialog : dismissAutoSaveRecovery} />}>
          {showNewGameDialog && (
            <NewGameDialog
              key={`${newGameMode}-${sideChoice}-${aiDifficulty}-${timeControlId}`}
              open
              initialMode={newGameMode}
              initialSideChoice={sideChoice}
              initialDifficulty={aiDifficulty}
              initialTimeControlId={timeControlId}
              onStart={handleNewGameStart}
              onCancel={closeNewGameDialog}
            />
          )}

          {showPgnDialog && (
            <PgnDialog
              open
              initialTab={pgnDialogInitialTab}
              initialArchive={pgnDialogArchiveLink}
              key={pgnDialogArchiveLink ? `${pgnDialogArchiveLink.source}:${pgnDialogArchiveLink.username}` : 'pgn'}
              onClose={closePgnDialog}
              onImport={handleAnalysisPgnImport}
              onLoadFen={handleAnalysisFenLoad}
              currentFen={fen}
              mainLineNodes={mainLineNodes}
              gameNodes={gameTree.nodesSnapshot}
              evaluations={evaluationsByFen}
              pgnHeaders={pgnHeaders}
              openingName={gameOpening?.name}
              onImportManyToLibrary={library.importGames}
              droppedFile={droppedPgnFile}
              onDroppedFileTaken={clearDroppedPgnFile}
            />
          )}

          {autoSaveRecovery && (
            <AutoSaveRecoveryDialog
              savedAt={autoSaveRecovery.savedAt}
              plyCount={autoSaveRecovery.moveCount}
              positionStudy={autoSaveRecovery.positionStudy && !autoSaveRecovery.play}
              result={extractLibraryMetadata(autoSaveRecovery.pgn).result}
              onRestore={restoreAutoSavedGame}
              onDismiss={dismissAutoSaveRecovery}
              error={autoSaveRestoreError}
              pgn={autoSaveRecovery.pgn}
              onCopyPgn={copyAutoSavedPgn}
              onDownloadPgn={downloadRecoveryPgn}
              copyLabel={autoSaveCopyState === 'copied' ? 'Copied' : autoSaveCopyState === 'copying' ? 'Copying…' : 'Copy PGN'}
              copying={autoSaveCopyState === 'copying'}
              copyError={autoSaveCopyState === 'failed' ? 'Copy failed. Select the saved PGN text and copy it manually, or try again.' : undefined}
            />
          )}

          {showLibraryDialog && (
            <LibraryDialog
              open
              games={library.games}
              loaded={library.loaded}
              writeError={library.writeError}
              saving={library.saving}
              currentPgn={libraryPgn}
              positionStudy={isPositionStudy}
              suggestedName={librarySuggestedName}
              onClose={closeLibraryDialog}
              onSave={library.saveGame}
              onLoad={handleLibraryLoad}
              onRename={library.renameGame}
              onDelete={library.deleteGame}
              onToggleFavorite={library.toggleFavorite}
              onExportBackup={library.exportBackup}
              onExportPgn={library.exportPgn}
              onImportBackup={library.importBackup}
              storageIsDurable={libraryStorageIsDurable()}
            />
          )}
        </Suspense>
        </LazyDialogBoundary>

        <CommandPaletteDialog
          open={showCommandPalette}
          commands={paletteCommands}
          onClose={closeCommandPalette}
        />

        {/* ── Right panel ── */}
        {/* An <aside> is a landmark whether or not it is named, and this one was
            not: a reader listing the page's landmarks was offered "complementary"
            with nothing after it, for the panel holding every reading in the app.
            Named from the heading it already carries rather than from a second
            string invented for the purpose, so the landmark says "Analysis" or
            "Play" -- whichever the panel is currently showing. The left panel
            needs no such thing: an unnamed <section> is not exposed as a landmark
            at all, so it adds no empty row to that list. */}
        <aside
          id="analysis-panel"
          aria-labelledby="analysis-panel-title"
          className={`panel right ${scrollAnalysisHeader ? 'header-in-scroll' : ''} ${rightPanelCollapsed ? 'panel-collapsed' : ''}`}
          ref={analysisPanelRef}
          aria-hidden={appModalOpen || promotionDialogOpen ? true : undefined}
          inert={appModalOpen || promotionDialogOpen ? true : undefined}
          style={{ width: layoutRightWidth, '--analysis-header-offset': `${scrollAnalysisHeader ? 0 : analysisHeaderHeight + 8}px` } as CSSProperties}
          tabIndex={-1}
        >
          <div
            className="resize-handle resize-handle-left"
            role="separator"
            tabIndex={0}
            aria-label="Resize right panel"
            aria-orientation="vertical"
            aria-valuemin={0}
            aria-valuemax={maximumSidePanelWidth(fittedPanels, 'right')}
            aria-valuenow={layoutRightWidth}
            onMouseDown={startRightResize}
            onClick={() => { if (rightWidth === 0) setRightWidth(preferredRightWidthRef.current) }}
            onKeyDown={handleRightResizeKeyDown}
            title="Drag to resize · click to expand"
          >
            <span className="resize-pill" />
          </div>
          <div
            className="panel-inner"
            aria-hidden={rightPanelCollapsed ? true : undefined}
            inert={rightPanelCollapsed ? true : undefined}
            style={{ opacity: rightPanelCollapsed ? 0 : 1 }}
          >
            {/* In Play mode the header holds nothing but its own title, which
                is the word already lit in the tab pills above. On a phone that
                row costs the panel 41px of the ~120 it has above the fold —
                enough to cut the one button the panel is there for. Marked so
                the stylesheet can take it back; the heading itself stays for
                anything reading the document's structure. */}
            <header ref={analysisHeaderRef} className={`panel-header analysis-header${workspaceMode === 'analysis' ? '' : ' panel-header-title-only'}`}>
              <h2 id="analysis-panel-title">{workspaceMode === 'analysis' ? 'Analysis' : 'Play'}</h2>
              {workspaceMode === 'analysis' && leftPanelCollapsed && (
                <button type="button" className="show-insights-button" onClick={() => {
                  setLeftWidth(preferredLeftWidthRef.current)
                  if (isMobileLayout) window.requestAnimationFrame(() => {
                    insightsPanelRef.current?.scrollIntoView({ block: 'start', behavior: reduceMotion ? 'instant' : 'smooth' })
                  })
                }}>
                  <IconBarChart /> Insights &amp; library
                </button>
              )}
              {workspaceMode === 'analysis' && (
                <div className="analysis-tab-strip">
                  {([
                    { id: 'analyze', label: 'Analyze' },
                    { id: 'review', label: 'Review' },
                    { id: 'engine-lab', label: 'Engine Lab' },
                  ] as const).map(tab => (
                    <button
                      key={tab.id}
                      type="button"
                      className={`analysis-tab-btn ${analysisTab === tab.id ? 'active' : ''}`}
                      aria-pressed={analysisTab === tab.id}
                      onClick={() => handleAnalysisTabChange(tab.id)}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              )}
              {workspaceMode === 'analysis' && (
                <div
                  className="analysis-context-row"
                  ref={analysisStatusRef}
                  tabIndex={-1}
                  role="status"
                  aria-live="polite"
                  aria-atomic="true"
                  aria-label={analysisStatusAnnouncement}
                >
                  {/* Ellipsized in a narrow rail -- "Stockfish 18 Lite WASM
                      Mul..." at 901px -- so the whole name is a hover away. */}
                  <span title={engineName}>{engineName}</span>
                  <strong className={`status ${analysisStatusText}`}>{analysisStatusText}</strong>
                </div>
              )}
              {workspaceMode === 'analysis' && status === 'error' && (
                /* An engine that fails to boot takes every analysis tab with it.
                   The reason was only in Settings and Engine Lab, two clicks from
                   where the failure is felt. */
                <div className="engine-error-notice">
                  <p className="panel-copy small error-copy engine-error-copy" role="alert">
                    {profileMessage || 'The engine failed to start.'}
                  </p>
                  <div className="inline-actions"><button type="button" onClick={handleRetryEngine}>Retry engine</button></div>
                </div>
              )}
            </header>
            <div className="panel-content">
              {workspaceMode === 'analysis' && status === 'unloaded' && analysisTab !== 'engine-lab' && (
                <div className="engine-lab-card engine-unloaded-notice" role="status">
                  <p className="panel-copy small">Engine released to free memory. Your readings remain. Analyze or Review Game loads it again.</p>
                  <div className="inline-actions"><button type="button" onClick={loadEngine}>Load engine</button></div>
                </div>
              )}
              {/* The field would only answer every entry with "not legal here". */}
              {workspaceMode === 'analysis' && analysisTab !== 'engine-lab' && hasLegalMove && (
                <MoveEntry fen={fen} disabled={Boolean(pendingPromotion)}
                  disabledReason={moveEntryDisabledReason}
                  onMove={move => applyHumanMove(move.from, move.to, move.promotion as PromotionPiece | undefined)} />
              )}
              {workspaceMode === 'analysis' && analysisExperience === 'beginner' && analysisTab === 'analyze' && <AnalysisGuide />}
              {workspaceMode === 'play' && (
                <>
                  {/* The end of a game is where "how did I do?" gets asked, and
                      the result only appeared in the meta strip with nothing to
                      do about it. Getting to a review took three steps. */}
                  {gameResultLabel && (
                    <div className="game-over-card" role="status">
                      <h3>{gameResultLabel}</h3>
                      <p className="panel-copy small">
                        {mainLineNodes.length > 1
                          ? 'Run a review to see the accuracy for both sides and the moves that turned it.'
                          : 'Start a new game to play again.'}
                      </p>
                      <div className="inline-actions game-over-actions" onFocus={event => keepFocusedControlVisible(event.target)}>
                        {mainLineNodes.length > 1 && (
                          <>
                            <button
                              type="button"
                              className="btn-primary game-over-review-btn"
                              onClick={reviewFinishedGame}
                              disabled={pendingGameReview}
                            >
                              <IconBarChart /> {pendingGameReview ? 'Starting review…' : 'Review this game'}
                            </button>
                            <button
                              type="button"
                              className="game-over-replay-btn"
                              onClick={replayFinishedGame}
                              title="Watch the moves from the first position in Analysis"
                            >
                              <IconPlay /> Replay game
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          className="game-over-again-btn"
                          onClick={playAgain}
                          title={`Another ${gameModeLabel} game on the same settings`}
                          aria-label={`Play again: another ${gameModeLabel} game on the same settings`}
                          data-testid="play-again"
                        >
                          <IconRefresh /> Play again
                        </button>
                      </div>
                    </div>
                  )}
                  {/* The first screen. An empty board used to sit beside a
                      paragraph about the engine being on standby; a player
                      who opens the app wants a game, and a returning one
                      wants the game they had last time. */}
                  {startCardShown && (
                    <div className="start-card" data-testid="start-card">
                      <h3><span className="section-icon"><IconPlay /></span> Start</h3>
                      <button
                        type="button"
                        className="btn-primary start-card-primary"
                        onClick={quickStartAgainstEngine}
                        aria-label={`Play Stockfish: ${quickStartSummary}`}
                        data-testid="quick-start"
                      >
                        <IconBot /> Play Stockfish
                        <span className="start-card-summary">{quickStartSummary}</span>
                      </button>
                      <div className="inline-actions start-card-row">
                        <button type="button" onClick={openNewGameDialog} title="Choose the level, side and clock">
                          <IconSettings /> Choose settings
                        </button>
                        <button type="button" onClick={quickStartPassAndPlay} title="Two players on this device">
                          <IconUsers /> Pass and play
                        </button>
                      </div>
                      <div className="inline-actions start-card-row">
                        <button type="button" onClick={openPgnDialog} title="Paste a PGN, fetch your games, or set up a position">
                          <IconDownload /> Analyze a game
                        </button>
                        <button type="button" onClick={() => handleWorkspaceModeChange('analysis')} title="The engine, the review and a library of famous games">
                          <IconSearch /> Analysis board
                        </button>
                      </div>
                    </div>
                  )}
                  {blunderNudgeAboveMoves && blunderNudgeCard}
                  <div className="right-section play-moves-section">
                    <h3><span className="section-icon"><IconSwords /></span> Moves</h3>
                    <MoveListTree
                      tree={gameTree}
                      onNavigate={navigateMoveListAndPause}
                      allowCommentEditing={false}
                    />
                  </div>
                  {/* The same typed entry Analysis has, for a keyboard or a
                      screen reader in the middle of a game: "Nf3" is one field
                      away rather than sixty-four squares. Read-only while
                      waiting for the opponent, with a visible reason. Omitted
                      while watching two engines, which accepts no human moves. */}
                  {!gameResultLabel && gameMode !== 'ai-vs-ai' && (
                    <MoveEntry fen={fen} disabled={boardInputLocked || Boolean(pendingPromotion)}
                      disabledReason={moveEntryDisabledReason}
                      onMove={move => applyHumanMove(move.from, move.to, move.promotion as PromotionPiece | undefined)} />
                  )}
                  <div className="engine-lab-card">
                    <h3><span className="section-icon"><IconSwords /></span> {!playEngineActive ? 'Game' : gameMode === 'ai-vs-ai' ? 'Engines' : 'Opponent'}</h3>
                    {playEngineActive && (
                      <p
                        id="play-opponent-report"
                        className={`panel-copy small${playEngineReport.failed ? ' error-copy' : ''}`}
                        role={playEngineReport.failed ? 'alert' : aiPlayer.retrying ? 'status' : undefined}
                      >
                        {playEngineReport.message}
                      </p>
                    )}
                    {playEngineActive && (aiPlayer.status === 'error' || aiPlayer.retrying) && (
                      <div className="inline-actions">
                        <button type="button" className="hint-btn opponent-retry" ref={attachOpponentRetry}
                          onClick={aiPlayer.retrying ? undefined : retryAiPlayer}
                          aria-disabled={aiPlayer.retrying || undefined}
                          aria-busy={aiPlayer.retrying || undefined}
                          aria-describedby="play-opponent-report">
                          {aiPlayer.retrying ? 'Retrying opponent…' : 'Retry opponent'}
                        </button>
                      </div>
                    )}
                    <label className="switch-control">
                      <input
                        type="checkbox"
                        checked={showBoardArrows}
                        onChange={event => setShowBoardArrows(event.target.checked)}
                      />
                      <span>Show board arrow overlays</span>
                    </label>
                    {/* Hints use the opponent's engine, which pass-and-play
                        does not start. Offer the action in the mode that can use it. */}
                    {gameMode === 'human-vs-ai' && (
                    <div className="inline-actions hint-row">
                      <button
                        type="button"
                        className="hint-btn"
                        onClick={requestHint}
                        disabled={Boolean(hintReason)}
                        title={hintReason ?? 'Ask the engine what it would play'}
                        aria-label={hintReason ? `Hint unavailable. ${hintReason}` : 'Ask the engine for a hint'}
                      >
                        <IconZap /> {isHinting ? 'Looking…' : 'Hint'}
                      </button>
                    </div>
                    )}
                    {/* The second half of the sentence is a claim about the
                        board, and the switch that makes it false is three
                        lines above this one. With overlays off the hint drew
                        nothing and still said where to look -- so the move,
                        which is the answer either way, arrived reading like a
                        thing that had failed. */}
                    {hintSan && (
                      <p className="panel-copy small hint-answer" role="status">
                        Try <strong>{hintSan}</strong>
                        {showBoardArrows
                          ? ' — drawn on the board in green.'
                          : ' — board arrows are off, so nothing is drawn.'}
                      </p>
                    )}
                    {!blunderNudgeAboveMoves && blunderNudgeCard}
                    {gameMode !== 'ai-vs-ai' && (
                    <div className="inline-actions takeback-row">
                      <button
                        type="button"
                        className="takeback-btn"
                        onClick={takebackMove}
                        disabled={Boolean(takebackReason)}
                        title={takebackReason ?? 'Undo back to your last turn'}
                        aria-label={takebackReason
                          ? `Take back unavailable. ${takebackReason}`
                          : `Take back ${takebackPlies === 1 ? 'your move' : 'the last move and the reply'}`}
                      >
                        <IconRefresh /> Take back
                      </button>
                      <button
                        type="button"
                        className={`takeback-btn resign-btn${resignArmed ? ' armed' : ''}`}
                        onKeyDown={event => { if (event.key === 'Enter' && event.repeat) event.preventDefault() }}
                        onClick={() => {
                          if (!resignArmed) { setResignArmedFen(fen); return }
                          setResignArmedFen(null)
                          resignGame()
                        }}
                        onBlur={() => setResignArmedFen(null)}
                        disabled={Boolean(resignReason)}
                        title={resignReason ?? (resignArmed ? 'Press again to resign' : 'Concede the game')}
                        aria-label={resignReason
                          ? `Resign unavailable. ${resignReason}`
                          : resignArmed ? 'Confirm resignation' : 'Resign the game'}
                      >
                        <IconFlag /> {resignArmed ? 'Confirm?' : 'Resign'}
                      </button>
                    </div>
                    )}
                  </div>
                </>
              )}

              {workspaceMode === 'analysis' && analysisTab === 'analyze' && (
                <>
                  {/* The review is the reason most games are brought here, and
                      from this tab it was a tab switch and a button away with
                      nothing saying so. One press, offered until it has run --
                      and while it is on offer it is the main action, above
                      Analyze: an imported game used to land with "Analyze
                      position" as the one primary button and the review as a
                      plain one under it, which is the wrong way round for what
                      the import was for. */}
                  {reviewOffered && (
                    <div className="inline-actions review-offer-row">
                      <button
                        type="button"
                        className="btn-primary review-offer-btn"
                        onClick={reviewFinishedGame}
                        title="Grade every move, find the turning points, and score the accuracy"
                        aria-label="Review this game: grade every move and score the accuracy"
                        data-testid="review-offer"
                      >
                        <IconBarChart /> Review this game
                      </button>
                    </div>
                  )}
                  {/* Analyze is always on offer: it starts a search, restarts
                      one after a setting changed, takes the engine over from a
                      search typed into the console, or wakes a released
                      engine. Stop joins it while there is a search to stop,
                      including one waiting for that engine to load. It is the
                      primary action only when it is the next thing to do: not
                      beside a review on offer, and not once this position
                      already has its reading or a search running for it. */}
                  <div className="inline-actions analysis-actions">
                    <button type="button" className={analyzeIsPrimary ? 'btn-primary analyze-position-btn' : 'analyze-position-btn'}
                      aria-label="Analyze position" onClick={() => runAnalyze()}>
                      <IconPlay /> Analyze position
                    </button>
                    {(status === 'analyzing' || status === 'loading') && (
                      <button type="button" className="analysis-stop" aria-label="Stop analysis" onClick={stop}>
                        <IconStop /> Stop
                      </button>
                    )}
                  </div>
                  {!isMobileLayout && playFromHereRow}
                  {!isMobileLayout && drillRow}
                  {drillCard}
                  {experienceToggle}
                  {keepSearchingSwitch}
                  {isCandidateSearch && !drillAwaitingAnswer && (
                    <p className="panel-copy small" role="status" data-testid="candidate-search-notice">
                      Searching only {candidateSearchMoves.map(move => bestMoveLabel(fen, move)).join(', ')}.
                      {' '}Candidate results do not change the position score or game review.
                    </p>
                  )}
                  <div className="coach-card">
                    {/* Headed Coach under the Pro switch, the card contradicted the
                        choice made one row above it. */}
                    <h3><span className="section-icon"><IconKing /></span> {analysisExperience === 'beginner' ? 'Coach' : 'Position'}</h3>
                    {analysisExperience === 'beginner' && coachVerdict && (
                      <p className="coach-verdict" role="status">{coachVerdict}</p>
                    )}
                    <div className="coach-grid">
                      <div>
                        <span>{analysisExperience === 'beginner' ? 'Position' : 'Evaluation'}{coachSource === 'cloud' ? ' · cloud' : coachSource === 'imported' ? ' · PGN' : ''}</span>
                        <strong>{coachEvaluation}</strong>
                      </div>
                      <div>
                        <span>{isCandidateSearch && !coachBestMoveIsTablebase ? 'Best candidate' : 'Best move'}</span>
                        <strong title={drillAwaitingAnswer ? undefined : coachBestMove ?? undefined}>{coachBestMoveText}</strong>
                      </div>
                      <div>
                        <span>Reply</span>
                        <strong title={drillAwaitingAnswer ? undefined : coachReplyMove ?? undefined}>{coachReplyMoveText}</strong>
                      </div>
                      <div title={coachDepthReading.title}>
                        <span>Position depth</span>
                        <strong>{coachDepthReading.label}</strong>
                      </div>
                    </div>
                    {positionSource && !boardEnding && (analysisExperience === 'pro' || positionEngineChanged) && (
                      <p className="panel-copy small evaluation-source" data-testid="position-engine-source">
                        Position score: {evaluationSourceLabel(positionSource)}.
                        {positionEngineChanged && ' Saved reading from a different engine profile.'}
                      </p>
                    )}
                    {coachLine && !boardEnding && !coachBestMoveIsTablebase && !drillAwaitingAnswer && (
                      <p className="panel-copy small coach-line-source">
                        Candidate line · local engine D{coachLine.depth}
                        {isCandidateSearch && ` · Candidate score ${formatWhitePovEvaluation(fen, coachLine.cp, coachLine.mate)}`}
                      </p>
                    )}
                    {/* The Coach line is the one a beginner is most likely to
                        want to see played out, and it was the same dead text as
                        the Pro panel's. Same buttons, shorter line. */}
                    {(() => {
                      if (boardEnding) return <p>The game is over here. Go back to explore another continuation.</p>
                      if (drillAwaitingAnswer) return <p className="panel-copy small">The line is hidden while you find the drill move.</p>
                      // See `selectCoachLineSource` for why a stored best move
                      // counts as a line: the card used to name one and ask for
                      // an analysis in the same breath.
                      const source = selectCoachLineSource({
                        fen,
                        engineLine: coachLine,
                        cloudMoves: currentCloudEval?.pvs[0]?.moves,
                        storedBestMove: coachBestMove,
                        bestMoveIsTablebase: coachBestMoveIsTablebase,
                      })
                      const steps = source ? pvLineMoves(source.fen, source.pv, 6) : []
                      if (!steps.length) {
                        // Under a checkmate the card used to ask for an analysis
                        // that has nothing to find.
                        return (
                          <p>
                            {coachLineSan || 'Start analysis to get a candidate line.'}
                          </p>
                        )
                      }
                      const lineFen = source!.fen
                      return (
                        <p className="pv-moves coach-line-moves">
                          {steps.map(step => (
                            <button
                              key={`${step.index}-${step.uci}`}
                              type="button"
                              className="pv-move"
                              onClick={() => playPvLine(lineFen, source!.pv, step.index)}
                              onMouseEnter={() => showLinePreview(step, steps)}
                              onMouseLeave={clearLinePreview}
                              onFocus={() => showLinePreview(step, steps)}
                              onBlur={clearLinePreview}
                              title={`Point at ${step.san} to see the position; click to play the line here`}
                              aria-label={`Play this line up to ${step.numbered}`}
                            >
                              {step.prefix && <span className="pv-move-number">{step.prefix}</span>}
                              {step.san}
                            </button>
                          ))}
                        </p>
                      )
                    })()}
                    {/* The question a player asks before every move, and the one
                        thing the panel could not answer. A null-move search:
                        the same position with the other side to move. */}
                    {/* Not offered once the game is over: pressed there, its only
                        answer was "nothing to threaten". Kept for the T key's
                        reply, which is the same sentence and needs somewhere to go. */}
                    {(!boardEnding || threatError) && (
                    <div className="coach-threat">
                      {!boardEnding && (
                      <button
                        type="button"
                        className="coach-threat-btn"
                        onClick={requestThreat}
                        disabled={isProbingThreat}
                      >
                        <IconAlert /> {isProbingThreat ? 'Reading the threat…' : 'What is threatened?'}
                      </button>
                      )}
                      {activeThreat && (
                        <p className="coach-threat-answer" role="status">
                          <strong>{activeThreat.san}</strong>
                          <span>
                            {' is the threat'}
                            {analysisExperience === 'pro' ? ` · ${activeThreat.evaluation} after it` : ''}
                          </span>
                        </p>
                      )}
                      {threatError && (
                        <p className="coach-threat-answer error-copy" role="status">{threatError}</p>
                      )}
                    </div>
                    )}
                    {/* The best move's traits ("Center: claims central space") are a
                        clue to it, and hidden with it while a drill asks for the move. */}
                    {coachMoveInsight && !drillAwaitingAnswer && (
                      <div className="coach-insight">
                        <div className="coach-tags" role="group" aria-label="Best move traits">
                          {coachMoveInsight.tags.map(tag => <span key={tag}>{tag}</span>)}
                        </div>
                        <p>{coachMoveInsight.summary}</p>
                        {analysisExperience === 'pro' && (
                          <div className="coach-metrics">
                            {coachMoveInsight.gapLabel && <span>Margin {coachMoveInsight.gapLabel}</span>}
                            {engineBookAgreement !== null && (
                              <span>Book {engineBookAgreement ? 'match' : 'differs'}</span>
                            )}
                            {tablebase.result?.moves[0]?.uci === coachBestMove && <span>TB exact</span>}
                          </div>
                        )}
                      </div>
                    )}
                    {opening && (
                      <p className="coach-opening">
                        <strong>{opening.eco}</strong> {opening.name}
                      </p>
                    )}
                  </div>
                  {isMobileLayout && playFromHereRow}
                  {isMobileLayout && drillRow}
                  {/* An empty analysis board is a board waiting for a game. The
                      PGN icon in the top bar is one way in; a reader who has
                      just arrived should not have to find it. */}
                  {mainLineNodes.length <= 1 && !isPositionStudy && (
                    <div className="right-section analyze-move-card">
                      <h3><span className="section-icon"><IconSwords /></span> Moves</h3>
                      <p className="panel-copy small">
                        Play moves on the board, type one above, or bring a game in.
                      </p>
                      <div className="inline-actions">
                        <button type="button" onClick={openPgnDialog} title="Paste a PGN, fetch your Lichess or chess.com games, or set up a position">
                          <IconDownload /> Import or fetch a game
                        </button>
                      </div>
                    </div>
                  )}
                  {(mainLineNodes.length > 1 || isPositionStudy) && (
                    <div className="right-section analyze-move-card">
                      <h3><span className="section-icon"><IconSwords /></span> {isPositionStudy ? 'Position study' : 'Moves'}</h3>
                      <MoveListTree
                        tree={gameTree}
                        onNavigate={navigateMoveListAndPonder}
                      />
                    </div>
                  )}
                  {tablebase.eligible && (
                    <div className="tablebase-card">
                      <h3><span className="section-icon"><IconKing /></span> Endgame Tablebase</h3>
                      <p ref={tablebaseStatusRef} tabIndex={-1} role="status"
                        className={`panel-copy small command-summary ${tablebase.error ? 'error-copy' : ''}`}>
                        {tablebase.status === 'loading' || tablebase.status === 'idle'
                          ? `${tablebase.pieceCount} pieces · checking exact result...`
                          : tablebase.result
                            ? `${tablebase.pieceCount} pieces · ${tablebaseSummary(tablebase.result)}`
                            : tablebase.error
                              ? `Tablebase: ${tablebase.error}`
                              : `${tablebase.pieceCount} pieces · no tablebase result`}
                      </p>
                      {tablebase.status === 'error' && (
                        <button type="button" className="remote-retry" onClick={() => {
                          tablebaseStatusRef.current?.focus()
                          tablebase.retry()
                        }}>Retry tablebase</button>
                      )}
                      {/* Each of these is a move ranked by its result: in a drilled
                          endgame, the answer at the top of a list. */}
                      {tablebase.result?.moves.length && !drillAwaitingAnswer ? (
                        <div className="tablebase-move-list">
                          <p className="panel-copy small">Choose a move to focus engine analysis.</p>
                          {tablebase.result.moves.slice(0, 4).map(move => (
                            <button
                              key={move.uci}
                              type="button"
                              className="tablebase-move-row"
                              aria-label={tablebaseMoveActionLabel(move)}
                              title={tablebaseMoveActionLabel(move)}
                              onClick={() => analyzeCandidateMoves([move.uci])}
                            >
                              <strong>{move.san}</strong>
                              <span>{tablebaseMoveSummary(move)}</span>
                              {analysisExperience === 'pro' && <span>{move.uci}</span>}
                            </button>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  )}
                  {analysisExperience === 'pro' && (
                    <>
                      <div className="preset-grid">
                        {analyzePresets.map(preset => (
                          <button
                            key={preset.id}
                            type="button"
                            className={`preset-card ${activePreset === preset.id ? 'active' : ''}`}
                            aria-label={`${preset.label}. ${preset.summary}`}
                            aria-pressed={activePreset === preset.id}
                            onClick={() => applyPreset(preset.id)}
                          >
                            <strong>{preset.label}</strong>
                            <span>{preset.summary}</span>
                          </button>
                        ))}
                      </div>
                      <p className="panel-copy small command-summary">
                        {activeGoCommand ? `Command: ${activeGoCommand}` : 'Command: idle'} {queueLength > 0 ? `· queue ${queueLength}` : ''}
                      </p>
                    </>
                  )}
                  {analysisExperience === 'pro' && (currentCloudEval || cloudEvalStatus === 'loading' || cloudEvalStatus === 'missing' || cloudEvalStatus === 'error') && (
                    <div className="cloud-eval-card">
                      <h3><span className="section-icon"><IconZap /></span> Cloud Eval</h3>
                      <p ref={cloudEvalStatusRef} tabIndex={-1} role="status"
                        className={`panel-copy small command-summary ${cloudEvalStatus === 'error' ? 'error-copy' : ''}`}>
                        {currentCloudEval
                          ? `Lichess cache · D${currentCloudEval.depth} · ${formatCloudNodes(currentCloudEval.knodes)}`
                          : cloudEvalStatus === 'loading'
                            ? 'Checking Lichess cache…'
                            : cloudEvalStatus === 'missing'
                              ? 'No cloud eval for this position.'
                              : `Cloud eval: ${cloudEvalError ?? 'unavailable'}`}
                      </p>
                      {cloudEvalStatus === 'error' && (
                        <button type="button" className="remote-retry" onClick={() => {
                          cloudEvalStatusRef.current?.focus()
                          retryCloudEvaluation()
                        }}>Retry cloud eval</button>
                      )}
                      {currentCloudEval && !drillAwaitingAnswer && (
                        <div className="cloud-line-list">
                          {currentCloudEval.pvs.slice(0, cloudEvalMultiPv).map((line, index) => {
                            const score = cloudLineToSideToMoveScore(fen, line)
                            return (
                              <article key={`${index}-${line.moves.join(' ')}`} className="cloud-line-row">
                                <header>
                                  <strong>#{index + 1}</strong>
                                  <span>D{currentCloudEval.depth}</span>
                                  <span>{formatWhitePovEvaluation(fen, score.cp, score.mate)}</span>
                                </header>
                                <p>{pvToSan(fen, { multipv: index + 1, depth: currentCloudEval.depth, pv: line.moves }) || line.moves.slice(0, 8).join(' ')}</p>
                                <p className="pv-uci">{line.moves.slice(0, 8).join(' ')}</p>
                              </article>
                            )
                          })}
                        </div>
                      )}
                    </div>
                  )}
                  {analysisExperience === 'pro' && (
                  <div className="opening-intel-card" ref={openingIntelRef}>
                    <div className="opening-intel-head">
                      <h3><span className="section-icon"><IconBarChart /></span> Opening Intel</h3>
                      <div className="opening-source-toggle" role="group" aria-label="Opening database source">
                        {OPENING_SOURCES.map(source => (
                          <button
                            key={source}
                            type="button"
                            className={`mode-pill ${openingSource === source ? 'active' : ''}`}
                            aria-pressed={openingSource === source}
                            onClick={() => setOpeningSource(source)}
                          >
                            {source === 'masters' ? 'Masters' : 'Lichess'}
                          </button>
                        ))}
                      </div>
                    </div>
                    {lichessOAuthToken && openingAuthToken === lichessOAuthToken ? (
                      <div className="opening-token-meta lichess-login-row">
                        <span data-testid="lichess-login-status">Logged in with Lichess for this session.</span>
                        <button type="button" onClick={logOutOfLichess}>Log out</button>
                      </div>
                    ) : (
                      <div className="opening-token-meta lichess-login-row">
                        {lichessLogin.status === 'waiting' ? (
                          <>
                            <span role="status">Finish logging in in the Lichess window.</span>
                            <button type="button" onClick={cancelLichessLogin}>Cancel</button>
                          </>
                        ) : (
                          <>
                            <button type="button" className="btn-primary lichess-login-btn" onClick={startLichessLogin}>
                              Log in with Lichess
                            </button>
                            <span>The explorer needs it; nothing is saved.</span>
                          </>
                        )}
                      </div>
                    )}
                    {lichessLogin.error && <p className="panel-copy small error-copy" role="alert">{lichessLogin.error}</p>}
                    <label className="engine-option-row">
                      <span>Or a token</span>
                      <input
                        className="opening-token-input"
                        type="password"
                        value={openingAuthToken}
                        aria-label="Lichess API token"
                        onChange={event => setOpeningAuthToken(event.target.value)}
                        autoComplete="off"
                        spellCheck={false}
                        placeholder="Session-only API token"
                      />
                    </label>
                    <div className="opening-token-meta">
                      <span>Session only; never saved.</span>
                      <a href={LICHESS_TOKEN_PAGE_URL} target="_blank" rel="noreferrer">
                        Create token
                      </a>
                    </div>
                    {openingSource === 'lichess' && (
                      <>
                        <div className="opening-speed-toggle" role="group" aria-label="Lichess time controls">
                          {OPENING_SPEEDS.map(speed => (
                            <button
                              key={speed}
                              type="button"
                              className={`mode-pill ${openingSpeeds.includes(speed) ? 'active' : ''}`}
                              aria-pressed={openingSpeeds.includes(speed)}
                              onClick={() => toggleOpeningSpeed(speed)}
                            >
                              {speed}
                            </button>
                          ))}
                        </div>
                        <label className="engine-option-row">
                          <span>Rating bucket</span>
                          <select
                            value={openingRatingPreset}
                            aria-label="Opening rating bucket"
                            onChange={event => setOpeningRatingPreset(event.target.value as OpeningRatingPresetId)}
                          >
                            {OPENING_RATING_PRESETS.map(preset => (
                              <option key={preset.id} value={preset.id}>
                                {preset.label}
                              </option>
                            ))}
                          </select>
                        </label>
                      </>
                    )}
                    <p ref={openingExplorerStatusRef} tabIndex={-1} role="status"
                      className={`panel-copy small ${!openingExplorer.data && openingExplorer.error ? 'error-copy' : openingExplorer.authRequired ? 'warning-copy' : ''}`}>
                      {openingExplorer.data
                        ? openingExplorer.data.opening
                          ? `${openingExplorer.data.opening.eco} · ${openingExplorer.data.opening.name}`
                          : 'No named opening at this position.'
                        : openingExplorer.loading
                          ? 'Loading opening database...'
                          : openingExplorer.authRequired
                            ? 'Opening Explorer requires a Lichess token. Create a personal token with no scopes; local ECO names stay available offline.'
                            : openingExplorer.error ? `Opening DB: ${openingExplorer.error}` : ''}
                    </p>
                    {openingExplorer.error && !openingExplorer.data && (
                      <button type="button" className="remote-retry" onClick={() => {
                        openingExplorerStatusRef.current?.focus()
                        openingExplorer.retry()
                      }}>Retry opening database</button>
                    )}
                    {openingExplorer.data && (
                      <>
                        <p className="panel-copy small command-summary">
                          Games {openingTotalGames.toLocaleString()} · White {percentage(openingTotals?.white ?? 0, openingTotalGames).toFixed(1)}% ·
                          Draw {percentage(openingTotals?.draws ?? 0, openingTotalGames).toFixed(1)}% ·
                          Black {percentage(openingTotals?.black ?? 0, openingTotalGames).toFixed(1)}%
                        </p>
                        {engineBookAgreement !== null && !drillAwaitingAnswer && (
                          <p className="panel-copy small">
                            Engine/book agreement: {engineBookAgreement ? 'yes' : 'no'}{currentEngineBestUci ? ` (${currentEngineBestUci})` : ''}
                          </p>
                        )}
                        {/* Ranked by how often each is played: drilling an opening,
                            the move at the top is usually the one being asked for. */}
                        {openingTopMoves.length > 0 && drillAwaitingAnswer && (
                          <p className="panel-copy small">The book moves are hidden while you find the drill move.</p>
                        )}
                        {openingTopMoves.length > 0 && !drillAwaitingAnswer && (
                          <div className="opening-move-list">
                            {openingTopMoves.map(move => {
                              const games = openingMoveGameCount(move)
                              return (
                                <button
                                  key={move.uci}
                                  type="button"
                                  className="opening-move-row"
                                  aria-label={openingMoveActionLabel(
                                    move.san,
                                    games,
                                    percentage(games, openingTotalGames),
                                  )}
                                  title={openingMoveActionLabel(
                                    move.san,
                                    games,
                                    percentage(games, openingTotalGames),
                                  )}
                                  onClick={() => analyzeCandidateMoves([move.uci])}
                                >
                                  <strong>{move.san}</strong>
                                  <span>{percentage(games, openingTotalGames).toFixed(1)}%</span>
                                  <span>{games.toLocaleString()}</span>
                                </button>
                              )
                            })}
                          </div>
                        )}
                        {openingTopMoves.length > 0 && !drillAwaitingAnswer && (
                          <button type="button" onClick={analyzeTopBookMoves}>
                            Analyze top book moves
                          </button>
                        )}
                      </>
                    )}
                  </div>
                  )}
                  <div className="pv-list">
                    <h3><span className="section-icon"><IconSearch /></span> {isCandidateSearch ? 'Candidate lines' : 'Lines'}</h3>
                    {drillAwaitingAnswer ? (
                      <p className="panel-copy small">Hidden while you find the drill move.</p>
                    ) : (<>
                    {currentFenLines.length === 0 && !activeGoCommand && !currentLastBestMove && (
                      <div className="empty-state">
                        <span className="empty-state-icon" aria-hidden="true"><IconSearch /></span>
                        {/* Two quite different empty states. With a cloud eval
                            in hand the Coach card above is already showing a
                            line, and "start analysis" reads as a contradiction
                            rather than as an offer. */}
                        <p>
                          {coachSource === 'cloud'
                            ? 'Lichess had this position analysed already, and the Coach card is showing it. Analyze to search it here.'
                            : 'Start analysis to see principal variation lines here.'}
                        </p>
                      </div>
                    )}
                    {currentFenLines
                      .slice(0, analysisExperience === 'beginner' ? 2 : undefined)
                      .map(line => (
                        <article key={`${line.multipv}-${line.depth}-${line.pv[0] ?? 'pv'}`}>
                          <header>
                            <strong>#{line.multipv}</strong>
                            <span>D{line.depth}</span>
                            <span>{formatWhitePovEvaluation(line.fen ?? fen, line.cp, line.mate)}</span>
                          </header>
                          {(() => {
                            const lineFen = line.fen ?? fen
                            const steps = pvLineMoves(lineFen, line.pv, 8)
                            if (!steps.length) {
                              return <p>{line.pv.slice(0, 8).join(' ')}</p>
                            }
                            return (
                              <p className="pv-moves">
                                {steps.map(step => (
                                  <button
                                    key={`${step.index}-${step.uci}`}
                                    type="button"
                                    className="pv-move"
                                    onClick={() => playPvLine(lineFen, line.pv, step.index)}
                                    onMouseEnter={() => showLinePreview(step, steps)}
                                    onMouseLeave={clearLinePreview}
                                    onFocus={() => showLinePreview(step, steps)}
                                    onBlur={clearLinePreview}
                                    title={`Point at ${step.san} to see the position; click to play the line here`}
                                    aria-label={`Play this line up to ${step.numbered}`}
                                  >
                                    {step.prefix && <span className="pv-move-number">{step.prefix}</span>}
                                    {step.san}
                                  </button>
                                ))}
                              </p>
                            )
                          })()}
                          {analysisExperience === 'pro' && (
                            <p className="pv-uci">{line.pv.slice(0, 8).join(' ')}</p>
                          )}
                          {showWdl && line.wdl && (
                            <HorizontalWdlBar fen={line.fen ?? fen} wdl={line.wdl} orientation={orientation} />
                          )}
                        </article>
                      ))}
                    {currentLastPonderMove && (
                      <p className="best-move" title={currentLastPonderMove}>
                        Expected reply: {ponderMoveLabel(fen, currentLastBestMove, currentLastPonderMove)}
                      </p>
                    )}
                    </>)}
                  </div>
                </>
              )}

              {workspaceMode === 'analysis' && analysisTab === 'review' && (
                <>
                  {pinnedReviewBoardShown && (
                    <PinnedReviewBoard
                      ref={pinnedReviewBoardRef}
                      sticky={pinnedReviewBoardSticks}
                      fen={fen}
                      orientation={orientation}
                      lastMove={currentBoardMove}
                      theme={boardTheme}
                      moveLabel={pinnedReviewMove}
                      quality={pinnedReviewRow?.quality ?? null}
                      nextMoveLabel={pinnedNextFault ? reviewMoveLabel(pinnedNextFault) : null}
                      nextQuality={pinnedNextFault?.quality ?? null}
                    />
                  )}
                  <div className="inline-actions">
                    <button
                      type="button"
                      className={`batch-review-btn ${isBatchReviewing ? 'btn-primary pulsing' : ''}`}
                      onClick={isBatchReviewing ? stopBatchReview : () => startBatchReview()}
                      disabled={Boolean(reviewGameDisabledReason)}
                      title={reviewGameDisabledReason ?? undefined}
                      aria-label={reviewGameButtonLabel}
                      onKeyDown={event => { if (event.key === 'Enter' && event.repeat) event.preventDefault() }}
                    >
                      {isBatchReviewing ? <IconStop /> : <IconSearch />} {reviewGameButtonText}
                    </button>
                  </div>
                  {!isMobileLayout && playFromHereRow}
                  {!isMobileLayout && drillRow}
                  {drillCard}
                  {experienceToggle}
                  {keepSearchingSwitch}
                  <div className="review-scaffold">
                    <h3><span className="section-icon"><IconBarChart /></span> Review</h3>
                    {analysisExperience === 'pro' && (
                      <div className="review-report-actions">
                        <button type="button" onClick={() => startBatchReview({ fresh: true })}
                          disabled={isBatchReviewing || Boolean(reviewGameDisabledReason)}
                          title={reviewGameDisabledReason ?? `Re-search every position at depth ${searchDepth}, including already analyzed positions.`}>
                          <IconSearch /> Fresh review
                        </button>
                        <button type="button" onClick={downloadReview}
                          aria-describedby={reviewExportFailed ? reviewExportErrorId : undefined}
                          disabled={isBatchReviewing || !currentReviewReport}
                          title={currentReviewReport ? 'Download the reviewed line with this report’s scores and engine identity.' : 'Review this line first.'}>
                          <IconDownload /> Export review
                        </button>
                      </div>
                    )}
                    {reviewExportFailed && (
                      <p id={reviewExportErrorId} className="panel-copy small error-copy" role="alert">
                        The browser could not start the review download. Try Export review again.
                      </p>
                    )}
                    {analysisExperience === 'pro' && (
                      <SavedReviews line={reviewLineNodes} report={currentReviewReport}
                        openingName={reviewOpening?.name}
                        headers={{ ...pgnHeaders, Result: reviewsAVariation ? '*' : pgnHeaders.Result ?? '*' }}
                        qualities={reviewRows.map(row => row.quality)} busy={isBatchReviewing} onOpen={openSavedReview} onNavigate={navigateReviewNode} />
                    )}
                    {currentReviewReport && !isBatchReviewing && (
                      <p className="panel-copy small" data-testid="review-run-summary">
                        {currentReviewReport.complete ? 'Completed review' : 'Partial review'}
                        {analysisExperience === 'pro' && ` · Target depth ${currentReviewReport.settings.depth} · ${currentReviewReport.reused} positions reused`}
                        {!currentReviewReport.complete && '. Run Review Game to finish the remaining positions.'}
                      </p>
                    )}
                    {/* What the searches reached, which the target alone does not
                        say: the same target stops at different depths on
                        different devices, and the builds use different nets. */}
                    {analysisExperience === 'pro' && currentReviewReport && !isBatchReviewing && reviewSearchSummary && (
                      <p className="panel-copy small" data-testid="review-search-summary">
                        {formatReviewSearch(reviewSearchSummary)}
                      </p>
                    )}
                    {currentReviewReport && !isBatchReviewing && reviewRows.some(row => row.confidence === 'shallow') && (
                      <div className="review-depth-guidance">
                        <p className="panel-copy small" data-testid="review-depth-guidance">
                          Scores are available. Some readings are too shallow for move grades and accuracy.
                          {' '}Review at depth {MIN_REVIEW_GRADING_DEPTH} or higher to grade those moves.
                        </p>
                        <div className="review-report-actions">
                          <button type="button" disabled={Boolean(reviewGameDisabledReason)}
                            onClick={() => {
                              setSearchDepth(MIN_REVIEW_GRADING_DEPTH)
                              setActivePreset(null)
                              startBatchReview({ depth: MIN_REVIEW_GRADING_DEPTH })
                            }}>
                            Deepen review
                          </button>
                        </div>
                      </div>
                    )}
                    {analysisExperience === 'pro' && reviewSourceLabels.length > 0 && (
                      <p className="panel-copy small evaluation-source" data-testid="review-engine-source">
                        {reviewSourceLabels.length > 1 ? 'Mixed evaluation sources: ' : 'Evaluation source: '}
                        {reviewSourceLabels.join('; ')}.
                      </p>
                    )}
                    {/* The reviewed line is the branch on the board, and when
                        that is not the main line the reader has to be told --
                        the accuracy, the critical moments and the graphs are
                        all about a line the game does not contain. */}
                    {reviewsAVariation && (
                      <p className="panel-copy small warning-copy" role="status">
                        Reviewing the variation you are standing in, not the game's main line.
                        Promote it in the move list below to make it the game.
                      </p>
                    )}
                    <div className="review-filter-row" role="group" aria-label="Review side filter">
                      {REVIEW_SIDE_FILTERS.map(filter => (
                        <button
                          key={filter.id}
                          type="button"
                          className={`mode-pill ${reviewSideFilter === filter.id ? 'active' : ''}`}
                          aria-pressed={reviewSideFilter === filter.id}
                          onClick={() => {
                            setReviewSideFilter(filter.id)
                            setReviewPhaseFilter('all')
                          }}
                        >
                          {filter.label}
                        </button>
                      ))}
                    </div>
                    <div className="accuracy-summary" role="group" aria-label="Accuracy summary">
                      <div>
                        <span>Overall</span>
                        <strong>{formatAccuracyValue(reviewAccuracy.overall)}</strong>
                      </div>
                      <div>
                        <span>White</span>
                        <strong>{formatAccuracyValue(reviewAccuracy.white)}</strong>
                      </div>
                      <div>
                        <span>Black</span>
                        <strong>{formatAccuracyValue(reviewAccuracy.black)}</strong>
                      </div>
                      {/* Average centipawn loss is a number you have to already
                          know to read, and the three accuracy percentages beside
                          it say the same thing in a scale a beginner has. Same
                          split Analyze already makes with MultiPV and WDL. */}
                      {analysisExperience === 'pro' && (
                        <div>
                          <span>ACPL</span>
                          <strong>{formatCentipawnLossValue(reviewAccuracy.averageCentipawnLoss)}</strong>
                        </div>
                      )}
                      <div>
                        <span>Evaluated</span>
                        <strong>{reviewAccuracy.evaluatedMoves}/{reportedReviewRows.length}</strong>
                      </div>
                    </div>
                    <PhaseAccuracy
                      rows={visibleReviewRows}
                      formatAccuracy={formatAccuracyValue}
                      selected={reviewPhaseFilter}
                      onSelect={setReviewPhaseFilter}
                    />
                    {reviewAccuracy.pendingMoves > 0 && (
                      <p className="panel-copy small command-summary">
                        {/* Before anything is scored, "still need deeper evaluation"
                            describes a review that has not begun. */}
                        {reviewAccuracy.evaluatedMoves === 0 && !isBatchReviewing
                          ? `Review Game scores ${reviewAccuracy.pendingMoves === 1 ? 'this move' : `these ${reviewAccuracy.pendingMoves} moves`}.`
                          : `${reviewAccuracy.pendingMoves} move${reviewAccuracy.pendingMoves === 1 ? '' : 's'} still need${reviewAccuracy.pendingMoves === 1 ? 's' : ''} deeper evaluation before accuracy is final.`}
                      </p>
                    )}
                    <div className="review-chips">
                      <span className="chip-book">Book {reviewSummary.book}</span>
                      <span className="chip-best">Best {reviewSummary.best}</span>
                      <span className="chip-excellent">Excellent {reviewSummary.excellent}</span>
                      <span className="chip-good">Good {reviewSummary.good}</span>
                      <span className="chip-inaccuracy">Inaccuracy {reviewSummary.inaccuracy}</span>
                      <span className="chip-mistake">Mistake {reviewSummary.mistake}</span>
                      <span className="chip-blunder">Blunder {reviewSummary.blunder}</span>
                      <span className="chip-pending">Pending {reviewSummary.pending}</span>
                    </div>
                    {reportedCoachNoteCounts && Object.values(reportedCoachNoteCounts).some(count => count > 0) && (
                      <p className="review-coach-notes" data-testid="review-coach-notes">
                        <span>Coach notes</span>
                        {(Object.keys(COACH_NOTE_LABELS) as CoachNote[]).filter(note => reportedCoachNoteCounts[note] > 0).map(note => (
                          <span key={note} className={`coach-note coach-note-${note}`}>
                            {COACH_NOTE_LABELS[note]} {reportedCoachNoteCounts[note]}
                          </span>
                        ))}
                      </p>
                    )}
                    <GradingMethod />
                    {/* The counts above say how many faults there are; this is
                        how a reader visits them. Critical Moments ranks the
                        five costliest, and everything past the fifth used to
                        be reachable only by scrolling the move list for a
                        coloured dot. Reads the filtered rows, so narrowing to
                        Black's middlegame steps Black's middlegame mistakes. */}
                    {reviewFaultCount > 0 && (
                      /* "Costly move" and not "mistake": this counts the
                         inaccuracies, the mistakes *and* the blunders, and it
                         sits directly under a chip reading "Mistake 2". At six
                         inaccuracies and two mistakes the card said "Mistake 2"
                         and "8 mistakes" one line apart, and the third of the
                         eight the stepper walked to was an inaccuracy called a
                         mistake. The code has always known better -- the count
                         behind it is `reviewFaultCount` and the comment above
                         calls them faults. */
                      <div className="review-jump-row" role="group" aria-label="Step through the costly moves">
                        <span className="review-jump-count">
                          {reviewFaultAt
                            ? `Costly move ${reviewFaultAt.index} of ${reviewFaultAt.total}`
                            : countLabel(reviewFaultCount, 'costly move')}
                        </span>
                        <div className="review-jump-actions">
                        <button
                          type="button"
                          className="review-jump-btn"
                          onClick={() => goToReviewFault(-1)}
                          disabled={!previousReviewFaultRow}
                          title={previousReviewFaultRow
                            ? `Go to ${previousReviewFaultRow.moveNumber}${previousReviewFaultRow.sideToMove === 'w' ? '.' : '...'} ${previousReviewFaultRow.san}`
                            : 'No mistake before this position'}
                          aria-label={previousReviewFaultRow
                            ? `Go to the previous mistake, ${previousReviewFaultRow.san}`
                            : 'Previous mistake unavailable. No mistake before this position.'}
                        >
                          <IconChevronLeft aria-hidden="true" /> Previous
                        </button>
                        <button
                          type="button"
                          className="review-jump-btn"
                          onClick={() => goToReviewFault(1)}
                          disabled={!nextReviewFaultRow}
                          title={nextReviewFaultRow
                            ? `Go to ${nextReviewFaultRow.moveNumber}${nextReviewFaultRow.sideToMove === 'w' ? '.' : '...'} ${nextReviewFaultRow.san}`
                            : 'No mistake after this position'}
                          aria-label={nextReviewFaultRow
                            ? `Go to the next mistake, ${nextReviewFaultRow.san}`
                            : 'Next mistake unavailable. No mistake after this position.'}
                        >
                          Next <IconChevronRight aria-hidden="true" />
                        </button>
                        </div>
                      </div>
                    )}
                    {gameNarrativeTags.length > 0 && (
                      <div className="review-chips" role="group" aria-label="Game summary">
                        {gameNarrativeTags.map(tag => (
                          <span key={tag.id} className={narrativeTagToneClass(tag.tone)} title={tag.title}>
                            {tag.label}
                          </span>
                        ))}
                      </div>
                    )}
                    {/* The sentence behind the label, where there is no hover to
                        reveal it. "Wire-to-wire" and "Missed win" are the
                        review's headline and they are jargon; the sentence in
                        the tooltip is the story, and it names the side —
                        "White led from the opening on" — which the label never
                        does. A `title` is nothing at all on a touch screen, so
                        on one the sentence is simply written down, the same
                        fine/coarse pair the board's gestures already use. */}
                    {gameNarrativeTags.length > 0 && (
                      <p className="review-chip-notes pointer-coarse-only">
                        {gameNarrativeTags.map(tag => tag.title).join(' ')}
                      </p>
                    )}
                    {reportedReviewRows.length > 0 ? (
                      <ReviewMoveList
                        rows={reportedReviewRows}
                        nodes={reviewLineNodes}
                        currentNodeId={gameTree.current.id}
                        showEngineDetail={analysisExperience === 'pro'}
                        hideBestMoves={reviewPracticeAwaitingAnswer}
                        coachNotes={reviewCoachNotes}
                        onSelectNode={navigateReviewNode}
                      />
                    ) : (
                      <div className="empty-state review-empty-state">
                        <span className="empty-state-icon"><IconSearch /></span>
                        <p>{reviewListEmptyCopy}</p>
                      </div>
                    )}
                  </div>
                  {isMobileLayout && playFromHereRow}
                  {isMobileLayout && drillRow}
                  <div className="critical-moments-card">
                    <h3><span className="section-icon"><IconAlert /></span> Critical Moments</h3>
                    {criticalReviewRows.length > 0 ? (
                      <div className="critical-moment-list">
                        {criticalReviewRows.map(row => {
                          const beforeNode = reviewLineNodes[row.ply - 1]
                          const movePrefix = row.sideToMove === 'w' ? `${row.moveNumber}.` : `${row.moveNumber}...`
                          const bestMoveHint =
                            row.bestMove && row.bestMove !== row.uci ? `Best ${row.bestMoveSan ?? row.bestMove}` : null
                          const bestMoveLabel = row.bestMoveSan ?? row.bestMove
                          const practiceHidesAnswer = analysisExperience === 'beginner'
                            && (!reviewPractice || reviewPracticeAwaitingAnswer)
                          return (
                            <div
                              key={`${row.ply}-${row.uci}`}
                              className={`critical-moment-row quality-${row.quality}`}
                              role="group"
                              aria-label={`Critical moment before ${movePrefix} ${row.san}`}
                            >
                              <button
                                type="button"
                                className="critical-moment-main"
                                disabled={!beforeNode}
                                aria-label={`Review position before ${movePrefix} ${row.san}`}
                                title={practiceHidesAnswer ? undefined : bestMoveHint ?? undefined}
                                onClick={() => {
                                  if (!beforeNode) return
                                  navigateAndPonder(gameTree.navigateTo(beforeNode.id))
                                  // Same list, same layout, same reason as the
                                  // review list above: the position it moves to
                                  // is above the panel it was pressed in.
                                  if (!pinnedReviewBoardPinned) requestBoardReveal()
                                }}
                              >
                                <span className="critical-moment-move">
                                  <strong>{movePrefix} {row.san}</strong>
                                  <span>{REVIEW_LABELS[row.quality]}</span>
                                </span>
                                <span className="critical-moment-impact">
                                  {reviewImpactLabel(row.deltaCp)}
                                </span>
                                {bestMoveHint && !practiceHidesAnswer && (
                                  <span className="critical-moment-best">
                                    {bestMoveHint}
                                  </span>
                                )}
                              </button>
                              {bestMoveHint && beforeNode && (
                                <button
                                  type="button"
                                  className="critical-moment-best-action"
                                  aria-label={analysisExperience === 'beginner'
                                    ? `Practice the position before ${movePrefix} ${row.san}`
                                    : `Try best move ${bestMoveLabel} before ${movePrefix} ${row.san}`}
                                  title={analysisExperience === 'beginner'
                                    ? 'Hide the answer and retry this position'
                                    : `Try ${bestMoveLabel}`}
                                  onClick={() => {
                                    if (analysisExperience === 'beginner') {
                                      startReviewPractice(
                                        beforeNode,
                                        row.bestMove!,
                                        bestMoveLabel!,
                                        `${movePrefix} ${row.san}`,
                                      )
                                      return
                                    }
                                    tryReviewBestMove(beforeNode, row.bestMove)
                                  }}
                                >
                                  <IconPlay aria-hidden="true" />
                                  {analysisExperience === 'beginner' ? 'Practice' : 'Try best'}
                                </button>
                              )}
                            </div>
                          )
                        })}
                      </div>
                    ) : (
                      <p className="panel-copy small">
                        {criticalMomentsEmptyCopy}
                      </p>
                    )}
                  </div>
                  {/* Pro only, like Opening Intel and Cloud Eval on the Analyze
                      tab, and for the same reason: it is a Lichess explorer
                      panel that needs a personal API token. Coach mode never
                      offers the token field, so this card's whole content there
                      was a summary reading "token needed", a paragraph asking
                      for one, and a button that switches to Pro. */}
                  {analysisExperience === 'pro' && (
                  <div className="opening-intel-card review-book-card">
                    <h3><span className="section-icon"><IconSearch /></span> Book vs Engine</h3>
                    <p className="panel-copy small command-summary">
                      First {reviewBookPrefixLength} {reviewBookPrefixLength === 1 ? 'ply' : 'plies'} · In book {reviewBookSummary.inBook} · Out of book {reviewBookSummary.outOfBook}
                      {reviewBookSummary.loading > 0 ? ` · checking ${reviewBookSummary.loading}` : ''}
                      {reviewBookSummary.afterNovelty > 0 ? ` · after novelty ${reviewBookSummary.afterNovelty}` : ''}
                      {reviewBookSummary.authRequired > 0 ? ' · token needed' : ''}
                      {reviewBookSummary.failed > 0 ? ' · book unavailable' : ''}
                    </p>
                    {reviewBookError && reviewBookSummary.failed > 0 && (
                      <p className="panel-copy small error-copy">Book lookup: {reviewBookError}</p>
                    )}
                    {reviewBookSummary.firstOutOfBook && (
                      <p className="panel-copy small">
                        First novelty: ply {reviewBookSummary.firstOutOfBook.ply} ({reviewBookSummary.firstOutOfBook.san})
                      </p>
                    )}
                    {reviewBookSummary.authRequired > 0 && (
                      <>
                        <p className="panel-copy small warning-copy">
                          Add a session-only Lichess token in Pro Opening Intel to compare the line against cloud book stats.
                        </p>
                        <button
                          type="button"
                          className="review-book-token-btn"
                          onClick={openOpeningIntel}
                        >
                          <span className="btn-icon"><IconBarChart /></span>
                          Open Opening Intel
                        </button>
                      </>
                    )}
                    {/* With nothing to compare against, every row says "Token" —
                        the summary, the explanation and the button above have
                        said it already, once each. */}
                    {!reviewBookRowsAllAwaitingToken && (
                    <div className="review-book-list">
                      {visibleReviewBookRows.slice(0, REVIEW_BOOK_VISIBLE_LIMIT).map(row => (
                        <div key={`${row.ply}-${row.uci}`} className={`review-book-row ${row.status}`}>
                          <span>#{row.ply}</span>
                          <strong>{row.san}</strong>
                          <span>
                            {row.status === 'in-book' && typeof row.popularityPct === 'number'
                              ? `${row.popularityPct.toFixed(1)}%`
                              : row.status === 'out-of-book'
                                ? 'Novelty'
                                : row.status === 'loading'
                                  ? '...'
                                  : row.status === 'auth-required'
                                    ? 'Token'
                                    : row.status === 'error'
                                      ? 'Error'
                                      : row.status === 'after-novelty'
                                        ? 'After novelty'
                                        : 'n/a'}
                          </span>
                        </div>
                      ))}
                    </div>
                    )}
                  </div>
                  )}
                  <div className="right-section">
                    <h3><span className="section-icon"><IconSwords /></span> Moves</h3>
                    <p className="panel-copy small">Click any move to run a deeper local ponder at that position.</p>
                    <MoveListTree
                      tree={gameTree}
                      onNavigate={navigateMoveListAndPonder}
                    />
                  </div>
                </>
              )}

              {workspaceMode === 'analysis' && analysisTab === 'engine-lab' && (
                <>
                  <div className="engine-lab-card">
                    <h3><span className="section-icon"><IconSettings /></span> Runtime</h3>
                    <label className="engine-option-row profile-picker">
                      <span>Engine profile</span>
                      <select
                        aria-label="Engine profile in Engine Lab"
                        value={engineProfile}
                        onChange={e => {
                          cancelStaleBackgroundAnalysis()
                          skipFullAnalyzeFenRef.current = null
                          setEngineProfile(e.target.value as EngineProfileId)
                        }}>
                        <option value="auto">Auto (recommended)</option>
                        {engineProfiles.map(p => (
                          <option key={p.id} value={p.id}>{p.name}</option>
                        ))}
                      </select>
                    </label>
                    <p className="panel-copy small">
                      Isolation: {capabilities.crossOriginIsolated ? 'yes' : 'no'} / SharedArrayBuffer:{' '}
                      {capabilities.sharedArrayBuffer ? 'yes' : 'no'} / Cores: {capabilities.hardwareConcurrency}
                    </p>
                    <div className="inline-actions">
                      <button type="button" className="copy-diagnostics-btn" onClick={() => void copyDiagnostics()}>
                        {diagnosticsCopied ? 'Diagnostics copied' : 'Copy diagnostics'}
                      </button>
                    </div>
                    <p className="panel-copy small">
                      For a bug report: the build, the browser, what it supports and the engine settings.
                      No games, names or tokens, and nothing is sent anywhere.
                    </p>
                    {diagnosticsText !== null && (
                      <>
                        <p className="panel-copy small error-copy" role="alert">
                          Clipboard access failed. Select the text below and copy it.
                        </p>
                        <textarea
                          className="diagnostics-text"
                          aria-label="Diagnostics"
                          readOnly
                          rows={8}
                          value={diagnosticsText}
                          onFocus={event => event.currentTarget.select()}
                        />
                      </>
                    )}
                    <p className="panel-copy small command-summary">
                      {status === 'unloaded' ? 'Engine released. Load it again when needed.' : <>Loaded: <strong>{activeProfile.name}</strong> · {profileMessage}</>}
                    </p>
                    <div className="inline-actions engine-resource-actions">
                      {status === 'unloaded'
                        ? <button type="button" onClick={loadEngine}>Load engine</button>
                        : <button type="button" disabled={Boolean(engineReleaseDisabledReason)} title={engineReleaseDisabledReason ?? 'Release the idle engine and its memory while keeping your analysis.'} onClick={releaseAnalysisEngine}>Release engine</button>}
                    </div>
                    <p className="panel-copy small">
                      Releasing frees engine memory. Saved games, readings and analysis settings stay. Engine hash, console position and session-only options reset when loaded again.
                    </p>
                    <p className="panel-copy small command-summary">
                      Active: {activeGoCommand || 'none'}
                    </p>
                    <label className="switch-control expert-toggle">
                      <input
                        type="checkbox"
                        aria-label="Enable expert engine commands"
                        checked={expertModeEnabled}
                        onChange={e => setExpertModeEnabled(e.target.checked)}
                      />
                      <span>Enable expert commands (perft/unbounded go)</span>
                    </label>
                    <p className="panel-copy small">
                      Searches run until their UCI limit or Stop. Unbounded console searches pause while this tab is hidden and resume when you return. Stop cancels them.
                    </p>
                    {consoleSearchPaused && <p className="panel-copy small" role="status">Console search paused while this tab is hidden.</p>}
                    {openingExplorer.data && !drillAwaitingAnswer && (
                      <div className="engine-lab-inline">
                        <p className="panel-copy small">
                          Book moves available: {openingExplorer.data.moves.length} · games {openingTotalGames.toLocaleString()}
                        </p>
                        <button
                          type="button"
                          onClick={analyzeTopBookMoves}
                          disabled={openingTopMoves.length === 0}
                          title={openingTopMoves.length === 0 ? 'No book moves are ranked at this position.' : undefined}
                        >
                          Analyze top book moves
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="engine-lab-card">
                    <h3><span className="section-icon"><IconPlay /></span> UCI Console</h3>
                    {engineLabError && <p id={engineLabErrorId} className="panel-copy small error-copy" role="alert">{engineLabError}</p>}
                    <form
                      className="engine-lab-console"
                      onKeyDown={event => {
                        if (event.key === 'Enter' && (event.repeat || isCompositionKey(event.nativeEvent))) event.preventDefault()
                      }}
                      onSubmit={(e) => {
                        e.preventDefault()
                        void runLabCommand(engineLabCommand)
                      }}
                    >
                      <input
                        ref={labCommandInputRef}
                        type="text"
                        aria-label="UCI command"
                        aria-describedby={[engineLabError && engineLabErrorId, labCommandHistory.length > 0 && labCommandHelpId].filter(Boolean).join(' ') || undefined}
                        autoCapitalize="off"
                        autoCorrect="off"
                        autoComplete="off"
                        spellCheck={false}
                        enterKeyHint="send"
                        value={engineLabCommand}
                        onChange={e => updateLabCommandDraft(e.target.value)}
                        onKeyDown={e => {
                          if (!isPlainShortcut(e.nativeEvent) || isCompositionKey(e.nativeEvent)
                            || !labCommandHistory.length || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return
                          const cursor = labHistoryCursorRef.current
                          if (cursor === null && e.key === 'ArrowDown') return
                          e.preventDefault()
                          if (cursor === null) labHistoryDraftRef.current = engineLabCommand
                          const next = e.key === 'ArrowUp' ? Math.min((cursor ?? -1) + 1, labCommandHistory.length - 1)
                            : cursor !== null && cursor > 0 ? cursor - 1 : null
                          updateLabCommandDraft(next === null ? labHistoryDraftRef.current : labCommandHistory[next])
                          labHistoryCursorRef.current = next
                          labHistorySelectRef.current = next !== null
                          setLabHistoryRecallTick(tick => tick + 1)
                        }}
                        placeholder="go depth 16"
                      />
                      <button type="submit">Send</button>
                      <button type="button" aria-label="Stop engine search" disabled={status !== 'analyzing'} title={status !== 'analyzing' ? 'No engine search is running.' : undefined} onClick={stop}>Stop</button>
                      <button
                        type="button"
                        onClick={() => void copyLabConsole()}
                        disabled={!engineLabOutputLines.length}
                      >
                        {engineLabCopiedText !== null && engineLabCopiedText === engineLabOutputLines.join('\n') ? 'Copied' : 'Copy'}
                      </button>
                      <button type="button" onClick={clearLabConsole}>Clear</button>
                      <button type="button" className="engine-console-download" aria-label="Download console output"
                        disabled={!engineLabOutputLines.length} onClick={downloadLabConsole}>
                        Download
                      </button>
                    </form>
                    {labCommandHistory.length > 0 && <p id={labCommandHelpId} className="panel-copy small">
                      Up/Down recall commands; Down past the newest restores your draft.
                    </p>}
                    {lastLabRun && (
                      <p className="panel-copy small command-summary">
                        Last run: <strong>{lastLabRun.command}</strong> ({lastLabRun.durationMs} ms)
                      </p>
                    )}
                    <div className="inline-actions diagnostics-actions">
                      <button
                        type="button"
                        aria-label="Run display board command"
                        disabled={Boolean(engineBusyDisabledReason)}
                        title={engineBusyDisabledReason ?? undefined}
                        onClick={() => void runLabCommand('d')}
                      >
                        d
                      </button>
                      <button
                        type="button"
                        aria-label="Run static evaluation command"
                        disabled={Boolean(engineBusyDisabledReason)}
                        title={engineBusyDisabledReason ?? undefined}
                        onClick={() => void runLabCommand('eval')}
                      >
                        eval
                      </button>
                      <button
                        type="button"
                        disabled={Boolean(engineBusyDisabledReason)}
                        title={engineBusyDisabledReason ?? 'Search the current console position for five seconds (go movetime 5000).'}
                        onClick={() => void runLabCommand('go movetime 5000')}
                      >
                        5s search
                      </button>
                      <button
                        type="button"
                        className="danger-lite"
                        disabled={!expertModeEnabled || Boolean(engineBusyDisabledReason)}
                        title={expertCommandDisabledReason ?? 'Count legal move paths three plies deep at the current console position (go perft 3).'}
                        onClick={() => void runLabCommand('go perft 3')}
                      >
                        perft 3
                      </button>
                    </div>
                    {/* Replacing the bounded text buffer in a live region would
                        reannounce all 300 lines on each update. Search start/end
                        remain announced by the separate status region. */}
                    <EngineConsoleOutput lines={engineLabOutputLines} session={labConsoleSession} />
                    {engineLabOutputLines.length === ENGINE_CONSOLE_LINE_LIMIT && (
                      <p className="panel-copy small">Showing the latest {ENGINE_CONSOLE_LINE_LIMIT} output lines. Copy and Download use these visible lines.</p>
                    )}
                    {labCommandHistory.length > 0 && (
                      <div className="lab-history">
                        <div className="lab-history-heading">
                          <h4>History</h4>
                          <button type="button" aria-label="Clear command history" onClick={clearLabHistory}>Clear</button>
                        </div>
                        <div className="lab-history-list">
                          {labCommandHistory.map(item => (
                            <button key={item} type="button" onClick={() => {
                              updateLabCommandDraft(item)
                              setLabHistoryRecallTick(tick => tick + 1)
                            }}>
                              {item}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="engine-lab-card">
                    <h3><span className="section-icon"><IconSettings /></span> Engine options</h3>
                    <div className="engine-options">
                      {labOptions.map(option => (
                        <EngineOptionControl
                          key={option.name}
                          option={option}
                          disabled={Boolean(engineBusyDisabledReason)}
                          onSetOption={setLabOption}
                        />
                      ))}
                    </div>
                    <p className="panel-copy small">
                      Press Enter or leave a field to apply its value. Hash (16–512 MB), MultiPV (1–5), and UCI_ShowWDL share your saved analysis settings. Other options apply to this engine session.
                      {status === 'analyzing' && ' Locked while a search is running.'}
                    </p>
                  </div>
                </>
              )}
            </div>
          </div>
        </aside>
      </div>

      {/* ── Bottom bar ── */}
      <section
        className={`panel bottom ${bottomPanelOpen ? '' : 'hidden'}`}
        data-compact-status={compactEngineStatus || undefined}
        aria-hidden={backgroundUiHidden ? true : undefined}
        inert={backgroundUiHidden ? true : undefined}
      >
        <div
          className="resize-handle resize-handle-top"
          role="button"
          tabIndex={0}
          aria-expanded={bottomPanelOpen}
          aria-label={bottomPanelOpen ? 'Collapse bottom bar' : 'Expand bottom bar'}
          onClick={toggleBottomPanel}
          onKeyDown={event => activateOnKeyboard(event, toggleBottomPanel)}
          title="Toggle bottom bar"
        >
          <span className="resize-pill horizontal" />
        </div>
        <div className="panel-inner">
            <div className={`analyzing-bar ${status === 'analyzing' && !consoleSearchPaused ? 'active' : ''}`} />
          <div className="panel-content">
            {/* Watch controls — playback nav + pause + speed */}
            <WatchControls
              canGoBack={canGoBack}
              canGoForward={canGoForward}
              onFirst={goFirst}
              onPrev={goPrev}
              onNext={goNext}
              onLast={goLast}
              aiActive={playEngineActive}
              clockRunning={showHumanClockControl && clock
                ? clock.running !== null : undefined}
              paused={paused}
              isGameOver={isGameOver || Boolean(endedOffBoard)}
              stepMode={aiSpeed === 'step'}
              canStep={canStepAiMove}
              stepThinking={isAiThinking}
              stepUnavailable={aiPlayerStatus === 'error'}
              onPause={pause}
              onResume={resume}
              onStep={handleStep}
              aiSpeed={aiSpeed}
              onSpeedChange={handleSpeedChange}
              autoplay={autoplay}
              canAutoplay={!playEngineActive && mainLineNodes.length > 1}
              onAutoplayToggle={toggleAutoplay}
            />
            {drawControlsInBottomBar && drawControls}

            <div className="bottom-status-row">
              {compactEngineStatus ? (
                <EngineDetails status={bottomStatusText} statusClass={bottomStatusClass}
                  available={bottomPanelOpen && !backgroundUiHidden}>
                  {bottomStatusContent}
                </EngineDetails>
              ) : bottomStatusContent}
            </div>
          </div>
        </div>
      </section>
    </main>
  )
}

export default App

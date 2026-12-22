import type { Dispatch, SetStateAction } from 'react'
import { countLabel } from '../engine/panelReadings'
import type { Command } from './commandPalette'

/**
 * Every command the palette offers, built from what the app can do right now.
 * Loaded with the palette, and built only while it is open: nothing else
 * reads the list.
 */

/** What a command may read or call. A `…Reason` is why something is unavailable, or null. */
export type PaletteContext = {
  analysisExperience: 'beginner' | 'pro'
  analysisRetryReason: string | null | undefined
  atVariationFork: boolean
  autoFlipBoard: boolean
  autoplay: boolean
  autoplayReason: string | null | undefined
  bottomPanelOpen: boolean
  bulkActivity: string | null | undefined
  continuousAnalysis: boolean
  copyFen: () => void
  copyGameLink: () => void
  copyPgn: () => void
  copyPositionLink: () => void
  currentReviewReport: unknown
  deckDue: number
  drillBlackReason: string | null | undefined
  drillReturnReason: string | null | undefined
  drillRevealReason: string | null | undefined
  drillRunning: boolean
  drillWhiteReason: string | null | undefined
  endDrill: () => void
  goFirst: () => void
  goLast: () => void
  goSiblingVariation: (direction: 1 | -1) => void
  goToReviewFault: (direction: 1 | -1) => void
  handOverPositionImage: (share: boolean) => Promise<void>
  handleAnalysisTabChange: (tab: 'analyze' | 'review' | 'engine-lab') => void
  handleRetryEngine: () => void
  handleWorkspaceModeChange: (mode: 'play' | 'analysis') => void
  hintReason: string | null | undefined
  isBatchReviewing: boolean
  isMobileLayout: boolean
  isPositionStudy: boolean
  isProbingThreat: boolean
  mainLineLength: number
  moveEntryCommandReason: string | null | undefined
  nextReviewFaultRow: unknown
  openBulkDialog: () => void
  openDeckDialog: () => void
  openInChessCom: () => void
  openInLichess: () => void
  openInsightsDialog: () => void
  openRepertoireDialog: () => void
  openLibraryDialog: () => void
  openNewGameDialog: () => void
  openPgnDialog: (trigger?: undefined, tab?: 'fen' | 'export') => void
  openPlayOut: () => void
  opponentRetryReason: string | null | undefined
  playFromCurrentPosition: () => void
  playFromHereDisabledReason: string | null | undefined
  practiceRevealReason: string | null | undefined
  previousReviewFaultRow: unknown
  rememberModalTrigger: () => void
  requestHint: () => void
  requestMoveEntry: () => void
  requestThreat: () => void
  retryAiPlayer: () => void
  returnToDrill: () => void
  revealDrillMove: () => void
  revealPracticeMove: () => void
  reviewFaultCount: number
  reviewFinishedGame: () => void
  reviewFromPlay: boolean
  reviewGameDisabledReason: string | null | undefined
  setAutoFlipBoard: Dispatch<SetStateAction<boolean>>
  setBottomPanelOpen: Dispatch<SetStateAction<boolean>>
  setContinuousAnalysis: Dispatch<SetStateAction<boolean>>
  setOrientation: Dispatch<SetStateAction<'white' | 'black'>>
  setSettingsOpen: (open: boolean) => void
  setSoundEnabled: Dispatch<SetStateAction<boolean>>
  setTopPanelOpen: Dispatch<SetStateAction<boolean>>
  shareReview: () => Promise<void>
  shareSheetAvailable: boolean
  soundEnabled: boolean
  startBatchReview: () => void
  startDrill: (side: 'white' | 'black') => void
  takebackMove: () => void
  takebackReason: string | null | undefined
  toggleAutoplay: () => void
  topPanelOpen: boolean
  workspaceMode: 'play' | 'analysis'
}

export function buildPaletteCommands(context: PaletteContext): Command[] {
  const {
    analysisExperience, analysisRetryReason, atVariationFork, autoFlipBoard, autoplay, autoplayReason,
    bottomPanelOpen, bulkActivity, continuousAnalysis, copyFen, copyGameLink, copyPgn, copyPositionLink,
    currentReviewReport, deckDue, drillBlackReason, drillReturnReason, drillRevealReason, drillRunning,
    drillWhiteReason, endDrill, goFirst, goLast, goSiblingVariation, goToReviewFault, handOverPositionImage,
    handleAnalysisTabChange, handleRetryEngine, handleWorkspaceModeChange, hintReason, isBatchReviewing,
    isMobileLayout, isPositionStudy, isProbingThreat, mainLineLength, moveEntryCommandReason,
    nextReviewFaultRow, openBulkDialog, openDeckDialog, openInChessCom, openInLichess, openInsightsDialog,
    openLibraryDialog, openRepertoireDialog, openNewGameDialog, openPgnDialog, openPlayOut, opponentRetryReason,
    playFromCurrentPosition, playFromHereDisabledReason, practiceRevealReason, previousReviewFaultRow,
    rememberModalTrigger, requestHint, requestMoveEntry, requestThreat, retryAiPlayer, returnToDrill,
    revealDrillMove, revealPracticeMove, reviewFaultCount, reviewFinishedGame, reviewFromPlay,
    reviewGameDisabledReason, setAutoFlipBoard, setBottomPanelOpen, setContinuousAnalysis, setOrientation,
    setSettingsOpen, setSoundEnabled, setTopPanelOpen, shareReview, shareSheetAvailable, soundEnabled,
    startBatchReview, startDrill, takebackMove, takebackReason, toggleAutoplay, topPanelOpen, workspaceMode,
  } = context
  return [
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
      hint: mainLineLength <= 1 && !isPositionStudy ? 'No game or position study to export yet'
        : isPositionStudy ? 'Save the starting position and its notes'
          : 'Download or copy the whole game with notes and variations',
      keywords: ['download', 'file', 'notes', 'variations'],
      disabled: mainLineLength <= 1 && !isPositionStudy,
      run: () => openPgnDialog(undefined, 'export') },
    { id: 'copy-fen', label: 'Copy FEN', hint: 'The position on the board', keywords: ['clipboard', 'position', 'share'],
      run: copyFen },
    { id: 'copy-position-link', label: 'Copy position link', hint: 'A link to the exact position on the board',
      keywords: ['clipboard', 'fen', 'share', 'url', 'send', 'board'], run: copyPositionLink },
    {
      id: 'copy-pgn',
      label: 'Copy PGN',
      hint: isPositionStudy ? 'The starting position and its notes'
        : mainLineLength > 1 ? 'The whole game, variations and all' : 'No moves to copy yet',
      keywords: ['clipboard', 'game', 'export', 'share'],
      disabled: mainLineLength <= 1 && !isPositionStudy,
      run: copyPgn,
    },
    {
      id: 'copy-game-link',
      label: 'Copy game link',
      hint: mainLineLength > 1 ? 'A link to this game’s main line' : 'No moves to share yet',
      keywords: ['clipboard', 'share', 'url', 'send', 'link'],
      disabled: mainLineLength <= 1,
      run: copyGameLink,
    },
    {
      id: 'download-position-image',
      label: 'Download position image',
      hint: 'A picture of the board as it stands',
      keywords: ['png', 'picture', 'image', 'screenshot', 'diagram', 'save', 'export', 'board'],
      run: () => { void handOverPositionImage(false) },
    },
    ...(shareSheetAvailable ? [{
      id: 'share-position-image',
      label: 'Share position image',
      hint: 'A picture of the board, to another app',
      keywords: ['png', 'picture', 'image', 'send', 'diagram', 'board'],
      run: () => { void handOverPositionImage(true) },
    }, {
      id: 'share-review',
      label: 'Share review',
      hint: currentReviewReport && !isBatchReviewing ? 'Each side’s accuracy and mistakes, with a link to the game' : 'Review this game first',
      keywords: ['send', 'accuracy', 'report', 'link'],
      disabled: !currentReviewReport || isBatchReviewing,
      run: () => { void shareReview() },
    }] : []),
    {
      id: 'open-lichess',
      label: 'Open in Lichess',
      hint: 'This line, on the Lichess analysis board',
      keywords: ['lichess', 'external', 'explorer', 'study', 'second opinion'],
      run: openInLichess,
    },
    {
      id: 'open-chess-com',
      label: 'Open in Chess.com',
      hint: 'This position, on the Chess.com analysis board',
      keywords: ['chess.com', 'chesscom', 'external', 'second opinion'],
      run: openInChessCom,
    },
    { id: 'library', label: 'Library', hint: 'Saved games', keywords: ['save', 'open', 'backup'],
      run: openLibraryDialog },
    { id: 'save-library', label: 'Save game to Library',
      hint: mainLineLength <= 1 && !isPositionStudy ? 'Make a move or load a position study before saving'
        : isPositionStudy ? 'Name and save this position study' : 'Name and save this game with its notes and variations',
      keywords: ['keep', 'store', 'position', 'study', 'notes', 'variations'],
      disabled: mainLineLength <= 1 && !isPositionStudy,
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
      // From Play the engine is off, not loading, so like the result card's
      // offer this switches to Analysis and reviews once the engine is up.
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
      id: 'review-my-games',
      label: 'Review your recent games',
      hint: bulkActivity ?? 'Fetch your games from Lichess or Chess.com and review them in the background',
      keywords: ['bulk', 'batch', 'all games', 'lichess', 'chess.com', 'archive', 'import', 'username', 'background'],
      run: openBulkDialog,
    },
    {
      id: 'insights',
      label: 'Insights from your games',
      hint: 'Where your reviewed games go wrong: phases, openings, repeated mistakes and the clock',
      keywords: ['insights', 'statistics', 'stats', 'patterns', 'weaknesses', 'openings', 'phase', 'time trouble', 'clock'],
      run: openInsightsDialog,
    },
    {
      id: 'repertoire',
      label: 'Your openings',
      hint: 'The opening moves you play, read from your own games, and where you leave them',
      keywords: ['repertoire', 'opening', 'book', 'lines', 'prep', 'preparation', 'tree', 'explorer', 'pgn'],
      run: openRepertoireDialog,
    },
    {
      id: 'play-it-out',
      label: 'Play it out',
      hint: 'Find a better move, face a reply and finish the idea',
      keywords: ['training', 'session', 'practice', 'continuation'],
      run: () => openPlayOut(),
    },
    {
      id: 'practise-mistakes',
      label: 'Practise your mistakes and openings',
      hint: deckDue > 0 ? `${deckDue} due today` : 'Your mistakes and the opening moves you left, asked again on a schedule',
      keywords: ['deck', 'drill', 'flashcards', 'spaced repetition', 'blunders', 'puzzles', 'practice', 'daily', 'openings', 'today'],
      run: openDeckDialog,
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
      run: () => requestThreat(),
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
      hint: drillRunning ? 'Leave the line where it is' : 'No drill is running',
      keywords: ['repertoire', 'exit', 'end', 'memory'],
      disabled: !drillRunning,
      run: endDrill,
    },
    /*
     * The two bars' only other handle is a 14px strip between panels, which
     * most readers will never find, and collapsing them is what they most
     * want when the board is short of height.
     *
     * Named the way the strip names itself, so searching "top bar" finds the
     * same words the handle carries. Disabled rather than hidden on a phone,
     * where the bars have no handle at all (`display: none !important`) and
     * cannot be collapsed -- the same courtesy the Pro-only commands get.
     *
     * The reason avoids the word "desktop": it contains "top", so on a phone,
     * where every row shows its reason, typing "top bar" would match the
     * bottom bar's row too. It is also the truer word, because the condition
     * is the window's width.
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
  ]
}

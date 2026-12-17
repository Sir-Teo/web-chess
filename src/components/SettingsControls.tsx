import { EnginePreferences } from './EngineDownloads'
import type { Dispatch, SetStateAction } from 'react'
import {
  CLOCK_INCREMENT_BOUNDS,
  CLOCK_TIME_BOUNDS,
  LIMIT_NODES_BOUNDS,
  MATE_TARGET_BOUNDS,
  MOVES_TO_GO_BOUNDS,
  QUICK_MOVETIME_BOUNDS,
  type AnalyzePresetId,
  type ThemePreference,
  type WorkspaceMode,
} from '../engine/appSettings'
import { BOARD_THEMES, type BoardTheme } from '../engine/boardThemes'
import {
  normalizeOptionalIntegerInput,
  normalizeRequiredIntegerInput,
  parseIntegerInputValue,
  type NumericInputValue,
} from '../engine/numericInput'
import type { EngineProfile } from '../engine/profiles'
import type { ReviewPoolPlan } from '../engine/reviewPool'
import type { AnalyzeMode } from '../engine/uci'
import { commandPaletteShortcutLabel } from './commandPalette'
import { PieceSetPicker } from './PieceSetPicker'
import { PlayerNamesField } from './PlayerNamesField'

/**
 * What Settings tells the reader they can press: the app's only list of
 * shortcuts, so it has to match the keydown handler.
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

const SEARCH_MOVES_HELP_ID = 'search-moves-help'

export type SettingsControlsProps = {
  /** Where the reader is, the engine they have, and putting everything back. */
  workspaceMode: WorkspaceMode
  engineEnabled: boolean
  activeProfile: EngineProfile
  profileMessage: string
  isBatchReviewing: boolean
  resetSavedWorkspace: () => void

  /** The board, the sounds and the look. */
  showBoardArrows: boolean
  setShowBoardArrows: Dispatch<SetStateAction<boolean>>
  showTopMoveArrows: boolean
  setShowTopMoveArrows: Dispatch<SetStateAction<boolean>>
  topMoveArrowCount: number
  setTopMoveArrowCount: Dispatch<SetStateAction<number>>
  soundEnabled: boolean
  setSoundEnabled: Dispatch<SetStateAction<boolean>>
  blunderNudges: boolean
  setBlunderNudges: Dispatch<SetStateAction<boolean>>
  blindfold: boolean
  setBlindfold: Dispatch<SetStateAction<boolean>>
  autoFlipBoard: boolean
  setAutoFlipBoard: Dispatch<SetStateAction<boolean>>
  boardThemeId: string
  setBoardThemeId: Dispatch<SetStateAction<string>>
  boardTheme: BoardTheme
  pieceSetId: string
  setPieceSetId: Dispatch<SetStateAction<string>>
  theme: ThemePreference
  setTheme: Dispatch<SetStateAction<ThemePreference>>
  playerNames: string[]
  setPlayerNames: Dispatch<SetStateAction<string[]>>

  /** Analysis: the engine's search and how a review shares the machine. */
  autoAnalyze: boolean
  setAutoAnalyze: Dispatch<SetStateAction<boolean>>
  showWdl: boolean
  setShowWdl: Dispatch<SetStateAction<boolean>>
  searchDepth: number
  setSearchDepth: Dispatch<SetStateAction<number>>
  multiPv: number
  setMultiPv: Dispatch<SetStateAction<number>>
  hashMb: number
  setHashMb: Dispatch<SetStateAction<number>>
  reviewMaxWorkers: number
  setReviewMaxWorkers: Dispatch<SetStateAction<number>>
  reviewResourcePlan: ReviewPoolPlan
  setActivePreset: Dispatch<SetStateAction<AnalyzePresetId | null>>
  analyzeMode: AnalyzeMode
  setAnalyzeMode: Dispatch<SetStateAction<AnalyzeMode>>

  /** The advanced limits: a search by time, mate, nodes, chosen moves or clocks. */
  showAdvancedAnalyze: boolean
  setShowAdvancedAnalyze: Dispatch<SetStateAction<boolean>>
  quickMovetimeMs: NumericInputValue
  setQuickMovetimeMs: Dispatch<SetStateAction<NumericInputValue>>
  mateTarget: NumericInputValue
  setMateTarget: Dispatch<SetStateAction<NumericInputValue>>
  limitNodes: NumericInputValue
  setLimitNodes: Dispatch<SetStateAction<NumericInputValue>>
  searchMovesInput: string
  setSearchMovesInput: Dispatch<SetStateAction<string>>
  parsedSearchMoves: string[]
  invalidSearchMoveTokens: string[]
  useClockLimits: boolean
  setUseClockLimits: Dispatch<SetStateAction<boolean>>
  whiteTimeMs: NumericInputValue
  setWhiteTimeMs: Dispatch<SetStateAction<NumericInputValue>>
  blackTimeMs: NumericInputValue
  setBlackTimeMs: Dispatch<SetStateAction<NumericInputValue>>
  whiteIncMs: NumericInputValue
  setWhiteIncMs: Dispatch<SetStateAction<NumericInputValue>>
  blackIncMs: NumericInputValue
  setBlackIncMs: Dispatch<SetStateAction<NumericInputValue>>
  movesToGo: NumericInputValue
  setMovesToGo: Dispatch<SetStateAction<NumericInputValue>>
}

/**
 * Everything inside the Settings sheet below its header: the shortcut list,
 * the switches, the board and theme pickers, and in Analysis the engine and
 * search controls.
 *
 * Loaded on demand (`App.tsx` imports it lazily, and fetches it in idle
 * time), because the sheet is closed until asked for. Every setting lives in
 * `App.tsx`, which reads them all the time; this only shows and changes them.
 */
export function SettingsControls({
  workspaceMode, engineEnabled, searchDepth, setSearchDepth, multiPv, setMultiPv, hashMb,
  setHashMb, reviewMaxWorkers, setReviewMaxWorkers, showWdl, setShowWdl, autoAnalyze,
  setAutoAnalyze, setActivePreset, analyzeMode, setAnalyzeMode, showAdvancedAnalyze,
  setShowAdvancedAnalyze, quickMovetimeMs, setQuickMovetimeMs, mateTarget, setMateTarget,
  limitNodes, setLimitNodes, searchMovesInput, setSearchMovesInput, useClockLimits,
  setUseClockLimits, whiteTimeMs, setWhiteTimeMs, blackTimeMs, setBlackTimeMs, whiteIncMs,
  setWhiteIncMs, blackIncMs, setBlackIncMs, movesToGo, setMovesToGo, showBoardArrows,
  setShowBoardArrows, showTopMoveArrows, setShowTopMoveArrows, topMoveArrowCount,
  setTopMoveArrowCount, soundEnabled, setSoundEnabled, blunderNudges, setBlunderNudges, blindfold,
  setBlindfold, autoFlipBoard, setAutoFlipBoard, boardThemeId, setBoardThemeId, boardTheme,
  pieceSetId, setPieceSetId, playerNames, setPlayerNames, theme, setTheme, activeProfile,
  profileMessage, reviewResourcePlan, isBatchReviewing, parsedSearchMoves, invalidSearchMoveTokens,
  resetSavedWorkspace,
}: SettingsControlsProps) {
  const invalidSearchMovePreview = invalidSearchMoveTokens.slice(0, 3).join(', ')
  return (
    <>
      <p className="panel-copy small command-summary">
        Workspace: <strong>{workspaceMode === 'play' ? 'Play mode' : 'Analysis mode'}</strong>
      </p>
      {engineEnabled && (
        <p className="panel-copy small command-summary" title={profileMessage}>
          Engine: <strong>{activeProfile.name}</strong>
        </p>
      )}
      <EnginePreferences />
      <details className="settings-shortcuts pointer-fine-only">
        <summary>Keyboard shortcuts <kbd>?</kbd></summary>
        <dl className="shortcut-list">
          {KEYBOARD_SHORTCUTS.map(({ keys, action }) => (
            <div key={action}>
              <dt>{keys.map(key => <kbd key={key}>{key}</kbd>)}</dt>
              <dd>{action}</dd>
            </div>
          ))}
        </dl>
      </details>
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
      {/* Under its own switch, so it does not read as a description
          of the board colours above it. */}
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
                  notation is readable on the dark square. The coordinate
                  is drawn by the stylesheet: it is part of the picture, and
                  the button's text should be its name alone. */}
              <span className="board-theme-chip" aria-hidden="true">
                <span style={{ background: theme.light }} />
                <span className="board-theme-coordinate" style={{ background: theme.dark, color: theme.ink }} />
              </span>
              <span className="board-theme-name">{theme.label}</span>
            </button>
          ))}
        </div>
      </div>
      <PieceSetPicker value={pieceSetId} onChange={setPieceSetId} theme={boardTheme} />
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
      <PlayerNamesField names={playerNames} onChange={setPlayerNames} />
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
                max={16}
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
              <span>Show top move arrows (live score colours)</span>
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
                    disabled={analyzeMode === 'infinite'}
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
                    disabled={analyzeMode === 'infinite'}
                    checked={useClockLimits}
                    onChange={e => setUseClockLimits(e.target.checked)}
                  />
                  <span>Use clock-style limits</span>
                </label>
                {analyzeMode === 'infinite' && <p className="panel-copy small">Infinite searches ignore nodes and clocks. Use Stop to finish.</p>}
                {useClockLimits && analyzeMode !== 'infinite' && (
                  <>
                    <label className="engine-option-row">
                      <span>White time (ms)</span>
                      <input type="number" min={CLOCK_TIME_BOUNDS.min} max={CLOCK_TIME_BOUNDS.max} step={1} value={whiteTimeMs}
                        onChange={e => setWhiteTimeMs(parseIntegerInputValue(e.target.value))}
                        onBlur={() => setWhiteTimeMs(value => normalizeRequiredIntegerInput(value, CLOCK_TIME_BOUNDS))} />
                    </label>
                    <label className="engine-option-row">
                      <span>Black time (ms)</span>
                      <input type="number" min={CLOCK_TIME_BOUNDS.min} max={CLOCK_TIME_BOUNDS.max} step={1} value={blackTimeMs}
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
              {' '}{reviewResourcePlan.threadsPerWorker} {reviewResourcePlan.threadsPerWorker === 1 ? 'thread' : 'threads'} and
              {' '}{reviewResourcePlan.hashMbPerWorker} MB hash each, cleared before every position, so a review grades a game
              {' '}the same on any device. Short reviews use one engine.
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
    </>
  )
}

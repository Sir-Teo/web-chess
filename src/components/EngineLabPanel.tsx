import * as diagnostics from '../engine/diagnostics'
import { EngineBenchmark } from './EngineBenchmark'
import { EngineDownloads } from './EngineDownloads'
import { lazy, Suspense, useState, useId, type ComponentProps, type MutableRefObject, type RefObject } from 'react'
import * as checks from '../engine/labCommands'
import { nativeRuntime, engineProfiles, resolveProfile, type EngineCapabilities, type EngineProfileId } from '../engine/profiles'
import { EngineConsoleOutput } from './EngineConsoleOutput'
import { EngineOptionControl } from './EngineOptionControl'
import { IconPlay, IconSettings } from './icons'
import { isCompositionKey, isPlainShortcut } from './shortcutKeys'

/**
 * The Engine Lab tab: the runtime, the UCI console and the engine's options.
 *
 * Loaded on demand (`App.tsx` imports it lazily), because most readers never
 * open it. Its state lives in `App.tsx`, which outlives the tab: the console's
 * output, its history and a running search carry on while another tab is
 * shown, as they always have.
 */

const Chess960Board = lazy(() => import('./Chess960Board'))

type EngineOption = ComponentProps<typeof EngineOptionControl>['option']

export type EngineLabPanelProps = {
  engineProfile: EngineProfileId
  onEngineProfileChange: (profile: EngineProfileId) => void
  capabilities: EngineCapabilities
  diagnosticsCopied: boolean
  /** The diagnostics to copy by hand, when the clipboard refused them. */
  diagnosticsText: string | null
  onCopyDiagnostics: (data: typeof diagnostics) => void
  status: 'loading' | 'ready' | 'analyzing' | 'unloaded' | 'error' | 'disabled'
  activeProfileName: string
  profileMessage: string
  onLoadEngine: () => void
  onReleaseEngine: () => void
  releaseDisabledReason: string | null
  activeGoCommand: string
  expertModeEnabled: boolean
  onExpertModeChange: (enabled: boolean) => void
  consoleSearchPaused: boolean
  /** The opening book at this position, when there is one to analyse. */
  book: { moves: number; games: number; ranked: number; onAnalyzeTop: () => void } | null
  error: string | null
  command: string
  history: readonly string[]
  outputLines: readonly string[]
  /** Changes when the console is cleared, so the output starts again from the top. */
  session: number
  copiedText: string | null
  lastRun: { command: string; durationMs: number } | null
  inputRef: RefObject<HTMLInputElement | null>
  /** Up and Down walk the history; these remember where, and the draft they left. */
  historyCursorRef: MutableRefObject<number | null>
  historyDraftRef: MutableRefObject<string>
  historySelectRef: MutableRefObject<boolean>
  onRun: (command: string, validation: typeof checks) => void
  onDraftChange: (command: string) => void
  /** A command was recalled from the history: select it once it is in the field. */
  onRecall: () => void
  onStop: () => void
  onCopy: () => void
  onClear: () => void
  onDownload: () => void
  onClearHistory: () => void
  busyDisabledReason: string | null
  expertCommandDisabledReason: string | null
  options: readonly EngineOption[]
  onSetOption: (name: string, value?: string | number | boolean) => void
}

export default function EngineLabPanel(props: EngineLabPanelProps) {
  const {
    engineProfile, onEngineProfileChange, capabilities, diagnosticsCopied, diagnosticsText, onCopyDiagnostics,
    status, activeProfileName, profileMessage, onLoadEngine, onReleaseEngine, releaseDisabledReason,
    activeGoCommand, expertModeEnabled, onExpertModeChange, consoleSearchPaused, book,
    error, command, history, outputLines, session, copiedText, lastRun, inputRef,
    historyCursorRef, historyDraftRef, historySelectRef, onRun, onDraftChange, onRecall, onStop,
    onCopy, onClear, onDownload, onClearHistory, busyDisabledReason, expertCommandDisabledReason,
    options, onSetOption,
  } = props
  const errorId = useId()
  const helpId = useId()
  const [variantOpen, setVariantOpen] = useState(false)

  return (
    <>
      <div className="engine-lab-card">
        <h3><span className="section-icon"><IconSettings /></span> Runtime</h3>
        <EngineDownloads />
        <EngineBenchmark key={engineProfile} profile={engineProfiles.find(p => p.name === activeProfileName) ?? resolveProfile(engineProfile, capabilities)} />
        <details onToggle={e => { if (e.currentTarget.open) setVariantOpen(true) }}>
          <summary>Chess960 board</summary>
          {variantOpen && <Suspense fallback={<p>Loading Chess960…</p>}><Chess960Board /></Suspense>}
        </details>
        {!nativeRuntime && <label className="engine-option-row profile-picker">
          <span>Engine profile</span>
          <select
            aria-label="Engine profile in Engine Lab"
            value={engineProfile}
            onChange={e => onEngineProfileChange(e.target.value as EngineProfileId)}>
            <option value="auto">Auto (recommended)</option>
            {engineProfiles.map(p => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        </label>}
        <p className="panel-copy small">
          Isolation: {capabilities.crossOriginIsolated ? 'yes' : 'no'} / SharedArrayBuffer:{' '}
          {capabilities.sharedArrayBuffer ? 'yes' : 'no'} / Cores: {capabilities.hardwareConcurrency}
        </p>
        <div className="inline-actions">
          <button type="button" className="copy-diagnostics-btn" onClick={() => onCopyDiagnostics(diagnostics)}>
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
          {status === 'unloaded' ? 'Engine released. Load it again when needed.' : <>Loaded: <strong>{activeProfileName}</strong> · {profileMessage}</>}
        </p>
        <div className="inline-actions engine-resource-actions">
          {status === 'unloaded'
            ? <button type="button" onClick={onLoadEngine}>Load engine</button>
            : <button type="button" disabled={Boolean(releaseDisabledReason)} title={releaseDisabledReason ?? 'Release the idle engine and its memory while keeping your analysis.'} onClick={onReleaseEngine}>Release engine</button>}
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
            onChange={e => onExpertModeChange(e.target.checked)}
          />
          <span>Enable expert commands (perft/unbounded go)</span>
        </label>
        <p className="panel-copy small">
          Searches run until their UCI limit or Stop. Unbounded console searches pause while this tab is hidden and resume when you return. Stop cancels them.
        </p>
        {consoleSearchPaused && <p className="panel-copy small" role="status">Console search paused while this tab is hidden.</p>}
        {book && (
          <div className="engine-lab-inline">
            <p className="panel-copy small">
              Book moves available: {book.moves} · games {book.games.toLocaleString()}
            </p>
            <button
              type="button"
              onClick={book.onAnalyzeTop}
              disabled={book.ranked === 0}
              title={book.ranked === 0 ? 'No book moves are ranked at this position.' : undefined}
            >
              Analyze top book moves
            </button>
          </div>
        )}
      </div>

      <div className="engine-lab-card">
        <h3><span className="section-icon"><IconPlay /></span> UCI Console</h3>
        {error && <p id={errorId} className="panel-copy small error-copy" role="alert">{error}</p>}
        <form
          className="engine-lab-console"
          onKeyDown={event => {
            if (event.key === 'Enter' && (event.repeat || isCompositionKey(event.nativeEvent))) event.preventDefault()
          }}
          onSubmit={(e) => {
            e.preventDefault()
            onRun(command, checks)
          }}
        >
          <input
            ref={inputRef}
            type="text"
            aria-label="UCI command"
            aria-describedby={[error && errorId, history.length > 0 && helpId].filter(Boolean).join(' ') || undefined}
            autoCapitalize="off"
            autoCorrect="off"
            autoComplete="off"
            spellCheck={false}
            enterKeyHint="send"
            value={command}
            onChange={e => onDraftChange(e.target.value)}
            onKeyDown={e => {
              if (!isPlainShortcut(e.nativeEvent) || isCompositionKey(e.nativeEvent)
                || !history.length || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return
              const cursor = historyCursorRef.current
              if (cursor === null && e.key === 'ArrowDown') return
              e.preventDefault()
              if (cursor === null) historyDraftRef.current = command
              const next = e.key === 'ArrowUp' ? Math.min((cursor ?? -1) + 1, history.length - 1)
                : cursor !== null && cursor > 0 ? cursor - 1 : null
              onDraftChange(next === null ? historyDraftRef.current : history[next]!)
              historyCursorRef.current = next
              historySelectRef.current = next !== null
              onRecall()
            }}
            placeholder="go depth 16"
          />
          <button type="submit">Send</button>
          <button type="button" aria-label="Stop engine search" disabled={status !== 'analyzing'} title={status !== 'analyzing' ? 'No engine search is running.' : undefined} onClick={onStop}>Stop</button>
          <button
            type="button"
            onClick={onCopy}
            disabled={!outputLines.length}
          >
            {copiedText !== null && copiedText === outputLines.join('\n') ? 'Copied' : 'Copy'}
          </button>
          <button type="button" onClick={onClear}>Clear</button>
          <button type="button" className="engine-console-download" aria-label="Download console output"
            disabled={!outputLines.length} onClick={onDownload}>
            Download
          </button>
        </form>
        {history.length > 0 && <p id={helpId} className="panel-copy small">
          Up/Down recall commands; Down past the newest restores your draft.
        </p>}
        {lastRun && (
          <p className="panel-copy small command-summary">
            Last run: <strong>{lastRun.command}</strong> ({lastRun.durationMs} ms)
          </p>
        )}
        <div className="inline-actions diagnostics-actions">
          <button
            type="button"
            aria-label="Run display board command"
            disabled={Boolean(busyDisabledReason)}
            title={busyDisabledReason ?? undefined}
            onClick={() => onRun('d', checks)}
          >
            d
          </button>
          <button
            type="button"
            aria-label="Run static evaluation command"
            disabled={Boolean(busyDisabledReason)}
            title={busyDisabledReason ?? undefined}
            onClick={() => onRun('eval', checks)}
          >
            eval
          </button>
          <button
            type="button"
            disabled={Boolean(busyDisabledReason)}
            title={busyDisabledReason ?? 'Search the current console position for five seconds (go movetime 5000).'}
            onClick={() => onRun('go movetime 5000', checks)}
          >
            5s search
          </button>
          <button
            type="button"
            className="danger-lite"
            disabled={!expertModeEnabled || Boolean(busyDisabledReason)}
            title={expertCommandDisabledReason ?? 'Count legal move paths three plies deep at the current console position (go perft 3).'}
            onClick={() => onRun('go perft 3', checks)}
          >
            perft 3
          </button>
        </div>
        {/* Replacing the bounded text buffer in a live region would
            reannounce all 300 lines on each update. Search start/end
            remain announced by the separate status region. */}
        <EngineConsoleOutput lines={outputLines} session={session} />
        {outputLines.length === checks.ENGINE_CONSOLE_LINE_LIMIT && (
          <p className="panel-copy small">Showing the latest {checks.ENGINE_CONSOLE_LINE_LIMIT} output lines. Copy and Download use these visible lines.</p>
        )}
        {history.length > 0 && (
          <div className="lab-history">
            <div className="lab-history-heading">
              <h4>History</h4>
              <button type="button" aria-label="Clear command history" onClick={onClearHistory}>Clear</button>
            </div>
            <div className="lab-history-list">
              {history.map(item => (
                <button key={item} type="button" onClick={() => {
                  onDraftChange(item)
                  onRecall()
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
          {options.map(option => (
            <EngineOptionControl
              key={option.name}
              option={option}
              disabled={Boolean(busyDisabledReason) || option.name === 'EvalFile'}
              onSetOption={onSetOption}
            />
          ))}
        </div>
        <p className="panel-copy small">
          Press Enter or leave a field to apply its value. Hash (16–512 MB), MultiPV (1–16), and UCI_ShowWDL share your saved analysis settings. Other options apply to this engine session.
          {status === 'analyzing' && ' Locked while a search is running.'}
        </p>
      </div>
    </>
  )
}

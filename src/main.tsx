import { Component, startTransition, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { loadPieceArt, pieceArtNow } from './components/pieceArt'
import { analyzeTabChunk, firstScreenShowsAnalyzeTab } from './components/analyzeTabChunk'
import { loadPersistedSettings } from './engine/appSettings'
import { parseFenShareHash } from './engine/shareLink'
import { ANALYSIS_SETTINGS_STORAGE_KEY } from './storageKeys'

type ErrorBoundaryState = {
  error: Error | null
}

class AppErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error }
  }

  reloadApp = () => {
    window.location.reload()
  }

  resetWorkspace = () => {
    try {
      window.localStorage.removeItem(ANALYSIS_SETTINGS_STORAGE_KEY)
    } catch {
      // Recovery should still work when storage is unavailable.
    }
    window.location.reload()
  }

  render() {
    if (!this.state.error) return this.props.children

    return (
      <main className="app-error-shell" role="alert">
        <section className="app-error-card">
          <p className="app-error-kicker">Web Chess</p>
          <h1>Something went wrong.</h1>
          <p>
            The board could not finish rendering. Reload the app, or reset saved workspace settings if the issue
            started after changing engine or layout controls.
          </p>
          <div className="app-error-actions">
            <button type="button" onClick={this.reloadApp}>Reload</button>
            <button type="button" onClick={this.resetWorkspace}>Reset Workspace</button>
          </div>
        </section>
      </main>
    )
  }
}

/**
 * How long the first render waits for a part of the first screen that loads
 * on its own: a chosen piece set, or the Analyze tab. Both are small chunks
 * the service worker keeps, so this is a few milliseconds on any visit after
 * the first; past this, the app starts without them and they arrive after
 * (the standard pieces, then the chosen set; a line saying the tab is on its
 * way, then the tab).
 */
const FIRST_SCREEN_WAIT_MS = 1500

/**
 * Null when nothing need be waited for: the standard set, which is part of
 * the board, or a set already in memory.
 */
function chosenPieceSetLoading(): Promise<unknown> | null {
  const id = loadPersistedSettings().pieceSetId
  if (pieceArtNow(id) !== undefined) return null
  return loadPieceArt(id)
}

/** The Analyze tab, when the first screen shows it. */
function analyzeTabLoading(): Promise<unknown> | null {
  const sharesAPosition = parseFenShareHash(window.location.hash) !== null
  return firstScreenShowsAnalyzeTab(loadPersistedSettings(), sharesAPosition) ? analyzeTabChunk.load() : null
}

function renderApp() {
  const root = createRoot(document.getElementById('root')!)
  // As a transition, React renders the first screen in short slices and lets
  // the browser in between them. In one piece it held a phone's main thread
  // for about half a second, with the page's own skeleton already on screen
  // and taps on it waiting.
  startTransition(() => root.render(
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>,
  ))
}

// A reader who chose another set should not see the standard pieces first,
// nor one who works in Analysis a line saying the tab is loading.
const firstScreenLoading = [chosenPieceSetLoading(), analyzeTabLoading()].filter(wait => wait !== null)
if (firstScreenLoading.length) {
  void Promise.race([
    Promise.allSettled(firstScreenLoading),
    new Promise(resolve => window.setTimeout(resolve, FIRST_SCREEN_WAIT_MS)),
  ]).then(renderApp)
} else {
  renderApp()
}

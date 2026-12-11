import { Component, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { loadPieceArt, pieceArtNow } from './components/pieceArt'
import { loadPersistedSettings } from './engine/appSettings'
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
 * How long the first render waits for a chosen piece set. The set is a small
 * chunk the service worker keeps, so this is a few milliseconds on any visit
 * after the one that chose it; past this, the board starts with the standard
 * pieces and changes over when the set arrives.
 */
const PIECE_SET_WAIT_MS = 1500

/**
 * Null when nothing need be waited for: the standard set, which is part of
 * the board, or a set already in memory.
 */
function chosenPieceSetLoading(): Promise<unknown> | null {
  const id = loadPersistedSettings().pieceSetId
  if (pieceArtNow(id) !== undefined) return null
  return Promise.race([loadPieceArt(id), new Promise(resolve => window.setTimeout(resolve, PIECE_SET_WAIT_MS))])
}

function renderApp() {
  createRoot(document.getElementById('root')!).render(
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>,
  )
}

// A reader who chose another set should not see the standard pieces first.
const pieceSetLoading = chosenPieceSetLoading()
if (pieceSetLoading) void pieceSetLoading.then(renderApp)
else renderApp()

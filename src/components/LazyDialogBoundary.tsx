import { Component, type ReactNode } from 'react'
import './LazyDialogBoundary.css'

type Props = {
  children: ReactNode
  onError?: () => void
  /** What to say when the chunk fails. A lazily loaded panel says its own name. */
  message?: string
}

type State = { failed: boolean }

/**
 * Every dialog here is a lazily loaded chunk and they share one `Suspense`.
 * Suspense does not catch errors, so a chunk that fails to fetch reaches the
 * app-level boundary in `main.tsx` and replaces the whole app — board, move
 * list, engine panel — because a dialog could not load.
 *
 * This is ordinary, not exotic: a tab left open across a deploy requests chunk
 * filenames the deploy removed, so its first dialog after a release fails.
 *
 * Notify the owner so it can release the modal's inert background and report
 * the failure. The owner keys this boundary by the open dialog: a failed chunk
 * must not prevent another, healthy dialog from rendering.
 */
export class LazyDialogBoundary extends Component<Props, State> {
  state: State = { failed: false }

  static getDerivedStateFromError(): State {
    return { failed: true }
  }

  componentDidCatch(error: unknown) {
    console.warn('Dialog chunk failed to load; the rest of the app is unaffected.', error)
    this.props.onError?.()
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div className="dialog-chunk-error" role="alert">
        {this.props.message ?? 'That dialog could not be loaded. Reload the page to get it back — the game on the board is unaffected.'}
      </div>
    )
  }
}

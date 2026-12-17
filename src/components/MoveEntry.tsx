import { useId, useMemo, useRef, useState } from 'react'
import type { Move } from 'chess.js'
import { moveEntryExplanation, parseMoveEntry } from '../engine/moveEntry'
import { isCompositionKey, isPlainShortcut } from './shortcutKeys'
import './MoveEntry.css'

export function MoveEntry({ fen, onMove, disabled = false, disabledReason = 'The board is not taking moves right now.', browsingHistory = false }: {
  fen: string
  onMove: (move: Move) => boolean
  disabled?: boolean
  disabledReason?: string
  browsingHistory?: boolean
}) {
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  const blackToMove = fen.split(' ')[1] === 'b'
  const examples = blackToMove ? 'e5, Nf6 or e7e5' : 'e4, Nf3 or e2e4'
  const promotionSquare = blackToMove ? 'a1' : 'a8'
  const promotionUci = blackToMove ? 'a2a1n' : 'a7a8n'
  // Keep the input mounted and focused between moves; a draft belongs only to
  // the position it was typed for, so navigation cannot submit a stale move.
  const [draft, setDraft] = useState({ fen, text: '', error: '' })
  const text = draft.fen === fen ? draft.text : ''
  const error = draft.fen === fen ? draft.error : ''
  // Preview only a complete, unambiguous move the player has already typed.
  // The preview and submission use the same parser and current position.
  const move = useMemo(() => disabled || text.trim().length < 2 ? null : parseMoveEntry(fen, text), [disabled, fen, text])
  return (
    <details className="move-entry">
      <summary>Enter a move by name</summary>
      <form onKeyDown={event => {
        if (event.key === 'Escape' && text && isPlainShortcut(event) && !isCompositionKey(event.nativeEvent)) {
          event.preventDefault()
          event.stopPropagation()
          setDraft({ fen, text: '', error: '' })
          input.current?.focus()
          return
        }
        // A repeated submission of a refused draft must not spend another drill attempt.
        if (event.key === 'Enter' && (event.repeat || isCompositionKey(event.nativeEvent))) event.preventDefault()
      }} onSubmit={event => {
        event.preventDefault()
        if (disabled || !text.trim()) return
        // The submit button can be disabled by a successful move. Keep the
        // next move or correction in this field rather than handing focus away.
        input.current?.focus()
        if (!move) {
          setDraft({ fen, text, error: moveEntryExplanation(fen, text)
            ?? `That move is not legal here. Use ${examples}; include the piece for promotion, such as ${promotionSquare}=N.` })
          return
        }
        const played = onMove(move)
        setDraft({ fen, text: played ? '' : text, error: played ? '' : 'That move does not match this exercise. Try again.' })
      }}>
        <div className="move-entry-caption">
          <label htmlFor={id}>Move for {blackToMove ? 'Black' : 'White'}</label>
          <span className="move-entry-preview" aria-live="polite" aria-atomic="true">
            {move && !error && (
              <>
                <strong>{move.san}</strong>{' '}
                {move.from} <span aria-hidden="true">→</span><span className="visually-hidden">to</span> {move.to}
              </>
            )}
          </span>
        </div>
        <div className="move-entry-row">
          <input id={id} ref={input} value={text} placeholder={examples} maxLength={16}
            autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} enterKeyHint="go"
            // Read-only rather than disabled: a disabled field drops focus, and in
            // a game it is disabled for every one of the opponent's moves.
            readOnly={disabled} aria-disabled={disabled || undefined}
            aria-describedby={`${id}-help${disabled ? ` ${id}-unavailable` : ''}${error ? ` ${id}-error` : ''}`} aria-invalid={Boolean(error)}
            onChange={event => setDraft({ fen, text: event.target.value, error: '' })} />
          {/* A dead button says why, like every other one here. Empty is the
              ordinary case -- the reader has opened the field and not typed
              yet -- and "the board is not taking moves" is the other. */}
          <button
            className={move && !error ? 'btn-primary' : undefined}
            type="submit"
            disabled={disabled || !text.trim()}
            title={disabled
              ? disabledReason
              : !text.trim()
                ? `Type a move first, such as ${examples}.`
                : 'Play this move on the board'}
          >
            Play move
          </button>
        </div>
        {error && <p id={`${id}-error`} className="error-copy" role="alert">{error}</p>}
        {disabled && <p id={`${id}-unavailable`} role="status">{disabledReason}</p>}
        <p id={`${id}-help`} className="move-entry-help">
          {browsingHistory && !disabled ? 'Viewing an earlier move — entering a move here plays from this position. ' : ''}
          Press <kbd>Enter</kbd> to play or <kbd>Esc</kbd> to clear.
          {' '}Castle with <strong>O-O</strong>. Promote with {promotionSquare}=Q or {promotionUci}.
        </p>
      </form>
    </details>
  )
}

import { useId, useState } from 'react'
import { parsePlayerNames } from '../engine/deckSides'

type Props = {
  names: readonly string[]
  onChange: (names: string[]) => void
}

/**
 * The names the reader plays under, which tell a review whose costly moves go
 * to the mistake deck. Filled in by answering "Which side were you?" after a
 * review, and edited here: a name picked by mistake must be easy to take back.
 * Typed freely and read when the field is left, so a comma in progress is not
 * tidied away under the cursor.
 */
export function PlayerNamesField({ names, onChange }: Props) {
  const inputId = useId()
  const helpId = useId()
  const joined = names.join(', ')
  const [draft, setDraft] = useState<string | null>(null)
  const commit = () => {
    if (draft === null) return
    const next = parsePlayerNames(draft)
    setDraft(null)
    if (next.join('\n') !== names.join('\n')) onChange(next)
  }
  return (
    <div className="player-names-row">
      <label className="board-theme-label" htmlFor={inputId}>Your names</label>
      <input
        id={inputId}
        type="text"
        value={draft ?? joined}
        placeholder="Names you play under"
        aria-describedby={helpId}
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
        onChange={event => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={event => {
          if (event.key === 'Enter') {
            event.preventDefault()
            commit()
          }
        }}
      />
      <p id={helpId} className="panel-copy small">
        A review puts these players’ mistakes in your deck. Separate names with commas.
      </p>
    </div>
  )
}

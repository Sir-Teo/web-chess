import { useEffect, useState } from 'react'
import type { BoardTheme } from '../engine/boardThemes'
import { PIECE_SETS, pieceSetById } from '../engine/pieceSets'
import { PIECE_SET_LOADERS, loadPieceArt, pieceArtNow, pieceImage, type PieceArt } from './pieceArt'

type Props = {
  value: string
  onChange: (id: string) => void
  /** The board's colours, so each set is shown on the squares it will sit on. */
  theme: BoardTheme
}

const loadedNow = () => Object.fromEntries(Object.keys(PIECE_SET_LOADERS).map(id => [id, pieceArtNow(id)]))

/**
 * Settings → Pieces. Each set is shown by its two knights, the piece that
 * differs most between sets; the sets themselves are fetched when Settings
 * opens, which is the only time anyone looks at them side by side.
 */
export function PieceSetPicker({ value, onChange, theme }: Props) {
  const [arts, setArts] = useState<Record<string, PieceArt | null | undefined>>(loadedNow)
  useEffect(() => {
    let current = true
    for (const id of Object.keys(PIECE_SET_LOADERS)) {
      if (pieceArtNow(id) !== undefined) continue
      void loadPieceArt(id).then(art => {
        if (current) setArts(previous => ({ ...previous, [id]: art }))
      })
    }
    return () => {
      current = false
    }
  }, [])
  const chosen = pieceSetById(value)
  return (
    <div className="board-theme-row">
      <span className="board-theme-label" id="piece-set-label">Pieces</span>
      <div className="board-theme-swatches" role="group" aria-labelledby="piece-set-label">
        {PIECE_SETS.map(set => {
          const art = set.credit ? arts[set.id] : null
          return (
            <button
              key={set.id}
              type="button"
              className={`board-theme-swatch ${value === set.id ? 'selected' : ''}`}
              aria-pressed={value === set.id}
              aria-label={`${set.label} pieces`}
              title={set.label}
              onClick={() => onChange(set.id)}
            >
              <span className="board-theme-chip piece-set-chip" aria-hidden="true">
                <span style={{ background: theme.light }}>{art !== undefined && pieceImage(art, 'wN')}</span>
                <span style={{ background: theme.dark }}>{art !== undefined && pieceImage(art, 'bN')}</span>
              </span>
              <span className="board-theme-name">{set.label}</span>
            </button>
          )
        })}
      </div>
      {chosen.credit && (
        <p className="piece-set-credit">
          {chosen.label} pieces by {chosen.credit.author},{' '}
          <a href={`${import.meta.env.BASE_URL}${chosen.credit.licenceUrl}`} target="_blank" rel="noopener noreferrer">
            {chosen.credit.licence}
          </a>
        </p>
      )}
    </div>
  )
}

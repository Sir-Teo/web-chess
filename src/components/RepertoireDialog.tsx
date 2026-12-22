import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import type { BoardTheme } from '../engine/boardThemes'
import type { DeckAttempt } from '../engine/deckSession'
import type { StoredDeck } from '../engine/deckStorage'
import { downloadFile } from '../engine/fileHandoff'
import { deckQueue } from '../engine/mistakeDeck'
import {
  fenAlong, pathText, positionAt, rankedDepartures, repertoireId, type RepertoireData, type RepertoireMove, type Side,
} from '../engine/repertoire'
import { chooseMove, clearSide, forgetChoice, openRepertoire, type RepertoireState } from '../engine/repertoireActions'
import { repertoirePgn } from '../engine/repertoirePgn'
import { useModalFocus } from '../hooks/useModalFocus'
import { errorText, plural } from './countText'
import { IconBooks } from './icons'
import { PracticeBoard } from './PracticeBoard'
import { RepertoireAdd } from './RepertoireAdd'
import { scoreText, sideName, strayMove, yourMoveText } from './repertoireText'
import type { PieceImages } from './standardPieces'
import './NewGameDialog.css'
import './BulkReviewDialog.css'
import './DeckDialog.css'
import './RepertoireDialog.css'

/** The side and position to open the repertoire at. */
export type RepertoireTarget = { side: Side; path: readonly string[] }

type Props = {
  target: RepertoireTarget
  onClose: () => void
  playerNames: readonly string[]
  onRememberName: (name: string) => void
  /** Called after every change, so the first screen and the backup follow. */
  onChanged: (deck: StoredDeck, repertoire: RepertoireData) => void
  onPractise: () => void
  theme: BoardTheme
  pieces?: PieceImages
}

const DEPARTURES_SHOWN = 5

/**
 * Your repertoire: the moves you play, read from your own games, as a tree to
 * walk on a board. Any of your moves can be changed, a position can be taken
 * out, and the places you leave it most are one press away.
 */
export function RepertoireDialog({ target, onClose, playerNames, onRememberName, onChanged, onPractise, theme, pieces }: Props) {
  const panelRef = useRef<HTMLDivElement>(null)
  const titleId = useId()
  const departuresId = useId()
  const [state, setState] = useState<RepertoireState | null>(null)
  const [openedAt, setOpenedAt] = useState(0)
  const [side, setSide] = useState<Side>(target.side)
  const [path, setPath] = useState<readonly string[]>(target.path)
  const [adding, setAdding] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [clearing, setClearing] = useState(false)

  useModalFocus(true, panelRef, onClose)

  useEffect(() => {
    let gone = false
    openRepertoire().then(loaded => {
      if (gone) return
      setState(loaded)
      setOpenedAt(Date.now())
    }, reason => { if (!gone) setError(errorText(reason, 'Your repertoire could not be opened.')) })
    return () => { gone = true }
  }, [])

  const changed = useCallback((next: RepertoireState) => {
    setState(next)
    setOpenedAt(Date.now())
    onChanged(next.deck, next.data)
  }, [onChanged])

  const change = async (work: () => Promise<RepertoireState>, done: string) => {
    if (saving) return
    setSaving(true)
    setError(null)
    try {
      changed(await work())
      setMessage(done)
    } catch (reason) {
      setError(errorText(reason, 'That change could not be saved.'))
    } finally {
      setSaving(false)
    }
  }

  const goTo = (next: readonly string[], nextSide = side) => {
    setSide(nextSide)
    setPath(next)
    setMessage(null)
    setClearing(false)
  }

  const repertoire = state?.repertoire ?? null
  const departures = useMemo(() => repertoire ? rankedDepartures(repertoire, side) : [], [repertoire, side])
  const empty = state !== null && state.data.lines.length === 0 && state.data.book.length === 0 && state.data.choices.length === 0
  const sideLines = state ? state.data.lines.filter(line => line.side === side).length + state.data.book.filter(line => line.side === side).length : 0
  const sideEmpty = sideLines === 0 && !state?.data.choices.some(choice => choice.uci && choice.id.startsWith(`${side}|`))
  const due = useMemo(() => {
    if (!state) return 0
    const queue = deckQueue(state.deck.cards, openedAt)
    return queue.due.length + queue.fresh.length
  }, [openedAt, state])

  const fen = fenAlong(path)
  const position = repertoire ? positionAt(repertoire, side, fen) : undefined
  const yourTurn = fen.split(' ')[1] === side
  const last = path.at(-1)
  const beforeLast = path.slice(0, -1)
  const fenBefore = last ? fenAlong(beforeLast) : undefined
  const stray = repertoire ? strayMove(repertoire, side, fenBefore, last) : null
  const lastSan = last ? pathText(path).split(' ').at(-1)! : ''
  const chosenHere = state?.data.choices.find(choice => choice.id === repertoireId(side, fen))
  const showsAdd = state !== null && (adding || empty)

  const step = (move: DeckAttempt | null) => {
    if (move) goTo([...path, move.uci])
    else setMessage('That move is not legal here.')
  }
  const take = (at: readonly string[], uci: string, san: string) =>
    void change(() => chooseMove(side, at, uci), `${san} is your move there now. It joins your daily practice.`)

  const exportSide = () => {
    const pgn = repertoire && repertoirePgn(repertoire, side)
    if (!pgn) { setMessage(`There is no ${sideName(side)} move to export yet.`); return }
    try {
      downloadFile(new Blob([pgn], { type: 'application/x-chess-pgn;charset=utf-8' }), `web-chess-repertoire-${sideName(side).toLowerCase()}.pgn`)
      setMessage(`Exported your ${sideName(side)} repertoire.`)
    } catch (reason) {
      setError(errorText(reason, 'The PGN could not be downloaded.'))
    }
  }

  const moveRow = (move: RepertoireMove) => {
    const details = [
      move.games > 0 ? plural(move.games, 'game') : 'not played yet', scoreText(move),
      move.costly && 'a review found better',
    ].filter(Boolean).join(' · ')
    const isYours = yourTurn && move.accepted
    return (
      <li key={move.uci} className={isYours ? 'repertoire-yours' : undefined}>
        <button type="button" className="repertoire-move" onClick={() => goTo([...path, move.uci])}>
          <span className="repertoire-san">{move.san}</span>
          <span className="repertoire-detail">{isYours && <strong>Your move · </strong>}{details}</span>
        </button>
        {yourTurn && move.uci !== position?.choice?.uci && (
          <button type="button" className="btn-cancel" disabled={saving} aria-label={`Make ${move.san} my move`}
            onClick={() => take(path, move.uci, move.san)}>Make mine</button>
        )}
      </li>
    )
  }

  return (
    <div className="dialog-backdrop" onClick={onClose}>
      <div ref={panelRef} className="dialog-panel repertoire-dialog" role="dialog" aria-modal="true" aria-labelledby={titleId}
        onClick={event => event.stopPropagation()}>
        <header className="dialog-header">
          <span className="dialog-icon"><IconBooks /></span>
          <div className="bulk-heading">
            <h2 id={titleId}>Your openings</h2>
            {state && !empty && (
              <p className="bulk-count">{plural(state.repertoire.games.w, 'game')} as White · {plural(state.repertoire.games.b, 'game')} as Black</p>
            )}
          </div>
        </header>

        <div className="dialog-body">
          {error && <p className="dialog-error" role="alert">{error}</p>}
          {!state && !error && <p className="bulk-state" role="status">Opening your repertoire…</p>}
          {empty && (
            <p className="bulk-lede">
              See the opening moves you play, read from your own games. When a game leaves them, its review says where,
              and that move joins your daily practice.
            </p>
          )}
          {state && !empty && (
            <div className="archive-source-row repertoire-sides" role="group" aria-label="Side">
              {(['w', 'b'] as const).map(item => (
                <button key={item} type="button" className={`archive-source-btn ${side === item ? 'selected' : ''}`} aria-pressed={side === item}
                  onClick={() => goTo([], item)}>As {sideName(item)}</button>
              ))}
            </div>
          )}
          {message && <p className="bulk-message" role="status">{message}</p>}
          {showsAdd && (
            <RepertoireAdd side={side} playerNames={playerNames} onRememberName={onRememberName}
              onAdded={(next, text) => {
                changed(next)
                setAdding(false)
                const { w, b } = next.repertoire.games
                // The side the new games are on, when the one on screen has none.
                if (side === 'w' ? !w && b : !b && w) setSide(side === 'w' ? 'b' : 'w')
                setPath([])
                setMessage(text)
              }} />
          )}

          {state && !showsAdd && (
            <div className="repertoire-walk">
              <div className="repertoire-board">
                <PracticeBoard key={`${side}:${path.join(' ')}`} label="Repertoire board" position={fen} side={side} theme={theme} pieces={pieces} enabled
                  highlighted={last ? [last.slice(0, 2), last.slice(2, 4)] : []} onMove={step} />
              </div>
              <div className="repertoire-lines">
                <div className="repertoire-path">
                  <button type="button" className="btn-cancel" disabled={!path.length} onClick={() => goTo([])}>Start</button>
                  <button type="button" className="btn-cancel" disabled={!path.length} onClick={() => goTo(beforeLast)}>Back</button>
                  <p data-testid="repertoire-path">{path.length ? pathText(path) : 'The starting position'}</p>
                </div>
                {stray && last && (
                  <p className="repertoire-note">
                    {stray.position?.choice ? `Your move there is ${stray.position.choice.san}, not ${lastSan}.` : `${lastSan} is not in your repertoire.`}{' '}
                    <button type="button" className="btn-cancel" disabled={saving} onClick={() => take(beforeLast, last, lastSan)}>Make {lastSan} my move</button>
                  </p>
                )}
                <p className="repertoire-note" data-testid="repertoire-position">
                  {sideEmpty && !path.length ? `No games as ${sideName(side)} yet. Add some, or play your moves on the board.`
                    : yourTurn ? (position ? yourMoveText(position) : 'You have no move here yet. Play one on the board to choose it.')
                      : position?.moves.length ? 'What your opponents play:' : 'None of your games went further.'}
                </p>
                {position && position.moves.length > 0 && (
                  <ul className="repertoire-moves" aria-label={yourTurn ? 'Your moves here' : 'Replies you have met'}>{position.moves.map(moveRow)}</ul>
                )}
                {yourTurn && (chosenHere || position?.choice) && (
                  <div className="repertoire-row">
                    {chosenHere && (
                      <button type="button" className="btn-cancel" disabled={saving}
                        onClick={() => void change(() => forgetChoice(side, path), 'This position follows your games again.')}>Use my games’ move</button>
                    )}
                    {position?.choice && (
                      <button type="button" className="btn-cancel" disabled={saving}
                        onClick={() => void change(() => chooseMove(side, path, null), 'This position is out of your repertoire. It will not be asked.')}>Take out</button>
                    )}
                  </div>
                )}
              </div>
              {departures.length > 0 && (
                <section className="repertoire-departures" aria-labelledby={departuresId}>
                  <h3 id={departuresId}>Where you leave it most</h3>
                  <ul className="repertoire-moves">
                    {departures.slice(0, DEPARTURES_SHOWN).map(item => (
                      <li key={item.id}>
                        <button type="button" className="repertoire-move" onClick={() => goTo(item.path)}>
                          <span className="repertoire-san">{pathText(item.path) || 'Your first move'}</span>
                          <span className="repertoire-detail">Your move: {item.choice!.san} · left {item.left} of {plural(item.games, 'time')}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
              {!sideEmpty && (
                <div className="repertoire-row repertoire-clear">
                  {clearing ? (
                    <>
                      <p>Remove every {sideName(side)} game, line and choice from your repertoire? Your saved games stay.</p>
                      <button type="button" className="btn-cancel" onClick={() => setClearing(false)}>Keep</button>
                      <button type="button" className="btn-cancel" disabled={saving}
                        onClick={() => { setClearing(false); setPath([]); void change(() => clearSide(side), `Your ${sideName(side)} repertoire is empty.`) }}>Remove</button>
                    </>
                  ) : <button type="button" className="deck-remove" onClick={() => setClearing(true)}>Clear {sideName(side)}…</button>}
                </div>
              )}
            </div>
          )}
        </div>

        <footer className="dialog-actions bulk-actions">
          {state && !empty && !showsAdd && (
            <>
              <button type="button" className="btn-cancel" onClick={() => { setMessage(null); setAdding(true) }}>Add games or lines</button>
              <button type="button" className="btn-cancel" onClick={exportSide}>Export PGN</button>
            </>
          )}
          {adding && !empty && <button type="button" className="btn-cancel" onClick={() => setAdding(false)}>Back to your moves</button>}
          <span className="bulk-actions-spacer" />
          <button type="button" className="btn-cancel" onClick={onClose}>Close</button>
          {!showsAdd && due > 0 && <button type="button" className="btn-start" onClick={onPractise}>Practise · {due} due</button>}
        </footer>
      </div>
    </div>
  )
}

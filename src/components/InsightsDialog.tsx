import { useEffect, useId, useMemo, useRef, useState } from 'react'
import type { BoardTheme } from '../engine/boardThemes'
import { piecesFromFen } from '../engine/fenPieces'
import { loadDeck } from '../engine/deckStorage'
import type { DeckCard } from '../engine/mistakeDeck'
import { selectExercises, focusMoves, type PlayOutRequest } from '../engine/playOut'
import { getPhaseLabel } from '../engine/gamePhase'
import type { InsightMoveRef } from '../engine/insights'
import { insightsFor, loadInsightsSource, playersOf, type InsightsResult, type InsightsSource } from '../engine/insightsBrowser'
import { pathText, rankedDepartures, type RepertoirePosition } from '../engine/repertoire'
import { openRepertoire } from '../engine/repertoireActions'
import { formatAccuracyValue } from '../engine/panelReadings'
import type { PieceCode } from '../engine/pieceSets'
import { useModalFocus } from '../hooks/useModalFocus'
import { errorText, plural } from './countText'
import { IconTrendingUp } from './icons'
import { clockText, FEW_GAMES, leftOutText, openingRecordText, recordText, weakestText } from './insightsText'
import { pieceImage, type PieceArt } from './pieceArt'
import type { RepertoireTarget } from './RepertoireDialog'
import { sideName } from './repertoireText'
import './NewGameDialog.css'
import './BulkReviewDialog.css'
import './InsightsDialog.css'

type Props = {
  open: boolean
  onClose: () => void
  /** Names the reader has said are theirs: whose side of each game is read. */
  playerNames: readonly string[]
  onRememberName: (name: string) => void
  /** Open a saved review on the board; with a ply, at the position before that move. */
  onOpenGame: (reviewId: string, ply?: number) => Promise<void>
  /** No saved reviews yet: go and make some. */
  onReviewGames: () => void
  onPlayOut: (request: PlayOutRequest) => void
  onOpenRepertoire: (target: RepertoireTarget) => void
  art: PieceArt | null
  theme: BoardTheme
}

/** Openings shown before "and N more". */
const OPENINGS_SHOWN = 8
/** Repeated positions shown. */
const REPEATS_SHOWN = 5

const sameName = (a: string, b: string) => a.localeCompare(b, undefined, { sensitivity: 'accent' }) === 0

/** The position as a picture, from the side to move: the board you stood at. */
function PositionThumbnail({ fen, art, theme }: { fen: string; art: PieceArt | null; theme: BoardTheme }) {
  const pieces = piecesFromFen(fen)
  const flipped = fen.split(' ')[1] === 'b'
  const squares = []
  for (let index = 0; index < 64; index += 1) {
    const row = Math.floor(index / 8)
    const column = index % 8
    const file = flipped ? 7 - column : column
    const rank = flipped ? row + 1 : 8 - row
    const square = `${'abcdefgh'[file]}${rank}`
    const piece = pieces[square] as PieceCode | undefined
    squares.push(
      <span key={square} style={{ background: (file + rank) % 2 === 1 ? theme.dark : theme.light }}>
        {piece && pieceImage(art, piece)}
      </span>,
    )
  }
  return <div className="insights-thumb" aria-hidden="true">{squares}</div>
}

/**
 * Insights: what your reviewed games say about your play, taken together.
 * Read from saved reviews on this device, including accuracy by phase,
 * how your openings go, the positions you have gone wrong in more than once,
 * and whether the clock is behind your costly moves. Every line opens the
 * game it is about, at the position it is about.
 */
export function InsightsDialog({ open, onClose, playerNames, onRememberName, onOpenGame, onReviewGames, onPlayOut, onOpenRepertoire, art, theme }: Props) {
  const panelRef = useRef<HTMLDivElement>(null)
  const titleId = useId()
  const askId = useId()
  const phasesId = useId()
  const openingsId = useId()
  const leavingId = useId()
  const repeatsId = useId()
  const clockId = useId()
  const [{ cards, readAt }, setDeck] = useState<{ cards: DeckCard[]; readAt: number }>({ cards: [], readAt: 0 })
  const ids = useMemo(() => new Set(cards.map(card => card.id)), [cards])
  const [source, setSource] = useState<InsightsSource | null>(null)
  const [read, setRead] = useState<{ names: readonly string[]; result: InsightsResult } | null>(null)
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)
  const [error, setError] = useState<string | null>(null)
  /** "Add a name" asked for the question over the insights. */
  const [adding, setAdding] = useState(false)
  const [chosen, setChosen] = useState('')
  const [opening, setOpening] = useState<string | null>(null)
  const [departures, setDepartures] = useState<RepertoirePosition[]>([])

  useModalFocus(open, panelRef, onClose)

  // Read every time the dialog opens: a review saved since must count.
  useEffect(() => {
    if (!open) return
    const controller = new AbortController()
    loadDeck().then(deck => {
      if (!controller.signal.aborted) setDeck({ cards: deck.cards, readAt: Date.now() })
    }).catch(() => {})
    openRepertoire().then(({ repertoire }) => {
      if (!controller.signal.aborted) setDepartures(rankedDepartures(repertoire))
    }).catch(() => {})
    loadInsightsSource({ signal: controller.signal })
      .then(setSource, reason => {
        if (!controller.signal.aborted) setError(errorText(reason, 'Your saved reviews could not be read.'))
      })
    return () => controller.abort()
  }, [open])

  useEffect(() => {
    if (!source || !playerNames.length) return
    const controller = new AbortController()
    insightsFor(source, playerNames, {
      signal: controller.signal,
      onProgress: (done, total) => setProgress({ done, total }),
    }).then(result => {
      setRead({ names: playerNames, result })
      setProgress(null)
      setError(null)
    }, reason => {
      if (!controller.signal.aborted) setError(errorText(reason, 'Your saved reviews could not be read.'))
    })
    return () => controller.abort()
  }, [playerNames, source])

  const players = useMemo(() => source ? playersOf(source) : [], [source])

  if (!open) return null

  // A result for names that have since changed is not shown as theirs.
  const result = read && read.names === playerNames ? read.result : null
  const insights = result?.insights ?? null
  const noReviews = source !== null && source.reviews.length === 0
  const asking = Boolean(source && !noReviews && (adding || !playerNames.length || (insights && insights.games === 0)))
  const choices = players.filter(player => !playerNames.some(name => sameName(name, player.name))).slice(0, 8)
  // Asked for the first time, the player in the most games is most likely the reader, as the background list assumes.
  const picked = chosen || (!playerNames.length && !adding ? choices[0]?.name ?? '' : '')
  const chosenValid = choices.some(player => player.name === picked)

  const practise = (title: string, include: Parameters<typeof focusMoves>[2]) => {
    const moves = focusMoves(result?.games ?? [], ids, include)
    const count = moves.length ? selectExercises(cards, readAt, moves).length : 0
    return count ? <button type="button" className="btn-cancel insights-train"
      onClick={() => onPlayOut({ kind: 'focus', title, moves })}>
      Play it out · {title} · {plural(count, 'position')}
    </button> : null
  }

  const openGame = (reviewId: string, ply?: number) => {
    setError(null)
    onOpenGame(reviewId, ply).catch(reason => setError(errorText(reason, 'That review could not be opened.')))
  }

  const submitName = (event: { preventDefault: () => void }) => {
    event.preventDefault()
    if (!chosenValid) return
    onRememberName(picked)
    setChosen('')
    setAdding(false)
  }

  const moveButton = (move: InsightMoveRef) => (
    <button type="button" className="insights-move" onClick={() => openGame(move.reviewId, move.ply)}
      aria-label={`Open ${move.moveLabel}, ${move.label === 'inaccuracy' ? 'an' : 'a'} ${move.label}, in ${move.title}`}>
      <span className="insights-move-san">{move.moveLabel}</span>
      <span className={`insights-move-label insights-${move.label}`}>{move.label}</span>
      <span className="insights-move-game">{move.title}</span>
    </button>
  )

  let askLede = 'Insights read your side of each game. Which player is you?'
  if (adding) askLede = 'Games you played under another name count too. Which other player is you?'
  else if (playerNames.length) {
    askLede = `None of your saved reviews has ${playerNames.length === 1 ? playerNames[0] : 'any of your names'} as a player. Which player is you?`
  }

  const weakest = insights ? weakestText(insights) : null
  const clock = insights ? clockText(insights.clock) : null
  const leftOut = result && source ? leftOutText(insights!.notYours, source.unreadable + result.unreadable) : []
  const showInsights = Boolean(insights && insights.games > 0 && !asking)

  // Read from the repertoire, which needs no saved review.
  const leaving = departures.length > 0 && (
    <section className="insights-section" aria-labelledby={leavingId}>
      <h3 id={leavingId}>Where you leave your repertoire</h3>
      <ul className="insights-moves" data-testid="insights-departures">
        {departures.slice(0, REPEATS_SHOWN).map(position => (
          <li key={position.id}>
            <button type="button" className="insights-move" onClick={() => onOpenRepertoire({ side: position.side, path: position.path })}>
              <span className="insights-move-san">{pathText(position.path) || 'Your first move'}</span>
              <span className="insights-move-game">
                As {sideName(position.side)}, your move is {position.choice!.san}. Left in {position.left} of {plural(position.games, 'game')}.
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )

  return (
    <div className="dialog-backdrop" onClick={onClose}>
      <div
        ref={panelRef}
        className="dialog-panel insights-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={event => event.stopPropagation()}
      >
        <header className="dialog-header">
          <span className="dialog-icon"><IconTrendingUp /></span>
          <div className="bulk-heading">
            <h2 id={titleId}>Insights from your games</h2>
            {showInsights && insights && (
              <p className="bulk-count">
                {plural(insights.games, 'game')} · {recordText(insights.record)}
                {insights.accuracy !== null && <> · accuracy {formatAccuracyValue(insights.accuracy)}</>}
              </p>
            )}
          </div>
        </header>

        <div className="dialog-body">
          {error && <p className="dialog-error" role="alert">{error}</p>}

          {!source && !error && <p className="bulk-state" role="status">Reading your saved reviews…</p>}
          {progress && !error && progress.total > 0 && progress.done < progress.total && (
            <p className="bulk-state" role="status">Reading {progress.done} of {plural(progress.total, 'review')}…</p>
          )}

          {noReviews && (
            <p className="bulk-lede">
              Insights come from games you have reviewed. Review your recent games and they will show here:
              where your games go wrong, how your openings go, and the positions you keep getting wrong.
            </p>
          )}

          {source && !showInsights && !asking && !progress && leaving}

          {asking && (
            <form id={askId} className="bulk-ask" onSubmit={submitName}>
              <fieldset>
                <legend>Which player is you?</legend>
                <p className="bulk-lede">{askLede}</p>
                {choices.map(player => (
                  <label key={player.name} className="bulk-player">
                    <input type="radio" name="insights-player" value={player.name} checked={picked === player.name}
                      onChange={() => setChosen(player.name)} />
                    <span>{player.name}</span>
                    <span className="bulk-player-games">{plural(player.games, 'game')}</span>
                  </label>
                ))}
                {!choices.length && <p className="bulk-message">Every player in your saved reviews is already one of your names.</p>}
                <p className="archive-hint">Your names are kept in Settings, under Your names.</p>
              </fieldset>
            </form>
          )}

          {showInsights && insights && (
            <>
              {insights.games < FEW_GAMES && (
                <p className="bulk-message">
                  A first look, from {plural(insights.games, 'game')}. Patterns firm up over twenty games or so.
                </p>
              )}

              <section className="insights-section" aria-labelledby={phasesId}>
                <h3 id={phasesId}>Where your games go wrong</h3>
                {weakest && <p className="insights-lead">{weakest}</p>}
                <ul className="insights-phases">
                  {insights.phases.map(phase => (
                    <li key={phase.phase} className={phase.phase === insights.weakest ? 'insights-weakest' : undefined}>
                      <div className="insights-phase-row">
                        <span className="insights-phase-name">{getPhaseLabel(phase.phase)}</span>
                        <span className="insights-phase-accuracy">accuracy {formatAccuracyValue(phase.accuracy)}</span>
                        <span className="insights-phase-costly">{plural(phase.costly, 'costly move')} in {plural(phase.moves, 'move')}</span>
                      </div>
                      {practise(getPhaseLabel(phase.phase), move => move.phase === phase.phase)}
                      {phase.phase === insights.weakest && phase.examples.length > 0 && (
                        <ul className="insights-moves" aria-label={`Your costliest ${getPhaseLabel(phase.phase).toLowerCase()} moves`}>
                          {phase.examples.map(move => <li key={`${move.reviewId}:${move.ply}`}>{moveButton(move)}</li>)}
                        </ul>
                      )}
                    </li>
                  ))}
                </ul>
              </section>

              <section className="insights-section" aria-labelledby={openingsId}>
                <h3 id={openingsId}>Your openings</h3>
                {insights.openings.length === 0
                  ? <p className="bulk-message">The opening names are not on this device yet, so games are not grouped by opening.</p>
                  : (
                    <ul className="insights-openings">
                      {insights.openings.slice(0, OPENINGS_SHOWN).map(entry => {
                        const expanded = opening === entry.family
                        return (
                          <li key={entry.family}>
                            <button type="button" className="insights-opening" aria-expanded={expanded}
                              onClick={() => setOpening(expanded ? null : entry.family)}>
                              <span className="insights-opening-name">{entry.family} <span className="insights-eco">{entry.eco}</span></span>
                              <span className="insights-opening-numbers">
                                {plural(entry.games, 'game')} · {openingRecordText(entry)}
                                {entry.accuracy !== null && <> · accuracy {formatAccuracyValue(entry.accuracy)}</>}
                              </span>
                            </button>
                            {expanded && practise(entry.family, (_move, game) => game.opening?.family === entry.family)}
                            {expanded && (
                              <ul className="insights-opening-games">
                                {entry.list.map(game => (
                                  <li key={game.reviewId}>
                                    <span>{game.title}{game.result && <span className="insights-result"> · {game.result}</span>}</span>
                                    <button type="button" className="btn-cancel bulk-open" onClick={() => openGame(game.reviewId)}
                                      aria-label={`Open the review of ${game.title}`}>
                                      Open
                                    </button>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </li>
                        )
                      })}
                    </ul>
                  )}
                {insights.openings.length > OPENINGS_SHOWN && (
                  <p className="bulk-message">and {plural(insights.openings.length - OPENINGS_SHOWN, 'other opening')}.</p>
                )}
              </section>

              {leaving}

              <section className="insights-section" aria-labelledby={repeatsId}>
                <h3 id={repeatsId}>Positions you got wrong more than once</h3>
                {insights.repeats.length === 0
                  ? <p className="bulk-message">No position has gone wrong for you twice yet.</p>
                  : (
                    <ul className="insights-repeats">
                      {insights.repeats.slice(0, REPEATS_SHOWN).map(entry => (
                        <li key={entry.key} className="insights-repeat">
                          <PositionThumbnail fen={entry.fen} art={art} theme={theme} />
                          <div className="insights-repeat-text">
                            <p>You went wrong here in {plural(entry.games, 'game')}.</p>
                            <ul className="insights-moves">
                              {entry.moves.map(move => <li key={`${move.reviewId}:${move.ply}`}>{moveButton(move)}</li>)}
                            </ul>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
              </section>

              <section className="insights-section" aria-labelledby={clockId}>
                <h3 id={clockId}>The clock</h3>
                {!clock
                  ? <p className="bulk-message">None of these games recorded the clock.</p>
                  : (
                    <>
                      {clock.verdict && <p className="insights-lead">{clock.verdict}</p>}
                      {practise('Short of time', move => move.lowClock === true)}
                      <dl className="insights-clock">
                        {clock.low && <><dt>Short of time</dt><dd>{clock.low}</dd></>}
                        {clock.spare && <><dt>With time to spare</dt><dd>{clock.spare}</dd></>}
                      </dl>
                      <p className="archive-hint">
                        Short of time means under 15% of the starting clock, and never more than 30 seconds or less than 10.
                        From {plural(insights.clock!.games, 'game')} that recorded the clock.
                      </p>
                    </>
                  )}
              </section>

              {!!result?.duplicates && <p className="bulk-message">
                Counted each game once. Left out {plural(result.duplicates, 'additional review')}.
                {result.inferredDuplicates > 0 && ' Without a game link, identical moves and matching game details can also describe a rematch.'}
              </p>}
              {leftOut.map(line => <p key={line} className="bulk-message">{line}</p>)}
            </>
          )}
        </div>

        <footer className="dialog-actions bulk-actions">
          {showInsights && insights && insights.notYours > 0 && (
            <button type="button" className="bulk-clear" onClick={() => { setChosen(''); setAdding(true) }}>Add a name</button>
          )}
          <span className="bulk-actions-spacer" />
          {asking && adding && <button type="button" className="btn-cancel" onClick={() => setAdding(false)}>Back</button>}
          <button type="button" className="btn-cancel" onClick={onClose}>Close</button>
          {noReviews && <button type="button" className="btn-start" onClick={onReviewGames}>Review your recent games</button>}
          {asking && (
            <button type="submit" form={askId} className="btn-start" disabled={!chosenValid}>Show my insights</button>
          )}
        </footer>
      </div>
    </div>
  )
}

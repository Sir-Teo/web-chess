import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { fetchArchiveGames } from '../engine/archiveFetch'
import { archivePreferencesAfterFetch, ARCHIVE_PREFERENCES_STORAGE_KEY, readArchivePreferences } from '../engine/archivePreferences'
import { bulkProgress, playersByGames, MAX_BULK_GAMES, type BulkItem, type BulkSource } from '../engine/bulkReviewBrowser'
import { ARCHIVE_SOURCES, clampArchiveGameCount, normalizeArchiveUsername, type ArchiveSource } from '../engine/gameArchives'
import { loadDeck } from '../engine/deckStorage'
import { listSavedReviews } from '../engine/savedReviewStorage'
import type { SavedReviewSummary } from '../engine/savedReviews'
import type { DeckCard } from '../engine/mistakeDeck'
import { batchMoves, selectExercises, type PlayOutRequest } from '../engine/playOut'
import { writeStorage } from '../engine/storage'
import type { BulkReview } from '../hooks/useBulkReview'
import { useModalFocus } from '../hooks/useModalFocus'
import { DEFAULT_BULK_GAMES, NOBODY, errorText, plural, startedText } from './bulkReviewText'
import { IconBarChart } from './icons'
import './NewGameDialog.css'
import './BulkReviewDialog.css'

/** Games handed over from the PGN dialog: pasted, or fetched for a username. */
export type BulkHandover = {
  pgns: string[]
  source: BulkSource
  username?: string
}

type Props = {
  open: boolean
  onClose: () => void
  bulk: BulkReview
  /** The depth a new list is reviewed at: the Review tab's. */
  depth: number
  /** Names the reader has said are theirs, to pick from pasted games. */
  playerNames: readonly string[]
  /** Games to review, from the PGN dialog, taken once. */
  handover: BulkHandover | null
  onHandoverTaken: () => void
  onRememberName: (name: string) => void
  /** Open a finished game's saved review on the board. */
  onOpenReview: (id: string) => Promise<void>
  onPractise: () => void
  onPlayOut: (request: PlayOutRequest) => void
  /** What the reviewed games say together. */
  onInsights?: () => void
}

function itemText(item: BulkItem, current: { id: string; done: number; total: number } | null): string {
  if (current?.id === item.id) return current.total ? `Reviewing · ${current.done} of ${current.total} positions` : 'Reviewing…'
  if (item.state === 'waiting') return 'Waiting'
  if (item.state === 'done') {
    const found = item.found === undefined ? 'Reviewed' : item.found === 0 ? 'Reviewed · no costly moves' : `Reviewed · ${plural(item.found, 'costly move')}`
    return item.note ? `${found}. ${item.note}` : found
  }
  return item.note ?? (item.state === 'failed' ? 'Could not be reviewed' : 'Skipped')
}

/**
 * Review a batch of your games in the background: fetch your recent games
 * from Lichess or Chess.com (or take the ones pasted into the PGN dialog),
 * then watch the list work through them. Each game is saved as a saved
 * review and your costly moves go to the mistake deck. The list carries on
 * with the dialog closed, and after the tab is closed and opened again.
 */
export function BulkReviewDialog({
  open, onClose, bulk, depth, playerNames, handover, onHandoverTaken, onRememberName, onOpenReview, onPractise, onInsights, onPlayOut,
}: Props) {
  const panelRef = useRef<HTMLDivElement>(null)
  const titleId = useId()
  const usernameId = useId()
  const countId = useId()
  const formId = useId()
  const askId = useId()
  const statusId = useId()
  const preferences = useMemo(() => readArchivePreferences(), [])
  const [source, setSource] = useState<ArchiveSource>(preferences.source)
  const [usernames, setUsernames] = useState<Partial<Record<ArchiveSource, string>>>(preferences.usernames)
  const [count, setCount] = useState(String(Math.max(preferences.count, DEFAULT_BULK_GAMES)))
  const [busy, setBusy] = useState<string | null>(null)
  /** A fetch is on its way, and can be cancelled. */
  const [fetching, setFetching] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  /** "Review more games" asked for the form over a finished list. */
  const [wantsForm, setWantsForm] = useState(false)
  /** Pasted games waiting for "which one is you". */
  const [asking, setAsking] = useState<BulkHandover | null>(null)
  const [chosenName, setChosenName] = useState<string>(NOBODY)
  const fetchAbort = useRef<AbortController | null>(null)

  useModalFocus(open, panelRef, onClose)

  // The stored list, read when the dialog opens: this visit may not have loaded it yet.
  const { open: openList } = bulk
  useEffect(() => {
    if (!open) return
    openList().catch(reason => setError(errorText(reason, 'The list of games could not be read.')))
  }, [open, openList])

  useEffect(() => () => fetchAbort.current?.abort(), [])

  const { start } = bulk
  // Games from the PGN dialog: a username says whose they are, pasted games ask.
  useEffect(() => {
    if (!open || !handover) return
    onHandoverTaken()
    setWantsForm(false)
    setMessage(null)
    setError(null)
    if (handover.source === 'pasted' || !handover.username) {
      const players = playersByGames(handover.pgns)
      const known = players.find(player => playerNames.some(name => name.localeCompare(player.name, undefined, { sensitivity: 'accent' }) === 0))
      setChosenName(known?.name ?? players[0]?.name ?? NOBODY)
      setAsking(handover)
      return
    }
    setBusy('Making the list…')
    const username = handover.username
    start({ pgns: handover.pgns, source: handover.source, name: username, depth })
      .then(started => {
        setMessage(startedText(started))
        onRememberName(username)
      }, reason => setError(errorText(reason, 'The list could not be made.')))
      .finally(() => setBusy(null))
  }, [depth, handover, onHandoverTaken, onRememberName, open, playerNames, start])

  const status = bulk.status
  const queue = status?.queue ?? null
  const progress = bulkProgress(queue)
  const [practice, setPractice] = useState<{ cards: DeckCard[]; saved: SavedReviewSummary[]; readAt: number }>({ cards: [], saved: [], readAt: 0 })
  useEffect(() => {
    if (!open || !progress.done) return
    let cancelled = false
    Promise.all([loadDeck(), listSavedReviews()]).then(([deck, saved]) => {
      if (!cancelled) setPractice({ cards: deck.cards, saved, readAt: Date.now() })
    }).catch(() => {})
    return () => { cancelled = true }
  }, [open, progress.done, queue?.id])
  const session = useMemo(() => {
    const { cards, saved } = practice
    const moves = batchMoves(queue?.items ?? [], cards, saved)
    const count = moves.length ? selectExercises(cards, practice.readAt, moves).length : 0
    return { count, moves }
  }, [practice, queue])
  if (!open) return null

  const hasWork = progress.waiting > 0
  const showForm = !asking && (!queue || wantsForm)
  const username = usernames[source] ?? ''
  const usernameValid = Boolean(normalizeArchiveUsername(username))
  const games = clampArchiveGameCount(count.trim() === '' ? DEFAULT_BULK_GAMES : Number(count))
  const askedPlayers = asking ? playersByGames(asking.pgns).slice(0, 8) : []

  const fetchAndStart = async (event: { preventDefault: () => void }) => {
    event.preventDefault()
    const name = normalizeArchiveUsername(username)
    if (!name || busy) return
    const controller = new AbortController()
    fetchAbort.current = controller
    setError(null)
    setMessage(null)
    const label = ARCHIVE_SOURCES.find(item => item.id === source)?.label ?? source
    setBusy(`Fetching your games from ${label}…`)
    setFetching(true)
    try {
      const pgns = await fetchArchiveGames(source, name, games, { signal: controller.signal })
      if (controller.signal.aborted || fetchAbort.current !== controller) return
      setFetching(false)
      if (!pgns.length) {
        setError(`${label} has no public games for “${name}”.`)
        return
      }
      writeStorage(ARCHIVE_PREFERENCES_STORAGE_KEY, JSON.stringify(archivePreferencesAfterFetch(readArchivePreferences(), source, name, games)))
      setBusy('Making the list…')
      const started = await start({ pgns, source, name, depth })
      if (fetchAbort.current !== controller) return
      // Your username is your name: a game from that site reviewed later knows whose moves are yours.
      onRememberName(name)
      setWantsForm(false)
      setMessage(startedText(started))
    } catch (reason) {
      if (!controller.signal.aborted && fetchAbort.current === controller) {
        setError(errorText(reason, 'Those games could not be fetched.'))
      }
    } finally {
      if (fetchAbort.current === controller) {
        fetchAbort.current = null
        setFetching(false)
        setBusy(null)
      }
    }
  }

  const startAsked = async (event: { preventDefault: () => void }) => {
    event.preventDefault()
    if (!asking || busy) return
    const name = chosenName === NOBODY ? undefined : chosenName
    setBusy('Making the list…')
    setError(null)
    try {
      const started = await start({ pgns: asking.pgns, source: 'pasted', name, depth })
      if (name) onRememberName(name)
      setAsking(null)
      setMessage(startedText(started))
    } catch (reason) {
      setError(errorText(reason, 'The list could not be made.'))
    } finally {
      setBusy(null)
    }
  }

  const act = (action: () => Promise<void>, fallback: string) => {
    setError(null)
    action().catch(reason => setError(errorText(reason, fallback)))
  }

  const openReview = (id: string) => {
    setError(null)
    onOpenReview(id).catch(reason => setError(errorText(reason, 'That review could not be opened.')))
  }

  let state = ''
  if (queue) {
    if (status?.elsewhere) state = 'Another tab is reviewing these games. Their progress shows here.'
    else if (queue.paused) state = queue.pauseReason ?? 'Paused.'
    else if (status?.held && hasWork) state = 'Waiting for the review on screen to finish.'
    else if (hasWork) {
      const current = queue.items.find(item => item.id === status?.current?.id)
      state = current ? `Reviewing ${current.title}.` : 'Starting the next game…'
    } else if (progress.done === 0) {
      state = progress.failed ? 'No game in this list could be reviewed.' : 'Nothing in this list needed reviewing.'
    } else {
      state = `Reviewed ${plural(progress.done, 'game')}.`
      if (progress.added) state += ` ${plural(progress.added, 'new card')} in your mistake deck.`
    }
  }

  return (
    <div className="dialog-backdrop" onClick={onClose}>
      <div
        ref={panelRef}
        className="dialog-panel bulk-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={event => event.stopPropagation()}
      >
        <header className="dialog-header">
          <span className="dialog-icon"><IconBarChart /></span>
          <div className="bulk-heading">
            <h2 id={titleId}>Review your games</h2>
            {queue && !showForm && (
              <p className="bulk-count">
                {progress.done + progress.failed + progress.skipped} of {progress.total} done
              </p>
            )}
          </div>
        </header>

        <div className="dialog-body">
          {error && <p className="dialog-error" role="alert">{error}</p>}

          {showForm && (
            <form id={formId} className="bulk-form" onSubmit={event => void fetchAndStart(event)}>
              <p className="bulk-lede">
                Reviews are saved on this device. Your costly moves go to your mistake deck.
                You can keep playing or close the tab and resume later.
              </p>
              <span className="dialog-label">Your games on</span>
              <div className="archive-source-row" role="group" aria-label="Where to fetch games from">
                {ARCHIVE_SOURCES.map(item => (
                  <button key={item.id} type="button" className={`archive-source-btn ${source === item.id ? 'selected' : ''}`}
                    aria-pressed={source === item.id} onClick={() => setSource(item.id)}>
                    {item.label}
                  </button>
                ))}
              </div>
              <div className="archive-fetch-row">
                <input
                  id={usernameId}
                  className="archive-input"
                  type="text"
                  enterKeyHint="go"
                  autoComplete="off"
                  autoCapitalize="off"
                  autoCorrect="off"
                  spellCheck={false}
                  placeholder={ARCHIVE_SOURCES.find(item => item.id === source)?.placeholder}
                  aria-label={`Your ${ARCHIVE_SOURCES.find(item => item.id === source)?.label} username`}
                  value={username}
                  onChange={event => setUsernames(previous => ({ ...previous, [source]: event.target.value }))}
                />
                <div className="archive-count">
                  <label htmlFor={countId}>Games</label>
                  <input id={countId} type="number" min={1} max={MAX_BULK_GAMES} value={count}
                    onChange={event => setCount(event.target.value)} onBlur={() => setCount(String(games))} />
                </div>
              </div>
              <p className="archive-hint">
                Public games, no sign-in. Reviewed at depth {depth}, newest first.
              </p>
            </form>
          )}

          {asking && (
            <form id={askId} className="bulk-ask" onSubmit={event => void startAsked(event)}>
              <fieldset>
                <legend>Which player is you?</legend>
                <p className="bulk-lede">Your costly moves go to your mistake deck. Every game is reviewed either way.</p>
                {askedPlayers.map(player => (
                  <label key={player.name} className="bulk-player">
                    <input type="radio" name="bulk-player" value={player.name} checked={chosenName === player.name}
                      onChange={() => setChosenName(player.name)} />
                    <span>{player.name}</span>
                    <span className="bulk-player-games">{plural(player.games, 'game')}</span>
                  </label>
                ))}
                <label className="bulk-player">
                  <input type="radio" name="bulk-player" value="" checked={chosenName === NOBODY}
                    onChange={() => setChosenName(NOBODY)} />
                  <span>None of them</span>
                </label>
              </fieldset>
            </form>
          )}

          {queue && !showForm && !asking && (
            <>
              <p id={statusId} className="bulk-state" role="status">{state}</p>
              {session.count > 0 && (
                <p className="bulk-next">
                  <button type="button" className="btn-cancel"
                    onClick={() => onPlayOut({ kind: 'focus', title: 'Recent games', moves: session.moves })}>
                    Play it out · {plural(session.count, 'position')} from this list
                  </button>
                </p>
              )}
              {!hasWork && progress.done > 0 && onInsights && (
                <p className="bulk-next">
                  <button type="button" className="btn-cancel" onClick={onInsights}>See what your games say</button>
                </p>
              )}
              <div className="bulk-bar" role="progressbar" aria-label="Games processed"
                aria-valuemin={0} aria-valuemax={progress.total} aria-valuenow={progress.total - progress.waiting}>
                <span style={{ width: `${progress.total ? ((progress.total - progress.waiting) / progress.total) * 100 : 0}%` }} />
              </div>
              <ol className="bulk-games" aria-label="Games in the list">
                {queue.items.map(item => (
                  <li key={item.id} className={`bulk-game bulk-game-${status?.current?.id === item.id ? 'current' : item.state}`}>
                    <span className="bulk-game-title">{item.title}</span>
                    <span className="bulk-game-state">{itemText(item, status?.current ?? null)}</span>
                    {item.state === 'done' && item.reviewId && (
                      <button type="button" className="btn-cancel bulk-open" onClick={() => openReview(item.reviewId!)}
                        aria-label={`Open the review of ${item.title}`}>
                        Open
                      </button>
                    )}
                  </li>
                ))}
              </ol>
            </>
          )}

          {message && <p className="bulk-message" role="status">{message}</p>}
          {busy && <p className="bulk-message" role="status">{busy}</p>}
        </div>

        <footer className="dialog-actions bulk-actions">
          {queue && !showForm && !asking && (
            <button type="button" className="bulk-clear" disabled={Boolean(status?.elsewhere)}
              onClick={() => act(bulk.clear, 'The list could not be cleared.')}>
              Clear list
            </button>
          )}
          <span className="bulk-actions-spacer" />
          <button type="button" className="btn-cancel" onClick={onClose}>Close</button>
          {showForm && (
            fetching
              ? <button type="button" className="btn-cancel" onClick={() => {
                fetchAbort.current?.abort()
                fetchAbort.current = null
                setFetching(false)
                setBusy(null)
                setMessage('Fetch cancelled.')
              }}>Cancel fetch</button>
              : <button type="submit" form={formId} className="btn-start" disabled={!usernameValid || Boolean(busy)}>
                Fetch and review
              </button>
          )}
          {asking && (
            <button type="submit" form={askId} className="btn-start" disabled={Boolean(busy)}>
              Review {plural(asking.pgns.length > MAX_BULK_GAMES ? MAX_BULK_GAMES : asking.pgns.length, 'game')}
            </button>
          )}
          {queue && !showForm && !asking && hasWork && !status?.elsewhere && (
            queue.paused
              ? <button type="button" className="btn-start" onClick={() => act(bulk.resume, 'The list could not be resumed.')}>Resume</button>
              : <button type="button" className="btn-cancel" onClick={() => act(bulk.pause, 'The list could not be paused.')}>Pause</button>
          )}
          {queue && !showForm && !asking && !hasWork && (
            <>
              {progress.added > 0 && <button type="button" className="btn-cancel" onClick={onPractise}>Practise now</button>}
              <button type="button" className="btn-start" onClick={() => { setMessage(null); setWantsForm(true) }}>Review more games</button>
            </>
          )}
        </footer>
      </div>
    </div>
  )
}

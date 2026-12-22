import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { fetchArchiveGames } from '../engine/archiveFetch'
import { archivePreferencesAfterFetch, ARCHIVE_PREFERENCES_STORAGE_KEY, readArchivePreferences } from '../engine/archivePreferences'
import { playersByGames } from '../engine/bulkReview'
import { ARCHIVE_SOURCES, clampArchiveGameCount, MAX_REPERTOIRE_GAMES, normalizeArchiveUsername, type ArchiveSource } from '../engine/gameArchives'
import { loadLibraryGames } from '../engine/gameLibraryStorage'
import { splitPgnGames } from '../engine/pgn'
import type { Side } from '../engine/repertoire'
import { addBook, addGames, type GamesOwner, type RepertoireState } from '../engine/repertoireActions'
import { loadEverySavedReview } from '../engine/savedReviewStorage'
import { writeStorage } from '../engine/storage'
import { errorText, plural } from './countText'
import { gamesAddedText, sideName } from './repertoireText'

/** A PGN file past this is not somebody's openings, and reading it would hold the page. */
const MAX_PGN_CHARS = 8_000_000

type Props = {
  side: Side
  playerNames: readonly string[]
  onRememberName: (name: string) => void
  onAdded: (state: RepertoireState, message: string) => void
}

/** Where a repertoire comes from: your games on a site, your games here, or lines you want to learn. */
export function RepertoireAdd({ side, playerNames, onRememberName, onAdded }: Props) {
  const usernameId = useId()
  const countId = useId()
  const pgnId = useId()
  const preferences = useMemo(() => readArchivePreferences(), [])
  const [source, setSource] = useState<ArchiveSource>(preferences.source)
  const [usernames, setUsernames] = useState(preferences.usernames)
  const [count, setCount] = useState('200')
  const [here, setHere] = useState<string[]>([])
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [text, setText] = useState('')
  /** Games waiting for "which player is you". */
  const [asking, setAsking] = useState<string[] | null>(null)
  const [chosen, setChosen] = useState('')
  const abort = useRef<AbortController | null>(null)

  useEffect(() => {
    let gone = false
    Promise.allSettled([loadLibraryGames(), loadEverySavedReview()]).then(([library, saved]) => {
      if (gone) return
      setHere([
        ...(library.status === 'fulfilled' ? library.value.map(game => game.pgn) : []),
        ...(saved.status === 'fulfilled' ? saved.value.reviews.map(review => review.pgn) : []),
      ])
    }, () => {})
    return () => { gone = true; abort.current?.abort() }
  }, [])

  const run = async (label: string, work: (signal: AbortSignal) => Promise<void>) => {
    if (busy) return
    const controller = new AbortController()
    abort.current = controller
    setError(null)
    setBusy(label)
    try {
      await work(controller.signal)
    } catch (reason) {
      if (!controller.signal.aborted) setError(errorText(reason, 'Those games could not be added.'))
    } finally {
      if (abort.current === controller) {
        abort.current = null
        setBusy(null)
      }
    }
  }
  const read = async (pgns: readonly string[], owner: GamesOwner, signal: AbortSignal) => {
    const { state, result } = await addGames(pgns, owner, { signal, onProgress: done => setBusy(`Reading ${done} of ${pgns.length} games…`) })
    if (signal.aborted) return
    onAdded(state, gamesAddedText(result))
  }

  const name = normalizeArchiveUsername(usernames[source] ?? '')
  const games = clampArchiveGameCount(count.trim() === '' ? 200 : Number(count), MAX_REPERTOIRE_GAMES)
  const site = ARCHIVE_SOURCES.find(item => item.id === source)!

  const fetchGames = (event: { preventDefault: () => void }) => {
    event.preventDefault()
    if (!name) return
    void run(`Fetching your games from ${site.label}…`, async signal => {
      const pgns = await fetchArchiveGames(source, name, games, { signal, ceiling: MAX_REPERTOIRE_GAMES })
      signal.throwIfAborted()
      if (!pgns.length) throw new Error(`${site.label} has no public games for “${name}”.`)
      const saved = readArchivePreferences()
      writeStorage(ARCHIVE_PREFERENCES_STORAGE_KEY, JSON.stringify(archivePreferencesAfterFetch(saved, source, name, saved.count)))
      onRememberName(name)
      await read(pgns, { names: [name] }, signal)
    })
  }

  /** Your games, from here or from a paste: whose moves are yours is known by name, or asked. */
  const addYours = (pgns: string[]) => {
    const players = playersByGames(pgns, pgns.length)
    const known = players.some(player => playerNames.some(mine => mine.localeCompare(player.name, undefined, { sensitivity: 'accent' }) === 0))
    if (known) {
      void run('Reading your games…', signal => read(pgns, { names: playerNames }, signal))
      return
    }
    if (!players.length) {
      setError('Those games do not say who played them, so whose moves are yours is not known.')
      return
    }
    setError(null)
    setChosen(players[0]!.name)
    setAsking(pgns)
  }
  const addAsked = (event: { preventDefault: () => void }) => {
    event.preventDefault()
    if (!asking || !chosen) return
    void run('Reading your games…', async signal => {
      onRememberName(chosen)
      await read(asking, { names: [chosen] }, signal)
    })
  }

  const addPasted = () => {
    const pgns = splitPgnGames(text)
    if (pgns.length) addYours(pgns)
    else setError('No game was found in that text.')
  }
  const addLines = () => void run('Reading those lines…', async signal => {
    const { state, added, known, skipped } = await addBook(text, side)
    if (signal.aborted) return
    if (!added && !known) throw new Error('No line from the usual start was found in that text.')
    onAdded(state, `${added ? `Added ${plural(added, 'line')} to your repertoire.` : 'Those lines were already in your repertoire.'}${skipped ? ` ${plural(skipped, 'game')} could not be used.` : ''}`)
  })
  const readFile = async (file: File | undefined) => {
    if (!file) return
    if (file.size > MAX_PGN_CHARS) { setError('That file is too large. Split it, or paste the lines you need.'); return }
    setError(null)
    await file.text().then(setText, () => setError('That file could not be read.'))
  }

  if (asking) {
    return (
      <form className="bulk-ask" onSubmit={addAsked}>
        {error && <p className="dialog-error" role="alert">{error}</p>}
        <fieldset disabled={Boolean(busy)}>
          <legend>Which player is you?</legend>
          {playersByGames(asking, asking.length).slice(0, 8).map(player => (
            <label key={player.name} className="bulk-player">
              <input type="radio" name="repertoire-player" value={player.name} checked={chosen === player.name} onChange={() => setChosen(player.name)} />
              <span>{player.name}</span>
              <span className="bulk-player-games">{plural(player.games, 'game')}</span>
            </label>
          ))}
        </fieldset>
        {busy && <p className="bulk-message" role="status">{busy}</p>}
        <div className="repertoire-row">
          <button type="button" className="btn-cancel" disabled={Boolean(busy)} onClick={() => setAsking(null)}>Back</button>
          <button type="submit" className="btn-start" disabled={Boolean(busy)}>Add games</button>
        </div>
      </form>
    )
  }

  return (
    <div className="repertoire-add">
      {error && <p className="dialog-error" role="alert">{error}</p>}
      <form className="bulk-form" onSubmit={fetchGames}>
        <span className="dialog-label">From your games on</span>
        <div className="archive-source-row" role="group" aria-label="Where to fetch games from">
          {ARCHIVE_SOURCES.map(item => (
            <button key={item.id} type="button" className={`archive-source-btn ${source === item.id ? 'selected' : ''}`}
              aria-pressed={source === item.id} onClick={() => setSource(item.id)}>
              {item.label}
            </button>
          ))}
        </div>
        <div className="archive-fetch-row">
          <input id={usernameId} className="archive-input" type="text" enterKeyHint="go" autoComplete="off" autoCapitalize="off"
            autoCorrect="off" spellCheck={false} placeholder={site.placeholder} aria-label={`Your ${site.label} username`}
            value={usernames[source] ?? ''} onChange={event => setUsernames(previous => ({ ...previous, [source]: event.target.value }))} />
          <div className="archive-count">
            <label htmlFor={countId}>Games</label>
            <input id={countId} type="number" min={1} max={MAX_REPERTOIRE_GAMES} value={count}
              onChange={event => setCount(event.target.value)} onBlur={() => setCount(String(games))} />
          </div>
        </div>
        <p className="archive-hint">Public games, no sign-in, up to {MAX_REPERTOIRE_GAMES}. Only the opening moves are kept, and no engine runs.</p>
        <div className="repertoire-row">
          {here.length > 0 && (
            <button type="button" className="btn-cancel" disabled={Boolean(busy)} onClick={() => addYours(here)}>
              Use the {plural(here.length, 'game')} saved here
            </button>
          )}
          {busy
            ? <button type="button" className="btn-cancel" onClick={() => { abort.current?.abort(); abort.current = null; setBusy(null) }}>Cancel</button>
            : <button type="submit" className="btn-start" disabled={!name}>Build from my games</button>}
        </div>
      </form>
      {busy && <p className="bulk-message" role="status">{busy}</p>}
      <details className="repertoire-pgn">
        <summary>Add from a PGN</summary>
        <label htmlFor={pgnId} className="dialog-label">Games, or lines with variations</label>
        <textarea id={pgnId} className="input-textarea" autoCapitalize="off" autoCorrect="off" spellCheck={false}
          placeholder="1. e4 e5 2. Nf3 Nc6 (2... Nf6 3. Nxe5) 3. Bb5" value={text} onChange={event => setText(event.target.value)} />
        <input type="file" accept=".pgn,.txt" aria-label="Choose a PGN file" onChange={event => void readFile(event.target.files?.[0])} />
        <div className="repertoire-row">
          <button type="button" className="btn-cancel" disabled={!text.trim() || Boolean(busy)} onClick={addPasted}>These are my games</button>
          <button type="button" className="btn-cancel" disabled={!text.trim() || Boolean(busy)} onClick={addLines}>Learn these as {sideName(side)}</button>
        </div>
      </details>
    </div>
  )
}

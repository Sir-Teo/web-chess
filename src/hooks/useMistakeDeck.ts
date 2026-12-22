import { useCallback, useEffect, useRef, useState } from 'react'
import type { DeckAddition, DeckSummary, ReviewToAdd, StoredDeck } from '../engine/deckActions'
import type { DeckBackup } from '../engine/mistakeDeck'
import type { RepertoireData } from '../engine/repertoire'

/** The deck's code, fetched in idle time: nothing on the first screen waits for it. */
const loadDeckActions = () => import('../engine/deckActions')

/** How often the count is brought up to date while the app sits open: cards fall due during the day. */
const REFRESH_MS = 5 * 60_000

/**
 * The mistake deck as the rest of the app sees it: how many cards are due
 * today, and the ways cards get in -- a finished review, a restored backup.
 * Practising happens in `DeckDialog`, which reports back through `changed`.
 */
export function useMistakeDeck() {
  const [summary, setSummary] = useState<DeckSummary | null>(null)
  const deckRef = useRef<StoredDeck | null>(null)
  /** The repertoire, held only for the backup: it is asked for between a press and a download. */
  const repertoireRef = useRef<RepertoireData | null>(null)
  const [repertoireGames, setRepertoireGames] = useState(0)
  /** Counts the changes, for what reads the stored deck or repertoire itself. */
  const [version, setVersion] = useState(0)

  const apply = useCallback(async (deck: StoredDeck, repertoire?: RepertoireData) => {
    deckRef.current = deck
    setVersion(count => count + 1)
    if (repertoire) {
      repertoireRef.current = repertoire
      setRepertoireGames(repertoire.lines.length + repertoire.book.length)
    }
    const actions = await loadDeckActions()
    setSummary(actions.summarizeDeck(deck, Date.now()))
  }, [])

  const reload = useCallback(async () => {
    const actions = await loadDeckActions()
    const [deck, repertoire] = await Promise.all([actions.loadDeck(), actions.loadRepertoire().catch(() => undefined)])
    await apply(deck, repertoire)
  }, [apply])

  useEffect(() => {
    let cancelled = false
    const start = () => {
      if (cancelled) return
      // A browser that keeps no data for the site has no deck: the count stays hidden.
      reload().catch(() => {})
    }
    const idle = typeof window.requestIdleCallback === 'function'
    const handle = idle ? window.requestIdleCallback(start, { timeout: 4000 }) : window.setTimeout(start, 1500)
    // Back from another tab or app: another tab may have practised, and cards fall due by the hour.
    const onVisible = () => {
      if (document.visibilityState === 'visible' && deckRef.current) reload().catch(() => {})
    }
    document.addEventListener('visibilitychange', onVisible)
    const timer = window.setInterval(() => {
      if (deckRef.current) void apply(deckRef.current)
    }, REFRESH_MS)
    return () => {
      cancelled = true
      if (idle) window.cancelIdleCallback(handle)
      else window.clearTimeout(handle)
      document.removeEventListener('visibilitychange', onVisible)
      window.clearInterval(timer)
    }
  }, [apply, reload])

  /** Add a finished review's costly moves. Rejects when the deck cannot be written. */
  const addReview = useCallback(async (review: ReviewToAdd): Promise<DeckAddition> => {
    const actions = await loadDeckActions()
    const addition = await actions.addReviewToDeck(review)
    await apply(addition.deck, addition.repertoire)
    return addition
  }, [apply])

  /** Merge the deck a library backup carried. Rejects when the deck cannot be written. */
  const restore = useCallback(async (value: unknown) => {
    const actions = await loadDeckActions()
    const { deck, repertoire, restored } = await actions.restoreDeckBackup(value)
    await apply(deck, repertoire)
    return restored
  }, [apply])

  /**
   * The deck for a library backup, or null while it has not been read or has
   * no cards: a backup without a deck restores without touching the deck.
   */
  const backup = useCallback((): DeckBackup | null => {
    const deck = deckRef.current
    const repertoire = repertoireRef.current
    const hasRepertoire = Boolean(repertoire && (repertoire.lines.length || repertoire.book.length || repertoire.choices.length))
    if (!deck || (deck.cards.length === 0 && deck.removed.length === 0 && !hasRepertoire)) return null
    return { cards: deck.cards, days: deck.days, removed: deck.removed, ...(hasRepertoire ? { repertoire } : {}) }
  }, [])

  /** The deck as the practice dialog left it, and the repertoire as its own dialog did. */
  const changed = useCallback((deck: StoredDeck, repertoire?: RepertoireData) => { void apply(deck, repertoire) }, [apply])

  return { summary, repertoireGames, version, addReview, restore, backup, changed, reload }
}

import { useState } from 'react'
import { historicalSampleGames, type HistoricalSampleFormat, type HistoricalSampleGame } from '../assets/historicalSamples'
import './HistoricalGames.css'

/**
 * Ten well-known games, in the Library rather than the Analysis column.
 *
 * They sat under the evaluation graphs, so the first thing beside any game a
 * reader analysed or reviewed was a list of somebody else's games. They are a
 * way to find a game to open, which is what the Library is for; here they come
 * after the reader's own, and open by themselves only while the reader has
 * none. Being part of the lazy dialog, their data also left the entry chunk.
 */

type Filter = 'all' | HistoricalSampleFormat

const FILTERS: { id: Filter; label: string }[] = [
    { id: 'all', label: 'All' },
    { id: 'classical', label: 'Classical' },
    { id: 'rapid-blitz', label: 'Rapid/Blitz' },
]

function resultLabel(result: HistoricalSampleGame['result']): string {
    if (result === '1-0') return 'White won'
    if (result === '0-1') return 'Black won'
    return 'Draw'
}

type Props = {
    /** The game being fetched, if any: its button says so and waits. */
    loadingId: string | null
    error: string | null
    onLoad: (sample: HistoricalSampleGame) => void
    /** Whether the list starts open: while the reader has no games of their own. */
    openByDefault: boolean
}

export function HistoricalGames({ loadingId, error, onLoad, openByDefault }: Props) {
    const [filter, setFilter] = useState<Filter>('all')
    // Null until the reader toggles it, so the default can follow the library
    // as it loads without overriding a choice once made.
    const [openChoice, setOpenChoice] = useState<boolean | null>(null)
    const games = historicalSampleGames.filter(sample => filter === 'all' || sample.format === filter)
    return (
        <details
            className="historical-games"
            open={openChoice ?? openByDefault}
            onToggle={event => {
                const open = event.currentTarget.open
                if (open !== (openChoice ?? openByDefault)) setOpenChoice(open)
            }}
        >
            <summary>
                <span>Historical games</span>
                <span className="historical-games-count">{historicalSampleGames.length}</span>
            </summary>
            <div className="historical-games-filter" role="group" aria-label="Historical game filter">
                {FILTERS.map(option => (
                    <button
                        key={option.id}
                        type="button"
                        className={`mode-pill ${filter === option.id ? 'active' : ''}`}
                        aria-pressed={filter === option.id}
                        onClick={() => setFilter(option.id)}
                    >
                        {option.label}
                    </button>
                ))}
            </div>
            {error && <p className="dialog-error" role="alert">{error}</p>}
            <ul className="historical-games-list" aria-label={`${games.length} historical games`}>
                {games.map(sample => {
                    const isLoading = loadingId === sample.id
                    return (
                        <li key={sample.id} className="historical-game">
                            <div className="historical-game-text">
                                <strong>{sample.white} vs {sample.black}</strong>
                                <span>{sample.event}{!sample.event.includes(String(sample.year)) && ` · ${sample.year}`}</span>
                                <span className="historical-game-opening">{sample.eco} · {sample.opening}</span>
                                <span>{sample.format === 'classical' ? 'Classical' : 'Rapid/Blitz'} · {resultLabel(sample.result)}</span>
                            </div>
                            <button
                                type="button"
                                className="btn-cancel"
                                onClick={() => onLoad(sample)}
                                disabled={isLoading}
                                aria-label={`${isLoading ? 'Loading' : 'Load'} ${sample.white} vs ${sample.black}, ${sample.event}`}
                                title={`${sample.white} vs ${sample.black}, ${sample.event}`}
                            >
                                {isLoading ? 'Loading…' : 'Load'}
                            </button>
                        </li>
                    )
                })}
            </ul>
        </details>
    )
}

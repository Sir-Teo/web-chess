import { useState } from 'react'
import type { AutoSavedGame } from '../engine/autoSave'
import { extractLibraryMetadata, libraryPlayers } from '../engine/gameLibrary'
import { clearReplacedGames, readReplacedGames } from '../engine/replacedGames'

const MODES = { 'human-vs-human': 'Pass and play', 'human-vs-ai': 'Against the engine', 'ai-vs-ai': 'Engine against engine' }

function describe(game: AutoSavedGame): { name: string; details: string } {
    const metadata = extractLibraryMetadata(game.pgn)
    const moves = Math.ceil(game.moveCount / 2)
    return {
        name: libraryPlayers(metadata, ' vs ', 'Unknown') || (game.play ? MODES[game.play.gameMode] : 'Analysis'),
        details: [
            `${moves} ${moves === 1 ? 'move' : 'moves'}`,
            metadata.result ?? 'Unfinished',
            new Date(game.savedAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }),
        ].join(' · '),
    }
}

/** Games a new one replaced, kept without being asked. Nothing is shown while there are none. */
export function ReplacedGames({ onRestore }: { onRestore: (game: AutoSavedGame) => void }) {
    const [games, setGames] = useState(() => readReplacedGames())
    if (!games.length) return null
    return (
        <section className="dialog-section replaced-games" aria-label="Recently replaced games">
            <header className="replaced-games-header">
                <h3>Recently replaced</h3>
                <button type="button" className="btn-cancel" onClick={() => { clearReplacedGames(); setGames([]) }}
                    aria-label="Clear recently replaced games">Clear</button>
            </header>
            <ul className="library-list">
                {games.map(game => {
                    const { name, details } = describe(game)
                    return (
                        <li key={`${game.savedAt}-${game.moveCount}`} className="library-row">
                            <div className="library-row-text">
                                <strong>{name}</strong>
                                <span>{details}</span>
                            </div>
                            <div className="library-row-actions">
                                <button type="button" className="btn-cancel" onClick={() => onRestore(game)}
                                    aria-label={`Restore ${name}, ${details}`}>Restore</button>
                            </div>
                        </li>
                    )
                })}
            </ul>
        </section>
    )
}

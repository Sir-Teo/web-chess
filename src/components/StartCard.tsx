import type { SyntheticEvent } from 'react'
import type { DeckSummary } from '../engine/deckActions'
import type { PlayOutRequest } from '../engine/playOut'
import {
  IconBarChart, IconBooks, IconBot, IconChevronRight, IconDownload, IconPlay, IconRefresh, IconSearch, IconSettings, IconUsers,
} from './icons'

type Open = (event?: SyntheticEvent<HTMLElement>) => void

type Props = {
  /** The last game's settings: "Club · 1500 · you play White". */
  quickStartSummary: string
  onQuickStart: () => void
  deck: DeckSummary | null
  /** Games and lines in the repertoire. */
  repertoireGames: number
  /** One line on the background review while it has games left. */
  bulkActivity: string | null
  onDeck: (event?: SyntheticEvent<HTMLElement>, training?: PlayOutRequest) => void
  onRepertoire: Open
  onBulk: Open
  onNewGame: Open
  onPassAndPlay: () => void
  onPgn: Open
  onAnalysis: () => void
}

/**
 * The first screen: a player who opens the app wants a game, and one with
 * positions due today came back for those, so then they lead.
 */
export function StartCard({
  quickStartSummary, onQuickStart, deck, repertoireGames, bulkActivity,
  onDeck, onRepertoire, onBulk, onNewGame, onPassAndPlay, onPgn, onAnalysis,
}: Props) {
  const due = deck?.due ?? 0
  const play = (
    <button type="button" className={due ? 'start-card-deck' : 'btn-primary start-card-primary'} onClick={onQuickStart}
      aria-label={`Play Stockfish: ${quickStartSummary}`} data-testid="quick-start">
      <IconBot />
      <span>Play Stockfish <span className="start-card-summary">{quickStartSummary}</span></span>
      <IconChevronRight aria-hidden="true" />
    </button>
  )
  return (
    <div className="start-card" data-testid="start-card">
      <h3>{due ? 'Today' : 'Quick start'}</h3>
      {due ? (
        <button type="button" className="btn-primary start-card-primary" onClick={onDeck} data-testid="deck-due">
          <IconRefresh />
          <span>
            Daily practice{' '}
            <span className="start-card-summary">
              {due} due today{(deck?.streak ?? 0) > 1 && ` · ${deck!.streak} days in a row`}
            </span>
          </span>
          <IconChevronRight aria-hidden="true" />
        </button>
      ) : play}
      {/* A pending second decision can outlive today's quick queue. */}
      {(Boolean(deck?.mistakesDue) || deck?.training) && (
        <button type="button" className="start-card-deck" onClick={event => onDeck(event, { kind: 'daily' })} data-testid="play-it-out">
          <IconPlay />
          <span>
            Play it out{' '}
            <span className="start-card-summary">
              {deck?.training === 'resume' ? 'Resume your follow-up'
                : deck?.mistakesDue ? 'Up to three positions · about five minutes' : 'Today’s practice'}
            </span>
          </span>
          <IconChevronRight aria-hidden="true" />
        </button>
      )}
      {due > 0 && play}
      <button type="button" className="start-card-deck" onClick={onRepertoire} data-testid="repertoire">
        <IconBooks />
        <span>
          Your openings{' '}
          <span className="start-card-summary">{repertoireGames ? 'The moves you play, and where you leave them' : 'Built from your own games'}</span>
        </span>
        <IconChevronRight aria-hidden="true" />
      </button>
      <button type="button" className="start-card-deck" onClick={onBulk} data-testid="bulk-review">
        <IconBarChart />
        <span>
          {bulkActivity ? 'Reviewing your games' : 'Review your recent games'}{' '}
          <span className="start-card-summary">{bulkActivity ?? 'From Lichess or Chess.com, in the background'}</span>
        </span>
        <IconChevronRight aria-hidden="true" />
      </button>
      <div className="inline-actions start-card-row">
        <button type="button" onClick={onNewGame} title="Choose the level, side and clock">
          <IconSettings /> Choose settings
        </button>
        <button type="button" onClick={onPassAndPlay} title="Two players on this device">
          <IconUsers /> Pass and play
        </button>
      </div>
      <div className="inline-actions start-card-row">
        <button type="button" onClick={onPgn} title="Paste a PGN, fetch your games, or set up a position">
          <IconDownload /> Analyze a game
        </button>
        <button type="button" onClick={onAnalysis} title="The engine, the review and a library of famous games">
          <IconSearch /> Analysis board
        </button>
      </div>
    </div>
  )
}

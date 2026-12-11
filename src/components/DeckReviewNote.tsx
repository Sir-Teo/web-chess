import type { DeckSide } from '../engine/deckSides'
import { deckAdditionText } from '../engine/deckWords'
import { IconRefresh } from './icons'

/** What a finished review did with the mistake deck, or what it needs to know first. */
export type DeckOffer =
  /** Whose moves were the reader's is not known: ask, offering the game's names. */
  | { kind: 'ask'; white?: string; black?: string }
  | { kind: 'saving' }
  | { kind: 'added'; added: number; repeated: number; found: number }
  | { kind: 'error'; message: string }

type Props = {
  offer: DeckOffer
  onChoose: (sides: DeckSide[]) => void
  onDecline: () => void
  onPractise: () => void
}

/**
 * Below a finished review's key moments: the reader's mistakes, blunders and
 * missed chances go to the mistake deck, to be asked again on a schedule.
 * When the game does not say which side was theirs, one question settles it,
 * and the name they pick is remembered for their next game.
 */
export function DeckReviewNote({ offer, onChoose, onDecline, onPractise }: Props) {
  if (offer.kind === 'ask') {
    return (
      <section className="deck-review-note" aria-labelledby="deck-review-note-title">
        <h3 id="deck-review-note-title"><span className="section-icon"><IconRefresh /></span> Practise your mistakes</h3>
        <p className="panel-copy small">
          Which side were you? Your costly moves from this game go to your mistake deck, to be asked again until the
          better move comes without thinking.
        </p>
        <div className="inline-actions deck-review-sides">
          {/* One inline label each: as flex items, the name would sit apart from its side. */}
          <button type="button" onClick={() => onChoose(['w'])}>
            <span>I was White{offer.white && <span className="deck-review-name"> ({offer.white})</span>}</span>
          </button>
          <button type="button" onClick={() => onChoose(['b'])}>
            <span>I was Black{offer.black && <span className="deck-review-name"> ({offer.black})</span>}</span>
          </button>
          <button type="button" className="quiet" onClick={onDecline}>Neither</button>
        </div>
      </section>
    )
  }
  return (
    <section className="deck-review-note" aria-labelledby="deck-review-note-title">
      <h3 id="deck-review-note-title"><span className="section-icon"><IconRefresh /></span> Mistake deck</h3>
      <p className={`panel-copy small ${offer.kind === 'error' ? 'error-copy' : ''}`} role={offer.kind === 'error' ? 'alert' : 'status'}>
        {offer.kind === 'saving' && 'Adding your costly moves to your mistake deck…'}
        {offer.kind === 'added' && deckAdditionText(offer.added, offer.repeated, offer.found)}
        {offer.kind === 'error' && offer.message}
      </p>
      {offer.kind === 'added' && offer.found > 0 && (
        <div className="inline-actions">
          <button type="button" onClick={onPractise}>Practise now</button>
        </div>
      )}
    </section>
  )
}

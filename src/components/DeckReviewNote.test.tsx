import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { DeckReviewNote, type DeckOffer } from './DeckReviewNote'

const noop = () => {}
const render = (offer: DeckOffer) =>
  renderToStaticMarkup(<DeckReviewNote offer={offer} onChoose={noop} onDecline={noop} onPractise={noop} />).replaceAll('<!-- -->', '')

describe('DeckReviewNote', () => {
  it('asks which side was the reader’s, offering the game’s names', () => {
    const markup = render({ kind: 'ask', white: 'Ann', black: 'Bob' })
    expect(markup).toContain('Which side were you?')
    expect(markup).toContain('I was White<span class="deck-review-name"> (Ann)</span>')
    expect(markup).toContain('I was Black<span class="deck-review-name"> (Bob)</span>')
    expect(markup).toContain('>Neither</button>')
  })

  it('asks without names when the game has none', () => {
    const markup = render({ kind: 'ask' })
    expect(markup).toContain('<span>I was White</span></button>')
    expect(markup).not.toContain('deck-review-name')
  })

  it('says what went to the deck, as a status, with a way to practise it', () => {
    const markup = render({ kind: 'added', added: 2, repeated: 0, found: 2 })
    expect(markup).toContain('role="status"')
    expect(markup).toContain('2 positions from this game went to your mistake deck.')
    expect(markup).toContain('>Practise now</button>')
  })

  it('offers no practice when the game had nothing for the deck', () => {
    const markup = render({ kind: 'added', added: 0, repeated: 0, found: 0 })
    expect(markup).not.toContain('Practise now')
  })

  it('reports a failure as an alert', () => {
    const markup = render({ kind: 'error', message: 'Your mistakes could not be added to your deck.' })
    expect(markup).toContain('role="alert"')
    expect(markup).not.toContain('Practise now')
  })
})

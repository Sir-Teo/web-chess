import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { MaterialBalance } from '../engine/material'
import { MaterialCount } from './MaterialCount'
import { loadPieceArt } from './pieceArt'

const render = (material: MaterialBalance, art = null as Awaited<ReturnType<typeof loadPieceArt>>) =>
  renderToStaticMarkup(<MaterialCount material={material} art={art} />).replaceAll('<!-- -->', '')

describe('MaterialCount', () => {
  it('draws nothing while the game is level', () => {
    expect(render({ delta: 0, capturedByWhite: ['n'], capturedByBlack: ['b'] })).toBe('')
  })

  it('shows the count, and the sentence for a screen reader instead of the pieces', () => {
    const markup = render({ delta: 1, capturedByWhite: ['p', 'p'], capturedByBlack: ['p'] })
    expect(markup).toContain('<span class="board-meta-material-label">White +1</span>')
    expect(markup).toContain('aria-hidden="true"')
    expect(markup).toContain('<span class="visually-hidden">White is up 1. White has taken two pawns; Black has taken a pawn.</span>')
    expect(markup).toContain('title="White is up 1. White has taken two pawns; Black has taken a pawn."')
    // One black pawn: the capture that did not cancel out.
    expect(markup.match(/<svg/g)).toHaveLength(1)
    expect(markup).not.toContain('material-for')
  })

  it('shows both sides of an uneven trade, the leader’s winnings first', async () => {
    const art = await loadPieceArt('chessnut')
    // Black took a bishop and a knight for a rook and is a point up.
    const markup = render({ delta: -1, capturedByWhite: ['r', 'p'], capturedByBlack: ['b', 'n', 'p'] }, art)
    expect(markup).toContain('Black +1')
    const images = [...markup.matchAll(/<img src="([^"]+)"/g)].map(match => match[1])
    expect(images).toEqual([art!.urls.wB, art!.urls.wN, art!.urls.bR])
    expect(markup.indexOf('material-for')).toBeGreaterThan(markup.indexOf(art!.urls.wN.slice(0, 200)))
    expect(markup.match(/class="material-pieces"/g)).toHaveLength(2)
  })

  it('overlaps a run of the same piece', () => {
    const markup = render({ delta: 3, capturedByWhite: ['p', 'p', 'p'], capturedByBlack: [] })
    expect(markup.match(/class="is-repeat"/g)).toHaveLength(2)
  })

  it('shows only the count when a position began uneven', () => {
    const markup = render({ delta: 5, capturedByWhite: [], capturedByBlack: [] })
    expect(markup).toContain('White +5')
    expect(markup).not.toContain('material-pieces')
  })
})

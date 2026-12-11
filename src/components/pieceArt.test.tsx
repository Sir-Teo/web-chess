import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { DEFAULT_PIECE_SET_ID, PIECE_CODES, PIECE_SETS } from '../engine/pieceSets'
import { PIECE_SET_LOADERS, loadPieceArt, pieceArtNow, pieceImage } from './pieceArt'

describe('piece art', () => {
  it('has a loader for every set but the standard one', () => {
    expect(Object.keys(PIECE_SET_LOADERS).sort())
      .toEqual(PIECE_SETS.filter(set => set.id !== DEFAULT_PIECE_SET_ID).map(set => set.id).sort())
  })

  it('ships all twelve pieces of every set, each scalable', async () => {
    for (const [id, load] of Object.entries(PIECE_SET_LOADERS)) {
      const svgs = (await load()).default
      expect(svgs, id).not.toBeNull()
      for (const code of PIECE_CODES) {
        // Without a viewBox a piece drawn at 45 or 90 pixels would be cropped,
        // not scaled.
        expect(svgs![code], `${id} ${code}`).toMatch(/<svg[^>]*viewBox="[^"]+"/)
      }
    }
  })

  it('needs nothing for the standard set', async () => {
    expect(pieceArtNow(DEFAULT_PIECE_SET_ID)).toBeNull()
    expect(pieceArtNow('neon')).toBeNull()
    await expect(loadPieceArt(DEFAULT_PIECE_SET_ID)).resolves.toBeNull()
  })

  it('loads a set once and then has it at hand', async () => {
    expect(pieceArtNow('chessnut')).toBeUndefined()
    const [first, second] = await Promise.all([loadPieceArt('chessnut'), loadPieceArt('chessnut')])
    expect(first).not.toBeNull()
    expect(second).toBe(first)
    expect(pieceArtNow('chessnut')).toBe(first)
    expect(first!.urls.wN.startsWith('data:image/svg+xml;charset=utf-8,')).toBe(true)
    expect(decodeURIComponent(first!.urls.wN.split(',')[1])).toBe(first!.svgs.wN)
  })

  it('draws a piece as an image, so ids inside one piece never clash with another', async () => {
    const art = await loadPieceArt('firi')
    const board = renderToStaticMarkup(art!.board.bQ())
    expect(board).toMatch(/^<img src="data:image\/svg\+xml[^"]*" alt="" draggable="false" style="display:block;width:100%;height:100%"\/>$/)
    expect(renderToStaticMarkup(pieceImage(art, 'wP', { width: '1em' }))).toContain('width:1em')
    // The standard set draws inline, as the board does.
    expect(renderToStaticMarkup(pieceImage(null, 'wP'))).toMatch(/^<svg/)
  })
})

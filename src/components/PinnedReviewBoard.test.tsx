import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { boardThemeById, DEFAULT_BOARD_THEME_ID } from '../engine/boardThemes'
import { PinnedReviewBoard } from './PinnedReviewBoard'

const AFTER_E4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1'
const theme = boardThemeById(DEFAULT_BOARD_THEME_ID)

const render = (props: Partial<Parameters<typeof PinnedReviewBoard>[0]> = {}) => renderToStaticMarkup(
  <PinnedReviewBoard
    fen={AFTER_E4}
    orientation="white"
    lastMove={{ from: 'e2', to: 'e4' }}
    theme={theme}
    moveLabel="1. e4"
    quality="best"
    {...props}
  />,
)

/** The squares' background colours, in drawing order. */
const squareColours = (markup: string) => [...markup.matchAll(/class="pinned-review-square" style="background-color:([^;"]+)/g)].map(m => m[1])

describe('PinnedReviewBoard', () => {
  it('is a picture for sighted readers only', () => {
    const markup = render()
    expect(markup).toContain('aria-hidden="true"')
    // Nothing that finds the real board by square may find this one.
    expect(markup).not.toContain('data-square')
    expect(markup).not.toContain('id="chessboard')
  })

  it('draws a8 light and h8 dark from White, and the reverse from Black', () => {
    const white = squareColours(render())
    expect(white).toHaveLength(64)
    expect(white[0]).toBe(theme.light)
    expect(white[7]).toBe(theme.dark)
    // a1 is dark, whichever way up the board is.
    expect(white[56]).toBe(theme.dark)
    const black = squareColours(render({ orientation: 'black' }))
    expect(black[0]).toBe(theme.light)
    expect(black[63]).toBe(white[0])
  })

  it('names the move that led here with its grade', () => {
    const markup = render()
    expect(markup).toContain('<strong>1. e4</strong>')
    expect(markup).toContain('board-quality-pill quality-best')
    // The next row keeps its place, hidden, so the band never changes height.
    expect(markup).toMatch(/<p class="pinned-review-next" hidden="">/)
  })

  it('names the costly move about to be played when there is one', () => {
    const markup = render({ nextMoveLabel: '1... f6', nextQuality: 'mistake' })
    expect(markup).toContain('<p class="pinned-review-next"><span class="pinned-review-move"><span>Next </span><strong>1... f6</strong>')
    expect(markup).toContain('board-quality-pill quality-mistake')
  })

  it('hides the caption at the starting position, and the pill for a pending grade', () => {
    expect(render({ moveLabel: null, quality: null })).toMatch(/<div class="pinned-review-caption"><p hidden="">/)
    const pending = render({ quality: 'pending' })
    expect(pending).toContain('<span class="board-quality-pill" hidden="">')
    expect(pending).not.toContain('quality-pending')
  })

  it('hides pieces under blindfold mode while keeping the board and caption', () => {
    const visible = render({ blindfold: false })
    const hidden = render({ blindfold: true })
    expect(visible).toContain('<svg')
    expect(hidden).not.toContain('<svg')
    expect(hidden).toContain('<strong>1. e4</strong>')
  })
})

import { describe, expect, it } from 'vitest'
import type { ReviewRow } from './analysis'
import { reviewShareText, reviewShareTitle, shareReview } from './reviewShare'

const row = (ply: number, quality: ReviewRow['quality']): ReviewRow => ({
  ply,
  moveNumber: Math.ceil(ply / 2),
  sideToMove: ply % 2 === 1 ? 'w' : 'b',
  san: 'e4',
  uci: 'e2e4',
  quality,
  phase: 'opening',
  confidence: 'standard',
})

describe('reviewShareTitle', () => {
  it('names the players when both are known', () => {
    expect(reviewShareTitle({ White: 'Ana', Black: 'Ben' })).toBe('Ana vs Ben: game review')
    expect(reviewShareTitle({ White: 'Ana', Black: '?' })).toBe('Game review')
    expect(reviewShareTitle({})).toBe('Game review')
  })
})

describe('reviewShareText', () => {
  it('gives each side its accuracy, mistakes and blunders, and the result', () => {
    const rows = [row(1, 'best'), row(2, 'mistake'), row(3, 'blunder'), row(4, 'mistake'), row(5, 'good'), row(6, 'inaccuracy')]
    expect(reviewShareText({ White: 'Ana', Black: 'Ben', Result: '1-0' }, { white: 81.24, black: 64 }, rows)).toBe(
      'Ana 81.2% accuracy, 1 blunder. Ben 64.0% accuracy, 2 mistakes. Result 1-0.'
      + ' Reviewed on-device with Stockfish in Web Chess.',
    )
  })

  it('says White and Black for unnamed players, and nothing for an unfinished game', () => {
    expect(reviewShareText({ Result: '*' }, { white: 90, black: null }, [row(1, 'best')])).toBe(
      'White 90.0% accuracy. Black not scored. Reviewed on-device with Stockfish in Web Chess.',
    )
  })
})

describe('shareReview', () => {
  const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
  const base = {
    headers: { White: 'Ana', Black: 'Ben', Result: '1-0' },
    rows: [row(1, 'best'), row(2, 'blunder')],
    rootFen: START,
    moves: ['e2e4', 'e7e5'],
    href: 'https://example.com/web-chess/',
  }

  it('shares the title, the paragraph and a link that opens the game', async () => {
    const shared: ShareData[] = []
    const result = await shareReview({ ...base, announce: () => {}, nav: { share: async data => { shared.push(data ?? {}) } } })
    expect(result).toBe('shared')
    expect(shared[0]!.title).toBe('Ana vs Ben: game review')
    expect(shared[0]!.text).toMatch(/^Ana .* Ben .*1 blunder\. Result 1-0\./)
    expect(new URL(shared[0]!.url!).hash).toMatch(/^#game=/)
  })

  it('copies the same text where there is no share sheet', async () => {
    const copied: string[] = []
    const notices: string[] = []
    const result = await shareReview({
      ...base,
      announce: text => notices.push(text),
      nav: {},
      clipboard: { writeText: async text => { copied.push(text) } },
    })
    await Promise.resolve()
    expect(result).toBe('copied')
    expect(copied[0]).toMatch(/Reviewed on-device with Stockfish in Web Chess\.\nhttps:\/\/example\.com\/web-chess\/#game=/)
    expect(notices).toEqual(['Review summary copied'])
  })

  it('says so when it can neither share nor copy', async () => {
    const notices: string[] = []
    expect(await shareReview({ ...base, announce: text => notices.push(text), nav: {}, clipboard: undefined })).toBe('cancelled')
    expect(notices).toEqual(['This browser cannot share or copy the review summary'])
  })
})

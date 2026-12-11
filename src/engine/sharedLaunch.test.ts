import { describe, expect, it } from 'vitest'
import {
  MAX_SHARED_TEXT_CHARS,
  SHARED_CHESS_COM_GAME,
  SHARED_LICHESS_FETCHING,
  SHARED_NOTHING_TO_OPEN,
  isChessComGameUrl,
  lichessGameExportUrl,
  lichessGameId,
  openSharedLaunch,
  parseSharedLaunch,
  type SharedLaunchActions,
} from './sharedLaunch'
import { isPgnFileName, sharedFieldsFromUrl, withoutSharedFields } from './shareTargetUrl'

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

describe('lichessGameId', () => {
  it('reads the eight-character id of a game link, with or without a seat and a ply', () => {
    expect(lichessGameId('https://lichess.org/q7ZvsdUF')).toBe('q7ZvsdUF')
    expect(lichessGameId('https://lichess.org/q7ZvsdUF/black')).toBe('q7ZvsdUF')
    expect(lichessGameId('https://lichess.org/q7ZvsdUF/white#32')).toBe('q7ZvsdUF')
    expect(lichessGameId('https://lichess.org/q7ZvsdUFa1b2')).toBe('q7ZvsdUF')
    expect(lichessGameId('http://www.lichess.org/q7ZvsdUF?foo=1')).toBe('q7ZvsdUF')
    expect(lichessGameId('https://m.lichess.org/q7ZvsdUF')).toBe('q7ZvsdUF')
  })

  it('refuses links that are not to one game', () => {
    expect(lichessGameId('https://lichess.org/')).toBeNull()
    expect(lichessGameId('https://lichess.org/analysis')).toBeNull()
    expect(lichessGameId('https://lichess.org/training')).toBeNull()
    expect(lichessGameId('https://lichess.org/study/abcdefgh')).toBeNull()
    expect(lichessGameId('https://lichess.org/@/someone')).toBeNull()
    expect(lichessGameId('https://lichess.org/q7ZvsdUF/edit')).toBeNull()
    expect(lichessGameId('https://lichess.org/short')).toBeNull()
    expect(lichessGameId('https://lichess.org/q7Zvs-UF')).toBeNull()
    expect(lichessGameId('https://example.org/q7ZvsdUF')).toBeNull()
    expect(lichessGameId('https://lichess.org.example.com/q7ZvsdUF')).toBeNull()
    expect(lichessGameId('javascript:alert(1)')).toBeNull()
    expect(lichessGameId('not a link')).toBeNull()
  })
})

describe('isChessComGameUrl', () => {
  it('knows chess.com game links', () => {
    expect(isChessComGameUrl('https://www.chess.com/game/live/123456789')).toBe(true)
    expect(isChessComGameUrl('https://www.chess.com/game/daily/123456')).toBe(true)
    expect(isChessComGameUrl('https://www.chess.com/analysis/game/live/123456789?tab=review')).toBe(true)
    expect(isChessComGameUrl('https://www.chess.com/live/game/123456789')).toBe(true)
    expect(isChessComGameUrl('https://www.chess.com/member/someone')).toBe(false)
    expect(isChessComGameUrl('https://lichess.org/q7ZvsdUF')).toBe(false)
  })
})

describe('parseSharedLaunch', () => {
  it('finds a Lichess game link in any field, inside a sentence', () => {
    expect(parseSharedLaunch({ text: 'https://lichess.org/q7ZvsdUF' })).toEqual({ kind: 'lichess-game', id: 'q7ZvsdUF' })
    expect(parseSharedLaunch({ url: 'https://lichess.org/q7ZvsdUF/black' })).toEqual({ kind: 'lichess-game', id: 'q7ZvsdUF' })
    expect(parseSharedLaunch({ title: 'My game', text: 'Look at this one: https://lichess.org/q7ZvsdUF.' }))
      .toEqual({ kind: 'lichess-game', id: 'q7ZvsdUF' })
  })

  it('takes a shared PGN over the link in its Site header', () => {
    const pgn = '[Event "Rated blitz game"]\n[Site "https://lichess.org/q7ZvsdUF"]\n\n1. e4 e5 2. Nf3 *'
    expect(parseSharedLaunch({ text: pgn })).toEqual({ kind: 'pgn', pgn })
    expect(parseSharedLaunch({ text: '1. e4 e5 2. Nf3 Nc6' })).toEqual({ kind: 'pgn', pgn: '1. e4 e5 2. Nf3 Nc6' })
  })

  it('recognises a chess.com game it cannot fetch', () => {
    expect(parseSharedLaunch({ text: 'https://www.chess.com/game/live/123456789' })).toEqual({ kind: 'chesscom-game' })
  })

  it('opens a shared FEN as a position', () => {
    expect(parseSharedLaunch({ text: ` ${START_FEN} ` })).toEqual({ kind: 'fen', fen: START_FEN })
  })

  it('finds nothing in an unrelated share', () => {
    expect(parseSharedLaunch({})).toBeNull()
    expect(parseSharedLaunch({ title: 'Lunch?', text: 'https://example.com/menu', url: '' })).toBeNull()
  })

  it('reads no further than the size limit', () => {
    const padded = 'x'.repeat(MAX_SHARED_TEXT_CHARS) + ' https://lichess.org/q7ZvsdUF'
    expect(parseSharedLaunch({ text: padded })).toBeNull()
  })
})

describe('share target URLs', () => {
  it('reads the fields the manifest writes, and nothing from an ordinary visit', () => {
    expect(sharedFieldsFromUrl('https://example.com/web-chess/?share_text=hello&share_title=t'))
      .toEqual({ title: 't', text: 'hello', url: null })
    expect(sharedFieldsFromUrl('https://example.com/web-chess/?share_url=https%3A%2F%2Flichess.org%2Fq7ZvsdUF'))
      .toEqual({ title: null, text: null, url: 'https://lichess.org/q7ZvsdUF' })
    expect(sharedFieldsFromUrl('https://example.com/web-chess/')).toBeNull()
    expect(sharedFieldsFromUrl('https://example.com/web-chess/?text=hello#fen=x')).toBeNull()
    expect(sharedFieldsFromUrl('not a url')).toBeNull()
  })

  it('removes the shared fields and keeps the rest', () => {
    expect(withoutSharedFields('https://example.com/web-chess/?share_text=a&share_title=b&share_url=c&keep=1#fen=x'))
      .toBe('https://example.com/web-chess/?keep=1#fen=x')
    expect(withoutSharedFields('https://example.com/web-chess/?share_text=a')).toBe('https://example.com/web-chess/')
  })
})

describe('lichessGameExportUrl', () => {
  it('asks for the moves, tags, clocks and opening, and no evaluations', () => {
    const url = new URL(lichessGameExportUrl('q7ZvsdUF'))
    expect(url.origin + url.pathname).toBe('https://lichess.org/game/export/q7ZvsdUF')
    expect(Object.fromEntries(url.searchParams)).toEqual({
      moves: 'true', tags: 'true', clocks: 'true', evals: 'false', opening: 'true', literate: 'false',
    })
  })
})

describe('isPgnFileName', () => {
  it('matches the extension, in any case', () => {
    expect(isPgnFileName('game.pgn')).toBe(true)
    expect(isPgnFileName('GAME.PGN')).toBe(true)
    expect(isPgnFileName('game.pgn.txt')).toBe(false)
    expect(isPgnFileName('notes.txt')).toBe(false)
  })
})

describe('openSharedLaunch', () => {
  function actions(overrides: Partial<SharedLaunchActions> = {}) {
    const log: string[] = []
    const value: SharedLaunchActions = {
      announce: text => log.push(`announce:${text}`),
      closeOverlays: () => log.push('closeOverlays'),
      openImport: () => log.push('openImport'),
      closeImport: () => log.push('closeImport'),
      loadFen: fen => log.push(`loadFen:${fen}`),
      importAndReview: pgn => {
        log.push(`review:${pgn}`)
        return { ok: true }
      },
      signal: new AbortController().signal,
      ...overrides,
    }
    return { value, log }
  }

  it('fetches a Lichess game and reviews it', async () => {
    const fetched: string[] = []
    const { value, log } = actions({ fetchGame: async id => { fetched.push(id); return '1. e4 e5 *' } })
    await openSharedLaunch({ text: 'https://lichess.org/q7ZvsdUF' }, value)
    expect(fetched).toEqual(['q7ZvsdUF'])
    expect(log).toEqual(['closeOverlays', 'closeImport', `announce:${SHARED_LICHESS_FETCHING}`, 'review:1. e4 e5 *'])
  })

  it('says why a fetch failed and changes nothing', async () => {
    const { value, log } = actions({ fetchGame: async () => { throw new Error('Lichess has no game at the shared link.') } })
    await openSharedLaunch({ url: 'https://lichess.org/q7ZvsdUF' }, value)
    expect(log.at(-1)).toBe('announce:Lichess has no game at the shared link.')
    expect(log.some(entry => entry.startsWith('review:'))).toBe(false)
  })

  it('drops a fetch that a later share replaced', async () => {
    const controller = new AbortController()
    const { value, log } = actions({
      signal: controller.signal,
      fetchGame: async () => {
        controller.abort()
        return '1. e4 *'
      },
    })
    await openSharedLaunch({ text: 'https://lichess.org/q7ZvsdUF' }, value)
    expect(log.some(entry => entry.startsWith('review:'))).toBe(false)
    const failing = actions({
      signal: controller.signal,
      fetchGame: async () => { throw new Error('aborted') },
    })
    await openSharedLaunch({ text: 'https://lichess.org/q7ZvsdUF' }, failing.value)
    expect(failing.log.at(-1)).toBe(`announce:${SHARED_LICHESS_FETCHING}`)
  })

  it('reviews a shared PGN and reports one it cannot read', async () => {
    const { value, log } = actions()
    await openSharedLaunch({ text: '1. e4 e5 2. Nf3 *' }, value)
    expect(log.at(-1)).toBe('review:1. e4 e5 2. Nf3 *')
    const broken = actions({ importAndReview: () => ({ ok: false, error: 'Illegal move 2. Ke5' }) })
    await openSharedLaunch({ text: '1. e4 e5 2. Ke5 *' }, broken.value)
    expect(broken.log.at(-1)).toBe('announce:Illegal move 2. Ke5')
  })

  it('opens a FEN, explains a chess.com link in the import dialog, and says when there is nothing', async () => {
    const fen = actions()
    await openSharedLaunch({ text: START_FEN }, fen.value)
    expect(fen.log).toEqual(['closeOverlays', 'closeImport', `loadFen:${START_FEN}`])
    const chessCom = actions()
    await openSharedLaunch({ text: 'https://www.chess.com/game/live/123456789' }, chessCom.value)
    expect(chessCom.log).toEqual(['closeOverlays', `announce:${SHARED_CHESS_COM_GAME}`, 'openImport'])
    const nothing = actions()
    await openSharedLaunch({ title: 'hello' }, nothing.value)
    expect(nothing.log).toEqual([`announce:${SHARED_NOTHING_TO_OPEN}`])
  })
})

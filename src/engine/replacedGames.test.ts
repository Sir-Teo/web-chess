import { describe, expect, it } from 'vitest'
import { AUTO_SAVE_MAX_BYTES, type AutoSavedGame } from './autoSave'
import {
  MAX_REPLACED_GAMES, REPLACED_GAMES_KEY, clearReplacedGames, forgetReplacedGame, keepReplacedGame, readReplacedGames,
} from './replacedGames'

function memoryStorage(limit = Number.POSITIVE_INFINITY) {
  const values = new Map<string, string>()
  return {
    values,
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      if (value.length > limit) throw new Error('QuotaExceededError')
      values.set(key, value)
    },
    removeItem: (key: string) => { values.delete(key) },
  }
}

const game = (n: number, extra: Partial<AutoSavedGame> = {}): AutoSavedGame => ({
  version: 1, savedAt: n, pgn: `1. e4 e5 {game ${n}} *`, moveCount: 2, ...extra,
})

describe('games a new one replaced', () => {
  it('come back with their opponent, clock and place', () => {
    const storage = memoryStorage()
    const played = game(1, {
      cursor: [0, 0],
      clock: { control: { initialMs: 180_000, incrementMs: 2_000 }, whiteMs: 91_000, blackMs: 120_000, flagged: null },
      play: { gameMode: 'human-vs-ai', playerColor: 'black', difficulty: 6 },
    })
    expect(keepReplacedGame(played, storage)).toBe(true)
    expect(readReplacedGames(storage)).toEqual([played])
  })

  it('are kept newest first, and only a few', () => {
    const storage = memoryStorage()
    for (let n = 1; n <= MAX_REPLACED_GAMES + 2; n++) keepReplacedGame(game(n), storage)
    expect(readReplacedGames(storage).map(kept => kept.savedAt)).toEqual([7, 6, 5, 4, 3])
  })

  it('are listed once however often the same game is replaced', () => {
    const storage = memoryStorage()
    keepReplacedGame(game(1), storage)
    keepReplacedGame(game(2), storage)
    keepReplacedGame({ ...game(1), savedAt: 9 }, storage)
    expect(readReplacedGames(storage).map(kept => kept.savedAt)).toEqual([9, 2])
  })

  it('leave the list when they are put back or cleared', () => {
    const storage = memoryStorage()
    keepReplacedGame(game(1), storage)
    keepReplacedGame(game(2), storage)
    forgetReplacedGame(game(2), storage)
    expect(readReplacedGames(storage).map(kept => kept.savedAt)).toEqual([1])
    forgetReplacedGame(game(1), storage)
    expect(storage.values.has(REPLACED_GAMES_KEY)).toBe(false)
    keepReplacedGame(game(3), storage)
    clearReplacedGames(storage)
    expect(readReplacedGames(storage)).toEqual([])
  })

  it('give up the oldest when storage is short, and say so when nothing fits', () => {
    const one = JSON.stringify([game(1)]).length
    const storage = memoryStorage(one * 2)
    for (let n = 1; n <= 3; n++) expect(keepReplacedGame(game(n), storage)).toBe(true)
    expect(readReplacedGames(storage).map(kept => kept.savedAt)).toEqual([3, 2])
    expect(keepReplacedGame(game(1), memoryStorage(10))).toBe(false)
    expect(keepReplacedGame(game(1, { pgn: 'x'.repeat(AUTO_SAVE_MAX_BYTES) }), memoryStorage())).toBe(false)
    expect(keepReplacedGame(game(1), null)).toBe(false)
  })

  it('ignore what is not a stored game', () => {
    const storage = memoryStorage()
    for (const text of ['', 'not json', '{}', 'null']) {
      storage.values.set(REPLACED_GAMES_KEY, text)
      expect(readReplacedGames(storage)).toEqual([])
    }
    storage.values.set(REPLACED_GAMES_KEY, JSON.stringify([null, { version: 1, pgn: '' }, game(4)]))
    expect(readReplacedGames(storage)).toEqual([game(4)])
  })
})

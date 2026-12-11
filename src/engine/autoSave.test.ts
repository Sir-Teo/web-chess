import { describe, expect, it } from 'vitest'
import {
  AUTO_SAVED_GAME_KEY,
  AUTO_SAVE_MAX_BYTES,
  AUTO_SAVE_MAX_WAIT_MS,
  autoSaveDelayMs,
  clearAutoSavedGame,
  readAutoSavedGame,
  writeAutoSavedGame,
  normalizeAutoSavedClock,
  normalizeAutoSavedPlay,
  normalizeAutoSavedCursor,
  type AutoSavedGame,
} from './autoSave'

const PGN = '[Event "Casual"]\n\n1. e4 e5 2. Nf3 *'

describe('selected position recovery', () => {
  it.each([[], [0, 0], [0, 1, 0]].map(cursor => ({ cursor })))('round-trips cursor $cursor without truncating the game', ({ cursor }) => {
    const { storage } = stubStorage()
    expect(writeAutoSavedGame(PGN, 3, storage, 1234, undefined, undefined, false, cursor)).toBe('saved')
    expect(readAutoSavedGame(storage)).toEqual({ version: 1, savedAt: 1234, pgn: PGN, moveCount: 3, cursor })
  })

  it.each([null, '0,1', {}, [-1], [1.5], [Number.NaN], [Number.POSITIVE_INFINITY], [0, '1'], [null]].map(cursor => ({ cursor })))('ignores malformed cursor metadata $cursor while retaining the saved game', ({ cursor }) => {
    const { storage } = stubStorage()
    storage.setItem(AUTO_SAVED_GAME_KEY, JSON.stringify({ version: 1, savedAt: 1234, pgn: PGN, moveCount: 3, cursor }))
    expect(readAutoSavedGame(storage)).toEqual({ version: 1, savedAt: 1234, pgn: PGN, moveCount: 3 })
  })

  it('bounds cursor data and rejects holes instead of accepting absent indices', () => {
    expect(normalizeAutoSavedCursor(Array(2))).toBeUndefined()
    expect(normalizeAutoSavedCursor(Array(10_001).fill(0))).toBeUndefined()
    expect(normalizeAutoSavedCursor([])).toEqual([])
  })
})

/** Just the three methods autoSave reaches for. */
function stubStorage(overrides: Partial<Storage> = {}) {
  const entries = new Map<string, string>()
  const storage = {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => { entries.set(key, String(value)) },
    removeItem: (key: string) => { entries.delete(key) },
    ...overrides,
  }
  return { storage, entries }
}

describe('writing and reading back', () => {
  const ownershipBase: AutoSavedGame = { version: 1, savedAt: 1234, pgn: PGN, moveCount: 3 }
  const ownershipClock = { control: { initialMs: 180000, incrementMs: 2000 }, whiteMs: 120000, blackMs: 130000, flagged: null }
  const ownershipPlay = { gameMode: 'human-vs-human' as const, playerColor: 'white' as const, difficulty: 4 }
  it.each([
    { label: 'root instead of last move', previous: { cursor: [0, 0, 0] }, next: { cursor: [] } },
    { label: 'another variation', previous: { cursor: [0, 0] }, next: { cursor: [1, 0] } },
    { label: 'clock bank', previous: { clock: ownershipClock }, next: { clock: { ...ownershipClock, whiteMs: 119000 } } },
    { label: 'added clock', previous: {}, next: { clock: ownershipClock } },
    { label: 'player colour', previous: { play: ownershipPlay }, next: { play: { ...ownershipPlay, playerColor: 'black' as const } } },
    { label: 'opponent', previous: { play: ownershipPlay }, next: { play: { ...ownershipPlay, gameMode: 'human-vs-ai' as const } } },
  ])('keeps another tab’s $label even with the same PGN and timestamp', ({ previous, next }) => {
    const { storage } = stubStorage()
    const owned = { ...ownershipBase, ...previous }
    const incoming = { ...ownershipBase, ...next }
    storage.setItem(AUTO_SAVED_GAME_KEY, JSON.stringify(incoming))
    clearAutoSavedGame(storage, owned)
    expect(readAutoSavedGame(storage)).toEqual(incoming)
  })

  it.each([
    { cursor: [] },
    { clock: ownershipClock },
    { play: ownershipPlay },
    { moveCount: 0, positionStudy: true },
  ])('clears an owned snapshot with matching context %j', context => {
    const { storage } = stubStorage()
    const owned = { ...ownershipBase, ...context }
    storage.setItem(AUTO_SAVED_GAME_KEY, JSON.stringify(owned))
    clearAutoSavedGame(storage, owned)
    expect(readAutoSavedGame(storage)).toBeNull()
  })

  it('compares validated clock/play values rather than object key order', () => {
    const { storage } = stubStorage()
    writeAutoSavedGame(PGN, 3, storage, 1234, ownershipClock, ownershipPlay, false, [])
    clearAutoSavedGame(storage, { savedAt: 1234, pgn: PGN, cursor: [],
      clock: { blackMs: 130000, whiteMs: 120000.8, flagged: null, control: { incrementMs: 2000, initialMs: 180000 } },
      play: { difficulty: 4, playerColor: 'white', gameMode: 'human-vs-human' } })
    expect(readAutoSavedGame(storage)).toBeNull()
  })

  it('keeps a changed study declaration at the same PGN and timestamp', () => {
    const { storage } = stubStorage()
    const owned = { ...ownershipBase, moveCount: 0 }
    const incoming = { ...owned, positionStudy: true }
    storage.setItem(AUTO_SAVED_GAME_KEY, JSON.stringify(incoming))
    clearAutoSavedGame(storage, owned)
    expect(readAutoSavedGame(storage)).toEqual(incoming)
  })

  it('keeps another tab’s recovery when this empty tab never saved a game', () => {
    const { storage } = stubStorage()
    writeAutoSavedGame(PGN, 3, storage, 1234)
    clearAutoSavedGame(storage, null)
    expect(readAutoSavedGame(storage)?.pgn).toBe(PGN)
  })

  it('clears the same snapshot after its owning tab starts an empty game', () => {
    const { storage } = stubStorage()
    writeAutoSavedGame(PGN, 3, storage, 1234)
    clearAutoSavedGame(storage, { savedAt: 1234, pgn: PGN })
    expect(readAutoSavedGame(storage)).toBeNull()
  })

  it('keeps a newer save of the same game from another tab', () => {
    const { storage } = stubStorage()
    writeAutoSavedGame(PGN, 3, storage, 2345)
    clearAutoSavedGame(storage, { savedAt: 1234, pgn: PGN })
    expect(readAutoSavedGame(storage)?.savedAt).toBe(2345)
  })

  it('keeps another game even if its save timestamp matches', () => {
    const { storage } = stubStorage()
    writeAutoSavedGame('1. d4 *', 1, storage, 1234)
    clearAutoSavedGame(storage, { savedAt: 1234, pgn: PGN })
    expect(readAutoSavedGame(storage)?.pgn).toBe('1. d4 *')
  })

  it('round-trips a standalone position with no invented moves', () => {
    const { storage } = stubStorage()
    const pgn = '[SetUp "1"]\n[FEN "4k3/8/8/8/8/8/4P3/4K3 w - - 0 1"]\n\n{position note} *'
    expect(writeAutoSavedGame(pgn, 0, storage, 1234, undefined, undefined, true)).toBe('saved')
    expect(readAutoSavedGame(storage)).toEqual({ version: 1, savedAt: 1234, pgn, moveCount: 0, positionStudy: true })
  })

  it('does not label a game with moves as a standalone position', () => {
    const { storage } = stubStorage()
    expect(writeAutoSavedGame(PGN, 3, storage, 1234, undefined, undefined, true)).toBe('saved')
    expect(readAutoSavedGame(storage)?.positionStudy).toBeUndefined()
  })

  it('still refuses empty text and negative counts when position saving is enabled', () => {
    const { storage } = stubStorage()
    expect(writeAutoSavedGame('', 0, storage, 1234, undefined, undefined, true)).toBe('empty')
    expect(writeAutoSavedGame(PGN, -1, storage, 1234, undefined, undefined, true)).toBe('empty')
  })

  it('round-trips the game in progress', () => {
    const { storage } = stubStorage()
    expect(writeAutoSavedGame(PGN, 3, storage, 1234)).toBe('saved')
    expect(readAutoSavedGame(storage)).toEqual({ version: 1, savedAt: 1234, pgn: PGN, moveCount: 3 })
  })

  it('overwrites rather than accumulating', () => {
    const { storage, entries } = stubStorage()
    writeAutoSavedGame(PGN, 3, storage, 1)
    writeAutoSavedGame('1. d4 *', 1, storage, 2)

    expect(entries.size).toBe(1)
    expect(readAutoSavedGame(storage)?.pgn).toBe('1. d4 *')
  })

  it('clears the slot for an untouched board instead of storing it', () => {
    const { storage, entries } = stubStorage()
    writeAutoSavedGame(PGN, 3, storage, 1)

    expect(writeAutoSavedGame('', 0, storage, 2)).toBe('empty')
    expect(entries.has(AUTO_SAVED_GAME_KEY)).toBe(false)
    expect(writeAutoSavedGame(PGN, 0, storage, 3)).toBe('empty')
    expect(writeAutoSavedGame('   ', 5, storage, 4)).toBe('empty')
  })

  it('preserves the last successful recovery when the new game is too large', () => {
    const { storage, entries } = stubStorage()
    writeAutoSavedGame(PGN, 3, storage, 1)

    expect(writeAutoSavedGame('x'.repeat(AUTO_SAVE_MAX_BYTES + 10), 3, storage, 2)).toBe('too-large')
    expect(entries.has(AUTO_SAVED_GAME_KEY)).toBe(true)
    expect(readAutoSavedGame(storage)?.pgn).toBe(PGN)
  })

  it('reports a storage that refuses the write', () => {
    const { storage } = stubStorage({
      setItem: () => { throw new Error('QuotaExceededError') },
    })
    expect(writeAutoSavedGame(PGN, 3, storage, 1)).toBe('failed')
  })

  it('does nothing at all without storage', () => {
    expect(writeAutoSavedGame(PGN, 3, null, 1)).toBe('failed')
    expect(readAutoSavedGame(null)).toBeNull()
    expect(() => clearAutoSavedGame(null)).not.toThrow()
  })
})

describe('refusing to restore something unusable', () => {
  it('reads nothing from an empty or corrupt slot', () => {
    const { storage } = stubStorage()
    expect(readAutoSavedGame(storage)).toBeNull()

    storage.setItem(AUTO_SAVED_GAME_KEY, '{not json')
    expect(readAutoSavedGame(storage)).toBeNull()
  })

  it('rejects a version it does not know', () => {
    const { storage } = stubStorage()
    storage.setItem(AUTO_SAVED_GAME_KEY, JSON.stringify({ version: 2, savedAt: 1, pgn: PGN }))
    expect(readAutoSavedGame(storage)).toBeNull()
  })

  it('rejects a snapshot with no PGN or no usable timestamp', () => {
    const { storage } = stubStorage()
    storage.setItem(AUTO_SAVED_GAME_KEY, JSON.stringify({ version: 1, savedAt: 1, pgn: '   ' }))
    expect(readAutoSavedGame(storage)).toBeNull()

    storage.setItem(AUTO_SAVED_GAME_KEY, JSON.stringify({ version: 1, savedAt: 'yesterday', pgn: PGN }))
    expect(readAutoSavedGame(storage)).toBeNull()
  })

  it('treats a missing or nonsense move count as zero', () => {
    const { storage } = stubStorage()
    storage.setItem(AUTO_SAVED_GAME_KEY, JSON.stringify({ version: 1, savedAt: 1, pgn: PGN }))
    expect(readAutoSavedGame(storage)?.moveCount).toBe(0)

    storage.setItem(AUTO_SAVED_GAME_KEY, JSON.stringify({ version: 1, savedAt: 1, pgn: PGN, moveCount: Number.NaN }))
    expect(readAutoSavedGame(storage)?.moveCount).toBe(0)
  })

  it('clears the slot on request', () => {
    const { storage } = stubStorage()
    writeAutoSavedGame(PGN, 3, storage, 1)
    clearAutoSavedGame(storage)
    expect(readAutoSavedGame(storage)).toBeNull()
  })
})

/**
 * The scheduling half. A plain debounce is the wrong tool for an input that
 * never goes quiet, and the evaluation map does not go quiet while the engine
 * searches -- every flush is a new identity, ten times a second.
 */
describe('deciding when to write', () => {
  const DEBOUNCE = 700

  it('waits the full debounce when nothing has been written yet', () => {
    expect(autoSaveDelayMs(10_000, null, DEBOUNCE)).toBe(DEBOUNCE)
  })

  it('waits the full debounce while the deadline is far off', () => {
    expect(autoSaveDelayMs(10_000, 9_900, DEBOUNCE)).toBe(DEBOUNCE)
  })

  it('shortens the wait as the deadline approaches', () => {
    // 4.6s since the last write, so 400ms of the 5s budget is left.
    expect(autoSaveDelayMs(14_600, 10_000, DEBOUNCE)).toBe(400)
  })

  it('writes immediately once the deadline has passed', () => {
    expect(autoSaveDelayMs(15_000, 10_000, DEBOUNCE)).toBe(0)
    expect(autoSaveDelayMs(30_000, 10_000, DEBOUNCE)).toBe(0)
  })

  /**
   * The failure this exists to stop: a change every 100ms, forever. A plain
   * debounce never fires; this schedules a write at the deadline.
   */
  it('still lands a write under a change every 100ms', () => {
    const lastWriteAt = 0
    let now = 0
    let fired: number | null = null

    for (let step = 0; step < 200; step += 1) {
      const delay = autoSaveDelayMs(now, lastWriteAt, DEBOUNCE)
      if (delay === 0 || delay < 100) {
        fired = now + delay
        break
      }
      now += 100
    }

    expect(fired).not.toBeNull()
    expect(fired!).toBeLessThanOrEqual(AUTO_SAVE_MAX_WAIT_MS)
  })
})

describe('the clock a timed game leaves behind', () => {
  const clock = {
    control: { initialMs: 180_000, incrementMs: 2_000 },
    whiteMs: 91_400,
    blackMs: 120_000,
    flagged: null,
  }

  it('round-trips beside the moves', () => {
    const { storage } = stubStorage()
    writeAutoSavedGame('1. e4 *', 1, storage, 5, clock)
    expect(readAutoSavedGame(storage)?.clock).toEqual(clock)
  })

  it('leaves an untimed game without one, rather than inventing a control', () => {
    const { storage } = stubStorage()
    writeAutoSavedGame('1. e4 *', 1, storage, 5)
    expect(readAutoSavedGame(storage)?.clock).toBeUndefined()
  })

  it('keeps a flag, so a game already lost on time does not come back playable', () => {
    const { storage } = stubStorage()
    writeAutoSavedGame('1. e4 *', 1, storage, 5, { ...clock, whiteMs: 0, flagged: 'w' })
    expect(readAutoSavedGame(storage)?.clock?.flagged).toBe('w')
  })

  /**
   * A half-written clock would restore a game with a side already on zero,
   * which is worse than restoring it untimed.
   */
  it('drops anything it cannot fully believe', () => {
    expect(normalizeAutoSavedClock(undefined)).toBeUndefined()
    expect(normalizeAutoSavedClock('nope')).toBeUndefined()
    expect(normalizeAutoSavedClock({ whiteMs: 1, blackMs: 1 })).toBeUndefined()
    expect(normalizeAutoSavedClock({ control: { initialMs: 0, incrementMs: 0 }, whiteMs: 1, blackMs: 1 })).toBeUndefined()
    expect(normalizeAutoSavedClock({ control: { initialMs: 60_000, incrementMs: 0 }, whiteMs: -1, blackMs: 1 })).toBeUndefined()
    expect(normalizeAutoSavedClock({ control: { initialMs: 60_000, incrementMs: 0 }, whiteMs: 1, blackMs: Number.NaN })).toBeUndefined()
  })

  it('reads a clock with an unknown flag value as unflagged rather than refusing it', () => {
    expect(normalizeAutoSavedClock({ ...clock, flagged: 'x' })?.flagged).toBeNull()
  })

  it('leaves a snapshot written before clocks existed readable', () => {
    const { storage } = stubStorage()
    storage.setItem('webchess:auto-saved-game:v1', JSON.stringify({ version: 1, savedAt: 5, pgn: '1. e4 *', moveCount: 1 }))
    const read = readAutoSavedGame(storage)
    expect(read?.pgn).toBe('1. e4 *')
    expect(read?.clock).toBeUndefined()
  })
})

describe('the game that was being played', () => {
  const play = { gameMode: 'human-vs-ai' as const, playerColor: 'black' as const, difficulty: 6 }

  it('round-trips beside the moves and the clock', () => {
    const { storage } = stubStorage()
    writeAutoSavedGame('1. e4 *', 1, storage, 5, undefined, play)
    expect(readAutoSavedGame(storage)?.play).toEqual(play)
  })

  /** An imported PGN under analysis has no side to take. */
  it('is absent for a board that was being analysed rather than played', () => {
    const { storage } = stubStorage()
    writeAutoSavedGame('1. e4 *', 1, storage, 5)
    expect(readAutoSavedGame(storage)?.play).toBeUndefined()
  })

  it('refuses a game mode it does not know', () => {
    expect(normalizeAutoSavedPlay({ ...play, gameMode: 'human-vs-dog' })).toBeUndefined()
    expect(normalizeAutoSavedPlay({ playerColor: 'white', difficulty: 4 })).toBeUndefined()
    expect(normalizeAutoSavedPlay(null)).toBeUndefined()
  })

  /** Learner is level 0; a game against it must come back as Learner, not Beginner. */
  it('keeps a Learner game at Learner', () => {
    expect(normalizeAutoSavedPlay({ ...play, difficulty: 0 })?.difficulty).toBe(0)
    const { storage } = stubStorage()
    writeAutoSavedGame('1. e4 *', 1, storage, 5, undefined, { ...play, difficulty: 0 })
    expect(readAutoSavedGame(storage)?.play?.difficulty).toBe(0)
  })

  /** A stale difficulty should still load a game, not discard it. */
  it('clamps the difficulty instead of rejecting the session', () => {
    expect(normalizeAutoSavedPlay({ ...play, difficulty: 99 })?.difficulty).toBe(8)
    expect(normalizeAutoSavedPlay({ ...play, difficulty: -3 })?.difficulty).toBe(0)
    expect(normalizeAutoSavedPlay({ ...play, difficulty: 'hard' })?.difficulty).toBe(4)
  })

  it('reads an unknown colour as white rather than refusing the session', () => {
    expect(normalizeAutoSavedPlay({ ...play, playerColor: 'green' })?.playerColor).toBe('white')
  })
})

describe('a resignation surviving a reload', () => {
  const session = { gameMode: 'human-vs-ai', playerColor: 'white', difficulty: 4 }

  it('carries who resigned', () => {
    expect(normalizeAutoSavedPlay({ ...session, resignedBy: 'w' })?.resignedBy).toBe('w')
    expect(normalizeAutoSavedPlay({ ...session, resignedBy: 'b' })?.resignedBy).toBe('b')
  })

  it('leaves a game still being played without one', () => {
    expect(normalizeAutoSavedPlay(session)?.resignedBy).toBeUndefined()
  })

  /** A stale or hand-edited slot must not put a third side on the board. */
  it('refuses anything that is not a side', () => {
    for (const bad of ['white', 'W', '', 0, true, null, {}]) {
      expect(normalizeAutoSavedPlay({ ...session, resignedBy: bad })?.resignedBy).toBeUndefined()
    }
  })
})

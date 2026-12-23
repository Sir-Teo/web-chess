import { type KeyValueStorage, getLocalStorage, readStorage, removeStorage, writeStorage } from './storage'
import type { ClockSide, TimeControl } from './chessClock'

/**
 * Keeps the game in progress somewhere it survives a reload, so a refresh does
 * not throw away an analysis. Distinct from the library: one slot, overwritten
 * constantly, and the reader never asked for it.
 *
 * Storage is injected so it can be tested without a browser.
 */

export const AUTO_SAVED_GAME_KEY = 'webchess:auto-saved-game:v1'
export const AUTO_SAVE_MAX_BYTES = 2 * 1024 * 1024

/**
 * A timed game's clock, as much of it as survives being closed.
 *
 * Banks only, never a running side: the reader was not thinking while the page
 * was shut, so a restored clock is a stopped one and resuming is a decision.
 * Without it a reload would be a free escape from a lost position.
 */
export type AutoSavedClock = {
  control: TimeControl
  whiteMs: number
  blackMs: number
  flagged: ClockSide | null
}

/**
 * Who was playing, and as what.
 *
 * Without this "pick up where you left off" restored the moves into the
 * analysis board: a game against the engine came back as a position to study,
 * with no opponent and no clock. Absent when the game was not being played --
 * an imported PGN being analysed has no side to take.
 */
export type AutoSavedPlay = {
  gameMode: 'human-vs-human' | 'human-vs-ai' | 'ai-vs-ai'
  playerColor: 'white' | 'black'
  /** 1-8; see `useAiPlayer`. Clamped rather than rejected, so a stale value still loads. */
  difficulty: number
  /**
   * Who resigned, when someone did. Absent for a game still being played.
   *
   * A resignation is not in the position and not in the clock, so without
   * this a reload un-resigns the game: the board comes back playable, the
   * result reverts, and the game that was over is offered as unfinished.
   */
  resignedBy?: 'w' | 'b'
}

export type AutoSavedGame = {
  version: 1
  savedAt: number
  pgn: string
  /** Plies at the time of writing, so the prompt can say how much is at stake. */
  moveCount: number
  /** Explicitly saved starting-position study, without fabricated plies. */
  positionStudy?: boolean
  /** Child indices from the root to the selected position; absent in older saves. */
  cursor?: number[]
  /** Absent for an untimed game, which is most of them. */
  clock?: AutoSavedClock
  /** Absent when the board was being analysed rather than played. */
  play?: AutoSavedPlay
}

/**
 * The longest the slot may go unwritten while something keeps changing.
 *
 * A plain debounce fires only once its input goes quiet, and the evaluation
 * map the auto-save watches never does while the engine is searching: a
 * reading with more nodes at the same depth counts as an improvement, so every
 * 100ms flush is a new map. A debounce alone would never elapse, and a game
 * review or an infinite search could run for minutes with nothing written.
 */
export const AUTO_SAVE_MAX_WAIT_MS = 5_000

/**
 * How long to wait before writing, given when the last write landed.
 *
 * The debounce still governs the quiet case -- a burst of moves writes once.
 * The deadline governs the noisy one: the wait shrinks as it approaches and
 * reaches zero at it, so a stream of changes 100ms apart still lands a write
 * every {@link AUTO_SAVE_MAX_WAIT_MS} instead of none at all.
 */
export function autoSaveDelayMs(
  now: number,
  lastWriteAt: number | null,
  debounceMs: number,
  maxWaitMs: number = AUTO_SAVE_MAX_WAIT_MS,
): number {
  const debounce = Math.max(0, debounceMs)
  if (lastWriteAt === null) return debounce
  const untilDeadline = maxWaitMs - (now - lastWriteAt)
  if (untilDeadline <= 0) return 0
  return Math.min(debounce, untilDeadline)
}

export type AutoSaveWriteResult = 'saved' | 'too-large' | 'empty' | 'failed'

type AutoSaveStorage = KeyValueStorage

function serializedByteLength(value: string): number {
  try {
    if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(value).byteLength
  } catch {
    // Fall back to the UTF-16 length when TextEncoder is blocked.
  }
  return value.length
}

function positiveMs(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.trunc(value) : null
}

/**
 * A stored clock, or nothing.
 *
 * Every field is checked rather than trusted, the way every other reader here
 * works: a half-written clock would restore a game with one side already on
 * zero, which is worse than restoring it untimed.
 */
export function normalizeAutoSavedClock(value: unknown): AutoSavedClock | undefined {
  if (!value || typeof value !== 'object') return undefined
  const raw = value as Record<string, unknown>
  const control = raw.control as Record<string, unknown> | undefined
  if (!control || typeof control !== 'object') return undefined

  const initialMs = positiveMs(control.initialMs)
  const incrementMs = positiveMs(control.incrementMs)
  const whiteMs = positiveMs(raw.whiteMs)
  const blackMs = positiveMs(raw.blackMs)
  if (initialMs === null || initialMs <= 0) return undefined
  if (incrementMs === null || whiteMs === null || blackMs === null) return undefined

  const flagged = raw.flagged === 'w' || raw.flagged === 'b' ? raw.flagged : null
  return { control: { initialMs, incrementMs }, whiteMs, blackMs, flagged }
}

const GAME_MODES = new Set(['human-vs-human', 'human-vs-ai', 'ai-vs-ai'])

/** The game being played, or nothing. Clamps the difficulty rather than refusing it. */
export function normalizeAutoSavedPlay(value: unknown): AutoSavedPlay | undefined {
  if (!value || typeof value !== 'object') return undefined
  const raw = value as Record<string, unknown>
  if (typeof raw.gameMode !== 'string' || !GAME_MODES.has(raw.gameMode)) return undefined
  const playerColor = raw.playerColor === 'black' ? 'black' : 'white'
  // 0 is Learner, the level below Stockfish's own Elo floor; the same 0-8
  // range `loadPersistedSettings` keeps for `lastDifficulty`.
  const difficulty = typeof raw.difficulty === 'number' && Number.isFinite(raw.difficulty)
    ? Math.min(8, Math.max(0, Math.trunc(raw.difficulty)))
    : 4
  const resignedBy = raw.resignedBy === 'w' || raw.resignedBy === 'b' ? raw.resignedBy : undefined
  return { gameMode: raw.gameMode as AutoSavedPlay['gameMode'], playerColor, difficulty, resignedBy }
}

export function normalizeAutoSavedCursor(value: unknown): number[] | undefined {
  if (!Array.isArray(value) || value.length > 10_000) return undefined
  for (const index of value) {
    if (!Number.isSafeInteger(index) || index < 0) return undefined
  }
  return [...value]
}

/** A stored game, or nothing. Checked field by field: storage is outside the app's control. */
export function normalizeAutoSavedGame(value: unknown): AutoSavedGame | null {
  const parsed = value as Partial<AutoSavedGame> | null
  if (!parsed || parsed.version !== 1) return null
  if (typeof parsed.pgn !== 'string' || !parsed.pgn.trim()) return null
  if (typeof parsed.savedAt !== 'number' || !Number.isFinite(parsed.savedAt)) return null
  const moveCount = typeof parsed.moveCount === 'number' && Number.isFinite(parsed.moveCount)
    ? Math.max(0, Math.trunc(parsed.moveCount))
    : 0
  const clock = normalizeAutoSavedClock(parsed.clock)
  const play = normalizeAutoSavedPlay(parsed.play)
  const cursor = normalizeAutoSavedCursor(parsed.cursor)
  return {
    version: 1,
    savedAt: parsed.savedAt,
    pgn: parsed.pgn,
    moveCount,
    ...(parsed.positionStudy === true && moveCount === 0 ? { positionStudy: true } : {}),
    ...(clock ? { clock } : {}),
    ...(play ? { play } : {}),
    ...(cursor ? { cursor } : {}),
  }
}

export function readAutoSavedGame(
  storage: AutoSaveStorage | null = getLocalStorage(),
): AutoSavedGame | null {
  if (!storage) return null
  try {
    const raw = readStorage(AUTO_SAVED_GAME_KEY, storage)
    return raw ? normalizeAutoSavedGame(JSON.parse(raw)) : null
  } catch {
    return null
  }
}

export function writeAutoSavedGame(
  pgn: string,
  moveCount: number,
  storage: AutoSaveStorage | null = getLocalStorage(),
  savedAt = Date.now(),
  clock?: AutoSavedClock,
  play?: AutoSavedPlay,
  positionStudy = false,
  cursor?: readonly number[],
): AutoSaveWriteResult {
  if (!storage) return 'failed'
  const savePosition = positionStudy && moveCount === 0
  if (!pgn.trim() || (moveCount <= 0 && !savePosition)) {
    // An untouched board should not offer to restore nothing.
    clearAutoSavedGame(storage)
    return 'empty'
  }

  try {
    const savedCursor = normalizeAutoSavedCursor(cursor)
    const snapshot: AutoSavedGame = {
      version: 1,
      savedAt,
      pgn,
      moveCount: Math.max(0, Math.trunc(moveCount)),
      ...(savePosition ? { positionStudy: true } : {}),
      ...(clock ? { clock } : {}),
      ...(play ? { play } : {}),
      ...(savedCursor ? { cursor: savedCursor } : {}),
    }
    const serialized = JSON.stringify(snapshot)
    if (serializedByteLength(serialized) > AUTO_SAVE_MAX_BYTES) {
      // Keep the last successful recovery. The UI reports that the latest
      // changes are unsaved and offers a full PGN download.
      return 'too-large'
    }
    return writeStorage(AUTO_SAVED_GAME_KEY, serialized, storage) ? 'saved' : 'failed'
  } catch {
    return 'failed'
  }
}

/** The last successful write owned by a page, without retaining a second tree. */
export type AutoSaveRevision = Pick<AutoSavedGame, 'savedAt' | 'pgn' | 'clock' | 'play' | 'cursor' | 'positionStudy'>

function recoveryContext(revision: AutoSaveRevision): string {
  // PGN carries the whole tree, but not the selected node or live clock/session.
  // Normalize both sides so property order and omitted defaults do not invent
  // differences between a successful write and its validated readback.
  return JSON.stringify({
    clock: normalizeAutoSavedClock(revision.clock),
    play: normalizeAutoSavedPlay(revision.play),
    cursor: normalizeAutoSavedCursor(revision.cursor),
    positionStudy: revision.positionStudy === true,
  })
}

/** Explicit discard omits the revision; an empty page can only clear its own save. */
export function clearAutoSavedGame(
  storage: AutoSaveStorage | null = getLocalStorage(),
  revision?: AutoSaveRevision | null,
): void {
  if (revision === null) return
  if (revision) {
    const current = readAutoSavedGame(storage)
    if (current?.savedAt !== revision.savedAt || current.pgn !== revision.pgn
      || recoveryContext(current) !== recoveryContext(revision)) return
  }
  removeStorage(AUTO_SAVED_GAME_KEY, storage)
}

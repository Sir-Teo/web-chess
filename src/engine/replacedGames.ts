import { AUTO_SAVE_MAX_BYTES, normalizeAutoSavedGame, type AutoSavedGame } from './autoSave'
import { type KeyValueStorage, getLocalStorage, readStorage, removeStorage, writeStorage } from './storage'

/**
 * The games a new one took the board from.
 *
 * Starting a game used to destroy the one on the board: the auto-save holds a
 * single game and follows the board, and the library holds only what the reader
 * chose to save. A few are kept here, newest first, with the opponent and clock
 * they had, so that "Undo" and the Library can put one back as it was.
 */

export const REPLACED_GAMES_KEY = 'webchess:replaced-games:v1'
export const MAX_REPLACED_GAMES = 5

export function readReplacedGames(storage: KeyValueStorage | null = getLocalStorage()): AutoSavedGame[] {
  try {
    const parsed: unknown = JSON.parse(readStorage(REPLACED_GAMES_KEY, storage) ?? '[]')
    if (!Array.isArray(parsed)) return []
    return parsed.flatMap(item => normalizeAutoSavedGame(item) ?? []).slice(0, MAX_REPLACED_GAMES)
  } catch {
    return []
  }
}

/** False when nothing could be kept. The oldest give way first when storage is short. */
export function keepReplacedGame(game: AutoSavedGame, storage: KeyValueStorage | null = getLocalStorage()): boolean {
  const kept = [game, ...readReplacedGames(storage).filter(other => other.pgn !== game.pgn)].slice(0, MAX_REPLACED_GAMES)
  for (; kept.length; kept.pop()) {
    const text = JSON.stringify(kept)
    // Two bytes a character at most in storage; the auto-save needs its room too.
    if (text.length <= AUTO_SAVE_MAX_BYTES / 2 && writeStorage(REPLACED_GAMES_KEY, text, storage)) return true
  }
  return false
}

/** Once a game is back on the board it is no longer a replaced one. */
export function forgetReplacedGame(game: AutoSavedGame, storage: KeyValueStorage | null = getLocalStorage()): void {
  const rest = readReplacedGames(storage).filter(other => other.savedAt !== game.savedAt || other.pgn !== game.pgn)
  if (rest.length) writeStorage(REPLACED_GAMES_KEY, JSON.stringify(rest), storage)
  else removeStorage(REPLACED_GAMES_KEY, storage)
}

export function clearReplacedGames(storage: KeyValueStorage | null = getLocalStorage()): void {
  removeStorage(REPLACED_GAMES_KEY, storage)
}

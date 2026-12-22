import { useSyncExternalStore } from 'react'

/** The networks there are, by the Lichess rating they were trained on. */
export const HUMAN_LEVELS = [1100, 1300, 1500, 1700, 1900] as const
export type HumanLevel = typeof HUMAN_LEVELS[number]

export type HumanSettings = {
  /** The rating the reader is compared with. */
  level: HumanLevel
  /** Whether Learner and Beginner choose their moves as people do. */
  opponent: boolean
}

export const HUMAN_SETTINGS_KEY = 'webchess:human-model:v1'
const DEFAULTS: HumanSettings = { level: 1500, opponent: false }
const CHANGED = 'webchess-human-change'

export function parseHumanSettings(text: string | null): HumanSettings {
  try {
    const value = JSON.parse(text ?? '') as Partial<HumanSettings> | null
    return {
      level: HUMAN_LEVELS.find(level => level === value?.level) ?? DEFAULTS.level,
      opponent: value?.opponent === true,
    }
  } catch {
    return DEFAULTS
  }
}

const read = () => { try { return localStorage.getItem(HUMAN_SETTINGS_KEY) } catch { return null } }
export const readHumanSettings = (): HumanSettings => parseHumanSettings(read())

export function setHumanSettings(settings: HumanSettings): void {
  try { localStorage.setItem(HUMAN_SETTINGS_KEY, JSON.stringify(settings)) } catch { /* A private window keeps none. */ }
  window.dispatchEvent(new Event(CHANGED))
}

function subscribe(listener: () => void) {
  window.addEventListener(CHANGED, listener)
  window.addEventListener('storage', listener)
  return () => {
    window.removeEventListener(CHANGED, listener)
    window.removeEventListener('storage', listener)
  }
}

export function useHumanSettings(): HumanSettings {
  return parseHumanSettings(useSyncExternalStore(subscribe, read, () => null))
}

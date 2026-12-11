import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  DEFAULT_PERSISTED_SETTINGS,
  defaultHashMb,
  defaultMultiPv,
  defaultPersistedSettings,
  loadPersistedSettings,
  persistSettings,
  resolveTheme,
  type PersistedAppSettings,
} from './appSettings'
import { recommendedHashMb, recommendedMultiPv } from './profiles'
import { ANALYSIS_SETTINGS_STORAGE_KEY } from '../storageKeys'

/** A localStorage stand-in, so nothing here depends on a browser. */
function installStorage(initial?: string, overrides: Partial<Storage> = {}) {
  const entries = new Map<string, string>()
  if (initial !== undefined) entries.set(ANALYSIS_SETTINGS_STORAGE_KEY, initial)
  const storage = {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => { entries.set(key, String(value)) },
    removeItem: (key: string) => { entries.delete(key) },
    clear: () => entries.clear(),
    key: () => null,
    length: 0,
    ...overrides,
  } as unknown as Storage
  vi.stubGlobal('window', { localStorage: storage })
  return entries
}

function stored(settings: Partial<PersistedAppSettings> | Record<string, unknown>) {
  return JSON.stringify(settings)
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('reading settings back', () => {
  it('remembers the last game asked for, within the ladder', () => {
    installStorage(stored({ lastDifficulty: 7, lastSideChoice: 'random' }))
    expect(loadPersistedSettings()).toMatchObject({ lastDifficulty: 7, lastSideChoice: 'random' })
    installStorage(stored({ lastDifficulty: 12, lastSideChoice: 'green' }))
    expect(loadPersistedSettings()).toMatchObject({ lastDifficulty: 4, lastSideChoice: 'white' })
    // Learner, below Beginner, is a real level and survives a reload.
    installStorage(stored({ lastDifficulty: 0 }))
    expect(loadPersistedSettings()).toMatchObject({ lastDifficulty: 0 })
    installStorage(stored({ lastDifficulty: -1 }))
    expect(loadPersistedSettings()).toMatchObject({ lastDifficulty: 4 })
  })

  it('remembers the panel widths, within what a panel can be', () => {
    installStorage(stored({ leftPanelWidth: 412, rightPanelWidth: 280 }))
    expect(loadPersistedSettings()).toMatchObject({ leftPanelWidth: 412, rightPanelWidth: 280 })
    // A collapse is not a width, and a width past the maximum is not one either.
    installStorage(stored({ leftPanelWidth: 0, rightPanelWidth: 5000 }))
    expect(loadPersistedSettings()).toMatchObject({ leftPanelWidth: 320, rightPanelWidth: 320 })
  })

  it('keeps the continuous-analysis switch, and defaults it off', () => {
    installStorage(stored({ continuousAnalysis: true }))
    expect(loadPersistedSettings().continuousAnalysis).toBe(true)
    installStorage(stored({ continuousAnalysis: 'yes' }))
    expect(loadPersistedSettings().continuousAnalysis).toBe(false)
  })

  it('returns the defaults when nothing has ever been stored', () => {
    installStorage()
    expect(loadPersistedSettings()).toEqual(defaultPersistedSettings())
  })

  it('returns the defaults rather than throwing on a store full of nonsense', () => {
    installStorage('{{{ not json')
    expect(loadPersistedSettings()).toEqual(defaultPersistedSettings())
  })

  it('returns the defaults when storage itself refuses to be read', () => {
    installStorage(undefined, { getItem: () => { throw new Error('blocked') } })
    expect(loadPersistedSettings()).toEqual(defaultPersistedSettings())
  })

  /**
   * The first visit is the one with no stored preference to respect, so the
   * device's own limits are all there is to go on -- and it was the one path
   * that ignored them. A corrupt stored Hash fell back to the sized value and
   * a missing one did not, which is the same question answered two ways.
   */
  it('sizes Hash to the device on a first visit, not to the flat constant', () => {
    installStorage()
    expect(loadPersistedSettings().hashMb).toBe(defaultHashMb())
    installStorage(stored({ hashMb: 4096 }))
    expect(loadPersistedSettings().hashMb).toBe(defaultHashMb())
  })

  it('would hand a phone a smaller hash than the constant', () => {
    const phone = {
      sharedArrayBuffer: false,
      crossOriginIsolated: false,
      hardwareConcurrency: 8,
      deviceMemoryGb: 4,
      isMobile: true,
    }
    expect(recommendedHashMb(phone)).toBeLessThan(DEFAULT_PERSISTED_SETTINGS.hashMb)
  })

  /**
   * The same question as Hash above, asked of MultiPV, and answered the same
   * two ways for the same reason: `defaultMultiPv` was wired into the
   * corrupt-value fallback and nowhere else, so a first visit took the flat 2.
   * A second line is between two and four and a half times the work -- see
   * `recommendedMultiPv` -- so the device that most needs the sized default is
   * the one that was not getting it.
   */
  it('sizes MultiPV to the device on a first visit, not to the flat constant', () => {
    installStorage()
    expect(loadPersistedSettings().multiPv).toBe(defaultMultiPv())
    installStorage(stored({ multiPv: 99 }))
    expect(loadPersistedSettings().multiPv).toBe(defaultMultiPv())
  })

  it('would hand a phone fewer lines than the constant', () => {
    const phone = {
      sharedArrayBuffer: false,
      crossOriginIsolated: false,
      hardwareConcurrency: 8,
      deviceMemoryGb: 4,
      isMobile: true,
    }
    expect(recommendedMultiPv(phone)).toBeLessThan(DEFAULT_PERSISTED_SETTINGS.multiPv)
  })

  it('keeps a value it recognises', () => {
    installStorage(stored({ workspaceMode: 'analysis', analysisTab: 'review', multiPv: 4, showWdl: false }))
    const settings = loadPersistedSettings()
    expect(settings.workspaceMode).toBe('analysis')
    expect(settings.analysisTab).toBe('review')
    expect(settings.multiPv).toBe(4)
    expect(settings.showWdl).toBe(false)
  })

  it('fills in every field the store is missing', () => {
    installStorage(stored({ multiPv: 3 }))
    const settings = loadPersistedSettings()
    expect(settings.multiPv).toBe(3)
    expect(settings.analyzeMode).toBe(DEFAULT_PERSISTED_SETTINGS.analyzeMode)
    expect(settings.openingSpeeds).toEqual(DEFAULT_PERSISTED_SETTINGS.openingSpeeds)
    expect(Object.keys(settings).sort()).toEqual(Object.keys(DEFAULT_PERSISTED_SETTINGS).sort())
  })
})

describe('refusing a value that is present but wrong', () => {
  /**
   * The whole point of the function. A hand-edited or half-written store must
   * not put a value the UI cannot render into a control.
   */
  it('rejects a mode, tab or experience it does not know', () => {
    installStorage(stored({ workspaceMode: 'wandering', analysisTab: 'nope', analysisExperience: 'expert' }))
    const settings = loadPersistedSettings()
    expect(settings.workspaceMode).toBe(DEFAULT_PERSISTED_SETTINGS.workspaceMode)
    expect(settings.analysisTab).toBe(DEFAULT_PERSISTED_SETTINGS.analysisTab)
    expect(settings.analysisExperience).toBe(DEFAULT_PERSISTED_SETTINGS.analysisExperience)
  })

  it('clamps an integer that is out of range rather than passing it through', () => {
    installStorage(stored({ searchDepth: 999, multiPv: 0, topMoveArrowCount: -3, hashMb: 4096 }))
    const settings = loadPersistedSettings()
    expect(settings.searchDepth).toBe(DEFAULT_PERSISTED_SETTINGS.searchDepth)
    expect(settings.multiPv).toBe(DEFAULT_PERSISTED_SETTINGS.multiPv)
    expect(settings.topMoveArrowCount).toBe(DEFAULT_PERSISTED_SETTINGS.topMoveArrowCount)
    expect(settings.hashMb).toBeLessThanOrEqual(512)
  })

  it('rejects a non-number where a number belongs', () => {
    installStorage(stored({ searchDepth: 'deep', quickMovetimeMs: null, mateTarget: Number.NaN }))
    const settings = loadPersistedSettings()
    expect(settings.searchDepth).toBe(DEFAULT_PERSISTED_SETTINGS.searchDepth)
    expect(settings.quickMovetimeMs).toBe(DEFAULT_PERSISTED_SETTINGS.quickMovetimeMs)
    expect(settings.mateTarget).toBe(DEFAULT_PERSISTED_SETTINGS.mateTarget)
  })

  it('rejects a non-boolean where a switch belongs', () => {
    installStorage(stored({ showWdl: 'yes', autoAnalyze: 1, soundEnabled: null }))
    const settings = loadPersistedSettings()
    expect(settings.showWdl).toBe(DEFAULT_PERSISTED_SETTINGS.showWdl)
    expect(settings.autoAnalyze).toBe(DEFAULT_PERSISTED_SETTINGS.autoAnalyze)
    expect(settings.soundEnabled).toBe(DEFAULT_PERSISTED_SETTINGS.soundEnabled)
  })

  it('keeps a null preset, which means "none", and rejects an unknown one', () => {
    installStorage(stored({ activePreset: null }))
    expect(loadPersistedSettings().activePreset).toBeNull()
    installStorage(stored({ activePreset: 'turbo' }))
    expect(loadPersistedSettings().activePreset).toBe(DEFAULT_PERSISTED_SETTINGS.activePreset)
  })

  it('keeps an optional integer as null when it is absent or unusable', () => {
    installStorage(stored({ limitNodes: 'lots', movesToGo: -4 }))
    const settings = loadPersistedSettings()
    expect(settings.limitNodes).toBeNull()
    expect(settings.movesToGo).toBeNull()
  })
})

describe('the three settings added in one session, which is why this file exists', () => {
  it('keeps a board theme it ships and refuses one it does not', () => {
    installStorage(stored({ boardThemeId: 'dusk' }))
    expect(loadPersistedSettings().boardThemeId).toBe('dusk')
    installStorage(stored({ boardThemeId: 'neon' }))
    expect(loadPersistedSettings().boardThemeId).toBe(DEFAULT_PERSISTED_SETTINGS.boardThemeId)
  })

  it('keeps a piece set it ships and refuses one it does not', () => {
    installStorage(stored({ pieceSetId: 'chessnut' }))
    expect(loadPersistedSettings().pieceSetId).toBe('chessnut')
    // A set that has since been removed, or a typo, falls back to the board's own.
    installStorage(stored({ pieceSetId: 'neon' }))
    expect(loadPersistedSettings().pieceSetId).toBe('standard')
    installStorage(stored({}))
    expect(loadPersistedSettings().pieceSetId).toBe('standard')
  })

  it('keeps the reader’s player names, dropping anything that is not one', () => {
    installStorage(stored({ playerNames: ['Ann', 7, 'ann', ' Bob '] }))
    expect(loadPersistedSettings().playerNames).toEqual(['Ann', 'Bob'])
    installStorage(stored({ playerNames: 'Ann' }))
    expect(loadPersistedSettings().playerNames).toEqual([])
  })

  it('keeps a time control it offers and refuses one it does not', () => {
    installStorage(stored({ timeControlId: '3+2' }))
    expect(loadPersistedSettings().timeControlId).toBe('3+2')
    installStorage(stored({ timeControlId: '3+3' }))
    expect(loadPersistedSettings().timeControlId).toBe(DEFAULT_PERSISTED_SETTINGS.timeControlId)
  })

  it('keeps the sound switch either way', () => {
    installStorage(stored({ soundEnabled: false }))
    expect(loadPersistedSettings().soundEnabled).toBe(false)
    installStorage(stored({ soundEnabled: true }))
    expect(loadPersistedSettings().soundEnabled).toBe(true)
  })

  it('keeps the pass-and-play board turn, off unless asked for', () => {
    expect(DEFAULT_PERSISTED_SETTINGS.autoFlipBoard).toBe(false)
    installStorage(stored({ autoFlipBoard: true }))
    expect(loadPersistedSettings().autoFlipBoard).toBe(true)
    installStorage(stored({ autoFlipBoard: 'yes' }))
    expect(loadPersistedSettings().autoFlipBoard).toBe(false)
  })
})

describe('the two fields with a shape of their own', () => {
  it('keeps known opening speeds, drops the rest, and de-duplicates', () => {
    installStorage(stored({ openingSpeeds: ['blitz', 'blitz', 'hyper', 'classical'] }))
    expect(loadPersistedSettings().openingSpeeds).toEqual(['blitz', 'classical'])
  })

  it('falls back rather than leaving no speed selected at all', () => {
    installStorage(stored({ openingSpeeds: ['hyper'] }))
    expect(loadPersistedSettings().openingSpeeds).toEqual(DEFAULT_PERSISTED_SETTINGS.openingSpeeds)
    installStorage(stored({ openingSpeeds: 'blitz' }))
    expect(loadPersistedSettings().openingSpeeds).toEqual(DEFAULT_PERSISTED_SETTINGS.openingSpeeds)
  })

  it('keeps a bounded lab history of trimmed, non-empty strings', () => {
    installStorage(stored({ labCommandHistory: ['  go depth 5  ', '', 42, 'eval'] }))
    expect(loadPersistedSettings().labCommandHistory).toEqual(['go depth 5', 'eval'])
  })

  it('deduplicates history after trimming and retains first-occurrence order', () => {
    installStorage(stored({ labCommandHistory: ['  uci ', 'isready', 'uci', ' isready ', 'd'] }))
    expect(loadPersistedSettings().labCommandHistory).toEqual(['uci', 'isready', 'd'])
  })

  it('applies the history limit to distinct commands', () => {
    const distinct = Array.from({ length: 25 }, (_, i) => `go depth ${i}`)
    installStorage(stored({ labCommandHistory: [...Array(20).fill('uci'), ...distinct] }))
    expect(loadPersistedSettings().labCommandHistory).toEqual(['uci', ...distinct.slice(0, 19)])
  })

  it('preserves keyword case and internal spaces in distinct commands', () => {
    installStorage(stored({ labCommandHistory: ['go depth 5', 'GO depth 5', 'go  depth 5'] }))
    expect(loadPersistedSettings().labCommandHistory).toEqual(['go depth 5', 'GO depth 5', 'go  depth 5'])
  })

  it('caps the lab history rather than growing without limit', () => {
    installStorage(stored({ labCommandHistory: Array.from({ length: 60 }, (_, i) => `go depth ${i}`) }))
    expect(loadPersistedSettings().labCommandHistory).toHaveLength(20)
  })

  /**
   * Deliberate: search moves are about the position on the board, and restoring
   * yesterday's restriction onto today's position would silently narrow a
   * search nobody asked to narrow.
   */
  it('never restores a search-move restriction', () => {
    installStorage(stored({ searchMovesInput: 'e2e4 d2d4' }))
    expect(loadPersistedSettings().searchMovesInput).toBe('')
  })
})

describe('writing settings out', () => {
  it('round-trips everything it wrote', () => {
    const entries = installStorage()
    const settings: PersistedAppSettings = {
      ...DEFAULT_PERSISTED_SETTINGS,
      workspaceMode: 'analysis',
      boardThemeId: 'ocean',
      pieceSetId: 'firi',
      playerNames: ['Ann', 'Bob'],
      timeControlId: '5+0',
      soundEnabled: false,
      multiPv: 5,
    }
    persistSettings(settings)
    expect(entries.has(ANALYSIS_SETTINGS_STORAGE_KEY)).toBe(true)
    expect(loadPersistedSettings()).toEqual({ ...settings, searchMovesInput: '' })
  })

  it('says nothing and throws nothing when storage refuses the write', () => {
    installStorage(undefined, { setItem: () => { throw new Error('quota') } })
    expect(() => persistSettings(DEFAULT_PERSISTED_SETTINGS)).not.toThrow()
  })
})

describe('the theme preference', () => {
  it('keeps a preference it knows and follows the system for anything else', () => {
    installStorage(stored({ theme: 'light' }))
    expect(loadPersistedSettings().theme).toBe('light')
    installStorage(stored({ theme: 'dark' }))
    expect(loadPersistedSettings().theme).toBe('dark')
    installStorage(stored({ theme: 'sepia' }))
    expect(loadPersistedSettings().theme).toBe('system')
    installStorage(stored({ theme: true }))
    expect(loadPersistedSettings().theme).toBe('system')
  })

  it('follows the system for a first visit', () => {
    installStorage(undefined)
    expect(loadPersistedSettings().theme).toBe('system')
  })

  it('draws what the reader chose, and follows the OS only when asked to', () => {
    expect(resolveTheme('dark', true)).toBe('dark')
    expect(resolveTheme('light', false)).toBe('light')
    expect(resolveTheme('system', true)).toBe('light')
    expect(resolveTheme('system', false)).toBe('dark')
  })
})

import { describe, expect, it } from 'vitest'
import { engineBootFailureMessage } from './engineBootError'
import { ENGINE_CRASH_RESTARTS, RESUMED_AFTER_CRASH, engineFailureDecision, reviewEngineStoppedMessage } from './engineCrash'

const TRAP = 'RuntimeError: memory access out of bounds'

describe('engineFailureDecision', () => {
  it('reads a failure before readyok as a failure to start, and does not restart', () => {
    expect(engineFailureDecision({ profileName: 'Stockfish Lite', raw: TRAP, booted: false, restartsUsed: 0 }))
      .toEqual({ restart: false, message: engineBootFailureMessage('Stockfish Lite', TRAP) })
  })

  it('restarts an engine that crashes mid-search, without calling it a startup failure', () => {
    const decision = engineFailureDecision({ profileName: 'Stockfish Lite', raw: TRAP, booted: true, restartsUsed: 0 })
    expect(decision.restart).toBe(true)
    expect(decision.message).toBe('Stockfish Lite stopped while searching and was restarted. It may have run out of memory; a smaller hash size would help.')
    expect(decision.message).not.toMatch(/starting/)
  })

  it('names memory only when the crash says so', () => {
    expect(engineFailureDecision({ profileName: 'Stockfish Lite', raw: 'unreachable executed', booted: true, restartsUsed: 0 }).message)
      .toBe('Stockfish Lite stopped while searching and was restarted.')
  })

  it(`restarts ${ENGINE_CRASH_RESTARTS} time, then reports a failure with what might help`, () => {
    const again = engineFailureDecision({ profileName: 'Stockfish Lite', raw: TRAP, booted: true, restartsUsed: ENGINE_CRASH_RESTARTS })
    expect(again).toEqual({
      restart: false,
      message: 'Stockfish Lite stopped again while searching. It may be running out of memory: try a smaller hash size or a Lite profile, then retry the engine.',
    })
    expect(engineFailureDecision({ profileName: 'Stockfish Lite', raw: '', booted: true, restartsUsed: ENGINE_CRASH_RESTARTS }).message)
      .toBe('Stockfish Lite stopped again while searching. Retry the engine, or choose another engine profile.')
  })
})

describe('RESUMED_AFTER_CRASH', () => {
  it('resumes readings of the board, and leaves searches with their own owner alone', () => {
    for (const purpose of ['manual', 'auto', 'import-load', 'review-ponder'] as const) {
      expect(RESUMED_AFTER_CRASH.has(purpose)).toBe(true)
    }
    for (const purpose of ['batch-review', 'import-sweep', 'threat', 'cloud-eval', 'pgn-annotation'] as const) {
      expect(RESUMED_AFTER_CRASH.has(purpose)).toBe(false)
    }
  })
})

describe('reviewEngineStoppedMessage', () => {
  it('says how far the review got and that Review Game carries on, with no Hash or Retry advice', () => {
    const said = reviewEngineStoppedMessage({ profileName: 'Lite', raw: 'worker failed', graded: 14, total: 40 })
    expect(said).toBe('Lite stopped again while reviewing, so the review stopped with 14 of 40 positions graded. Review Game carries on from there.')
    expect(said).not.toMatch(/hash|retry/i)
  })

  it('names memory only when the crash says so, and points at what a review can change', () => {
    const said = reviewEngineStoppedMessage({ profileName: 'Lite', raw: 'RuntimeError: memory access out of bounds', graded: 3, total: 9 })
    expect(said).toContain('fewer review engines or a Lite profile')
    expect(said).not.toMatch(/hash/i)
  })
})

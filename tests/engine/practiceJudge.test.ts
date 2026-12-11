import { existsSync } from 'node:fs'
import { afterEach, describe, expect, it } from 'vitest'
import { createPracticeJudge, type PracticeJudge } from '../../src/engine/practiceJudge'
import { profileById } from '../../src/engine/profiles'
import { nodeEngineProcess, shippedEngine } from './nodeEngine'

/**
 * Practice's judge against the shipped engine, not a fake: the verdicts rest
 * on what Stockfish really does with `searchmoves` and MultiPV 2, which no
 * scripted reply can vouch for.
 */
const ENGINE = shippedEngine('stockfish-19-lite-single.js')
const nodeEngine = () => nodeEngineProcess(ENGINE)
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

describe.skipIf(!existsSync(ENGINE))('practice judge on the shipped Stockfish 19 lite build', () => {
  let judge: PracticeJudge | null = null
  afterEach(() => {
    judge?.dispose()
    judge = null
  })

  it('accepts a move as good as the engine\'s and refuses one that gives a piece away', async () => {
    judge = createPracticeJudge(profileById('lite-single-local'), { create: nodeEngine })
    // 1.d4 is as good as 1.e4 by any engine's lights.
    expect(await judge.judge({ fen: START, expectedUci: 'e2e4', attemptUci: 'd2d4', depth: 12 }))
      .toEqual({ kind: 'accepted' })

    // After 1.e4 e5 2.Nf3 Nc6, 3.Nxe5?? hands a knight back for a pawn.
    const italian = 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3'
    expect(await judge.judge({ fen: italian, expectedUci: 'f1c4', attemptUci: 'f3e5', depth: 12 }))
      .toEqual({ kind: 'rejected', quality: expect.stringMatching(/^(mistake|blunder)$/) })
  }, 60_000)

  it('takes another mate as the best move', async () => {
    judge = createPracticeJudge(profileById('lite-single-local'), { create: nodeEngine })
    // Re8# and Qd8# both mate on the back rank.
    const twoMates = '6k1/5ppp/8/8/8/8/5PPP/3QR1K1 w - - 0 1'
    expect(await judge.judge({ fen: twoMates, expectedUci: 'e1e8', attemptUci: 'd1d8', depth: 10 }))
      .toEqual({ kind: 'accepted' })
  }, 60_000)

  it('answers unknown, not a guess, when the engine dies', async () => {
    judge = createPracticeJudge(profileById('lite-single-local'), {
      capMs: 200,
      graceMs: 300,
      create: () => {
        const engine = nodeEngine()
        return { ...engine, send: command => { if (!command.startsWith('go ')) engine.send(command) } }
      },
    })
    expect(await judge.judge({ fen: START, expectedUci: 'e2e4', attemptUci: 'd2d4', depth: 8 }))
      .toEqual({ kind: 'unknown' })
  }, 60_000)
})

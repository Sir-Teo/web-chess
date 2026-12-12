import { describe, expect, it } from 'vitest'
import type { EngineProcess } from './engineProcess'
import { createPracticeJudge, judgePracticeLines } from './practiceJudge'
import { profileById } from './profiles'

const info = (depth: number, multipv: number, score: string, pv: string) =>
  `info depth ${depth} seldepth ${depth + 4} multipv ${multipv} score ${score} nodes 1000 nps 100000 time 10 pv ${pv}`

describe('judgePracticeLines', () => {
  it('accepts a move within the Excellent rung of the engine’s, and one that scores higher', () => {
    expect(judgePracticeLines([info(16, 1, 'cp 40', 'e2e4 e7e5'), info(16, 2, 'cp 28', 'd2d4 d7d5')], 'e2e4', 'd2d4'))
      .toEqual({ kind: 'accepted' })
    // At this depth the attempt is the better of the two.
    expect(judgePracticeLines([info(16, 1, 'cp 45', 'd2d4 d7d5'), info(16, 2, 'cp 40', 'e2e4 e7e5')], 'e2e4', 'd2d4'))
      .toEqual({ kind: 'accepted' })
  })

  it('rejects a move the review would grade Good or worse, and says how bad', () => {
    expect(judgePracticeLines([info(16, 1, 'cp 40', 'e2e4 e7e5'), info(16, 2, 'cp -30', 'f2f3 e7e5')], 'e2e4', 'f2f3'))
      .toEqual({ kind: 'rejected', quality: 'good' })
    expect(judgePracticeLines([info(16, 1, 'cp 300', 'd1h5 g6h5'), info(16, 2, 'cp -200', 'a2a3 d8h4')], 'd1h5', 'a2a3'))
      .toEqual({ kind: 'rejected', quality: 'blunder' })
  })

  it('counts any forced mate as a mate, as the review does', () => {
    expect(judgePracticeLines([info(12, 1, 'mate 2', 'h5f7 e8d7'), info(12, 2, 'mate 4', 'h5e5 f8e7')], 'h5f7', 'h5e5'))
      .toEqual({ kind: 'accepted' })
    expect(judgePracticeLines([info(12, 1, 'mate 2', 'h5f7 e8d7'), info(12, 2, 'cp 150', 'b1c3 a7a6')], 'h5f7', 'b1c3').kind)
      .toBe('rejected')
  })

  // A search stopped by its time cap can leave one line a depth ahead; the
  // two are compared where both were scored.
  it('compares the two moves at the deepest depth that scored both', () => {
    const lines = [
      info(15, 1, 'cp 40', 'e2e4 e7e5'), info(15, 2, 'cp 30', 'd2d4 d7d5'),
      info(16, 1, 'cp 200', 'e2e4 e7e5'),
    ]
    expect(judgePracticeLines(lines, 'e2e4', 'd2d4')).toEqual({ kind: 'accepted' })
  })

  it('ignores bounds, and is unknown when a move was never scored', () => {
    expect(judgePracticeLines([info(16, 1, 'cp 40', 'e2e4 e7e5'), info(16, 2, 'cp 900 lowerbound', 'd2d4 d7d5')], 'e2e4', 'd2d4'))
      .toEqual({ kind: 'unknown' })
    expect(judgePracticeLines([info(16, 1, 'cp 40', 'e2e4 e7e5')], 'e2e4', 'd2d4')).toEqual({ kind: 'unknown' })
    expect(judgePracticeLines([], 'e2e4', 'd2d4')).toEqual({ kind: 'unknown' })
  })
})

/** A process that answers the handshake, and each search from `answer`. */
function fakeProcess(answer: (go: string) => string[] | null, log: string[]): EngineProcess {
  const lines: string[] = []
  const waiters: Array<{ predicate: (line: string) => boolean; resolve: () => void; reject: (error: Error) => void }> = []
  const emit = (line: string) => {
    lines.push(line)
    for (const waiter of waiters.slice()) if (waiter.predicate(line)) { waiters.splice(waiters.indexOf(waiter), 1); waiter.resolve() }
  }
  let terminated = false
  return {
    worker: {} as Worker,
    lines,
    send: command => {
      log.push(command)
      queueMicrotask(() => {
        if (command === 'uci') emit('uciok')
        if (command === 'isready') emit('readyok')
        if (command.startsWith('go ')) {
          const reply = answer(command)
          if (reply) for (const line of reply) emit(line)
        }
      })
    },
    await: (predicate, timeoutMs) => new Promise<void>((resolve, reject) => {
      if (terminated) { reject(new Error('Engine terminated.')); return }
      if (lines.some(predicate)) { resolve(); return }
      const timer = setTimeout(() => reject(new Error('timeout')), timeoutMs)
      waiters.push({ predicate, resolve: () => { clearTimeout(timer); resolve() }, reject })
    }),
    terminate: () => {
      terminated = true
      log.push('terminated')
      for (const waiter of waiters.splice(0)) waiter.reject(new Error('Engine terminated.'))
    },
  }
}

describe('createPracticeJudge', () => {
  const profile = profileById('lite-single-local')
  const input = { fen: '4k3/8/8/8/8/8/8/4K2R w K - 0 1', expectedUci: 'h1h8', attemptUci: 'e1g1', depth: 16 }

  it('boots one engine for the session, restricts the search to the two moves, and reuses the engine', async () => {
    const log: string[] = []
    let created = 0
    const judge = createPracticeJudge(profile, {
      create: () => { created += 1; return fakeProcess(() => [info(16, 1, 'cp 500', 'h1h8 e8e7'), info(16, 2, 'cp 480', 'e1g1 e8e7'), 'bestmove h1h8'], log) },
    })
    expect(await judge.judge(input)).toEqual({ kind: 'accepted' })
    expect(await judge.judge({ ...input, attemptUci: 'e1g1' })).toEqual({ kind: 'accepted' })
    expect(created).toBe(1)
    expect(log).toContain('setoption name MultiPV value 2')
    expect(log).toContain('setoption name Threads value 1')
    expect(log).toContain(`position fen ${input.fen}`)
    expect(log).toContain('go depth 16 movetime 3000 searchmoves h1h8 e1g1')
    judge.dispose()
    expect(log.at(-1)).toBe('terminated')
  })

  it('rechecks a close rejection at depth 18 and credits a sound alternative', async () => {
    const log: string[] = []
    const judge = createPracticeJudge(profile, {
      create: () => fakeProcess(command => {
        const deeper = command.startsWith('go depth 18 ')
        const depth = deeper ? 18 : 12
        return [info(depth, 1, 'cp 85', 'h1h8'), info(depth, 2, deeper ? 'cp 86' : 'cp 62', 'e1g1'), 'bestmove h1h8']
      }, log),
    })
    expect(await judge.judge({ ...input, depth: 12, confirmClose: true })).toEqual({ kind: 'accepted' })
    expect(log.filter(line => line.startsWith('go '))).toEqual([
      expect.stringMatching(/^go depth 12 movetime [1-9]/), expect.stringMatching(/^go depth 18 movetime [1-9]/),
    ])
    judge.dispose()
  })

  it('does not penalize an incomplete confirmation and skips it for a clear miss', async () => {
    const log: string[] = []
    let score = 'cp 62'
    const judge = createPracticeJudge(profile, {
      create: () => fakeProcess(() => [info(16, 1, 'cp 85', 'h1h8'), info(16, 2, score, 'e1g1'), 'bestmove h1h8'], log),
    })
    expect(await judge.judge({ ...input, confirmClose: true })).toEqual({ kind: 'unknown' })
    score = 'cp -500'
    expect(await judge.judge({ ...input, confirmClose: true })).toMatchObject({ kind: 'rejected' })
    expect(log.filter(line => line.startsWith('go depth 18 '))).toHaveLength(1)
    judge.dispose()
  })

  it('answers unknown when the engine never answers, and boots a fresh one next time', async () => {
    const log: string[] = []
    let created = 0
    const judge = createPracticeJudge(profile, {
      capMs: 1,
      graceMs: 50,
      create: () => {
        created += 1
        return fakeProcess(() => created === 1 ? null : [info(16, 1, 'cp 500', 'h1h8 e8e7'), info(16, 2, 'cp -100', 'e1g1 e8e7'), 'bestmove h1h8'], log)
      },
    })
    // The first engine never answers its search; the judge gives up on it.
    const first = judge.judge(input)
    expect(await first).toEqual({ kind: 'unknown' })
    expect(log).toContain('terminated')
    expect(await judge.judge(input)).toEqual({ kind: 'rejected', quality: 'blunder' })
    expect(created).toBe(2)
    judge.dispose()
  })

  it('answers unknown once disposed, without booting', async () => {
    let created = 0
    const judge = createPracticeJudge(profile, { create: () => { created += 1; return fakeProcess(() => null, []) } })
    judge.dispose()
    expect(await judge.judge(input)).toEqual({ kind: 'unknown' })
    expect(created).toBe(0)
  })
})

it('uses the actual move history and rejects incomplete or bounded continuation searches', async () => {
  const log: string[] = []
  const replies = [info(16, 1, 'cp 1', 'e7e5'), info(8, 1, 'cp 1', 'e7e5'), info(16, 1, 'cp 3 lowerbound', 'e7e5')]
  const judge = createPracticeJudge(profileById('lite-single-local'), {
    create: () => fakeProcess(() => [replies.shift()!, 'bestmove e7e5'], log),
  })
  const input = { rootFen: 'root', fen: 'next', historyMoves: ['e2e4'], depth: 16 }
  expect(await judge.best(input)).toBe('e7e5')
  expect(log).toContain('position fen root moves e2e4')
  expect(log).toContain('go depth 16 movetime 3000')
  expect(await judge.best(input)).toBeNull()
  expect(await judge.best(input)).toBeNull()
  judge.dispose()
})

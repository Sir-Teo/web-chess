import { buildPositionCommand } from './uci'
import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import type { GameNode } from '../hooks/useGameTree'
import { createReviewSession, recordReviewResult, snapshotReviewSession } from './reviewSession'
import { createSavedReview, filterSavedReviewSummaries, readSavedReview, restoreSavedReview, reviewLineKey, savedReviewSummary } from './savedReviews'
import { createReviewBackup, parseReviewBackup, planReviewImport } from './reviewBackup'
import { REVIEW_REGIME } from './reviewPool'
import { SNAPSHOT_LINE_PLIES } from './analysis'

function fixture(moves = ['Nf3', 'Nf6', 'g3'], rootFen?: string, depth = 16) {
  const game = new Chess(rootFen)
  const line: GameNode[] = [{ id: 'root', fen: game.fen(), uci: '', san: '', move: null, parent: null, children: ['1'] }]
  for (const san of moves) {
    const move = game.move(san)
    line.push({ id: String(line.length), fen: game.fen(), uci: move.from + move.to + (move.promotion ?? ''), san,
      move, parent: line.at(-1)!.id, children: line.length < moves.length ? [String(line.length + 1)] : [], comment: 'Keep my note' })
  }
  const settings = { engine: { profile: 'lite-single-local', name: 'Stockfish 18 Lite', version: '18.0.7' }, depth, hashMb: 64, showWdl: true }
  const session = createReviewSession(line, line[0].fen, settings, new Map(), null, 10)
  for (const node of line) {
    recordReviewResult(session, node.fen, {
      positionCommand: buildPositionCommand(node.fen, line.slice(1, line.indexOf(node) + 1).map(n => n.uci), line[0]!.fen),
      cp: -15, depth, engine: settings.engine, wdl: { w: 100, d: 850, l: 50 }, nodes: 1000, reviewRegime: REVIEW_REGIME,
    })
  }
  const report = snapshotReviewSession(session, 20)
  const saved = createSavedReview(line, report, { White: 'A', Black: 'B' }, [], 'saved-one')
  return { line, report, saved }
}

describe('portable, isolated saved reviews', () => {
  it.each([
    [{ White: 'Player 1', Black: 'Player 2', Event: 'Web Chess Game', Opening: "King's Knight Opening" }, "Queen's Gambit", "Queen's Gambit"],
    [{ White: 'Player 1', Black: 'Player 2', Event: 'Tournament round 3' }, "Queen's Gambit", 'Tournament round 3'],
    [{ White: 'Real White', Black: 'Real Black', Event: 'Tournament round 3' }, "Queen's Gambit", 'Real White – Real Black'],
    [{ White: '?', Black: '?', Event: '?' }, undefined, 'Reviewed line'],
    [{ White: '?', Black: '?', Event: '?', Opening: 'Custom repertoire' }, undefined, 'Custom repertoire'],
  ] as Array<[Record<string, string>, string | undefined, string]>)('names a new run from meaningful game details: %j', (headers, opening, expected) => {
    const { line, report } = fixture()
    const saved = createSavedReview(line, report, headers, [], 'named-run', opening)
    expect(saved.title).toBe(expected)
    expect(saved.lineKey).toBe(reviewLineKey(line))
  })

  it('repairs older title fragments without losing the saved report', () => {
    const { saved } = fixture()
    const old = { ...saved, title: 'Prep\uD83D (2) 😀' }
    expect(savedReviewSummary(old)?.title).toBe('Prep (2) 😀')
    expect(readSavedReview(old)).toEqual({ ...saved, title: 'Prep (2) 😀' })
    expect(readSavedReview({ ...saved, title: '\uDC00' })?.title).toBe('Reviewed line')
  })

  it('keeps the saved title within its limit without splitting an emoji', () => {
    const { line, report } = fixture()
    const title = `${'x'.repeat(199)}😀`
    const saved = createSavedReview(line, report, { Event: title }, [], 'unicode-title')
    expect(saved.title).toBe('x'.repeat(199))
    expect(readSavedReview(saved)?.title).toBe(saved.title)
  })
  it('keeps exact scores, WDL, source, limits, notes and timestamps across JSON and fresh node IDs', () => {
    const { line, report, saved } = fixture()
    const reopened = readSavedReview(JSON.parse(JSON.stringify(saved)))!
    expect(reopened.pgn).toContain('Keep my note')
    expect(savedReviewSummary(reopened)).toMatchObject({ title: 'A – B', complete: true, evaluated: 4, total: 4 })
    const restored = restoreSavedReview(reopened, line.map(node => ({ ...node, id: 'new-' + node.id })))!
    expect(restored).toMatchObject({ settings: report.settings, startedAt: 10, finishedAt: 20, lineEndId: 'new-3' })
    expect(restored.evaluations.get(line[0].fen)).toMatchObject({ cp: -15, wdl: { w: 100, d: 850, l: 50 }, nodes: 1000 })
    restored.evaluations.delete(line[0].fen)
    expect(reopened.evaluations).toHaveLength(4)
    expect(report.evaluations.size).toBe(4)
  })

  it('keeps the line a why-line cites, and refuses one this app could not have written', () => {
    const { saved } = fixture()
    const withLine = (line: unknown) => ({
      ...saved,
      evaluations: saved.evaluations.map(([fen, reading], index) => [fen, index === 0
        ? { ...reading, bestMove: 'g1f3', line }
        : reading]),
    })
    const kept = readSavedReview(JSON.parse(JSON.stringify(withLine(['g1f3', 'g8f6', 'g2g3']))))
    expect(kept?.evaluations[0]?.[1]).toMatchObject({ bestMove: 'g1f3', line: ['g1f3', 'g8f6', 'g2g3'] })
    // Not starting with the best move, not UCI, empty, or longer than a reading keeps.
    for (const line of [['e2e4', 'e7e5'], ['g1f3', 'Nf6'], [], Array(SNAPSHOT_LINE_PLIES + 1).fill('g1f3'), 'g1f3']) {
      expect(readSavedReview(JSON.parse(JSON.stringify(withLine(line))))).toBeNull()
    }
    // A reading saved before lines were kept still opens, citing less.
    expect(readSavedReview(JSON.parse(JSON.stringify(saved)))?.evaluations[0]?.[1].line).toBeUndefined()
  })

  it('round-trips a completed depth-6 report without discarding its readings', () => {
    const { saved, line } = fixture(['Nf3', 'Nf6'], undefined, 6)
    const restored = restoreSavedReview(readSavedReview(JSON.parse(JSON.stringify(saved)))!, line)!
    expect(restored.complete).toBe(true)
    expect(restored.settings.depth).toBe(6)
    expect([...restored.evaluations.values()].map(reading => reading.depth)).toEqual([6, 6, 6])
  })

  it('does not confuse transpositions or root halfmove counters', () => {
    const first = fixture(['Nf3', 'Nf6', 'Nc3', 'Nc6'])
    const other = fixture(['Nc3', 'Nc6', 'Nf3', 'Nf6'])
    expect(first.line.at(-1)!.fen).toBe(other.line.at(-1)!.fen)
    expect(reviewLineKey(first.line)).not.toBe(reviewLineKey(other.line))
    expect(restoreSavedReview(first.saved, other.line)).toBeNull()
    expect(reviewLineKey(first.line)).not.toBe(reviewLineKey(first.line.map((node, i) => i ? node : { ...node, fen: node.fen.replace('0 1', '40 1') })))
  })

  it('retains a partial report without filling the gaps', () => {
    const { line, report } = fixture()
    report.evaluations.delete(line[1].fen)
    report.complete = false
    const saved = createSavedReview(line, report, {}, [], 'partial')
    const restored = restoreSavedReview(readSavedReview(JSON.parse(JSON.stringify(saved)))!, line)!
    expect(restored.complete).toBe(false)
    expect(restored.evaluations.has(line[1].fen)).toBe(false)
    expect(restored.evaluations.size).toBe(3)
  })

  it('saves completed games and positions requiring no engine work', () => {
    for (const { saved, report } of [
      fixture(['f3', 'e5', 'g4', 'Qh4#']),
      fixture(['Qg7#'], '7k/5K2/6Q1/8/8/8/8/8 w - - 0 1'),
      fixture(['Kd1'], '8/8/8/8/8/4k3/8/4K3 w - - 0 1'),
    ]) {
      expect(saved.total).toBe(report.total)
      expect(saved.complete).toBe(true)
      expect(readSavedReview(saved)).not.toBeNull()
    }
  })

  it('saves only searched positions in a repetition and preserves legacy complete and partial reports', () => {
    const { line, saved } = fixture(['Nf3', 'Nf6', 'Ng1', 'Ng8', 'Nf3', 'Nf6', 'Ng1', 'Ng8'])
    const finalFen = line.at(-1)!.fen
    expect(saved).toMatchObject({ total: 8, evaluated: 8, complete: true })
    expect(saved.evaluations.some(([fen]) => fen === finalFen)).toBe(false)
    const legacy = { ...saved, id: 'legacy', total: 9, evaluated: 9, reused: 9,
      evaluations: [...saved.evaluations, [finalFen, { ...saved.evaluations[0][1], cp: 900 }] as typeof saved.evaluations[number]] }
    const partial = { ...legacy, id: 'legacy-partial', evaluated: 8, reused: 8, complete: false, evaluations: saved.evaluations }
    for (const original of [saved, legacy, partial]) {
      const opened = readSavedReview(JSON.parse(JSON.stringify(original)))!
      expect(opened).toEqual(original)
      expect(restoreSavedReview(opened, line)).toMatchObject({ total: original.total, reused: original.reused, complete: original.complete })
    }
    const backup = createReviewBackup([saved, legacy, partial], 30)
    const restored = parseReviewBackup(backup.text)
    expect(restored).toEqual([saved, legacy, partial])
    expect(planReviewImport([], restored).added).toHaveLength(3)
    expect(planReviewImport(restored, restored).skipped).toBe(3)
    const resumed = createReviewSession(line, line[0].fen, saved.settings, new Map(), restoreSavedReview(partial, line), 40)
    expect(resumed).toMatchObject({ total: 8, reused: 8, queue: [] })
    expect(snapshotReviewSession(resumed, 50).complete).toBe(true)
    // A review saved before reviews were reproducible still opens, with its
    // grades, but a new pass searches its positions again rather than mixing
    // readings made two ways.
    const unmarked = { ...saved, id: 'before-r1', evaluations: saved.evaluations.map(([fen, reading]) => [fen, { ...reading, reviewRegime: undefined }] as typeof saved.evaluations[number]) }
    const reopenedUnmarked = readSavedReview(JSON.parse(JSON.stringify(unmarked)))!
    expect(reopenedUnmarked).toEqual(unmarked)
    expect(restoreSavedReview(reopenedUnmarked, line)).toMatchObject({ complete: true })
    expect(createReviewSession(line, line[0].fen, saved.settings, new Map(), restoreSavedReview(reopenedUnmarked, line), 60))
      .toMatchObject({ total: 8, reused: 0 })
    expect(readSavedReview({ ...saved, evaluations: [[saved.evaluations[0][0], { ...saved.evaluations[0][1], reviewRegime: 0 }], ...saved.evaluations.slice(1)] })).toBeNull()
    expect(readSavedReview({ ...legacy, evaluations: [...saved.evaluations, [finalFen, { ...legacy.evaluations.at(-1)![1], depth: 1 }]] })).toBeNull()
    expect(readSavedReview({ ...saved, total: 9, complete: false })).not.toBeNull()
    expect(readSavedReview({ ...saved, total: 7 })).toBeNull()
    expect(readSavedReview({ ...saved, evaluated: 8, evaluations: [legacy.evaluations.at(-1)!, ...saved.evaluations.slice(1)] })).toBeNull()
  })

  it('rejects damaged settings, incompatible schemas and mismatched histories', () => {
    const { saved } = fixture()
    for (const invalid of [null, {}, { ...saved, version: 2 }, { ...saved, total: 99 }, { ...saved, finishedAt: 1 },
      { ...saved, complete: false }, { ...saved, settings: { ...saved.settings, hashMb: NaN } },
      { ...saved, pgn: '1. d4 *' }, { ...saved, lineKey: 'another line' }]) expect(readSavedReview(invalid)).toBeNull()
  })

  it('rejects duplicate, foreign, bounded or nonfinite readings instead of silently repairing a report', () => {
    const { saved } = fixture()
    const [fen, reading] = saved.evaluations[0]
    for (const replacement of [{ ...reading, cp: NaN }, { ...reading, depth: 2 }, { ...reading, scoreBound: 'lowerbound' },
      { ...reading, engine: { ...reading.engine, version: '19' } }, { ...reading, wdl: { w: -1, d: 1000, l: 1 } }]) {
      expect(readSavedReview({ ...saved, evaluations: [[fen, replacement], ...saved.evaluations.slice(1)] })).toBeNull()
    }
    expect(readSavedReview({ ...saved, evaluations: [saved.evaluations[1], ...saved.evaluations.slice(1)] })).toBeNull()
    expect(readSavedReview({ ...saved, evaluations: [['unrelated-fen', reading], ...saved.evaluations.slice(1)] })).toBeNull()
  })
})


describe('finding saved review runs', () => {
  const runs = [
    { ...fixture(['e4'], undefined, 6).saved, id: 'jose', title: 'José – Réti: Łódź prep' },
    { ...fixture(['d4'], undefined, 16).saved, id: 'deep', title: 'Queen pawn study', complete: false, evaluated: 1,
      settings: { ...fixture().saved.settings, engine: { profile: 'full-single-local', name: 'Stockfish 18 Full', version: '18.0.7' } } },
  ]

  it('matches names across accents, decomposed letters and fullwidth input', () => {
    for (const query of ['jose reti lodz', 'RE\u0301TI', 'Ｊｏｓｅ']) {
      expect(filterSavedReviewSummaries(runs, query).map(run => run.id)).toEqual(['jose'])
    }
  })

  it('combines name, producer, build, target depth and completeness terms', () => {
    expect(filterSavedReviewSummaries(runs, 'queen full d16 partial 18.0.7').map(run => run.id)).toEqual(['deep'])
    expect(filterSavedReviewSummaries(runs, 'prep lite depth 6 complete').map(run => run.id)).toEqual(['jose'])
    expect(filterSavedReviewSummaries(runs, 'queen lite')).toEqual([])
    expect(filterSavedReviewSummaries(runs, 'missing')).toEqual([])
  })

  it('keeps stored order, titles and settings intact when searching or clearing', () => {
    const before = structuredClone(runs)
    expect(filterSavedReviewSummaries(runs, '  ').map(run => run.id)).toEqual(['jose', 'deep'])
    filterSavedReviewSummaries(runs, 'reti d6')
    expect(filterSavedReviewSummaries(runs, '').map(run => run.id)).toEqual(['jose', 'deep'])
    expect(runs).toEqual(before)
  })
})

import { describe, expect, it } from 'vitest'
import { buildPositionCommand } from './uci'
import { Chess } from 'chess.js'
import { type BatchReviewTarget, buildBatchReviewTargets, planBatchReview } from './batchReview'
import type { EvalSnapshot } from './analysis'
import { REVIEW_REGIME } from './reviewPool'

/** A short line, as the game tree hands it over: root first, then each move. */
function lineOf(sans: string[]): Array<{ fen: string; uci: string }> {
    const board = new Chess()
    const nodes = [{ fen: board.fen(), uci: '' }]
    for (const san of sans) {
        const move = board.move(san)
        nodes.push({ fen: board.fen(), uci: `${move.from}${move.to}` })
    }
    return nodes
}

/** A reading a review made, which another review may reuse. */
function key(line: Array<{ fen: string; uci: string }>, index: number) {
    return buildPositionCommand(line[index]!.fen, line.slice(1, index + 1).map(n => n.uci), line[0]!.fen)
}

const deep = (depth: number, positionCommand?: string): EvalSnapshot => ({ positionCommand, cp: 20, depth, nodes: 200_000, purpose: 'batch-review', reviewRegime: REVIEW_REGIME })

describe('building review targets', () => {
    const nodes = lineOf(['e4', 'e5', 'Nf3'])

    it('covers the root and every move after it', () => {
        expect(buildBatchReviewTargets(nodes, nodes[0]!.fen)).toHaveLength(4)
    })

    it('gives each position the moves that reach it', () => {
        const targets = buildBatchReviewTargets(nodes, nodes[0]!.fen)
        expect(targets[0]?.historyMoves).toEqual([])
        expect(targets[1]?.historyMoves).toEqual(['e2e4'])
        expect(targets[3]?.historyMoves).toEqual(['e2e4', 'e7e5', 'g1f3'])
    })

    it('gives each target its own copy of the history', () => {
        // Each carries its own copy; a shared array would grow under everyone.
        const targets = buildBatchReviewTargets(nodes, nodes[0]!.fen)
        expect(targets[1]!.historyMoves).not.toBe(targets[2]!.historyMoves)
    })

    it('has nothing to do with an empty line', () => {
        expect(buildBatchReviewTargets([], 'fen')).toEqual([])
    })
})

describe('planning a review', () => {
    const nodes = lineOf(['e4', 'e5', 'Nf3'])
    const rootFen = nodes[0]!.fen

    it('queues everything when nothing has been evaluated', () => {
        const plan = planBatchReview(nodes, rootFen, new Map(), 18)
        expect(plan.queue).toHaveLength(4)
        expect(plan).toMatchObject({ done: 0, total: 4 })
    })

    it('does not reuse an analysis reading, however deep: it searched on more threads, from a warm table', () => {
        const analysis: EvalSnapshot = { cp: 20, depth: 30, nodes: 9_000_000, purpose: 'manual' }
        const olderRegime: EvalSnapshot = { ...deep(30), reviewRegime: REVIEW_REGIME - 1 }
        for (const reading of [analysis, olderRegime]) {
            const plan = planBatchReview(nodes, rootFen, new Map([[nodes[1]!.fen, reading]]), 18)
            expect(plan.done).toBe(0)
            expect(plan.queue.map(target => target.fen)).toContain(nodes[1]!.fen)
        }
    })

    it('counts a position already searched deeply enough as done', () => {
        const evaluations = new Map([[nodes[1]!.fen, deep(24, key(nodes, 1))]])
        const plan = planBatchReview(nodes, rootFen, evaluations, 18)

        expect(plan.done).toBe(1)
        expect(plan.total).toBe(4)
        expect(plan.queue.map(target => target.fen)).not.toContain(nodes[1]!.fen)
    })

    it('still queues a position searched too shallowly', () => {
        const evaluations = new Map([[nodes[1]!.fen, deep(6, key(nodes, 1))]])
        const plan = planBatchReview(nodes, rootFen, evaluations, 18)
        expect(plan.done).toBe(0)
        expect(plan.queue).toHaveLength(4)
    })

    /**
     * Re-running a review on a game that is already analysed should show a full
     * bar, not an empty one that never moves.
     */
    it('reports a finished review as finished rather than as no work', () => {
        const evaluations = new Map(nodes.map((node, i) => [node.fen, deep(30, key(nodes, i))] as const))
        const plan = planBatchReview(nodes, rootFen, evaluations, 18)

        expect(plan.queue).toEqual([])
        expect(plan.done).toBe(plan.total)
        expect(plan.total).toBeGreaterThan(0)
    })

    it('drops a checkmate instead of counting work it cannot do', () => {
        // Fool's mate: the last position is terminal, so it is not in the total.
        const mated = lineOf(['f3', 'e5', 'g4', 'Qh4#'])
        const plan = planBatchReview(mated, mated[0]!.fen, new Map(), 18)

        expect(plan.total).toBe(mated.length - 1)
        expect(plan.queue.map((t: BatchReviewTarget) => t.fen)).not.toContain(mated.at(-1)!.fen)
    })

    it('does not search or reuse a known repetition, but keeps the same FEN in another history', () => {
        const repeated = lineOf(['Nf3', 'Nf6', 'Ng1', 'Ng8', 'Nf3', 'Nf6', 'Ng1', 'Ng8'])
        const other = lineOf(['Nf3', 'Nf6', 'Nc3', 'Nc6', 'Ng1', 'Ng8', 'Nb1', 'Nb8'])
        const finalFen = repeated.at(-1)!.fen
        expect(other.at(-1)!.fen).toBe(finalFen)
        const plan = planBatchReview(repeated, repeated[0].fen, new Map(), 18)
        expect(plan.total).toBe(8)
        expect(plan.queue.map(target => target.fen)).not.toContain(finalFen)
        expect(plan.queue.at(-1)!.historyMoves).toHaveLength(7)
        const readings = new Map(repeated.map((node, i) => [node.fen, deep(30, key(repeated, i))] as const))
        const reused = planBatchReview(repeated, repeated[0].fen, readings, 18)
        expect(reused).toMatchObject({ total: 8, done: 8, queue: [] })
        expect(reused.reused.has(finalFen)).toBe(false)
        expect(readings.has(finalFen)).toBe(true)
        const different = planBatchReview(other, other[0].fen, new Map(), 18)
        expect(different.total).toBe(9)
        expect(different.queue.at(-1)!.fen).toBe(finalFen)
    })

    it('keeps the full move history when analyzing a continuation past a draw', () => {
        const continued = lineOf(['Nf3', 'Nf6', 'Ng1', 'Ng8', 'Nf3', 'Nf6', 'Ng1', 'Ng8', 'e4'])
        const plan = planBatchReview(continued, continued[0].fen, new Map(), 18)
        expect(plan.total).toBe(9)
        expect(plan.queue.map(target => target.fen)).not.toContain(continued[8].fen)
        expect(plan.queue.at(-1)!).toMatchObject({ fen: continued[9].fen,
            historyMoves: ['g1f3', 'g8f6', 'f3g1', 'f6g8', 'g1f3', 'g8f6', 'f3g1', 'f6g8', 'e2e4'] })
    })
})

it('requires the exact history for a reusable score even when all six FEN fields match', () => {
  const root = 'rnb1kbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
  const history = (moves: string) => {
    const game = new Chess(root)
    return [{ fen: root, uci: '' }, ...moves.split(' ').map(uci => {
      game.move(uci)
      return { fen: game.fen(), uci }
    })]
  }
  const draw = history('g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1')
  const lost = history('g1f3 g8h6 f3g5 h6g4 g5f3 g4f6 f3g1')
  const fen = draw.at(-1)!.fen
  expect(lost.at(-1)!.fen).toBe(fen)
  const cache = new Map([[fen, { ...deep(14, key(draw, 7)), bestMove: 'f6g8', cp: 0 }]])
  expect(planBatchReview(draw, root, cache, 14).reused.has(fen)).toBe(true)
  expect(planBatchReview(lost, root, cache, 14).queue.at(-1)?.fen).toBe(fen)
  expect(planBatchReview(lost, root, new Map([[fen, deep(14)]]), 14).reused.has(fen)).toBe(false)
})

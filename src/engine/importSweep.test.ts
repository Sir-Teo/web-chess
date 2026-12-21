import { describe, expect, it } from 'vitest'
import { planImportSweep, type ImportSweepEntry } from './importSweep'

const entries = (count: number): ImportSweepEntry[] => Array.from({ length: count }, (_, index) => ({
  move: { from: 'a2', to: `a${index}`, promotion: index === 1 ? 'q' : undefined },
  fen: `fen-${index + 1}`,
}))
const none = () => false

describe('planImportSweep', () => {
  it('grades the position before each move, with the moves that led to it', () => {
    expect(planImportSweep(entries(3), 'root-fen', none)).toEqual({
      candidates: 3,
      targets: [
        { fen: 'root-fen', rootFen: 'root-fen', historyMoves: [] },
        { fen: 'fen-1', rootFen: 'root-fen', historyMoves: ['a2a0'] },
        { fen: 'fen-2', rootFen: 'root-fen', historyMoves: ['a2a0', 'a2a1q'] },
      ],
    })
  })

  it('samples long imports evenly and caps the background engine queue', () => {
    const { targets, candidates } = planImportSweep(entries(201), 'root-fen', none, 5)
    expect(targets.map(target => target.fen)).toEqual(['root-fen', 'fen-50', 'fen-100', 'fen-150', 'fen-200'])
    expect(targets[1]!.historyMoves).toHaveLength(50)
    expect(candidates).toBe(201)
  })

  it('leaves out positions the file already carries a reading for', () => {
    const known = new Set(['root-fen', 'fen-2'])
    const { targets, candidates } = planImportSweep(entries(4), 'root-fen', fen => known.has(fen))
    expect(targets.map(target => target.fen)).toEqual(['fen-1', 'fen-3'])
    expect(targets[1]!.historyMoves).toHaveLength(3)
    expect(candidates).toBe(2)
    expect(planImportSweep([], 'root-fen', none)).toEqual({ candidates: 0, targets: [] })
  })
})

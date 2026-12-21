export type ImportSweepEntry = {
  move: { from: string; to: string; promotion?: string }
  fen: string
}

export type ImportSweepTarget = {
  fen: string
  rootFen: string
  historyMoves: string[]
}

function normalizedLimit(limit: number | undefined): number {
  if (!Number.isFinite(limit)) return Number.POSITIVE_INFINITY
  return Math.max(0, Math.floor(limit ?? Number.POSITIVE_INFINITY))
}

function sampledIndexes(count: number, limit: number): number[] {
  if (count <= 0 || limit <= 0) return []
  if (count <= limit) return Array.from({ length: count }, (_, index) => index)
  if (limit === 1) return [0]

  const lastIndex = count - 1
  const selected = new Set<number>()
  for (let index = 0; index < limit; index += 1) {
    selected.add(Math.round((index * lastIndex) / (limit - 1)))
  }

  for (let index = 0; selected.size < limit && index < count; index += 1) {
    selected.add(index)
  }

  return [...selected].sort((a, b) => a - b)
}

/**
 * The positions to grade behind an imported game: one before each main-line
 * move, except those the file already carries a reading for, thinned evenly to
 * `maxTargets`. `candidates` is how many there were before thinning.
 *
 * Each is searched with the moves that led to it, as the board and a review
 * search it, so all three hold the same reading: Stockfish scores a position
 * that has occurred before differently from one that has not.
 */
export function planImportSweep(
  entries: ImportSweepEntry[],
  rootFen: string,
  hasReading: (fen: string) => boolean,
  maxTargets?: number,
): { targets: ImportSweepTarget[]; candidates: number } {
  const uci = entries.map(({ move }) => `${move.from}${move.to}${move.promotion ?? ''}`)
  const candidates = entries
    .map((_, index) => ({ fen: index === 0 ? rootFen : entries[index - 1]!.fen, plies: index }))
    .filter(({ fen }) => !hasReading(fen))
  return {
    candidates: candidates.length,
    targets: sampledIndexes(candidates.length, normalizedLimit(maxTargets)).map(index => {
      const { fen, plies } = candidates[index]!
      return { fen, rootFen, historyMoves: uci.slice(0, plies) }
    }),
  }
}

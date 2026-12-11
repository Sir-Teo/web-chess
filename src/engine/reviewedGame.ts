import type { GameNode, GameTreeImportEntry } from '../hooks/useGameTree'
import type { parsePgnMoveTree } from './pgn'

/**
 * A game's main line as board nodes, with its comments, glyphs and clocks:
 * what a saved review's PGN is written from, and what Insights reads back.
 */
export function mainLineNodes(parsed: ReturnType<typeof parsePgnMoveTree>): GameNode[] {
  const root: GameNode = {
    id: 'p0', fen: parsed.rootFen, move: null, san: '', uci: '', parent: null, children: [],
    ...(parsed.rootComment ? { comment: parsed.rootComment } : {}),
    ...(parsed.rootCommands?.length ? { pgnCommands: parsed.rootCommands } : {}),
  }
  const line: GameNode[] = [root]
  let entry: GameTreeImportEntry | undefined = parsed.moves[0]
  while (entry) {
    const parent = line.at(-1)!
    const node: GameNode = {
      id: `p${line.length}`, fen: entry.fen, move: entry.move, san: entry.move.san,
      uci: entry.move.from + entry.move.to + (entry.move.promotion ?? ''), parent: parent.id, children: [],
    }
    if (entry.comment) node.comment = entry.comment
    if (entry.pgnCommands?.length) node.pgnCommands = entry.pgnCommands
    if (entry.suffix) node.suffix = entry.suffix
    if (entry.nags?.length) node.nags = entry.nags
    if (entry.clockMs !== undefined) node.clockMs = entry.clockMs
    parent.children.push(node.id)
    line.push(node)
    entry = entry.children?.[0]
  }
  return line
}


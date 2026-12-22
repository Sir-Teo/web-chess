import { Chess } from 'chess.js'
import type { AiSearchHistory } from '../engine/playMode'
import type { HumanMove } from './humanNet'
import { humanInstalled, predictHuman } from './humanModel'
import { readHumanSettings } from './humanSettings'

/**
 * Learner and Beginner, playing the way people at that level do.
 *
 * Stockfish made weak plays strong moves with holes in them. Maia's 1100
 * network plays what players rated 1100 on Lichess play: natural moves, and
 * their mistakes. Each move is drawn from its predictions, and `sharpness`
 * says how strongly the likelier ones are preferred -- 1 is a different
 * player every move, one-off slips and all; higher keeps the habits and drops
 * the slips, which is stronger.
 *
 * The two values were set by measuring, so that turning this on changes how
 * the level plays and not how strong it is: see `docs/stockfish.md`.
 */
export const HUMAN_OPPONENT_LEVEL = 1100
export const HUMAN_SHARPNESS: Record<0 | 1, number> = { 0: 1 / 0.85, 1: 1 / 0.55 }

/** One move drawn from the predictions. */
export function drawMove(moves: readonly HumanMove[], sharpness: number, random = Math.random): string | null {
  const weights = moves.map(move => move.chance ** sharpness)
  let left = random() * weights.reduce((sum, weight) => sum + weight, 0)
  return moves.find((_, index) => (left -= weights[index]!) < 0)?.uci ?? moves[0]?.uci ?? null
}

/** The game up to `fen`, oldest first, when the history leads there. */
export function gameFens(fen: string, history?: AiSearchHistory): string[] {
  if (!history) return [fen]
  try {
    const chess = new Chess(history.rootFen)
    const fens = [chess.fen()]
    for (const uci of history.moves) {
      chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
      fens.push(chess.fen())
    }
    fens[fens.length - 1] = fen
    return fens
  } catch {
    return [fen]
  }
}

/** The move to play, or null to leave it to Stockfish: switched off, not installed, or no answer in time. */
export async function humanOpponentMove(fen: string, difficulty: 0 | 1, history: AiSearchHistory | undefined, budgetMs: number): Promise<string | null> {
  try {
    if (!readHumanSettings().opponent || !await humanInstalled()) return null
    // The first move also loads the network. Later ones take about 10 ms.
    const late = new Promise<null>(resolve => { setTimeout(resolve, Math.max(budgetMs, 100), null) })
    const moves = await Promise.race([predictHuman(HUMAN_OPPONENT_LEVEL, gameFens(fen, history)), late])
    return moves && drawMove(moves, HUMAN_SHARPNESS[difficulty])
  } catch {
    return null
  }
}

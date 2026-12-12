import { Chess, type Move, type Square } from 'chess.js'
import { pvLineMoves } from './analysis'
import { spokenMove } from './spokenMove'

export function describePracticeLine(fen: string, moves: string[]) {
  const board = new Chess(fen)
  return pvLineMoves(fen, moves).map(step => {
    const move = board.move(step.uci)
    return `${move.color === 'w' ? 'White' : 'Black'}. ${spokenMove(move)}.`
  })
}

const names = { p: 'pawn', r: 'rook', n: 'knight', b: 'bishop', q: 'queen', k: 'king' }
type Explanation = {
  text: string
  /** Index in the practice line where the highlighted relationship exists. */
  index: number
  squares: Square[]
}

/** Enemy pieces the last mover attacks directly, ordered for a readable explanation.
 * Never infer that a target is undefended, lost or forced to move. */
function targets(board: Chess, from: Square) {
  return (['k', 'q', 'r', 'b', 'n'] as const).flatMap(type =>
    board.findPiece({ type, color: board.turn() })
      .filter(square => board.attackers(square, board.turn() === 'w' ? 'b' : 'w').includes(from))
      .map(square => ({ square, name: names[type] })))
}

// Moving a blocker can uncover a line for a stationary bishop, rook or
// queen. Only describe a newly opened attack on a piece that stayed put.
function uncoveredAttack(before: Chess, after: Chess, move: Move): Explanation | null {
  if (move.isKingsideCastle() || move.isQueensideCastle() || move.isEnPassant()) return null
  for (const type of ['k', 'q', 'r', 'b', 'n'] as const) {
    for (const square of after.findPiece({ type, color: after.turn() })) {
      const previous = before.attackers(square, move.color)
      const source = after.attackers(square, move.color)
        .find(from => from !== move.to && !previous.includes(from))
      if (!source) continue
      const slider = after.get(source)!
      return {
        text: `${move.san} clears ${move.from}. The ${names[slider.type]} on ${source} now attacks the ${names[type]} on ${square}.`,
        index: 2, squares: [source, move.from, square],
      }
    }
  }
  return null
}

function retreat(before: Chess, after: Chess, move: Move, index: number): Explanation | null {
  if (move.isKingsideCastle() || move.isQueensideCastle() || move.captured || move.promotion) return null
  const attacker = before.attackers(move.from, after.turn())[0]
  if (!attacker || after.isAttacked(move.to, after.turn())) return null
  return {
    text: `The ${names[before.get(attacker)!.type]} on ${attacker} attacks your ${names[move.piece]} on ${move.from}. On ${move.to} it is no longer under attack.`,
    index, squares: [attacker, move.from, move.to],
  }
}

/** State only what can be replayed. The comparison opens on the evidence,
 * which can precede the last move (e.g. before a piece moves out of attack). */
export function explainLine(fen: string, moves: string[]): Explanation {
  const board = new Chess(fen)
  const first = board.move(moves[0]!)
  const initial = targets(board, first.to)
  const reply = moves[1] ? board.move(moves[1]) : null
  const beforeLast = new Chess(board.fen())
  const last = moves[2] ? board.move(moves[2]) : null
  const final = last ?? reply ?? first
  const index = moves.length - 1
  if (board.isCheckmate()) return { text: `${final.san} is checkmate.`, index, squares: [final.to] }

  if (last && reply) {
    const king = initial.find(target => target.name === 'king')
    const other = initial.find(target => target.square === last.to)
    if (king && other && first.piece === 'n' && last.captured && last.from === first.to && reply.piece === 'k') {
      return {
        text: `The knight on ${first.to} checks the king on ${king.square} and attacks the ${other.name} on ${other.square}. After the king moves to ${reply.to}, the knight takes it.`,
        index: 0, squares: [first.to, king.square, other.square],
      }
    }
    if (reply.captured && !reply.isEnPassant() && last.captured && reply.to === last.to) {
      return {
        text: `${reply.san} takes your ${names[reply.captured]} on ${reply.to}. The ${names[last.piece]} from ${last.from} recaptures${last.san.endsWith('+') ? ' with check' : ''}.`,
        index: 1, squares: [last.from, last.to],
      }
    }
    const attacked = targets(board, last.to)
    const [a, b] = attacked
    const piece = names[last.promotion ?? last.piece]
    if (a && b) {
      const firstTarget = a.name === 'king'
        ? `checks the king on ${a.square} and attacks`
        : `attacks the ${a.name} on ${a.square} and`
      return {
        text: `The ${piece} on ${last.to} ${firstTarget} the ${b.name} on ${b.square}.`,
        index, squares: [last.to, a.square, b.square],
      }
    }
    if (a?.name === 'king') {
      const again = first.san.endsWith('+') ? ' again' : ''
      return { text: `After ${reply.san}, the ${piece} moves to ${last.to} and checks the king on ${a.square}${again}.`, index, squares: [last.to, a.square] }
    }
    const revealed = uncoveredAttack(beforeLast, board, last)
    if (revealed) return revealed
    const escape = retreat(beforeLast, board, last, 1)
    if (escape) return escape
    const moved = initial.find(target => target.square === reply.from && target.name !== 'king')
    if (moved) {
      return {
        text: `${first.san} attacks the ${moved.name} on ${moved.square}. In this line it moves to ${reply.to}, then you play ${last.san}.`,
        index: 0, squares: [first.to, moved.square],
      }
    }
    if (a && last.piece !== 'k') {
      return {
        text: `After ${reply.san}, the ${piece} on ${last.to} attacks the ${a.name} on ${a.square}.`,
        index, squares: [last.to, a.square],
      }
    }
    if (first.isKingsideCastle() || first.isQueensideCastle()) {
      const rook = (first.isKingsideCastle() ? 'f' : 'd') + first.to[1] as Square
      return {
        text: `Castling puts your king on ${first.to} and the rook on ${rook} in one move.`,
        index: 0, squares: [first.to, rook],
      }
    }
    if (reply.captured && reply.to === first.to) {
      return {
        text: `The ${names[reply.promotion ?? reply.piece]} on ${reply.to} just took your ${names[reply.captured]}. Compare the position before and after ${last.san}.`,
        index: 1, squares: [reply.to, last.from],
      }
    }
  }
  const take = last?.captured ? last : first
  if (take.captured) {
    const where = take.isEnPassant() ? 'en passant' : `on ${take.to}`
    return { text: `${take.san} takes the ${names[take.captured]} ${where}.`, index: take === first ? 0 : index, squares: [take.from, take.to] }
  }
  const afterFirst = new Chess(first.after)
  const escape = retreat(new Chess(fen), afterFirst, first, -1)
  if (escape) return escape
  return { text: 'Compare the two lines on the board, one move at a time.', index, squares: [] }
}

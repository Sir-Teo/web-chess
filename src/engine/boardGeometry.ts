/**
 * Where things are on the board, for `components/Board.tsx`: which square is
 * drawn where, which piece went where between two positions, and the line an
 * arrow follows. Arithmetic only, so it is tested without a browser.
 */

export type BoardOrientation = 'white' | 'black'

/** Piece codes by square ("e4" -> "wP"), as `piecesFromFen` reads them. */
type Pieces = Readonly<Record<string, string>>

export type PieceMove = { from: string; to: string }

const FILES = 'abcdefgh'

/** The 64 squares in reading order, from the top-left corner as drawn. */
export function squaresAsDrawn(orientation: BoardOrientation): string[] {
  const squares = Array.from({ length: 64 }, (_, index) => `${FILES[index % 8]}${8 - Math.floor(index / 8)}`)
  return orientation === 'white' ? squares : squares.reverse()
}

export function isLightSquare(square: string): boolean {
  return (square.charCodeAt(0) + Number(square[1])) % 2 === 1
}

/** Columns from the left and rows from the top, as drawn. */
export function squareCell(square: string, orientation: BoardOrientation): { column: number; row: number } {
  const file = square.charCodeAt(0) - 97
  const rank = Number(square[1]) - 1
  return orientation === 'white' ? { column: file, row: 7 - rank } : { column: 7 - file, row: rank }
}

/** Whether a piece of this kind could go from one square to the other, ignoring what stands between. */
function reaches(kind: string, from: string, to: string): boolean {
  const files = Math.abs(from.charCodeAt(0) - to.charCodeAt(0))
  const ranks = Math.abs(Number(from[1]) - Number(to[1]))
  switch (kind) {
    case 'P': return files === 0
    case 'N': return files + ranks === 3 && files > 0 && ranks > 0
    case 'B': return files === ranks
    case 'R': return files === 0 || ranks === 0
    case 'Q': return files === 0 || ranks === 0 || files === ranks
    default: return files <= 1 && ranks <= 1
  }
}

/** A pawn beside the last rank and a piece of its colour on it: a promotion, or one taken back. */
function promotes(before: string, after: string, from: string, to: string): boolean {
  const [pawn, pawnSquare, piece, pieceSquare] = before[1] === 'P' ? [before, from, after, to] : [after, to, before, from]
  return pawn[1] === 'P' && 'QRBN'.includes(piece[1]) && pawn[0] === piece[0]
    && Math.abs(pawnSquare.charCodeAt(0) - pieceSquare.charCodeAt(0)) <= 1
    && pawnSquare[1] + pieceSquare[1] === (pawn[0] === 'w' ? '78' : '21')
}

/**
 * Which pieces moved between two positions, for the slide.
 *
 * A guess from the two pictures alone, because the board is also handed
 * positions that are not one move apart: a jump through the game, an import, a
 * takeback. Where two alike pieces could have made the move, the one whose
 * kind of move reaches the square is taken.
 */
export function movedPieces(before: Pieces, after: Pieces): PieceMove[] {
  const left = new Set(Object.keys(before).filter(square => before[square] !== after[square]))
  const arrived = Object.keys(after).filter(square => before[square] !== after[square])
  const moves: PieceMove[] = []
  for (const to of arrived) {
    const alike = [...left].filter(square => before[square] === after[to])
    const from = alike.find(square => reaches(after[to][1], square, to)) ?? alike[0]
    if (!from) continue
    left.delete(from)
    moves.push({ from, to })
  }
  if (moves.length) return moves
  const promotions = arrived.flatMap(to => [...left]
    .filter(from => promotes(before[from], after[to], from, to))
    .map(from => ({ from, to })))
  return promotions.length === 1 ? promotions : []
}

/** The pieces a change took off the board: they stay in sight until the move that took them lands. */
export function takenPieces(before: Pieces, after: Pieces, moves: readonly PieceMove[]): Record<string, string> {
  const moved = new Set(moves.map(move => move.from))
  return Object.fromEntries(Object.entries(before)
    .filter(([square, piece]) => after[square] !== piece && !moved.has(square)))
}

/** The arrow layer's units: 256 to a square. */
export const ARROW_SQUARE = 256
export const ARROW_VIEW = ARROW_SQUARE * 8

/** Clear of the piece it starts from. */
const ARROW_START = 0.32
/** How far short of the target's centre it stops, and with company there. */
const ARROW_END = 1 / 8
const ARROW_END_SHARED = 1 / 4

/** An arrow's line, with a corner for a knight's move. `shared`: another arrow ends there too. */
export function arrowPath(from: string, to: string, orientation: BoardOrientation, shared = false): string {
  const a = squareCell(from, orientation)
  const b = squareCell(to, orientation)
  const dx = b.column - a.column
  const dy = b.row - a.row
  const short = shared ? ARROW_END_SHARED : ARROW_END
  const point = (column: number, row: number) => (
    `${Math.round((a.column + 0.5 + column) * ARROW_SQUARE)},${Math.round((a.row + 0.5 + row) * ARROW_SQUARE)}`
  )
  if (Math.abs(dx * dy) === 2) {
    return Math.abs(dx) < Math.abs(dy)
      ? `M${point(0, Math.sign(dy) * ARROW_START)} L${point(0, dy)} L${point(dx * (1 - short), dy)}`
      : `M${point(Math.sign(dx) * ARROW_START, 0)} L${point(dx, 0)} L${point(dx, dy * (1 - short))}`
  }
  const length = Math.hypot(dx, dy) || 1
  const along = (distance: number) => point((dx * distance) / length, (dy * distance) / length)
  return `M${along(ARROW_START)} L${along(length - short)}`
}

/**
 * Where everything goes in a picture of a position (`positionImage.ts` draws
 * it): the squares, the pieces, the last move and the coordinates, in grid
 * cells counted from the top-left corner as the reader sees the board.
 */

export type ImageOrientation = 'white' | 'black'

/** A piece as react-chessboard names it: colour then letter, as in `wN`. */
export type PieceCode = `${'w' | 'b'}${'P' | 'N' | 'B' | 'R' | 'Q' | 'K'}`

export type ImageSquare = {
  square: string
  column: number
  row: number
  light: boolean
  piece: PieceCode | null
  /** Whether the last move left or reached this square. */
  lastMove: boolean
}

export type ImageCoordinate = {
  label: string
  column: number
  row: number
  /** Which corner of its square the label sits in. */
  corner: 'bottom-right' | 'top-left'
  onLight: boolean
}

export type PositionImageLayout = {
  squares: ImageSquare[]
  coordinates: ImageCoordinate[]
}

const FILES = 'abcdefgh'

/** The board part of a FEN, as eight ranks from the eighth down. */
function placementRanks(fen: string): string[] {
  const placement = fen.trim().split(/\s+/)[0] ?? ''
  const ranks = placement.split('/')
  if (ranks.length !== 8) throw new Error('A FEN needs eight ranks.')
  return ranks.map(rank => {
    const expanded = rank.replace(/[1-8]/g, digit => '.'.repeat(Number(digit)))
    if (expanded.length !== 8 || /[^.prnbqkPRNBQK]/.test(expanded)) throw new Error(`Unreadable rank "${rank}".`)
    return expanded
  })
}

function pieceCode(letter: string): PieceCode | null {
  if (letter === '.') return null
  const colour = letter === letter.toUpperCase() ? 'w' : 'b'
  return `${colour}${letter.toUpperCase()}` as PieceCode
}

/**
 * The layout of a position seen from one side. File letters run along the
 * bottom row and rank numbers down the left column, as on the board itself.
 */
export function positionImageLayout(
  fen: string,
  orientation: ImageOrientation,
  lastMove?: { from: string; to: string } | null,
): PositionImageLayout {
  const ranks = placementRanks(fen)
  const squares: ImageSquare[] = []
  const coordinates: ImageCoordinate[] = []
  for (let row = 0; row < 8; row++) {
    for (let column = 0; column < 8; column++) {
      const fileIndex = orientation === 'white' ? column : 7 - column
      const rankIndex = orientation === 'white' ? 7 - row : row
      const square = `${FILES[fileIndex]}${rankIndex + 1}`
      const light = (fileIndex + rankIndex) % 2 === 1
      squares.push({
        square,
        column,
        row,
        light,
        piece: pieceCode(ranks[7 - rankIndex]![fileIndex]!),
        lastMove: lastMove ? square === lastMove.from || square === lastMove.to : false,
      })
      if (row === 7) coordinates.push({ label: FILES[fileIndex]!, column, row, corner: 'bottom-right', onLight: light })
      if (column === 0) coordinates.push({ label: String(rankIndex + 1), column, row, corner: 'top-left', onLight: light })
    }
  }
  return { squares, coordinates }
}

/** A file name for the picture: the move number and the side to move. */
export function positionImageFileName(fen: string): string {
  const fields = fen.trim().split(/\s+/)
  const side = fields[1] === 'b' ? 'black' : 'white'
  const move = Number.parseInt(fields[5] ?? '1', 10)
  return `position-move-${Number.isFinite(move) && move > 0 ? move : 1}-${side}-to-move.png`
}

const FILES = 'abcdefgh'

/** Piece codes by square ("e4" -> "wP"), read straight off the FEN's board field. */
export function piecesFromFen(fen: string): Record<string, string> {
  const pieces: Record<string, string> = {}
  const ranks = fen.trim().split(/\s+/)[0]?.split('/') ?? []
  if (ranks.length !== 8) return pieces
  ranks.forEach((row, index) => {
    const rank = 8 - index
    let file = 0
    for (const char of row) {
      if (/[1-8]/.test(char)) { file += Number(char); continue }
      if (!/[prnbqkPRNBQK]/.test(char) || file > 7) return
      const color = char === char.toUpperCase() ? 'w' : 'b'
      pieces[`${FILES[file]}${rank}`] = `${color}${char.toUpperCase()}`
      file += 1
    }
  })
  return pieces
}

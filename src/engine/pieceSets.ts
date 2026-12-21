/**
 * The piece sets the board can draw.
 *
 * Each is twelve SVG files under `src/assets/pieces/<id>/`. The standard set
 * loads with the app; the others are fetched only when a reader picks one (see
 * `components/pieceArt.tsx`), each with the credit its licence asks for.
 * `src/assets/pieces/README.md` records where each came from and why its
 * licence allows it here.
 */

/** Colour, then letter, as in `wN`. */
export type PieceCode = `${'w' | 'b'}${'K' | 'Q' | 'R' | 'B' | 'N' | 'P'}`

export const PIECE_CODES: readonly PieceCode[] = [
  'wK', 'wQ', 'wR', 'wB', 'wN', 'wP',
  'bK', 'bQ', 'bR', 'bB', 'bN', 'bP',
]

export type PieceSetCredit = {
  author: string
  licence: string
  /** The licence text, served with the app. */
  licenceUrl: string
}

export type PieceSet = {
  id: string
  label: string
  /** Absent for the standard set, whose licence asks for none in the app. */
  credit?: PieceSetCredit
}

export const DEFAULT_PIECE_SET_ID = 'standard'

export const PIECE_SETS: readonly PieceSet[] = [
  { id: DEFAULT_PIECE_SET_ID, label: 'Standard' },
  {
    id: 'chessnut',
    label: 'Chessnut',
    credit: { author: 'Alexis Luengas', licence: 'Apache 2.0', licenceUrl: 'pieces/chessnut/LICENSE.txt' },
  },
  {
    id: 'firi',
    label: 'Firi',
    credit: { author: 'James Faure', licence: 'CC BY 4.0', licenceUrl: 'pieces/firi/LICENSE.txt' },
  },
]

export function isPieceSetId(value: unknown): value is string {
  return typeof value === 'string' && PIECE_SETS.some(set => set.id === value)
}

export function pieceSetById(id: string): PieceSet {
  return PIECE_SETS.find(set => set.id === id) ?? PIECE_SETS[0]
}

/** `./wK.svg` (the key `import.meta.glob` gives a file) to `wK`, or null. */
export function pieceCodeOfFile(path: string): PieceCode | null {
  const name = path.split('/').pop()?.replace(/\.svg$/, '') ?? ''
  return (PIECE_CODES as readonly string[]).includes(name) ? name as PieceCode : null
}

/** The 12 pieces of a set from its files, or null when any is missing. */
export function pieceSetFromFiles(files: Record<string, string>): Record<PieceCode, string> | null {
  const svgs: Partial<Record<PieceCode, string>> = {}
  for (const [path, svg] of Object.entries(files)) {
    const code = pieceCodeOfFile(path)
    if (code && svg.includes('<svg')) svgs[code] = svg
  }
  return PIECE_CODES.every(code => svgs[code]) ? svgs as Record<PieceCode, string> : null
}

import type { CSSProperties, ReactElement } from 'react'
import standard from '../assets/pieces/standard'
import { PIECE_CODES, type PieceCode } from '../engine/pieceSets'

/** A drawing for each piece, filling the box it is put in. */
export type PieceImages = Record<PieceCode, ReactElement<{ style?: CSSProperties }>>

export const STANDARD_PIECE_SVGS: Record<PieceCode, string> = standard

/** The drawing inside a set file's own <svg> element. */
function contents(svg: string) {
  return svg.slice(svg.indexOf('>') + 1, svg.lastIndexOf('</svg>'))
}

/**
 * The standard set, inline so the first paint has its pieces. Each is one
 * element for as long as the app runs, so drawing the board again compares a
 * piece by identity instead of walking its paths.
 */
export const STANDARD_PIECES = Object.fromEntries(PIECE_CODES.map(code => [
  code,
  <svg viewBox="0 0 45 45" width="100%" height="100%" dangerouslySetInnerHTML={{ __html: contents(standard[code]) }} />,
])) as PieceImages

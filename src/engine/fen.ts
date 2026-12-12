import { Chess, validateFen, type Square } from 'chess.js'
import { looksLikeGame, looksLikeGameUrl } from './pastedText'
import { CASTLING_REQUIREMENTS } from './castlingRights'
import { EN_PASSANT_REQUIREMENTS } from './enPassantRights'

export const FEN_PARSE_ERROR = 'Failed to parse FEN. Check piece placement, side to move, castling rights, and counters.'
/**
 * The fallback for any chess.js reason mentioning a king, where this file
 * cannot tell which fault it was. Every position this file checks itself gets
 * one of the more precise sentences below instead.
 */
export const FEN_KING_PLACEMENT_ERROR = 'Invalid FEN: kings cannot be adjacent or missing.'

/**
 * Which king fault a position has, in the reader's words: an empty board, a
 * board with one king, and two kings side by side each get their own sentence,
 * rather than one naming several faults and leaving the reader to work out
 * which.
 */
export const FEN_NO_KINGS_ERROR = 'Invalid FEN: neither side has a king, and a position needs both.'
export const FEN_NO_WHITE_KING_ERROR = 'Invalid FEN: White has no king.'
export const FEN_NO_BLACK_KING_ERROR = 'Invalid FEN: Black has no king.'
export const FEN_KINGS_ADJACENT_ERROR = 'Invalid FEN: the two kings are side by side, which no legal position reaches.'

/** The fault, or null when the kings are placed legally. */
export function kingPlacementError(fen: string): string | null {
  const { black, white } = findKingSquares(fen)
  if (!white && !black) return FEN_NO_KINGS_ERROR
  if (!white) return FEN_NO_WHITE_KING_ERROR
  if (!black) return FEN_NO_BLACK_KING_ERROR

  const fileDistance = Math.abs(white.file - black.file)
  const rankDistance = Math.abs(white.rank - black.rank)
  return Math.max(fileDistance, rankDistance) > 1 ? null : FEN_KINGS_ADJACENT_ERROR
}
export const FEN_OPPONENT_IN_CHECK_ERROR = 'Invalid FEN: the side that is not to move is already in check, which no legal game can reach. Check the side to move.'
export const FEN_LOOKS_LIKE_GAME_ERROR = 'That is a game, not one position. Import it from the Import tab above.'
export const FEN_LOOKS_LIKE_URL_ERROR = 'That is a link, not a position. Open it and copy the FEN from the board there.'

export type FenValidationResult =
  | { ok: true; fen: string }
  | { ok: false; error: string }

type BoardSquare = {
  file: number
  rank: number
}

function findKingSquares(fen: string): { black: BoardSquare | null; white: BoardSquare | null } {
  const board = fen.trim().split(/\s+/)[0] ?? ''
  let file = 0
  let rank = 7
  let white: BoardSquare | null = null
  let black: BoardSquare | null = null

  for (const char of board) {
    if (char === '/') {
      file = 0
      rank -= 1
      continue
    }
    if (/\d/.test(char)) {
      file += Number(char)
      continue
    }
    if (char === 'K') white = { file, rank }
    if (char === 'k') black = { file, rank }
    file += 1
  }

  return { black, white }
}

/**
 * What to tell a reader about a FEN that failed the syntax check.
 *
 * chess.js already says which field is wrong, in the same shape as the two
 * messages this file writes itself -- "Invalid FEN: side-to-move is invalid",
 * "Invalid FEN: some pawns are on the edge rows", "Invalid FEN: castling
 * availability is invalid" -- which beats `FEN_PARSE_ERROR` naming four fields
 * and leaving the reader to work out which one. King faults get this file's own
 * sentences instead.
 *
 * Passed through rather than translated: inventing a phrasing for each of the
 * nine would be a table to keep in step with a dependency, and these are
 * already written for readers. If a future version stops using the prefix, this
 * falls back to the general message.
 *
 * One of them is not passed through. "Must contain six space-delimited fields"
 * is what chess.js says about text that is not a FEN at all -- prose, a
 * sentence, half a paste -- and telling someone who typed "not a fen at all"
 * about space-delimited fields is worse than the general message, which at
 * least lists what a FEN is made of. That case is the reason the general
 * message exists, and a test pins it.
 */
const FEN_WRONG_SHAPE_ENTIRELY = /six space-delimited fields/i

function fenSyntaxUserError(reason: string | undefined, fen: string): string {
  if (!reason) return FEN_PARSE_ERROR
  // Before anything else: text that is not a FEN at all has no kings either,
  // and answering "neither side has a king" to a pasted sentence is the same
  // mistake as answering "six space-delimited fields" to it.
  if (FEN_WRONG_SHAPE_ENTIRELY.test(reason)) return FEN_PARSE_ERROR
  // Then this file's own checker, because it is the one that tells the king
  // faults apart; the generic king sentence is only for what it does not cover.
  const kingFault = kingPlacementError(fen)
  if (kingFault) return kingFault
  if (/king/i.test(reason)) return FEN_KING_PLACEMENT_ERROR
  if (!reason.startsWith('Invalid FEN:')) return FEN_PARSE_ERROR
  // The sentences here end in a full stop; chess.js's do not.
  return /[.!?]$/.test(reason) ? reason : `${reason}.`
}

export function hasLegalKingPlacement(fen: string): boolean {
  return kingPlacementError(fen) === null
}

/**
 * Whether the side that is *not* to move is standing in check.
 *
 * An impossible position, for the same reason adjacent kings are: the player
 * who just moved cannot have left their own king attacked, so no legal game
 * reaches it. It is the easiest illegal FEN to type by accident, because it
 * takes only the wrong letter in the side-to-move field.
 *
 * Worth refusing rather than loading: `chess.js` does not check it, the local
 * engine returns no line for it, and the tablebase request fails, so the panel
 * would blame the network for a position that cannot exist.
 *
 * Asked by flipping the side to move and reading `isCheck`, which is the same
 * question from the other side. The en-passant square goes with the flip: it
 * describes the previous move, and keeping it can make the flipped position
 * one `chess.js` will not construct. Anything it will not construct answers
 * false -- a FEN is refused on evidence, not on failure to gather it.
 */
export function opponentIsInCheck(fen: string): boolean {
  const parts = fen.trim().split(/\s+/)
  if (parts.length < 2 || (parts[1] !== 'w' && parts[1] !== 'b')) return false
  const flipped = [...parts]
  flipped[1] = parts[1] === 'w' ? 'b' : 'w'
  if (flipped.length > 3) flipped[3] = '-'
  try {
    return new Chess(flipped.join(' ')).isCheck()
  } catch {
    return false
  }
}

export function parseFenCounterValue(value: string | undefined): number | null {
  if (value === undefined || !/^\d+$/.test(value)) return null
  const parsed = Number(value)
  return Number.isSafeInteger(parsed) ? parsed : null
}

/** Check counters before a parser can truncate or round them. Missing trailing
 * fields retain the caller's existing syntax/default rules. */
export function fenCounterInputError(fenText: string): string | null {
  const fields = fenText.trim().split(/\s+/)
  for (const [name, value] of [['halfmove clock', fields[4]], ['fullmove number', fields[5]]]) {
    if (value === undefined) continue
    const counter = parseFenCounterValue(value)
    const max = name === 'halfmove clock' ? 32767 : 100000
    if (counter !== null) {
      if (counter > max) return `Invalid FEN: ${name} is too large for Stockfish (maximum ${max}).`
      continue
    }
    return /^\d+$/.test(value)
      ? `Invalid FEN: ${name} is too large to read accurately.`
      : `Invalid FEN: ${name} must be a whole decimal number.`
  }
  return null
}

// Mirror Stockfish's Position::set checks before starting a worker search.
export function stockfishMaterialError(board: string): string | null {
  for (const side of ['White', 'Black']) {
    const count = (piece: string) => board.split(side === 'White' ? piece : piece.toLowerCase()).length - 1
    const pawns = count('P')
    if (pawns > 8) return `Invalid FEN: ${side} has more than eight pawns.`
    const promotions = ['R', 'N', 'B', 'Q'].reduce((sum, type) =>
      sum + Math.max(0, count(type) - (type === 'Q' ? 1 : 2)), 0)
    if (pawns + promotions > 8) return `Invalid FEN: ${side} has too few missing pawns for those promoted pieces.`
  }
  return null
}

function castlingRightsError(position: Chess, fen: string): string | null {
  const rights = fen.split(' ')[2] ?? '-'
  for (const [right, requirement] of Object.entries(CASTLING_REQUIREMENTS)) {
    if (!rights.includes(right)) continue
    const color = requirement.kingPiece === 'K' ? 'w' : 'b'
    const king = position.get(requirement.king), rook = position.get(requirement.rook)
    if (king?.type === 'k' && king.color === color && rook?.type === 'r' && rook.color === color) continue
    const side = color === 'w' ? 'White' : 'Black'
    const wing = right.toLowerCase() === 'k' ? 'kingside' : 'queenside'
    return `Invalid FEN: ${side} ${wing} castling (${right}) needs the ${side} king on ${requirement.king} and a ${side} rook on ${requirement.rook}.`
  }
  return null
}

function enPassantError(position: Chess, fields: string[]): string | null {
  const target = fields[3]
  if (!target || target === '-') return null
  const requirement = EN_PASSANT_REQUIREMENTS[fields[1] === 'b' ? 'b' : 'w']
  const file = target.charAt(0)
  const pawnSquare = `${file}${requirement.pawnRank}` as Square
  const originSquare = `${file}${requirement.originRank}` as Square
  if (position.get(target as Square)) return `Invalid FEN: en passant target ${target} must be empty.`
  const pawn = position.get(pawnSquare)
  const color = requirement.pawnPiece === 'p' ? 'b' : 'w'
  if (pawn?.type !== 'p' || pawn.color !== color) {
    return `Invalid FEN: en passant (${target}) needs a ${color === 'b' ? 'Black' : 'White'} pawn on ${pawnSquare}.`
  }
  if (position.get(originSquare)) {
    return `Invalid FEN: en passant (${target}) needs ${originSquare} empty after the pawn’s double move.`
  }
  return null
}

export function validateFenForAnalysis(fenText: string, { allowAbbreviated = false }: { allowAbbreviated?: boolean } = {}): FenValidationResult {
  const trimmed = fenText.trim()
  // What it is, before what is wrong with it: a game and a link are both
  // things this box cannot take, and neither has piece placement to check.
  if (looksLikeGameUrl(trimmed)) return { ok: false, error: FEN_LOOKS_LIKE_URL_ERROR }
  if (looksLikeGame(trimmed)) return { ok: false, error: FEN_LOOKS_LIKE_GAME_ERROR }
  const fields = trimmed.split(/\s+/)
  // PGN/shared roots historically use chess.js’s trailing-field defaults.
  // Complete those fields without calling fen(), which probes legal moves.
  if (allowAbbreviated && fields.length >= 2 && fields.length < 6) {
    fields.push(...['-', '-', '0', '1'].slice(fields.length - 2))
  }
  const input = fields.join(' ')
  const syntax = validateFen(input)
  if (!syntax.ok) {
    return { ok: false, error: fenSyntaxUserError(syntax.error, trimmed) }
  }

  // chess.js uses parseInt for these fields: "1.5", "1junk" and "1e3"
  // all became 1. Large integers could also round or serialize as exponents.
  const counterError = fenCounterInputError(input)
  if (counterError) return { ok: false, error: counterError }

  try {
    const material = stockfishMaterialError(fields[0])
    if (material) return { ok: false, error: material }
    const position = new Chess(input)
    // An invalid EP probe can invent/replace a pawn while undoing a capture.
    // Check its raw pieces before fen() or any legal-move generation.
    const epError = enPassantError(position, fields)
    if (epError) return { ok: false, error: epError }
    const fen = position.fen()
    const kingError = kingPlacementError(fen)
    if (kingError) {
      return { ok: false, error: kingError }
    }
    const castlingError = castlingRightsError(position, fen)
    if (castlingError) return { ok: false, error: castlingError }
    if (opponentIsInCheck(fen)) {
      return { ok: false, error: FEN_OPPONENT_IN_CHECK_ERROR }
    }

    return { ok: true, fen }
  } catch {
    return { ok: false, error: FEN_PARSE_ERROR }
  }
}

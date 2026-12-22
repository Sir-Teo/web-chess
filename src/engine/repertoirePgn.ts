import { Chess, DEFAULT_POSITION } from 'chess.js'
import type { GameTreeImportEntry } from '../hooks/useGameTree'
import { pgnVariantName } from './gameLibrary'
import { gameKeyOf } from './mistakeDeck'
import { parsePgnMoveTree, splitPgnGames, stripPgnByteOrderMark } from './pgn'
import { pgnTokensOutsideComments } from './pgnText'
import {
  MAX_BOOK_LINES, MAX_BOOK_PLIES, OPENING_PLIES, positionAt, repertoireId, stepFrom,
  type BookLine, type Repertoire, type RepertoirePosition, type Side,
} from './repertoire'

/** The first moves of a game, without reading the rest of it; null for a variant or a game from another position. */
export function openingMoves(pgn: string, headers: Readonly<Record<string, string>>, movetextStart: number): string[] | null {
  if (headers.FEN || pgnVariantName(pgn)) return null
  const text = pgn.slice(movetextStart)
  const moves: string[] = []
  let fen = DEFAULT_POSITION
  let depth = 0
  for (const token of pgnTokensOutsideComments(text)) {
    if (token.kind === 'tag') continue
    for (const [word] of text.slice(token.start, token.end).matchAll(/[()]|[^\s()]+/g)) {
      if (word === '(') { depth += 1; continue }
      if (word === ')') { depth = Math.max(0, depth - 1); continue }
      if (depth > 0) continue
      // "12.Nf3" is a number and a move; "$3", "!" and results are neither.
      const san = word.replace(/^\d+\.+/, '').replace(/[!?]+$/, '')
      if (!san || /^(\$\d+|\d+|1-0|0-1|1\/2-1\/2|\*|\.+)$/.test(san)) continue
      const uci = uciFromSan(fen, san)
      if (!uci) return moves
      moves.push(uci)
      fen = stepFrom(fen, uci)!.fen
      if (moves.length >= OPENING_PLIES) return moves
    }
  }
  return moves
}

/** SAN read once per position: two hundred games share most of their first moves. */
const readSans = new Map<string, string | null>()
function uciFromSan(fen: string, san: string): string | null {
  const key = `${fen}|${san}`
  const known = readSans.get(key)
  if (known !== undefined) return known
  let uci: string | null = null
  try {
    const move = new Chess(fen).move(san.replace(/0/g, 'O'))
    uci = `${move.from}${move.to}${move.promotion ?? ''}`
  } catch {
    // Not a move here: the game is followed up to this point.
  }
  if (readSans.size > 40_000) readSans.clear()
  readSans.set(key, uci)
  return uci
}

export type BookImport = {
  lines: BookLine[]
  /** Games in the file that could not be read, or do not start from the usual position. */
  skipped: number
}

/** Every line of a PGN, with its variations, as lines to add to one side's repertoire. The main line comes first. */
export function bookLinesFromPgn(text: string, fallback: Side, now: number): BookImport {
  const lines: BookLine[] = []
  let skipped = 0
  const add = (side: Side, moves: string[]) => {
    if (moves.length === 0 || lines.length >= MAX_BOOK_LINES) return
    // Kept a millisecond apart, so that the stored order is the file's.
    lines.push({ key: gameKeyOf(`${side}|${moves.join(' ')}`), side, moves, addedAt: now + lines.length })
  }
  for (const pgn of splitPgnGames(stripPgnByteOrderMark(text))) {
    try {
      const parsed = parsePgnMoveTree(pgn)
      if (parsed.rootFen !== DEFAULT_POSITION) { skipped += 1; continue }
      // Lichess studies say which side a chapter is seen from.
      const orientation = parsed.headers.Orientation?.toLowerCase()
      const side = orientation === 'white' ? 'w' : orientation === 'black' ? 'b' : fallback
      const walk = (entries: readonly GameTreeImportEntry[], path: string[]) => {
        for (const entry of entries) {
          const { from, to, promotion } = entry.move
          const next = [...path, `${from}${to}${promotion ?? ''}`]
          if (entry.children?.length && next.length < MAX_BOOK_PLIES) walk(entry.children, next)
          else add(side, next)
        }
      }
      walk(parsed.moves, [])
    } catch {
      skipped += 1
    }
  }
  return { lines, skipped }
}

/** One side's repertoire as a single PGN game with variations, which Lichess studies and other boards read. */
export function repertoirePgn(repertoire: Repertoire, side: Side): string | null {
  const name = side === 'w' ? 'White' : 'Black'
  const written = new Set<string>()
  /** The opponent's moves worth keeping: ones with an answer. Yours: the ones you play. */
  const nextMoves = (position: RepertoirePosition | undefined) => !position ? [] : position.moves.filter(move => position.yours
    ? move.accepted
    : positionAt(repertoire, side, move.fenAfter)?.choice)

  const write = (fen: string, forceNumber: boolean): string => {
    const id = repertoireId(side, fen)
    // A position reached by another move order is written once, where it comes first.
    if (written.has(id)) return ''
    written.add(id)
    const moves = nextMoves(repertoire.positions.get(id))
    if (moves.length === 0) return ''
    const fields = fen.split(' ')
    const numbered = (san: string, force: boolean) =>
      fields[1] === 'w' ? `${fields[5]}. ${san}` : force ? `${fields[5]}... ${san}` : san
    const [first, ...others] = moves
    // The main line first, so that it is a variation that stops where the two meet.
    const rest = write(first!.fenAfter, others.length > 0)
    const variations = others.map(move => {
      const line = write(move.fenAfter, false)
      return `(${numbered(move.san, true)}${line ? ` ${line}` : ''})`
    })
    return [numbered(first!.san, forceNumber), ...variations, rest].filter(Boolean).join(' ')
  }

  const moves = write(DEFAULT_POSITION, false)
  if (!moves) return null
  return [
    `[Event "${name} repertoire"]`, '[Site "Web Chess"]', '[White "?"]', '[Black "?"]', '[Result "*"]', `[Orientation "${name.toLowerCase()}"]`,
    '', `${moves} *`, '',
  ].join('\n')
}

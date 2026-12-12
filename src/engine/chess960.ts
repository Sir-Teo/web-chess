import { Chess, type Move } from '@weshell/chess.js'
import { validateFenForAnalysis } from './fen'

/** Scharnagl numbering. Position 518 is the orthodox starting array. */
export function chess960Start(index: number): string {
  if (!Number.isInteger(index) || index < 0 || index >= 960) throw new Error('Choose a number from 0 to 959.')
  const row = Array<string>(8).fill('')
  function empty() { return row.flatMap((piece, i) => piece ? [] : [i]) }
  row[index % 4 * 2 + 1] = 'B'
  row[Math.floor(index / 4) % 4 * 2] = 'B'
  row[empty()[Math.floor(index / 16) % 6]] = 'Q'
  const files = empty()
  let pair = Math.floor(index / 96)
  for (let i = 0; i < 4; i++) {
    for (let j = i + 1; j < 5; j++) {
      if (pair-- === 0) row[files[i]] = row[files[j]] = 'N'
    }
  }
  const [left, king, right] = empty()
  row[left] = row[right] = 'R'
  row[king] = 'K'
  const rights = String.fromCharCode(65 + right, 65 + left)
  const white = row.join('')
  return `${white.toLowerCase()}/pppppppp/8/8/8/8/PPPPPPPP/${white} w ${rights}${rights.toLowerCase()} - 0 1`
}

export function move960(move: Move) {
  return move.from + (move.rookFrom ?? move.to) + (move.promotion ?? '')
}

export function position960(text: string) {
  const input = text.trim()
  const pgn = input.startsWith('[')
  const tags = pgn ? [...input.matchAll(/^\[FEN\s+"([^"]+)"\]/gim)] : []
  const raw = pgn ? tags.length === 1 && tags[0][1] : input
  const root = raw && raw.trim().split(/\s+/).join(' ')
  if (!root || root.split(/\s+/).length !== 6) throw new Error('Use a six-field FEN or a Chess960 PGN with a FEN tag.')
  // Validate the common fields before probing any moves, including a raw
  // en-passant square. Only the rules for the rooks differ from standard FEN.
  const fields = root.split(' ')
  const rights = fields[2]
  fields[2] = '-'
  const common = validateFenForAnalysis(fields.join(' '))
  if (!common.ok) throw new Error(common.error)
  const game = new Chess(root)
  if (game.fen().split(' ')[2].replace('-', '').length !== rights.replace('-', '').length) {
    throw new Error('Castling rights must identify a rook on the correct side of its king.')
  }
  if (pgn) {
    game.loadPgn(input)
    const replay = new Chess(root)
    for (const move of game.history({ verbose: true })) {
      if (!replay.moves({ verbose: true }).some(m => move960(m) === move960(move))) throw new Error('Illegal Chess960 move.')
      replay.move(move.san)
    }
    if (replay.fen() !== game.fen()) throw new Error('Chess960 PGN does not match the starting board.')
  }
  game.setHeader('Variant', 'Chess960')
  game.setHeader('SetUp', '1')
  game.setHeader('FEN', root)
  return game
}

export function command960(game: Chess) {
  const moves = game.history({ verbose: true }).map(move960)
  const root = game.getHeaders().FEN ?? game.fen()
  return 'position fen ' + root + (moves.length ? ' moves ' + moves.join(' ') : '')
}

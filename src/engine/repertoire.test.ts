import { Chess, DEFAULT_POSITION } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { deckCardId, deckQueue, openingCardId, positionKey, readDeckCard, type DeckCard } from './mistakeDeck'
import { immediateVerdict } from './deckSession'
import {
  buildRepertoire, correctionsFromDeck, departureOf, mergeRepertoire, pathText, positionAt, rankedDepartures, repertoireId,
  repertoireLine, EMPTY_REPERTOIRE, OPENING_PLIES, type RepertoireData, type RepertoireLine, type Side,
} from './repertoire'
import { syncOpeningCards } from './repertoireCards'
import { bookLinesFromPgn, openingMoves, repertoirePgn } from './repertoirePgn'
import { readOpeningReport } from './repertoireReview'

const uciOf = (text: string): string[] => {
  const chess = new Chess()
  return text.split(' ').map(san => {
    const move = chess.move(san)
    return `${move.from}${move.to}${move.promotion ?? ''}`
  })
}
const fenAfter = (text: string): string => {
  const chess = new Chess()
  if (text) for (const san of text.split(' ')) chess.move(san)
  return chess.fen()
}
let nextGame = 0
const game = (side: Side, text: string, extra: Partial<RepertoireLine> = {}): RepertoireLine => ({
  ...repertoireLine({ side, moves: uciOf(text), headers: { Date: '2026.12.01', White: `game ${nextGame += 1}` }, title: 'A game', addedAt: 1 })!, ...extra,
})
const data = (lines: RepertoireLine[], rest: Partial<RepertoireData> = {}): RepertoireData => ({ ...EMPTY_REPERTOIRE, lines, ...rest })
const italian = 'e4 e5 Nf3 Nc6 Bc4 Bc5'
const ruy = 'e4 e5 Nf3 Nc6 Bb5 a6'

function mistakeCard(fen: string, side: Side, played: string, best: string): DeckCard {
  return {
    id: deckCardId(fen, played), fen, side, playedUci: played, playedSan: 'x', bestUci: best, bestSan: 'y', label: 'mistake',
    depth: 14, title: '', moveLabel: '1. x', games: ['g'], addedAt: 0, schedule: null, introducedOn: null,
  }
}

describe('what your games say you play', () => {
  it('takes the move you have played most, once it has been played twice', () => {
    const one = buildRepertoire(data([game('w', italian)]))
    expect(positionAt(one, 'w', DEFAULT_POSITION)?.choice).toBeNull()
    const three = buildRepertoire(data([game('w', italian), game('w', italian), game('w', ruy)]))
    expect(positionAt(three, 'w', fenAfter('e4 e5 Nf3 Nc6'))?.choice).toEqual({ uci: 'f1c4', san: 'Bc4', origin: 'games' })
    expect(three.games).toEqual({ w: 3, b: 0 })
  })

  it('counts a second line you play often as yours too, and a slip as a slip', () => {
    const lines = [...Array.from({ length: 8 }, () => game('w', italian)), game('w', ruy), game('w', ruy), game('w', ruy), game('w', 'e4 e5 Nf3 Nc6 a3 a6')]
    const position = positionAt(buildRepertoire(data(lines)), 'w', fenAfter('e4 e5 Nf3 Nc6'))!
    expect(position.moves.map(move => [move.san, move.games, move.accepted])).toEqual([['Bc4', 8, true], ['Bb5', 3, true], ['a3', 1, false]])
    expect(position.left).toBe(1)
  })

  it('does not choose a move a review graded a mistake', () => {
    const fen = fenAfter('e4 e5')
    const lines = [game('w', 'e4 e5 Qh5 Nc6'), game('w', 'e4 e5 Qh5 Nc6'), game('w', 'e4 e5 Qh5 Nc6')]
    const corrections = correctionsFromDeck([mistakeCard(fen, 'w', 'd1h5', 'g1f3')])
    const position = positionAt(buildRepertoire(data(lines), corrections), 'w', fen)!
    expect(position.choice).toEqual({ uci: 'g1f3', san: 'Nf3', origin: 'engine' })
    expect(position.left).toBe(3)
    const played = positionAt(buildRepertoire(data([...lines, game('w', 'e4 e5 Bc4'), game('w', 'e4 e5 Bc4')]), corrections), 'w', fen)!
    expect(played.choice).toMatchObject({ san: 'Bc4', origin: 'games' })
  })

  it('lets your own choice and an added line overrule the games', () => {
    const fen = fenAfter('e4 e5 Nf3 Nc6')
    const lines = [game('w', italian), game('w', italian)]
    const book = bookLinesFromPgn('1. e4 e5 2. Nf3 Nc6 3. d4 (3. Nc3 Nf6) exd4 *', 'w', 5).lines
    const withBook = positionAt(buildRepertoire(data(lines, { book })), 'w', fen)!
    expect(withBook.choice).toMatchObject({ san: 'd4', origin: 'book' })
    expect(withBook.moves.filter(move => move.accepted).map(move => move.san)).toEqual(['d4', 'Nc3'])
    const id = repertoireId('w', fen)
    const chosen = (uci: string | null) => positionAt(buildRepertoire(data(lines, { book, choices: [{ id, uci, updatedAt: 1 }] })), 'w', fen)!
    expect(chosen('f1b5').choice).toEqual({ uci: 'f1b5', san: 'Bb5', origin: 'chosen' })
    expect(chosen('f1b5').left).toBe(2)
    expect(chosen(null)).toMatchObject({ choice: null, left: 0 })
  })

  it('keeps the two sides apart, and knows a position by any move order', () => {
    const repertoire = buildRepertoire(data([game('b', 'd4 Nf6 c4 e6 Nc3 Bb4'), game('b', 'c4 e6 d4 Nf6 Nc3 Bb4')]))
    expect(positionAt(repertoire, 'w', DEFAULT_POSITION)).toBeUndefined()
    expect(positionAt(repertoire, 'b', fenAfter('d4 Nf6 c4 e6 Nc3'))).toMatchObject({ games: 2, choice: { san: 'Bb4' } })
  })
})

describe('where a game left it, and who left first', () => {
  const repertoire = buildRepertoire(data([game('w', italian), game('w', italian), game('w', `${italian} c3 Nf6`)]))
  it('names your move and the one you usually play', () => {
    expect(departureOf(repertoire, 'w', uciOf('e4 e5 Nf3 Nc6 d4 exd4'))).toMatchObject({ kind: 'you', ply: 5, playedSan: 'd4', expected: ['Bc4'] })
  })
  it('names the opponent\'s when they went first, even if you then played something new', () => {
    expect(departureOf(repertoire, 'w', uciOf('e4 c5 Nf3 d6'))).toMatchObject({ kind: 'they', ply: 2, playedSan: 'c5', expected: ['e5'] })
  })
  it('forgives a detour that comes back', () => {
    expect(departureOf(repertoire, 'w', uciOf('e4 Nc6 Nf3 e5 Bb5'))).toMatchObject({ kind: 'you', ply: 5, playedSan: 'Bb5' })
  })
  it('tells the end of what you know from a departure', () => {
    expect(departureOf(repertoire, 'w', uciOf(italian))).toMatchObject({ kind: 'end', ply: 5 })
    expect(departureOf(repertoire, 'w', uciOf('e4 e5 Nf3'))).toMatchObject({ kind: 'inside', ply: 3 })
    expect(departureOf(buildRepertoire(EMPTY_REPERTOIRE), 'w', uciOf(italian))).toMatchObject({ kind: 'end', ply: 0 })
  })

  it('reads a review against the other games, never against itself', () => {
    const headers = { White: 'me', Date: '2026.12.20' }
    const moves = uciOf('e4 e5 Nf3 Nc6 d4 exd4')
    const reviewed = repertoireLine({ side: 'w', moves, headers, title: '', addedAt: 9, reviewed: true })!
    const lines = [game('w', italian), game('w', italian), reviewed]
    expect(readOpeningReport(data(lines), { cards: [] }, moves, headers)).toMatchObject({ side: 'w', games: 3, left: 1, departure: { kind: 'you', playedSan: 'd4' } })
    expect(readOpeningReport(data([reviewed]), { cards: [] }, moves, headers)).toBeNull()
    expect(readOpeningReport(data(lines), { cards: [] }, moves, { White: 'someone' })).toBeNull()
  })

  it('ranks the positions you leave most', () => {
    const lines = [
      ...Array.from({ length: 6 }, () => game('w', italian)), game('w', 'e4 e5 Nf3 Nc6 d4 exd4'), game('w', 'e4 e5 Nf3 Nc6 a3 a6'), game('w', 'e4 e5 d4 exd4'),
    ]
    expect(rankedDepartures(buildRepertoire(data(lines))).map(position => [pathText(position.path), position.left, position.games]))
      .toEqual([['1. e4 e5 2. Nf3 Nc6', 2, 8], ['1. e4 e5', 1, 9]])
  })
})

describe('the opening moves in the daily queue', () => {
  const now = new Date(2026, 11, 20, 12).getTime()
  const day = 86_400_000
  const empty = { cards: [], days: [], removed: [] }
  const slip = game('w', 'e4 e5 Nf3 Nc6 d4 exd4', { reviewed: true, addedAt: now })
  const lines = [game('w', italian), game('w', italian), game('w', italian)]

  it('asks only about moves you have left or chosen', () => {
    expect(syncOpeningCards(empty, buildRepertoire(data(lines)), now)).toBeNull()
    const change = syncOpeningCards(empty, buildRepertoire(data([...lines, slip])), now)!
    expect(change.put).toHaveLength(1)
    const card = change.put![0]!
    expect(card).toMatchObject({
      label: 'opening', bestSan: 'Bc4', playedSan: 'd4', moveLabel: '3. d4',
      opening: { path: '1. e4 e5 2. Nf3 Nc6', games: 4, left: 1, leftAt: now, also: [] },
    })
    expect(readDeckCard(JSON.parse(JSON.stringify(card)))).toEqual({ ...card, context: undefined, playOut: undefined })
    expect(syncOpeningCards({ ...empty, cards: [card] }, buildRepertoire(data([...lines, slip])), now + day)).toBeNull()
  })

  it('puts a departure from a reviewed game in the next day\'s queue, however many cards wait', () => {
    const card = syncOpeningCards(empty, buildRepertoire(data([...lines, slip])), now)!.put![0]!
    const waiting = Array.from({ length: 40 }, (_, index) => mistakeCard(`8/8/8/8/8/8/8/K6k w - - 0 ${index + 1}`, 'w', 'a1a2', 'a1b1'))
      .map((item, index) => ({ ...item, id: `m${index}`, label: 'blunder' as const }))
    const spent = Array.from({ length: 8 }, (_, index) => ({ ...waiting[index]!, id: `s${index}`, introducedOn: '2026-12-20' }))
    expect(deckQueue([...spent, ...waiting, card], now).fresh).toEqual([])
    expect(deckQueue([...spent, ...waiting, card], now + day).fresh[0]!.id).toBe(card.id)
  })

  it('takes openings and mistakes by turns', () => {
    const openings = ['a', 'b', 'c'].map((id, index) => ({
      ...mistakeCard(DEFAULT_POSITION, 'w', 'a2a3', 'e2e4'), id, label: 'opening' as const,
      opening: { path: '', games: [5, 30, 12][index]!, left: 0, leftAt: null, also: [] },
    }))
    const mistakes = ['x', 'y'].map(id => ({ ...mistakeCard(DEFAULT_POSITION, 'w', 'a2a3', 'e2e4'), id }))
    expect(deckQueue([...mistakes, ...openings], now).fresh.map(card => card.id)).toEqual(['b', 'x', 'c', 'y', 'a'])
  })

  it('asks again at once after another departure, and starts over when the answer changes', () => {
    const repertoire = buildRepertoire(data([...lines, slip]))
    const schedule = { due: now + 30 * day, stability: 30, difficulty: 5, elapsedDays: 0, scheduledDays: 30, learningSteps: 0, reps: 3, lapses: 0, state: 2 as const, lastReview: now - day }
    const learned = { ...syncOpeningCards(empty, repertoire, now)!.put![0]!, schedule, introducedOn: '2026-11-01' }
    expect(syncOpeningCards({ ...empty, cards: [learned] }, repertoire, now)!.put![0]!.schedule).toMatchObject({ due: now, stability: 30 })
    const chosen = buildRepertoire(data([...lines, slip], { choices: [{ id: repertoireId('w', fenAfter('e4 e5 Nf3 Nc6')), uci: 'f1b5', updatedAt: 1 }] }))
    expect(syncOpeningCards({ ...empty, cards: [learned] }, chosen, now)!.put![0]).toMatchObject({ bestSan: 'Bb5', schedule: null })
    expect(syncOpeningCards({ ...empty, cards: [learned] }, buildRepertoire(data(lines)), now)).toEqual({ put: [], remove: [learned.id] })
  })

  it('leaves out what was removed, and what a mistake card already asks', () => {
    const repertoire = buildRepertoire(data([...lines, slip]))
    const fen = fenAfter('e4 e5 Nf3 Nc6')
    expect(syncOpeningCards({ ...empty, removed: [openingCardId('w', fen)] }, repertoire, now)).toBeNull()
    expect(syncOpeningCards({ ...empty, cards: [mistakeCard(fen, 'w', 'd2d4', 'f1c4')] }, repertoire, now)).toBeNull()
  })

  it('accepts your repertoire\'s moves and nothing else', () => {
    const card = { bestUci: 'f1c4', playedUci: 'd2d4', opening: { path: '', games: 1, left: 1, leftAt: null, also: ['f1b5'] } }
    expect(['f1c4', 'f1b5', 'd2d4', 'b1c3'].map(uci => immediateVerdict(card, uci))).toEqual(['correct', 'correct', 'played', 'other'])
  })
})

describe('PGN in and out', () => {
  it('reads how a game began, past clocks, notes and variations', () => {
    const pgn = '1. e4 {[%clk 0:03:00]} 1... e5 {[%clk 0:03:00]} (1... c5 2. Nf3) 2.Nf3! $1 Nc6 3. 0-0'
    expect(openingMoves(pgn, {}, 0)).toEqual(uciOf('e4 e5 Nf3 Nc6'))
    expect(openingMoves(pgn, { FEN: '8/8/8/8/8/8/8/K6k w - - 0 1' }, 0)).toBeNull()
    expect(openingMoves(`[Variant "Chess960"]\n\n${pgn}`, { Variant: 'Chess960' }, 22)).toBeNull()
    const chess = new Chess()
    for (let index = 0; index < 20; index += 1) for (const move of ['Nf3', 'Nf6', 'Ng1', 'Ng8']) chess.move(move)
    expect(openingMoves(chess.pgn(), {}, 0)).toHaveLength(OPENING_PLIES)
  })

  it('takes the side from a study chapter, and skips what is not from the start', () => {
    const { lines, skipped } = bookLinesFromPgn([
      '[Event "a"]\n[Orientation "black"]\n\n1. e4 c5 2. Nf3 (2. c3 d5) d6 *',
      '[Event "b"]\n[SetUp "1"]\n[FEN "8/8/8/8/8/8/P7/K6k w - - 0 1"]\n\n1. a4 *',
    ].join('\n\n'), 'w', 100)
    expect(lines.map(line => [line.side, pathText(line.moves), line.addedAt])).toEqual([['b', '1. e4 c5 2. Nf3 d6', 100], ['b', '1. e4 c5 2. c3 d5', 101]])
    expect(skipped).toBe(1)
  })

  it('writes a repertoire that reads back as the same moves, for both sides', () => {
    const texts: Array<[Side, string]> = [
      ['w', '1. e4 e5 (1... c5 2. Nf3 d6 (2... Nc6 3. d4) 3. d4) 2. Nf3 Nc6 (2... Nf6 3. Nxe5) 3. Bb5 *'],
      ['b', '1. d4 (1. c4 e6 2. d4 Nf6) Nf6 2. c4 (2. Bg5 Ne4) e6 3. Nc3 Bb4 *'],
    ]
    for (const [side, text] of texts) {
      const first = buildRepertoire(data([], { book: bookLinesFromPgn(text, side, 1).lines }))
      const pgn = repertoirePgn(first, side)!
      const back = bookLinesFromPgn(pgn, side === 'w' ? 'b' : 'w', 1)
      expect(back.skipped).toBe(0)
      const second = buildRepertoire(data([], { book: back.lines }))
      const choices = (repertoire: typeof first) => [...repertoire.positions.values()]
        .flatMap(position => position.choice ? [`${positionKey(position.fen)} ${position.choice.san}`] : []).sort()
      expect(choices(first).length).toBeGreaterThan(3)
      expect(choices(second)).toEqual(choices(first))
    }
    expect(repertoirePgn(buildRepertoire(EMPTY_REPERTOIRE), 'w')).toBeNull()
  })
})

describe('a backup\'s repertoire', () => {
  it('joins the games and lines, keeps the later choice, and reads nothing it does not know', () => {
    const id = repertoireId('w', DEFAULT_POSITION)
    const mine = data([game('w', italian)], { choices: [{ id, uci: 'e2e4', updatedAt: 5 }] })
    const theirs = JSON.parse(JSON.stringify(data([mine.lines[0]!, game('b', ruy)], { choices: [{ id, uci: 'd2d4', updatedAt: 9 }] }))) as Record<string, unknown[]>
    theirs.lines!.push({ key: 'x', side: 'w', moves: ['e9e4'] }, null)
    theirs.choices!.push({ id: 'nonsense', uci: 'e2e4', updatedAt: 1 })
    const merged = mergeRepertoire(mine, theirs)
    expect(merged).toMatchObject({ restored: 2, choices: [{ uci: 'd2d4' }] })
    expect(merged.lines).toHaveLength(2)
    expect(mergeRepertoire(mine, 'no').restored).toBe(0)
  })
})

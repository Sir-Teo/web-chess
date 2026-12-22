import { Chess, DEFAULT_POSITION } from 'chess.js'
import { IDBFactory } from 'fake-indexeddb'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ReviewRow } from './analysis'
import { addReviewToDeck, restoreDeckBackup, summarizeDeck } from './deckActions'
import { loadDeck, updateDeck } from './deckStorage'
import { deckQueue, openingCardId } from './mistakeDeck'
import { positionAt, rankedDepartures } from './repertoire'
import { addBook, addGames, chooseMove, clearSide, forgetChoice, openRepertoire } from './repertoireActions'
import { openingReport } from './repertoireReview'
import { loadRepertoire } from './repertoireStorage'

const original = globalThis.indexedDB
beforeEach(() => { globalThis.indexedDB = new IDBFactory() })
afterEach(() => { globalThis.indexedDB = original })
const NOW = new Date(2026, 11, 20, 12).getTime()
const DAY = 86_400_000

function play(moves: string) {
  const chess = new Chess()
  const fens = [chess.fen()]
  const played = moves.split(' ').map(san => { const move = chess.move(san); fens.push(chess.fen()); return move })
  return { fens, played, uci: played.map(move => `${move.from}${move.to}${move.promotion ?? ''}`) }
}
const pgn = (index: number, white: string, black: string, moves: string, result = '1-0') => {
  const chess = new Chess()
  for (const san of moves.split(' ')) chess.move(san)
  return [`[Event "Rated"]`, `[White "${white}"]`, `[Black "${black}"]`, `[Result "${result}"]`,
    `[UTCDate "2026.11.${String(index % 28 + 1).padStart(2, '0')}"]`, `[UTCTime "10:${String(index % 60).padStart(2, '0')}:${String(Math.floor(index / 60)).padStart(2, '0')}"]`,
    '', `${chess.history().map((san, ply) => ply % 2 ? san : `${ply / 2 + 1}. ${san}`).join(' ')} ${result}`].join('\n')
}
const ITALIAN = 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6 O-O O-O Re1 a6 Bb3 Ba7 h3 h6 Nbd2 Re8 Nf1 Be6 Bc2 d5'
const SICILIAN = 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be2 e5 Nb3 Be7 O-O O-O'
const SCOTCH = 'e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6'

function reviewOf(moves: string, headers: Record<string, string>, sides: Array<'w' | 'b'> = ['w']) {
  const { fens, played, uci } = play(moves)
  return {
    rows: played.map((move, index): ReviewRow => ({
      ply: index + 1, moveNumber: Math.floor(index / 2) + 1, sideToMove: move.color, san: move.san, uci: uci[index]!,
      quality: 'good', phase: 'opening', confidence: 'standard',
    })),
    notes: new Map(), fenAt: (ply: number) => fens[ply], sides, title: 'me vs someone', depth: 14, lineKey: moves, headers,
  }
}

describe('a repertoire from your games', () => {
  it('reads two hundred games without an engine, and only the ones that are yours', async () => {
    const worker = vi.fn()
    vi.stubGlobal('Worker', worker)
    const games = Array.from({ length: 200 }, (_, index) => index % 4 === 3
      ? pgn(index, 'rival', 'Me', SICILIAN, '0-1')
      : pgn(index, 'me', 'rival', index % 20 === 0 ? SCOTCH : index % 3 ? ITALIAN : SICILIAN))
    const progress: number[] = []
    const { state, result } = await addGames([...games, pgn(300, 'a', 'b', ITALIAN), 'not a game'], { names: ['me'] }, { now: NOW, onProgress: done => progress.push(done) })
    expect(result).toEqual({ added: 200, known: 0, notYours: 2, unread: 0 })
    expect(progress.length).toBeGreaterThan(10)
    expect(state.repertoire.games).toEqual({ w: 150, b: 50 })
    expect(positionAt(state.repertoire, 'w', DEFAULT_POSITION)?.choice?.san).toBe('e4')
    expect(positionAt(state.repertoire, 'b', play('e4').fens[1]!)?.choice?.san).toBe('c5')
    expect(rankedDepartures(state.repertoire).map(position => position.moves[0]!.san)).toEqual(['Bc4'])
    expect(worker).not.toHaveBeenCalled()
    vi.unstubAllGlobals()

    const again = await addGames(games, { names: ['me'] }, { now: NOW + 1 })
    expect(again.result).toMatchObject({ added: 0, known: 200 })
    expect((await openRepertoire()).data.lines).toHaveLength(200)
    expect((await loadDeck()).cards.filter(card => card.opening)).toHaveLength(1)
  })

  it('shows where a reviewed game left, and asks for that move the next day', async () => {
    await addGames(Array.from({ length: 5 }, (_, index) => pgn(index, 'me', 'rival', ITALIAN)), { names: ['me'] }, { now: NOW - DAY })
    const headers = { White: 'me', Black: 'rival', UTCDate: '2026.12.20', Result: '0-1' }
    const addition = await addReviewToDeck(reviewOf(SCOTCH, headers), NOW)
    expect(addition).toMatchObject({ added: 0, found: 0 })
    expect(addition.repertoire?.lines).toHaveLength(6)
    expect(await openingReport(play(SCOTCH).uci, headers)).toMatchObject({
      side: 'w', games: 6, left: 1, departure: { kind: 'you', ply: 5, playedSan: 'd4', expected: ['Bc4'] },
    })
    const tomorrow = deckQueue(addition.deck.cards, NOW + DAY)
    expect(tomorrow.fresh[0]).toMatchObject({ label: 'opening', bestSan: 'Bc4' })
    expect(summarizeDeck(addition.deck, NOW + DAY)).toMatchObject({ due: 1, mistakesDue: 0 })
    // Reviewing it again is the same game.
    expect((await addReviewToDeck(reviewOf(SCOTCH, headers), NOW + 5)).repertoire?.lines).toHaveLength(6)
  })

  it('adds nothing for a game that is both sides\' or starts elsewhere', async () => {
    await addReviewToDeck(reviewOf(SCOTCH, {}, ['w', 'b']), NOW)
    await addReviewToDeck({ ...reviewOf(SCOTCH, {}), fenAt: () => '8/8/8/8/8/8/P7/K6k w - - 0 1' }, NOW)
    expect((await loadRepertoire()).lines).toEqual([])
  })

  it('follows a chosen move, a forgotten one, and one put back after its card was removed', async () => {
    await addGames(Array.from({ length: 3 }, (_, index) => pgn(index, 'me', 'rival', ITALIAN)), { side: 'w' }, { now: NOW })
    const { fens, uci } = play('e4 e5 Nf3 Nc6')
    const fen = fens[4]!
    const cardId = openingCardId('w', fen)
    const chosen = await chooseMove('w', uci, 'f1b5', NOW)
    expect(chosen.deck.cards.find(card => card.id === cardId)).toMatchObject({ bestSan: 'Bb5', playedSan: 'Bc4' })
    expect((await forgetChoice('w', uci, NOW)).deck.cards).toEqual([])
    await updateDeck(() => ({ removed: [cardId] }))
    expect((await chooseMove('w', uci, 'f1b5', NOW)).deck).toMatchObject({ removed: [], cards: [{ id: cardId }] })
    expect((await chooseMove('w', uci, null, NOW)).deck.cards).toEqual([])
    expect((await clearSide('w', NOW)).data).toEqual({ lines: [], book: [], choices: [] })
  })

  it('gives a chosen move a place even where none of your games went', async () => {
    const { uci, fens } = play('e4 e5 Nf3 Nf6')
    const { repertoire, deck } = await chooseMove('w', uci, 'f3e5', NOW)
    expect(positionAt(repertoire, 'w', fens[4]!)).toMatchObject({ games: 0, choice: { san: 'Nxe5', origin: 'chosen' } })
    expect(positionAt(repertoire, 'w', DEFAULT_POSITION)?.choice).toBeNull()
    expect(deck.cards.map(card => card.opening?.path)).toEqual(['1. e4 e5 2. Nf3 Nf6'])
    expect((await openRepertoire()).repertoire).toEqual(repertoire)
  })

  it('adds a PGN once, and asks every move of it', async () => {
    const text = '1. d4 d5 2. c4 (2. Nf3 Nf6) e6 *'
    expect(await addBook(text, 'w', NOW)).toMatchObject({ added: 2, known: 0, skipped: 0 })
    const { added, known, state } = await addBook(text, 'w', NOW + 9)
    expect({ added, known }).toEqual({ added: 0, known: 2 })
    expect(state.deck.cards.map(card => card.bestSan).sort()).toEqual(['c4', 'd4'])
    expect(state.deck.cards.find(card => card.bestSan === 'c4')?.opening?.also).toEqual(['g1f3'])
  })

  it('comes back from a backup, with its cards', async () => {
    await addGames(Array.from({ length: 3 }, (_, index) => pgn(index, 'me', 'rival', ITALIAN)), { names: ['me'] }, { now: NOW })
    await addBook('1. e4 c5 2. Nc3 *', 'w', NOW)
    const backup = JSON.parse(JSON.stringify({ ...await loadDeck(), repertoire: await loadRepertoire() }))
    globalThis.indexedDB = new IDBFactory()
    const restored = await restoreDeckBackup(backup)
    expect(restored.repertoire).toMatchObject({ lines: [{}, {}, {}], book: [{}] })
    // e4 was played in all three games, so only the added answer to 1... c5 is asked.
    expect(restored.deck.cards.map(card => card.bestSan)).toEqual(['Nc3'])
    expect((await loadRepertoire()).lines).toHaveLength(3)
  })

  it('stops when asked, leaving nothing half added', async () => {
    const abort = new AbortController()
    const games = Array.from({ length: 50 }, (_, index) => pgn(index, 'me', 'rival', ITALIAN))
    await expect(addGames(games, { names: ['me'] }, { signal: abort.signal, onProgress: () => abort.abort() })).rejects.toThrow()
    expect((await loadRepertoire()).lines).toEqual([])
  })
})

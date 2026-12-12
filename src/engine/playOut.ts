import { Chess, type Square } from 'chess.js'
import { MIN_REVIEW_GRADING_DEPTH, pvLineMoves, type ReviewRow } from './analysis'
import type { BulkItem } from './bulkReview'
import type { InsightGame } from './insights'
import {
  cardContext, deckCardId, deckQueue, gameKeyOf, localDay, NEW_CARDS_PER_DAY, positionKey,
  type CardContext, type DeckCard,
} from './mistakeDeck'
import type { PracticeJudge, PracticePosition } from './practiceJudge'
import type { SavedReviewSummary } from './savedReviews'

export type FocusMove = { id: string; reviewId: string; ply?: number }
export type PlayOutRequest =
  | { kind: 'daily' | 'sample' }
  | { kind: 'focus'; title: string; moves: FocusMove[] }
  | { kind: 'review'; row: ReviewRow; rows: readonly ReviewRow[]; line: readonly { fen: string }[]; depth: number; title: string }

export type Exercise = {
  card: DeckCard
  scheduled: boolean
  resume?: boolean
  sample?: boolean
  source?: { id: string; ply?: number }
}

export const SAMPLE: Exercise = {
  sample: true, scheduled: false,
  card: {
    id: 'sample', title: 'Example game', fen: '5k2/5ppp/pp6/8/1P1K1P2/4n1P1/7P/4R3 b - - 0 37',
    side: 'b', playedUci: 'e3g2', playedSan: 'Ng2', bestUci: 'e3c2', bestSan: 'Nc2+',
    context: { root: '5k2/5ppp/pp6/8/1P1K1P2/4n1P1/7P/4R3 b - - 0 37', moves: [], ply: 74, reply: 'e1a1' },
    label: 'blunder', depth: 16, moveLabel: '37... Ng2', games: [], schedule: null, introducedOn: null, addedAt: 0,
  },
}

export function fromMoment({ row, rows, line, depth, title }: Extract<PlayOutRequest, { kind: 'review' }>): Exercise | null {
  const fen = line[row.ply - 1]?.fen
  if (row.confidence === 'shallow' || row.confidence === 'pending') return null
  if (!fen || !row.bestMove || row.bestMove === row.uci || depth < MIN_REVIEW_GRADING_DEPTH) return null
  return { scheduled: false, card: {
    id: deckCardId(fen, row.uci), title, fen, depth, side: row.sideToMove,
    playedUci: row.uci, playedSan: row.san, bestUci: row.bestMove, bestSan: row.bestMoveSan ?? row.bestMove,
    context: cardContext(row, rows, ply => line[ply]?.fen),
    label: row.quality === 'blunder' ? 'blunder' : 'mistake',
    moveLabel: `${row.moveNumber}${row.sideToMove === 'w' ? '.' : '...'} ${row.san}`,
    games: [], schedule: null, introducedOn: null, addedAt: 0,
  } }
}

/** The count is an intersection. Inaccuracies, removed cards and other players'
 * moves cannot silently become homework. Keep the source for "Open game". */
export function focusMoves(games: InsightGame[], cards: ReadonlySet<string>, include: (move: InsightGame['costly'][number], game: InsightGame) => boolean) {
  const found = new Map<string, FocusMove>()
  for (const game of games) for (const move of game.costly) {
    if (move.cardId && cards.has(move.cardId) && !found.has(move.cardId) && include(move, game)) {
      found.set(move.cardId, { id: move.cardId, reviewId: game.reviewId, ply: move.ply })
    }
  }
  return [...found.values()]
}

export function batchMoves(items: BulkItem[], cards: DeckCard[], saved: SavedReviewSummary[]): FocusMove[] {
  // Queue IDs include player tags. Deck game keys use only the reviewed line.
  const itemsByReview = new Map(items.filter(item => item.state === 'done' && item.reviewId && item.sides.length)
    .map(item => [item.reviewId, item]))
  const reviews = new Map<string, BulkItem>()
  for (const review of saved) {
    const item = itemsByReview.get(review.id)
    if (item) reviews.set(gameKeyOf(review.lineKey), item)
  }
  const found: FocusMove[] = []
  for (const card of cards) {
    for (const key of card.games) {
      const item = reviews.get(key)
      if (item?.reviewId && item.sides.includes(card.side)) {
        found.push({ id: card.id, reviewId: item.reviewId })
        break
      }
    }
  }
  return found
}

/** Pick the session once. Use due cards before new ones, preserve the daily
 * limit across filters and let a player deliberately replay a focus for free. */
export function selectExercises(cards: DeckCard[], now: number, filter?: FocusMove[]): Exercise[] {
  const focus = filter && new Map(filter.map(move => [move.id, move]))
  const eligible = focus ? cards.filter(card => focus.has(card.id)) : cards
  const day = localDay(now)
  const room = NEW_CARDS_PER_DAY - cards.filter(card => card.introducedOn === day).length
  const queue = deckQueue(eligible, now, Infinity)
  const selected: Exercise[] = []
  const positions = new Set<string>()
  const sources = new Set<string>()
  const pick = (pool: DeckCard[], scheduled: boolean, resume = false) => {
    for (const diverse of [true, false]) {
      for (const card of pool) {
        if (selected.length === 3) return
        const key = positionKey(card.fen)
        if (positions.has(key) || (diverse && card.games.some(game => sources.has(game)))) continue
        const ply = card.context?.ply
        if (ply && selected.some(item => item.card.context && Math.abs(item.card.context.ply - ply) <= 2
          && item.card.games.some(game => card.games.includes(game)))) continue
        if (scheduled && !card.schedule && selected.filter(item => !item.card.schedule).length >= room) continue
        const ref = focus?.get(card.id)
        selected.push({ card, scheduled, resume, source: ref && { id: ref.reviewId, ply: ref.ply } })
        positions.add(key)
        card.games.forEach(game => sources.add(game))
      }
    }
  }
  pick(eligible.filter(card => card.playOut?.day === day && !card.playOut.second && card.schedule), true, true)
  // A fresh position with a concrete consequence comes before a quiet one.
  const concrete = (card: DeckCard) => /[x+#]/.test(card.bestSan) ? 1 : 0
  const fresh = queue.fresh.sort((a, b) => concrete(b) - concrete(a)
    || (b.context?.loss ?? 0) - (a.context?.loss ?? 0))
  pick(queue.due, true)
  pick(fresh, true)
  if (filter) pick(eligible, false)
  return selected
}

/** Resolve old decks without embedding saved reviews. The game key only
 * narrows the search. Replay the moves and check the side, FEN and played move. */
export function attachSource(exercise: Exercise, reviews: SavedReviewSummary[]): Exercise {
  const { card, source } = exercise
  for (const review of reviews) {
    if (source ? review.id !== source.id : !card.games.includes(gameKeyOf(review.lineKey))) continue
    try {
      const [root, ...moves]: string[] = JSON.parse(review.lineKey)
      const chess = new Chess(root)
      for (let i = 0; i < moves.length; i++) {
        if ((!source?.ply || i + 1 === source.ply) && moves[i] === card.playedUci && chess.turn() === card.side
          && (source ? positionKey(chess.fen()) === positionKey(card.fen) : chess.fen() === card.fen)) {
          const context = { root, moves: moves.slice(0, i), ply: i + 1, reply: moves[i + 1], loss: card.context?.loss }
          return { ...exercise, source: { id: review.id, ply: i + 1 }, card: { ...card, fen: chess.fen(), context } }
        }
        chess.move(moves[i]!)
      }
    } catch { /* A missing or damaged source still leaves a quick card. */ }
  }
  return { ...exercise, source: undefined }
}

function replay(fen: string, context: CardContext | undefined) {
  if (!context) return null
  const board = new Chess(context.root)
  for (const move of context.moves) {
    if (board.isGameOver()) return null
    board.move(move)
  }
  return board.fen() === fen && !board.isGameOver() ? board : null
}

export function validExercise({ card, resume }: Exercise): boolean {
  try {
    const board = new Chess(card.fen)
    return card.depth >= MIN_REVIEW_GRADING_DEPTH && board.turn() === card.side && !board.isGameOver() && card.playedUci !== card.bestUci
      && pvLineMoves(card.fen, [card.bestUci]).length === 1 && pvLineMoves(card.fen, [card.playedUci]).length === 1
      && (!resume || Boolean(card.playOut && pvLineMoves(card.fen, [card.playOut.uci]).length === 1))
      && (!card.context || Boolean(replay(card.fen, card.context)))
  } catch { return false }
}

export function searchPosition(card: DeckCard, extra: string[] = []): PracticePosition {
  const context = card.context
  const steps = pvLineMoves(card.fen, extra)
  return {
    fen: steps.at(-1)?.fenAfter ?? card.fen,
    depth: Math.min(16, Math.max(MIN_REVIEW_GRADING_DEPTH, card.depth)),
    rootFen: context?.root ?? card.fen, historyMoves: [...(context?.moves ?? []), ...extra],
  }
}

export type Continuation = { reply: string; expected: string; position: PracticePosition }
export type Branch = { next: Continuation } | { end: string; moves: string[] }

/** Never ask for the third move of a cached PV by rote. Re-search both
 * positions, including when the player found a different excellent move. */
export async function followUp(exercise: Exercise, first: string, judge: Pick<PracticeJudge, 'best' | 'dispose'>): Promise<Branch> {
  const skipped = { end: 'No verified follow-up. This position ends here.', moves: [first] }
  // This judge belongs to this question. Include worker startup and both
  // searches in one deadline, and stop the worker if it runs out of time.
  let timer: ReturnType<typeof setTimeout> | undefined
  const deadline = new Promise<Branch>(resolve => {
    timer = setTimeout(() => { resolve(skipped); judge.dispose() }, 3000)
  })
  try {
    return await Promise.race([deadline, findBranch(exercise, first, judge, skipped)])
  } finally {
    clearTimeout(timer)
  }
}

async function findBranch(
  { card, sample }: Exercise, first: string, judge: Pick<PracticeJudge, 'best'>, skipped: Branch,
): Promise<Branch> {
  try {
    const board = replay(card.fen, card.context)
    if (!board) return skipped
    board.move(first)
    const ending = (moves: string[]) => ({ end: board.isCheckmate() ? 'Checkmate.' : 'The game is drawn.', moves })
    if (board.isGameOver()) return ending([first])
    const example = sample && first === card.bestUci
    const reply = example ? 'd4c4' : await judge.best(searchPosition(card, [first]))
    if (!reply) return skipped
    board.move(reply)
    const moves = [first, reply]
    if (board.isGameOver()) return ending(moves)
    const legal = board.moves({ verbose: true })
    if (legal.length === 1) return { end: `${legal[0]!.san} is the only legal move.`, moves: [...moves, legal[0]!.lan] }
    const position = searchPosition(card, moves)
    const expected = example ? 'c2e1' : await judge.best(position)
    if (!expected || !legal.some(move => move.lan === expected)) return skipped
    return { next: { reply, expected, position } }
  } catch { return skipped }
}

const names = { p: 'pawn', r: 'rook', n: 'knight', b: 'bishop', q: 'queen', k: 'king' }

/** All claims are about what happened on this line, never about all defenses. */
export function explainLine(fen: string, moves: string[]) {
  const board = new Chess(fen)
  const first = board.move(moves[0]!)
  const king = board.findPiece({ type: 'k', color: board.turn() })[0]
  const thirdTarget = moves[2]?.slice(2, 4) as Square | undefined
  const fork = king && thirdTarget && first.piece === 'n' && board.isCheck()
    && board.attackers(king, first.color).includes(first.to)
    && board.attackers(thirdTarget, first.color).includes(first.to)
    && board.get(thirdTarget)?.color === board.turn()
  const reply = moves[1] ? board.move(moves[1]) : null
  const last = moves[2] ? board.move(moves[2]) : first
  if (board.isCheckmate()) return { text: `${last === first && reply ? reply.san : last.san} is checkmate.`, squares: [] }
  if (fork && last.captured && last.from === first.to && reply?.piece === 'k' && reply.to !== thirdTarget) {
    return { text: `The knight on ${first.to} checks the king on ${king} and attacks the ${names[last.captured]} on ${last.to}. After ${reply.san}, the knight takes it.`, squares: [first.to, king, last.to] }
  }
  if (last.isEnPassant()) return { text: `${last.san} takes the pawn en passant.`, squares: [last.to] }
  if (last.captured) return { text: `${last.san} takes the ${names[last.captured]} on ${last.to}.`, squares: [last.to] }
  return { text: 'Compare the two lines on the board, one move at a time.', squares: [] }
}

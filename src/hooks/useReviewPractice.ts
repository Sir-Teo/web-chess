import { useCallback, type Dispatch, type RefObject, type SetStateAction } from 'react'
import type { Chess, Move, Square } from 'chess.js'
import type { PvMove, ReviewRow } from '../engine/analysis'
import type { AnalysisExperience } from '../engine/appSettings'
import type { MaterialMove } from '../engine/material'
import type { PracticeJudge } from '../engine/practiceJudge'
import type { WhyLine } from '../engine/whyLines'
import type { GameNode, GameTreeHandle } from './useGameTree'
import type { ExerciseFocusRequest } from './useLineDrill'

type PromotionPiece = 'q' | 'r' | 'b' | 'n'

export type ReviewPracticeState = {
  beforeFen: string
  /** The node the exercise began from -- on the game, which is where Done goes back to. */
  beforeNodeId: string
  expectedUci: string
  expectedSan: string
  moveLabel: string
  attempts: number
  hintRequested: boolean
  /** The review's depth, which the judge of another move searches to. */
  depth: number
  status: 'ready' | 'checking' | 'retry' | 'correct'
  /**
   * A move other than the engine's, shown on the board while the judge
   * decides whether it is as good. Nothing is recorded until it is.
   */
  checking?: { uci: string; move: Move; fen: string }
  /** What the judge made of the last move it was asked about, and which move that was. */
  lastCheck?: { kind: 'rejected' | 'unknown'; san: string }
  solvedFen?: string
  /** The move that solved it, when that was not the engine's own. */
  solvedSan?: string
}

/** "Practice these N moments": the plies asked one after another, and which is being asked. */
export type PracticeRun = { plies: number[]; at: number }

export type LinePreview = { fen: string; uci: string; label: string; moves: readonly MaterialMove[] }

type Options = {
  reviewPractice: ReviewPracticeState | null
  setReviewPractice: Dispatch<SetStateAction<ReviewPracticeState | null>>
  practiceRun: PracticeRun | null
  setPracticeRun: Dispatch<SetStateAction<PracticeRun | null>>
  setLinePreview: (preview: LinePreview | null) => void
  reviewRows: ReviewRow[]
  reviewLineNodes: GameNode[]
  reviewLineNodesRef: RefObject<GameNode[]>
  /** The key moments that can be asked as a question. */
  practicable: ReviewRow[]
  /** The depth the review searched to, which the judge matches. */
  depth: number
  analysisExperience: AnalysisExperience
  practiceRevealReason: string | null
  practiceJudge: () => PracticeJudge
  gameTreeRef: RefObject<GameTreeHandle>
  boardStageRef: RefObject<HTMLElement | null>
  /** Whether a copy of the board is pinned beside the review, so nothing needs scrolling to. */
  pinnedReviewBoardShownRef: RefObject<boolean>
  exerciseQuestionFocusRef: RefObject<ExerciseFocusRequest | null>
  takeBoardForPractice: () => void
  takeBoardForReveal: () => void
  clearImportSweep: () => void
  navigateAndPonder: (chess: Chess) => void
  playMoveSound: (move: Move) => void
  requestBoardReveal: () => void
}

/** The review's exercises: practising a costly move, a run of them, and playing out what the engine showed. */
export function useReviewPractice({
  reviewPractice, setReviewPractice, practiceRun, setPracticeRun, setLinePreview, reviewRows, reviewLineNodes,
  reviewLineNodesRef, practicable, depth, analysisExperience, practiceRevealReason, practiceJudge, gameTreeRef,
  boardStageRef, pinnedReviewBoardShownRef, exerciseQuestionFocusRef, takeBoardForPractice, takeBoardForReveal,
  clearImportSweep, navigateAndPonder, playMoveSound, requestBoardReveal,
}: Options) {
  const startReviewPractice = useCallback((
    beforeNode: GameNode,
    expectedUci: string,
    expectedSan: string,
    moveLabel: string,
    judgeDepth: number,
  ) => {
    // The new exercise owns the board; a prepared line must not judge its
    // answers, and replay/drawing must not take its input away.
    takeBoardForPractice()
    const chess = gameTreeRef.current.navigateTo(beforeNode.id)
    setReviewPractice({
      beforeFen: beforeNode.fen,
      beforeNodeId: beforeNode.id,
      expectedUci,
      expectedSan,
      moveLabel,
      attempts: 0,
      hintRequested: false,
      depth: judgeDepth,
      status: 'ready',
    })
    // Booted now, while the reader thinks, so the first move judged does not wait for it.
    practiceJudge().warm()
    navigateAndPonder(chess)
    requestBoardReveal()
    boardStageRef.current?.focus({ preventScroll: true })
  }, [boardStageRef, gameTreeRef, navigateAndPonder, practiceJudge, requestBoardReveal, setReviewPractice, takeBoardForPractice])

  /**
   * Leave the exercise.
   *
   * A solved one leaves the board inside the variation the answer became,
   * and the review follows the line you are standing in -- so the panel read
   * "No major swings found in this reviewed line" with no Practice button on
   * it, while the game's critical moments, and the next one to practise, sat
   * one node back on the main line. Done goes back to the position the
   * exercise began from, which is on the game. The solved line stays in the
   * tree for anyone who wants to walk it.
   */
  const exitReviewPractice = useCallback(() => {
    const active = reviewPractice
    setReviewPractice(null)
    setPracticeRun(null)
    if (active?.status !== 'correct') return
    const tree = gameTreeRef.current
    if (!tree.getNode(active.beforeNodeId)) return
    navigateAndPonder(tree.navigateTo(active.beforeNodeId))
  }, [gameTreeRef, navigateAndPonder, reviewPractice, setPracticeRun, setReviewPractice])

  /** Ask a reviewed move as a practice question, alone or as one step of a run. */
  const practiceReviewRow = useCallback((row: ReviewRow, run: { plies: number[]; at: number } | null) => {
    const beforeNode = reviewLineNodesRef.current[row.ply - 1]
    if (!beforeNode || !row.bestMove) return
    const prefix = row.sideToMove === 'w' ? `${row.moveNumber}.` : `${row.moveNumber}...`
    setPracticeRun(run)
    startReviewPractice(beforeNode, row.bestMove, row.bestMoveSan ?? row.bestMove, `${prefix} ${row.san}`,
      depth)
  }, [depth, reviewLineNodesRef, setPracticeRun, startReviewPractice])

  const startPracticeRun = useCallback(() => {
    const [first] = practicable
    if (!first) return
    practiceReviewRow(first, { plies: practicable.map(row => row.ply), at: 0 })
  }, [practiceReviewRow, practicable])

  /** The run's step the board is on, if the practice question showing is one. */
  const practiceRunStep = practiceRun && reviewPractice
    && reviewLineNodes[(practiceRun.plies[practiceRun.at] ?? 0) - 1]?.id === reviewPractice.beforeNodeId
    ? practiceRun : null

  const advancePracticeRun = useCallback(() => {
    if (!practiceRun) return
    const at = practiceRun.at + 1
    const row = reviewRows.find(candidate => candidate.ply === practiceRun.plies[at])
    if (!row) {
      setPracticeRun(null)
      return
    }
    practiceReviewRow(row, { plies: practiceRun.plies, at })
  }, [practiceReviewRow, practiceRun, reviewRows, setPracticeRun])

  /**
   * To the position a key moment was played from. A step ends any practice
   * question, as stepping through costly moves always has; a row of the list
   * leaves it be, as Critical Moments did.
   */
  const goToKeyMoment = useCallback((row: ReviewRow, step: boolean) => {
    const beforeNode = reviewLineNodesRef.current[row.ply - 1]
    if (!beforeNode) return
    if (step) {
      setReviewPractice(null)
      setPracticeRun(null)
    }
    navigateAndPonder(gameTreeRef.current.navigateTo(beforeNode.id))
    // The position is above the panel it was pressed in, on a phone.
    if (!pinnedReviewBoardShownRef.current) requestBoardReveal()
  }, [gameTreeRef, navigateAndPonder, pinnedReviewBoardShownRef, requestBoardReveal, reviewLineNodesRef, setPracticeRun, setReviewPractice])

  const tryReviewBestMove = useCallback((beforeNode: GameNode, bestMove?: string) => {
    setReviewPractice(null)
    const chess = gameTreeRef.current.navigateTo(beforeNode.id)
    if (!bestMove || bestMove.length < 4) {
      navigateAndPonder(chess)
      return
    }

    let move: Move | null
    try {
      move = chess.move({
        from: bestMove.slice(0, 2) as Square,
        to: bestMove.slice(2, 4) as Square,
        promotion: bestMove[4] as PromotionPiece | undefined,
      })
    } catch {
      navigateAndPonder(chess)
      return
    }

    if (!move) {
      navigateAndPonder(chess)
      return
    }

    clearImportSweep()
    gameTreeRef.current.addMove(move, chess.fen())
    navigateAndPonder(chess)
  }, [clearImportSweep, gameTreeRef, navigateAndPonder, setReviewPractice])

  /**
   * Point at or focus a move of a why-line: show where it lands. The line
   * starts from the position before the fault or the one after it, wherever
   * the board is, so the moves counted for the material readout are that
   * position's path rather than the board's.
   */
  const showWhyLinePreview = useCallback((row: ReviewRow, why: WhyLine, step: PvMove) => {
    const startIndex = why.from === 'before' ? row.ply - 1 : row.ply
    const start = reviewLineNodesRef.current[startIndex]
    if (start?.fen !== why.fen) return
    setLinePreview({
      fen: step.fenAfter, uci: step.uci, label: step.numbered,
      moves: [
        ...reviewLineNodesRef.current.slice(1, startIndex + 1).flatMap(node => node.move ? [node.move] : []),
        ...why.steps.slice(0, step.index + 1),
      ],
    })
  }, [reviewLineNodesRef, setLinePreview])

  /**
   * Click a move of a why-line: walk the line onto the board from where it
   * starts, up to that move, as clicking a move of any engine line does. It
   * lands as a variation, or as the game itself where the game went that way,
   * and ends a practice question the way stepping to a key moment does.
   */
  const playWhyLine = useCallback((row: ReviewRow, why: WhyLine, step: PvMove) => {
    const start = reviewLineNodesRef.current[why.from === 'before' ? row.ply - 1 : row.ply]
    if (start?.fen !== why.fen) return
    setReviewPractice(null)
    setPracticeRun(null)
    setLinePreview(null)
    clearImportSweep()
    const chess = gameTreeRef.current.navigateTo(start.id)
    let landed: Move | null = null
    for (const move of why.steps.slice(0, step.index + 1)) {
      let played: Move | null
      try {
        played = chess.move({ from: move.uci.slice(0, 2), to: move.uci.slice(2, 4), promotion: move.uci[4] })
      } catch {
        break
      }
      if (!played) break
      gameTreeRef.current.addMove(played, chess.fen())
      landed = played
    }
    if (landed) playMoveSound(landed)
    navigateAndPonder(chess)
    if (!pinnedReviewBoardShownRef.current) requestBoardReveal()
  }, [clearImportSweep, gameTreeRef, navigateAndPonder, pinnedReviewBoardShownRef, playMoveSound, requestBoardReveal, reviewLineNodesRef, setLinePreview, setPracticeRun, setReviewPractice])

  /** A key moment's own action: Coach practises the position, Pro plays the engine's move. */
  const keyMomentAction = useCallback((row: ReviewRow) => {
    const beforeNode = reviewLineNodesRef.current[row.ply - 1]
    if (!beforeNode) return
    if (analysisExperience === 'beginner') {
      practiceReviewRow(row, null)
      return
    }
    tryReviewBestMove(beforeNode, row.bestMove)
  }, [analysisExperience, practiceReviewRow, reviewLineNodesRef, tryReviewBestMove])

  const revealPracticeMove = useCallback(() => {
    if (practiceRevealReason || !reviewPractice) return
    setReviewPractice(previous => previous === reviewPractice ? { ...previous, hintRequested: true } : previous)
    takeBoardForReveal()
    exerciseQuestionFocusRef.current = { kind: 'practice', fen: reviewPractice.beforeFen }
    requestBoardReveal()
  }, [exerciseQuestionFocusRef, practiceRevealReason, requestBoardReveal, reviewPractice, setReviewPractice, takeBoardForReveal])

  return {
    advancePracticeRun, exitReviewPractice, goToKeyMoment, keyMomentAction, playWhyLine, practiceRunStep,
    revealPracticeMove, showWhyLinePreview, startPracticeRun,
  }
}

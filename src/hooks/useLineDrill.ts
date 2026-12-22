import { useCallback, useEffect, useMemo, type Dispatch, type RefObject, type SetStateAction } from 'react'
import { Chess, type Move } from 'chess.js'
import { drillUnavailableReason, isDrillTurn, opponentMovesFrom, type DrillLine } from '../engine/lineDrill'
import type { GameNode, GameTreeHandle } from './useGameTree'

/** A line being played from memory, and the question being asked. */
export type DrillState = {
  line: DrillLine
  rootFen: string
  expectedFen: string
  expectedNodeId?: string
  ply: number
  misses: number
  revealed: boolean
}

/** A question the board takes focus for once whatever covers it has closed. */
export type ExerciseFocusRequest = { kind: 'drill' | 'practice'; fen: string }

type Options = {
  drill: DrillState | null
  setDrill: Dispatch<SetStateAction<DrillState | null>>
  /** The line the reader is standing in. */
  lineNodes: GameNode[]
  fen: string
  setFen: (fen: string) => void
  game: Chess
  gameTree: GameTreeHandle
  /** Whether the board belongs to a tab a drill can run on. */
  drillBoardShown: boolean
  playMoveSound: (move: Move) => void
  /** Stop everything else that acts on the board: replay, drawing, searches, practice. */
  takeBoardForDrill: () => void
  /** The lighter form, for showing the answer: replay, drawing and the selection. */
  takeBoardForReveal: () => void
  clearHint: () => void
  leaveEngineLab: () => void
  setOrientation: (side: 'white' | 'black') => void
  navigateAndPause: (chess: Chess) => void
  clearBoardSelection: () => void
  requestBoardReveal: () => void
  exerciseQuestionFocusRef: RefObject<ExerciseFocusRequest | null>
}

/** Starting, resuming, revealing and ending a line drill. Judging a move stays with the board's own input. */
export function useLineDrill({
  drill, setDrill, lineNodes, fen, setFen, game, gameTree, drillBoardShown, playMoveSound, takeBoardForDrill,
  takeBoardForReveal, clearHint,
  leaveEngineLab, setOrientation, navigateAndPause, clearBoardSelection, requestBoardReveal, exerciseQuestionFocusRef,
}: Options) {
  /**
   * Walk a run of UCI moves onto the board, the way `playPvLine` does.
   *
   * `addMove` de-dupes by UCI, so replaying moves that are already in the tree
   * navigates the existing line rather than growing a second copy of it — which
   * is what makes a drill of a saved line leave that line exactly as it was.
   */
  const playDrillMoves = useCallback((moves: string[]) => {
    let landed: Move | null = null
    for (const uci of moves) {
      let move: Move | null
      try {
        move = game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
      } catch {
        break
      }
      if (!move) break
      gameTree.addMove(move, game.fen())
      landed = move
    }
    if (landed) playMoveSound(landed)
    setFen(game.fen())
    return landed
  }, [game, gameTree, playMoveSound, setFen])

  /**
   * The line on the board, as something that can be drilled.
   *
   * The line the reader is standing in rather than the game's main line, for
   * the same reason the review follows that line: a variation is a repertoire
   * line as much as the game is.
   */
  const drillableLine = useMemo(() => {
    const root = lineNodes[0]
    if (!root) return null
    const moves = lineNodes.slice(1).map(node => node.uci).filter((uci): uci is string => Boolean(uci))
    let rootTurn: 'w' | 'b'
    try {
      rootTurn = new Chess(root.fen).turn()
    } catch {
      return null
    }
    return { rootFen: root.fen, moves, rootTurn }
  }, [lineNodes])

  const startDrill = useCallback((side: 'white' | 'black', recorded?: { line: DrillLine; rootFen: string }) => {
    // Restart belongs to the captured line, even after visiting another branch.
    const source = recorded ? { ...recorded.line, rootFen: recorded.rootFen } : drillableLine
    if (!source || source.rootFen !== gameTree.root.fen) return
    const line: DrillLine = { moves: source.moves, side, rootTurn: source.rootTurn }
    if (drillUnavailableReason(line)) return

    // Every start takes the board back, including Restart while a drill is
    // already active. A boolean drill-running effect cannot catch that case.
    takeBoardForDrill()
    clearHint()
    // Face the side being drilled. Producing Black's moves from White's side of
    // the board is a second puzzle on top of the one being practised, and every
    // trainer turns it round. Left turned round afterwards: having studied
    // Black's repertoire, Black's view is the one to keep.
    setOrientation(side)
    // Back to the top of the line, then play whatever the opponent owns before
    // the first question.
    gameTree.navigateTo(gameTree.root.id)
    game.load(source.rootFen)
    const opening = opponentMovesFrom(line, 0)
    playDrillMoves(opening)
    setDrill({
      line,
      rootFen: source.rootFen,
      expectedFen: game.fen(),
      expectedNodeId: gameTree.currentPath().at(-1)?.id,
      ply: opening.length,
      misses: 0,
      revealed: false,
    })
    clearBoardSelection()
    // A drill asks the reader for a move, and on a phone the Drill button sits
    // far enough down the panel that the board is off screen. Same reveal as
    // `Play from here`, the practice button and the review list.
    requestBoardReveal()
  }, [clearBoardSelection, clearHint, drillableLine, game, gameTree, playDrillMoves, requestBoardReveal, setDrill, setOrientation, takeBoardForDrill])

  const returnToDrill = useCallback(() => {
    const question = drill?.expectedNodeId ? gameTree.getNode(drill.expectedNodeId) : undefined
    if (!drill || !question || question.fen !== drill.expectedFen || gameTree.root.fen !== drill.rootFen
      || !isDrillTurn(drill.line, drill.ply)) return
    takeBoardForDrill()
    setOrientation(drill.line.side)
    navigateAndPause(gameTree.navigateTo(question.id))
    requestBoardReveal()
    leaveEngineLab()
    exerciseQuestionFocusRef.current = { kind: 'drill', fen: drill.expectedFen }
  }, [drill, exerciseQuestionFocusRef, gameTree, leaveEngineLab, navigateAndPause, requestBoardReveal, setOrientation, takeBoardForDrill])

  const endDrill = useCallback(() => {
    setDrill(null)
    clearBoardSelection()
  }, [clearBoardSelection, setDrill])

  /**
   * A drill belongs to the analysis board and does not follow you out of it.
   *
   * Its card is only drawn there, but the interception in `applyHumanMove` is
   * not mode-aware — so a drill left running while you started a game would sit
   * invisibly behind the board rejecting moves that were not the line. Leaving
   * Analysis is as clear an "I am done with this" as pressing Stop.
   */
  useEffect(() => {
    if (drillBoardShown) return
    setDrill(null)
  }, [drillBoardShown, setDrill])

  const drillLineForSide = (side: 'white' | 'black'): DrillLine | null =>
    drillableLine ? { moves: drillableLine.moves, side, rootTurn: drillableLine.rootTurn } : null
  const drillWhiteReason = drillableLine
    ? drillUnavailableReason(drillLineForSide('white')!)
    : 'There is no line on the board to drill.'
  const drillBlackReason = drillableLine
    ? drillUnavailableReason(drillLineForSide('black')!)
    : 'There is no line on the board to drill.'
  const drillQuestion = drill?.expectedNodeId ? gameTree.getNode(drill.expectedNodeId) : undefined
  const canReturnToDrill = Boolean(drill && drillQuestion?.fen === drill.expectedFen && gameTree.root.fen === drill.rootFen)
  const drillReturnReason = !drill ? 'No drill is running'
    : !isDrillTurn(drill.line, drill.ply) ? 'The drill is complete'
      : !canReturnToDrill ? 'That question is no longer in this study; restart the drill'
        : drill.expectedFen === fen ? 'Already at the drill question' : null
  const drillRevealReason = !drill ? 'No drill is running'
    : !isDrillTurn(drill.line, drill.ply) ? 'The drill is complete'
      : drill.expectedFen !== fen ? 'Return to the drill question first'
        : drill.revealed ? 'The move is already shown' : null

  const revealDrillMove = useCallback(() => {
    if (drillRevealReason || !drill) return
    setDrill(previous => previous && previous === drill ? { ...previous, revealed: true } : previous)
    takeBoardForReveal()
    exerciseQuestionFocusRef.current = { kind: 'drill', fen: drill.expectedFen }
    requestBoardReveal()
  }, [drill, drillRevealReason, exerciseQuestionFocusRef, requestBoardReveal, setDrill, takeBoardForReveal])

  return {
    canReturnToDrill, drillBlackReason, drillReturnReason, drillRevealReason, drillWhiteReason,
    endDrill, playDrillMoves, returnToDrill, revealDrillMove, startDrill,
  }
}

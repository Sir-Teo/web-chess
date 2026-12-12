/**
 * What the Insights dialog says, kept apart from it so every sentence can be
 * checked against the numbers it is built from. A sentence that would claim a
 * pattern is only made when there are enough moves behind it; otherwise the
 * numbers are shown plainly and the reader judges.
 */
import type { GamePhase } from '../engine/gamePhase'
import type { Insights, OpeningInsight } from '../engine/insights'
import { formatAccuracyValue } from '../engine/panelReadings'
import { plural } from './countText'

/** "your endgames": how a phase reads as something you play. */
const PHASE_PLURAL: Record<GamePhase, string> = { opening: 'openings', middleGame: 'middlegames', endgame: 'endgames' }

/** Below this many games, Insights says the patterns are early. */
export const FEW_GAMES = 5
/** Moves played short of time before the clock is compared at all. */
export const CLOCK_MIN_LOW_MOVES = 10

export function recordText({ win, draw, loss }: { win: number; draw: number; loss: number }): string {
  return [plural(win, 'win'), plural(draw, 'draw'), plural(loss, 'loss', 'losses')].join(', ')
}

/** "Your lowest accuracy was in your endgames (67.5), compared with 80.0 in your openings." */
export function weakestText(insights: Insights): string | null {
  const weakest = insights.phases.find(phase => phase.phase === insights.weakest)
  if (!weakest || weakest.accuracy === null) return null
  const best = insights.phases
    .filter(phase => phase.accuracy !== null && phase.phase !== weakest.phase)
    .reduce<(typeof insights.phases)[number] | null>((top, phase) => !top || phase.accuracy! > top.accuracy! ? phase : top, null)
  if (!best) return null
  return `Your lowest accuracy was in your ${PHASE_PLURAL[weakest.phase]} (${formatAccuracyValue(weakest.accuracy)}), compared with ${formatAccuracyValue(best.accuracy)} in your ${PHASE_PLURAL[best.phase]}.`
}

/** "1 win, 1 draw, 1 loss" over the games of one opening. */
export function openingRecordText(opening: OpeningInsight): string {
  const count = (result: 'win' | 'draw' | 'loss') => opening.list.filter(game => game.result === result).length
  return recordText({ win: count('win'), draw: count('draw'), loss: count('loss') })
}

const share = (part: number, whole: number) => `${Math.round((part / whole) * 100)}%`

export type ClockText = {
  /** Each half, or null when you had no moves in it. */
  low: string | null
  spare: string | null
  /** A plain verdict, only when the numbers carry one. */
  verdict: string | null
}

export function clockText(clock: Insights['clock']): ClockText | null {
  if (!clock) return null
  const half = (costly: number, moves: number) => moves
    ? `${plural(costly, 'costly move')} in ${plural(moves, 'move')} (${share(costly, moves)})`
    : null
  const low = half(clock.lowCostly, clock.lowMoves)
  const spare = half(clock.otherCostly, clock.otherMoves)
  let verdict: string | null = null
  if (clock.lowMoves === 0) {
    verdict = 'You never ran short of time in these games.'
  } else if (clock.lowMoves >= CLOCK_MIN_LOW_MOVES && clock.otherMoves >= CLOCK_MIN_LOW_MOVES) {
    const lowRate = clock.lowCostly / clock.lowMoves
    const spareRate = clock.otherCostly / clock.otherMoves
    if (clock.lowCostly >= 3 && lowRate >= 2 * spareRate) {
      verdict = spareRate > 0
        ? `Short of time, you make a costly move ${Math.floor(lowRate / spareRate)} times as often. Saving time early may matter more than any one opening.`
        : 'Your costly moves in these games all came short of time.'
    } else if (lowRate <= spareRate) {
      verdict = 'Running short of time is not where your costly moves come from.'
    }
  }
  return { low, spare, verdict }
}

/** Why some saved reviews are not counted, in one sentence each. */
export function leftOutText(notYours: number, unreadable: number): string[] {
  const lines: string[] = []
  if (notYours) lines.push(`${plural(notYours, 'saved review is', 'saved reviews are')} not counted: neither player is one of your names.`)
  if (unreadable) lines.push(`${plural(unreadable, 'saved review', 'saved reviews')} could not be read.`)
  return lines
}

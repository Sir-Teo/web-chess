import type { DeckCard } from '../engine/mistakeDeck'
import { humanInstalled, predictHuman } from './humanModel'
import { gameFens } from './humanOpponent'
import { chanceOf } from './humanInsights'
import { readHumanSettings } from './humanSettings'

/** Enough to choose a day's cards well; a deck of hundreds should not keep its reader waiting. */
const MOST_CARDS = 120
const WAIT_MS = 2000

/**
 * How likely players at the reader's level are to make each new mistake in
 * the deck, or undefined to keep the usual order: model not installed, or too
 * slow here. All or nothing, because a half-read deck would be sorted by
 * which half was read.
 */
export async function mistakeLikelihood(cards: readonly DeckCard[]): Promise<ReadonlyMap<string, number> | undefined> {
  try {
    const fresh = cards.filter(card => !card.schedule && !card.opening)
      .sort((a, b) => (b.context?.loss ?? 0) - (a.context?.loss ?? 0)).slice(0, MOST_CARDS)
    if (fresh.length < 2 || !await humanInstalled()) return undefined
    const { level } = readHumanSettings()
    const asked = Promise.all(fresh.map(async card => {
      const { context } = card
      const fens = gameFens(card.fen, context && { rootFen: context.root, moves: context.moves })
      return [card.id, chanceOf(await predictHuman(level, fens), card.playedUci)] as const
    }))
    const late = new Promise<undefined>(resolve => { setTimeout(resolve, WAIT_MS) })
    const found = await Promise.race([asked, late])
    return found && new Map(found)
  } catch {
    return undefined
  }
}

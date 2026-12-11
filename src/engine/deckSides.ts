import { APP_PLACEHOLDER_HEADERS, withoutAppPlaceholder } from './pgnPlaceholders'

/**
 * Whose moves in a reviewed game go to the mistake deck.
 *
 * Only the reader's: the deck asks you to find the move you missed, and the
 * opponent's mistakes are not yours to drill. A game played here against the
 * engine says which side was the reader's. Otherwise a name the reader has
 * claimed before ("I was White" on a game with "Magnus" in the header) picks
 * the side, and when nothing does, the review asks once.
 */

export type DeckSide = 'w' | 'b'

/** How a game played here was played: the reader's sides, or none for engine against engine. */
export type PlayedHere = { rootId: string; sides: DeckSide[] }

export type DeckSidesDecision =
  | { kind: 'known'; sides: DeckSide[] }
  /** The names to offer, when the game carries them. */
  | { kind: 'ask'; white?: string; black?: string }

/** At most this many names are remembered: a few accounts on a few sites. */
export const MAX_PLAYER_NAMES = 8
const MAX_PLAYER_NAME_LENGTH = 80

/** A player's name as the header gives it, or undefined when it names nobody. */
export function realPlayerName(value: string | undefined, field: 'White' | 'Black'): string | undefined {
  const name = value?.replace(/\s+/g, ' ').trim()
  if (!name || name === '?' || name === '-' || name === APP_PLACEHOLDER_HEADERS[field]) return undefined
  // "White" in the White field is a label, not a player.
  if (name.toLowerCase() === field.toLowerCase()) return undefined
  return name.slice(0, MAX_PLAYER_NAME_LENGTH)
}

function sameName(a: string, b: string): boolean {
  return a.localeCompare(b, undefined, { sensitivity: 'accent' }) === 0
}

export function decideDeckSides(input: {
  headers: Readonly<Record<string, string>>
  myNames: readonly string[]
  /** The game on the board, by its root node's id. */
  rootId: string | undefined
  playedHere: PlayedHere | null
}): DeckSidesDecision {
  if (input.rootId && input.playedHere?.rootId === input.rootId) return { kind: 'known', sides: input.playedHere.sides }
  const white = realPlayerName(input.headers.White, 'White')
  const black = realPlayerName(input.headers.Black, 'Black')
  const mine = (name: string | undefined) => Boolean(name && input.myNames.some(my => sameName(my, name)))
  const sides: DeckSide[] = []
  if (mine(white)) sides.push('w')
  if (mine(black)) sides.push('b')
  if (sides.length) return { kind: 'known', sides }
  return { kind: 'ask', ...(white ? { white } : {}), ...(black ? { black } : {}) }
}

/** The names list with one more, newest first, without repeats or blanks. */
export function withPlayerName(names: readonly string[], name: string | undefined): string[] {
  const clean = name?.replace(/\s+/g, ' ').trim().slice(0, MAX_PLAYER_NAME_LENGTH)
  if (!clean) return [...names]
  return [clean, ...names.filter(known => !sameName(known, clean))].slice(0, MAX_PLAYER_NAMES)
}

/** Names typed as a comma-separated list, as Settings takes them. */
export function parsePlayerNames(text: string): string[] {
  return text.split(',').reduceRight<string[]>((names, part) => withPlayerName(names, part), []).slice(0, MAX_PLAYER_NAMES)
}

/** A stored names list, keeping only well-formed names. */
export function readPlayerNames(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value
    .filter((name): name is string => typeof name === 'string')
    .reduceRight<string[]>((names, name) => withPlayerName(names, name), [])
    .slice(0, MAX_PLAYER_NAMES)
}

/**
 * How a card names the game it came from: "In Ann vs Bob (2026.11.30), 17...
 * Rd8 was a blunder." A game played here is the reader's against the engine.
 */
/** A full date as it is; only the year when the month or day is unknown. */
function shownDate(value: string | undefined): string {
  const match = /^(\d{4})\.(\d{2}|\?\?)\.(\d{2}|\?\?)$/.exec(value?.trim() ?? '')
  if (!match) return ''
  return match[2] === '??' || match[3] === '??' ? ` (${match[1]})` : ` (${match[0]})`
}

export function deckGameTitle(headers: Readonly<Record<string, string>>, playedHere: boolean): string {
  if (playedHere) return 'your game against the engine'
  const white = realPlayerName(headers.White, 'White')
  const black = realPlayerName(headers.Black, 'Black')
  const date = shownDate(headers.Date)
  if (white && black) return `${white} vs ${black}${date}`
  const event = withoutAppPlaceholder('Event', headers.Event?.trim())
  return event && event !== '?' ? `${event.slice(0, 120)}${date}` : 'a reviewed game'
}

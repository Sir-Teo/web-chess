import { summarizeAccuracy, type AccuracySummary, type ReviewRow } from './analysis'
import { shareOrFallBack, type HandoffResult } from './fileHandoff'
import { formatAccuracyValue } from './panelReadings'
import { MAX_SHARED_GAME_CHARS, buildGameShareUrl } from './shareGame'

/**
 * What the Review tab's Share sends: a title, one paragraph a person can read
 * in a chat, and, when the game fits in one, the link that opens it here.
 */

type Headers = Record<string, string | undefined>

function playerName(value: string | undefined): string | null {
  const name = value?.trim()
  return name && name !== '?' ? name : null
}

export function reviewShareTitle(headers: Headers): string {
  const white = playerName(headers.White)
  const black = playerName(headers.Black)
  return white && black ? `${white} vs ${black}: game review` : 'Game review'
}

function count(rows: readonly ReviewRow[], side: 'w' | 'b', quality: ReviewRow['quality']): number {
  return rows.filter(row => row.sideToMove === side && row.quality === quality).length
}

function sideLine(label: string, accuracy: number | null, rows: readonly ReviewRow[], side: 'w' | 'b'): string {
  const parts = [accuracy === null ? `${label} not scored` : `${label} ${formatAccuracyValue(accuracy)}% accuracy`]
  const mistakes = count(rows, side, 'mistake')
  const blunders = count(rows, side, 'blunder')
  if (mistakes > 0) parts.push(`${mistakes} ${mistakes === 1 ? 'mistake' : 'mistakes'}`)
  if (blunders > 0) parts.push(`${blunders} ${blunders === 1 ? 'blunder' : 'blunders'}`)
  return parts.join(', ')
}

/**
 * The paragraph: each side's accuracy with its mistakes and blunders, the
 * result when the game has one, and where the review was made.
 */
export function reviewShareText(
  headers: Headers,
  accuracy: Pick<AccuracySummary, 'white' | 'black'>,
  rows: readonly ReviewRow[],
): string {
  const white = playerName(headers.White) ?? 'White'
  const black = playerName(headers.Black) ?? 'Black'
  const result = headers.Result && headers.Result !== '*' ? ` Result ${headers.Result}.` : ''
  return `${sideLine(white, accuracy.white, rows, 'w')}. ${sideLine(black, accuracy.black, rows, 'b')}.${result}`
    + ' Reviewed on-device with Stockfish in Web Chess.'
}

export type ReviewShareRequest = {
  headers: Headers
  rows: readonly ReviewRow[]
  /** The reviewed line: where it starts and its moves, for the link. */
  rootFen: string
  moves: string[]
  /** The app's address, which the link is built on. */
  href: string
  announce: (text: string) => void
  nav?: Parameters<typeof shareOrFallBack>[2]
  clipboard?: Pick<Clipboard, 'writeText'> | undefined
}

/**
 * Send the review to the share sheet: the paragraph, and the link that opens
 * the game here when it fits in one. Without a share sheet that will take
 * it, the same text goes to the clipboard.
 */
export async function shareReview({
  headers, rows, rootFen, moves, href, announce, nav, clipboard = navigator.clipboard,
}: ReviewShareRequest): Promise<HandoffResult> {
  const title = reviewShareTitle(headers)
  const text = reviewShareText(headers, summarizeAccuracy([...rows]), rows)
  const link = buildGameShareUrl(rootFen, moves, href)
  const url = link.length <= MAX_SHARED_GAME_CHARS ? link : undefined
  const copyInstead = (): HandoffResult => {
    const unavailable = 'This browser cannot share or copy the review summary'
    if (!clipboard?.writeText) {
      announce(unavailable)
      return 'cancelled'
    }
    clipboard.writeText(url ? `${text}\n${url}` : text)
      .then(() => announce('Review summary copied'), () => announce(unavailable))
    return 'copied'
  }
  return shareOrFallBack(url ? { title, text, url } : { title, text }, copyInstead, nav)
}

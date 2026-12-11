import { MAX_BULK_GAMES, type BulkStarted } from '../engine/bulkReviewBrowser'
import { plural } from './countText'

/** How many games a list fetched from a site starts with. */
export const DEFAULT_BULK_GAMES = 20

/** The "None of them" choice, which no player's name can equal. */
export const NOBODY = '\u0000nobody'

export { errorText, plural } from './countText'

/** What starting a list did, in one line. */
export function startedText(started: BulkStarted): string {
  const waiting = started.queue.items.filter(item => item.state === 'waiting').length
  const parts = [waiting ? `${plural(waiting, 'game')} to review.` : 'Nothing new to review.']
  const already = started.queue.items.filter(item => item.note === 'Already reviewed').length
  if (already) parts.push(`${plural(already, 'game was', 'games were')} already reviewed.`)
  if (started.duplicates) parts.push(`${plural(started.duplicates, 'repeat')} left out.`)
  if (started.leftOut) parts.push(`Only the first ${MAX_BULK_GAMES} games are taken.`)
  if (waiting > started.room) {
    parts.push(started.room
      ? `Saved reviews has room for ${plural(started.room, 'more review')}; the list pauses when it is full.`
      : 'Saved reviews is full: delete some saved reviews, then resume.')
  }
  return parts.join(' ')
}

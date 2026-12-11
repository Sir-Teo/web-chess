/** The words the deck uses about itself outside its own dialog. */

function plural(count: number, one: string, many = `${one}s`) {
  return `${count} ${count === 1 ? one : many}`
}

/**
 * What a finished review put in the mistake deck: new cards, and ones the
 * reader had already missed in another game, which now count this one too.
 */
export function deckAdditionText(added: number, repeated: number, found: number): string {
  if (found === 0) return 'None of your moves in this game cost enough to practise, so nothing went to your mistake deck.'
  const parts: string[] = []
  if (added > 0) parts.push(`${plural(added, 'position')} from this game went to your mistake deck.`)
  if (repeated > 0) {
    parts.push(repeated === 1
      ? 'One you had already missed in another game; it now counts both.'
      : `${repeated} you had already missed in other games; they now count both.`)
  }
  if (parts.length === 0) return 'Your costly moves from this game are already in your mistake deck.'
  return parts.join(' ')
}

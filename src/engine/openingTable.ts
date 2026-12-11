/**
 * The opening table: ECO code and name by position.
 *
 * Loaded on demand rather than imported: the table is the largest thing the
 * app ships after the engine, and nothing needs it until there is a position
 * to name. The panels read it through `useOpening`; the background review
 * reads it here, without React.
 */

export type OpeningInfo = {
  eco: string
  name: string
}

let openingMapPromise: Promise<Record<string, OpeningInfo>> | null = null

export function loadOpeningMap(): Promise<Record<string, OpeningInfo>> {
  openingMapPromise ??= import('../assets/eco.json')
    .then(module => module.default as Record<string, OpeningInfo>)
    .catch(error => {
      openingMapPromise = null
      throw error
    })
  return openingMapPromise
}

/** The table's key: a FEN without its move counters, which the table omits. */
export function openingKey(fen: string): string {
  return fen.split(' ').slice(0, 4).join(' ')
}

/** The deepest named opening along a line of positions, if any. */
export function openingAlong(map: Readonly<Record<string, OpeningInfo>>, fens: readonly string[]): OpeningInfo | undefined {
  for (let index = fens.length - 1; index >= 0; index -= 1) {
    const fen = fens[index]
    if (!fen) continue
    const found = map[openingKey(fen)]
    if (found) return found
  }
  return undefined
}

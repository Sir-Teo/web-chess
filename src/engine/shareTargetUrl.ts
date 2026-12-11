/**
 * The share target's half of the address: the fields the manifest's
 * `share_target` writes into the query, read once at launch and then taken
 * out of it. Kept apart from `sharedLaunch.ts`, which reads what the fields
 * say and loads only when something was shared.
 */

export type SharedFields = { title?: string | null; text?: string | null; url?: string | null }

/**
 * The query parameters the manifest's share target writes. Prefixed, so a
 * shared link can never be mistaken for the app's own hash routes, which
 * carry `fen=` and `game=`.
 */
export const SHARE_TARGET_PARAMS = { title: 'share_title', text: 'share_text', url: 'share_url' } as const

/** The shared fields in a launch URL, or null when it is not a share. */
export function sharedFieldsFromUrl(href: string): SharedFields | null {
  let url: URL
  try {
    url = new URL(href)
  } catch {
    return null
  }
  const params = url.searchParams
  const fields: SharedFields = {
    title: params.get(SHARE_TARGET_PARAMS.title),
    text: params.get(SHARE_TARGET_PARAMS.text),
    url: params.get(SHARE_TARGET_PARAMS.url),
  }
  return fields.title === null && fields.text === null && fields.url === null ? null : fields
}

/**
 * The launch URL without the shared fields, so that a reload, a bookmark or
 * the back button does not import the same game again.
 */
export function withoutSharedFields(href: string): string {
  const url = new URL(href)
  for (const name of Object.values(SHARE_TARGET_PARAMS)) url.searchParams.delete(name)
  return url.toString()
}

/** Whether a file is one the app opens as a game. */
export function isPgnFileName(name: string): boolean {
  return /\.pgn$/i.test(name.trim())
}

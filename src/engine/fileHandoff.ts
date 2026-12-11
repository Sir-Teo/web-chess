/**
 * Handing something to the reader: the system share sheet where the browser
 * has one and can share it, a download otherwise.
 */

export type HandoffResult = 'shared' | 'downloaded' | 'copied' | 'cancelled'

type ShareNavigator = Pick<Navigator, 'share'> & { canShare?: (data: ShareData) => boolean }

/** Whether the browser has a share sheet at all. */
export function canUseShareSheet(nav: Partial<ShareNavigator> = navigator): boolean {
  return typeof nav.share === 'function'
}

/**
 * Share `data` through the system sheet. A reader closing the sheet is not a
 * failure; a refusal for want of a recent tap (the picture took too long to
 * draw) or an unsupported payload is, and is answered with `fallback`.
 */
export async function shareOrFallBack(
  data: ShareData,
  fallback: () => HandoffResult,
  nav: Partial<ShareNavigator> = navigator,
): Promise<HandoffResult> {
  if (typeof nav.share !== 'function') return fallback()
  if (nav.canShare && !nav.canShare(data)) return fallback()
  try {
    await nav.share(data)
    return 'shared'
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled'
    return fallback()
  }
}

/** Save a file through a temporary link, as the review and PGN exports do. */
export function downloadFile(file: Blob, name: string): HandoffResult {
  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  document.body.append(link)
  try {
    link.click()
  } finally {
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 0)
  }
  return 'downloaded'
}

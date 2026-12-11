import { deriveWasmPath, toAbsoluteAssetUrl, type EngineProfile } from './profiles'

/**
 * Download the engine while the reader is doing something else.
 *
 * Web Chess opens in Play, where the analysis engine is not started, so the
 * first press of "Analysis board" used to wait for its files: about 1.8 MB of
 * WebAssembly and a 28 KB loader, seconds on a phone connection, before the
 * first local number. Fetched beforehand, they come from the cache and the
 * engine is left with its start-up only.
 *
 * Not on page load: a visitor who leaves after a glance should not pay for an
 * engine, and the page's own first paint comes first. The download waits for
 * the first press of a key or a pointer, then for the browser to be idle,
 * and asks for low priority. It is skipped where the reader asked to save
 * data, on a 2G connection, offline, and for an engine from a CDN, whose
 * download is too large to spend on speculation (the full net is ~99 MB).
 *
 * The response is read to the end, which is what puts it in the HTTP cache
 * and in the service worker's cache, and then dropped.
 */

/** What `navigator.connection` says, where a browser has it. */
export type PrefetchConnection = {
  saveData?: boolean
  effectiveType?: string
}

/** The engine files a profile loads, or none for one not served by this app. */
export function engineFileUrls(profile: EngineProfile): string[] {
  if (profile.source !== 'local') return []
  return [toAbsoluteAssetUrl(profile.workerPath), toAbsoluteAssetUrl(deriveWasmPath(profile.workerPath))]
}

/** Whether this connection should be spent on a download nobody has asked for yet. */
export function shouldPrefetchEngine(connection: PrefetchConnection | undefined, online = true): boolean {
  if (!online) return false
  if (connection?.saveData) return false
  return connection?.effectiveType !== '2g' && connection?.effectiveType !== 'slow-2g'
}

/** How long the idle callback may wait before it runs anyway. */
export const PREFETCH_IDLE_TIMEOUT_MS = 5000

/** The events that count as a first interaction. Scrolling alone does not. */
export const PREFETCH_TRIGGER_EVENTS = ['pointerdown', 'keydown'] as const

type IdleScheduler = {
  request: (callback: () => void, timeoutMs: number) => number
  cancel: (handle: number) => void
}

export type EnginePrefetchEnvironment = {
  /** Where the first interaction is listened for: the window. */
  target: Pick<EventTarget, 'addEventListener' | 'removeEventListener'>
  idle: IdleScheduler
  fetch: (url: string, init: RequestInit) => Promise<Response>
  connection: () => PrefetchConnection | undefined
  online: () => boolean
}

/** URLs already fetched or being fetched by this page, so each is asked for once. */
const fetched = new Set<string>()

/** Forget what was fetched. For tests. */
export function resetEnginePrefetch(): void {
  fetched.clear()
}

async function drain(response: Response): Promise<void> {
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  const reader = response.body?.getReader()
  if (!reader) {
    await response.arrayBuffer()
    return
  }
  // Read and drop: 1.8 MB is not worth holding just to throw away.
  for (;;) {
    const { done } = await reader.read()
    if (done) return
  }
}

/**
 * Fetch `urls` after the first interaction, when the browser is idle.
 * Returns a cancel function, which removes the listeners and the idle
 * callback; a download already running is left to finish, as one would be
 * on its own. `onSettled` is told whether every file came down.
 */
export function scheduleEnginePrefetch(
  urls: readonly string[],
  environment: EnginePrefetchEnvironment = browserPrefetchEnvironment(),
  onSettled?: (ok: boolean) => void,
): () => void {
  const pending = urls.filter(url => !fetched.has(url))
  if (!pending.length) return () => {}
  let idleHandle: number | null = null
  let cancelled = false

  const listen = (on: boolean) => {
    for (const type of PREFETCH_TRIGGER_EVENTS) {
      if (on) environment.target.addEventListener(type, onInteraction, { capture: true, passive: true })
      else environment.target.removeEventListener(type, onInteraction, { capture: true })
    }
  }

  const run = () => {
    idleHandle = null
    if (cancelled || !shouldPrefetchEngine(environment.connection(), environment.online())) return
    const todo = pending.filter(url => !fetched.has(url))
    if (!todo.length) return
    for (const url of todo) fetched.add(url)
    void Promise.all(todo.map(url => environment.fetch(url, {
      credentials: 'same-origin',
      priority: 'low',
    }).then(drain))).then(
      () => onSettled?.(true),
      () => {
        // A failed download is no reason to stop the engine fetching its own
        // files later, which it will; nor to try again behind its back.
        onSettled?.(false)
      },
    )
  }

  function onInteraction() {
    listen(false)
    if (cancelled || idleHandle !== null) return
    idleHandle = environment.idle.request(run, PREFETCH_IDLE_TIMEOUT_MS)
  }

  listen(true)
  return () => {
    cancelled = true
    listen(false)
    if (idleHandle !== null) environment.idle.cancel(idleHandle)
    idleHandle = null
  }
}

function browserPrefetchEnvironment(): EnginePrefetchEnvironment {
  const idle: IdleScheduler = typeof window.requestIdleCallback === 'function'
    ? {
      request: (callback, timeout) => window.requestIdleCallback(callback, { timeout }),
      cancel: handle => window.cancelIdleCallback(handle),
    }
    // Safari has no idle callback. A second is long enough for the press
    // that triggered it to finish what it started.
    : { request: callback => window.setTimeout(callback, 1000), cancel: handle => window.clearTimeout(handle) }
  return {
    target: window,
    idle,
    fetch: (url, init) => window.fetch(url, init),
    connection: () => (navigator as Navigator & { connection?: PrefetchConnection }).connection,
    online: () => navigator.onLine !== false,
  }
}

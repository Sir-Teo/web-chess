import type { EngineCapabilities } from './profiles'

/**
 * The text behind Engine Lab's "Copy diagnostics" button.
 *
 * Web Chess sends nothing anywhere, so when an engine falls back, a review
 * stalls or storage fills, the only report that reaches the maintainer is the
 * one a reader chooses to paste. This is what they paste: the build, the
 * browser, what it supports and what the app chose because of it. Nothing of
 * the reader's games, names or tokens is in it, and nothing past the page's
 * path, because the address's hash can carry a player's username.
 */
export type DiagnosticsInput = {
  build: string
  page: { origin: string; pathname: string }
  userAgent: string
  capabilities: EngineCapabilities
  serviceWorker: 'controlling' | 'registered, not controlling' | 'not registered' | 'unsupported'
  engine: {
    options?: string[]
    chosenProfile: string
    loadedProfile: string
    status: string
    name: string
    message: string
    threads?: number
    hashMb: number
    reviewEngines: number
  }
  storage: { usageBytes?: number; quotaBytes?: number; persisted?: boolean } | null
  view: 'beginner' | 'pro'
  now: Date
}

const yesNo = (value: boolean) => (value ? 'yes' : 'no')

function megabytes(bytes: number | undefined): string | null {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes < 0) return null
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function storageLine(storage: DiagnosticsInput['storage']): string {
  if (!storage) return 'Storage: not reported by this browser'
  const used = megabytes(storage.usageBytes)
  const quota = megabytes(storage.quotaBytes)
  const amount = used && quota ? `${used} used of ${quota}` : used ? `${used} used` : 'usage not reported'
  const persisted = storage.persisted === undefined ? 'unknown' : yesNo(storage.persisted)
  return `Storage: ${amount} · persistent: ${persisted}`
}

/** One line per fact, so a reader can delete any line they would rather not share. */
export function formatDiagnostics(input: DiagnosticsInput): string {
  const { capabilities: caps, engine } = input
  const memory = typeof caps.deviceMemoryGb === 'number' ? `${caps.deviceMemoryGb} GB` : 'not reported'
  return [
    'Web Chess diagnostics',
    `Time: ${input.now.toISOString()}`,
    `Build: ${input.build}`,
    `Page: ${input.page.origin}${input.page.pathname}`,
    `Browser: ${input.userAgent || 'not reported'}`,
    `Cross-origin isolated: ${yesNo(caps.crossOriginIsolated)} · SharedArrayBuffer: ${yesNo(caps.sharedArrayBuffer)}`,
    `Cores: ${caps.hardwareConcurrency} · Memory: ${memory} · Mobile: ${yesNo(caps.isMobile)}`,
    `Service worker: ${input.serviceWorker}`,
    `Engine profile: chosen ${engine.chosenProfile} · loaded ${engine.loadedProfile} · status ${engine.status}`,
    `Engine: ${engine.name}${engine.message ? ` · ${engine.message}` : ''}`,
    `Threads: ${engine.threads ?? 'not set'} · Hash: ${engine.hashMb} MB · Review engines: up to ${engine.reviewEngines}`,
    ...(engine.options?.length ? ['Engine settings · ' + engine.options.join(' · ')] : []),
    storageLine(input.storage),
    `View: ${input.view === 'beginner' ? 'Coach' : 'Pro'}`,
  ].join('\n')
}

/** What the page's service worker is doing, for the report. */
export async function serviceWorkerState(): Promise<DiagnosticsInput['serviceWorker']> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return 'unsupported'
  if (navigator.serviceWorker.controller) return 'controlling'
  try {
    const registration = await navigator.serviceWorker.getRegistration()
    return registration ? 'registered, not controlling' : 'not registered'
  } catch {
    return 'not registered'
  }
}

/** Storage use and persistence, where the browser reports them. */
export async function storageState(): Promise<DiagnosticsInput['storage']> {
  const storage = typeof navigator === 'undefined' ? undefined : navigator.storage
  if (!storage?.estimate) return null
  try {
    const [estimate, persisted] = await Promise.all([
      storage.estimate(),
      storage.persisted ? storage.persisted().catch(() => undefined) : Promise.resolve(undefined),
    ])
    return { usageBytes: estimate.usage, quotaBytes: estimate.quota, persisted }
  } catch {
    return null
  }
}

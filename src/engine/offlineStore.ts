import { requireNetwork } from './enginePreferences'

/** Optional downloads kept in Cache Storage: endgame tables and human models. */
export type StoredFile = { url: string; size: number; sha256: string }

async function verify(file: StoredFile, bytes: ArrayBuffer): Promise<ArrayBuffer> {
  const hash = await crypto.subtle.digest('SHA-256', bytes)
  const digest = Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('')
  if (bytes.byteLength !== file.size || digest !== file.sha256) throw new Error('The download is damaged. Try again.')
  return bytes
}

/** Download a file, check it, and keep it. Nothing unchecked is ever stored. */
export async function storeVerified(cacheName: string, file: StoredFile, signal: AbortSignal, progress: (bytes: number) => void): Promise<void> {
  const cache = await caches.open(cacheName)
  if (await cache.match(file.url)) return
  requireNetwork()
  const response = await fetch(file.url, { signal, credentials: 'same-origin' })
  if (!response.ok || !response.body) throw new Error('The download failed. Check the connection and retry.')
  const bytes = new Uint8Array(file.size)
  const reader = response.body.getReader()
  let offset = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    if (offset + value.length > bytes.length) throw new Error('The download is damaged. Try again.')
    bytes.set(value, offset)
    offset += value.length
    progress(offset)
  }
  await verify(file, offset === file.size ? bytes.buffer : bytes.buffer.slice(0, offset))
  signal.throwIfAborted()
  await cache.put(file.url, new Response(bytes))
}

/** A kept file, checked again as it is read. */
export async function readVerified(cacheName: string, file: StoredFile): Promise<ArrayBuffer> {
  const response = await (await caches.open(cacheName)).match(file.url)
  if (!response) throw new Error('Not installed.')
  return verify(file, await response.arrayBuffer())
}

export function createStorageError(error: unknown): Error {
  if (error instanceof DOMException && error.name === 'QuotaExceededError') return new Error('There is not enough site storage free.', { cause: error })
  return error instanceof Error ? error : new Error('Storage failed.')
}

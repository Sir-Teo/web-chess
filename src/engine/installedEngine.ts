import build from './localStockfishBuild.json'
import { requireNetwork } from './enginePreferences'
import { deriveWasmPath, type EngineProfile } from './profiles'

export const engineCache = 'webchess-stockfish-' + build.version
export function assetFor(url: string) {
  const name = url.split('/').pop()!.split('?')[0]
  const asset = build.assets[name as keyof typeof build.assets]
  if (!asset) throw new Error('No Stockfish checksum for ' + name)
  return asset
}

export async function verifyAsset(url: string, data: ArrayBuffer) {
  const expected = assetFor(url)
  const hash = await crypto.subtle.digest('SHA-256', data)
  const digest = Array.from(new Uint8Array(hash), n => n.toString(16).padStart(2, '0')).join('')
  if (data.byteLength !== expected.size || digest !== expected.sha256) throw new Error('Stockfish checksum mismatch. Download again.')
}

export async function installed(profile: EngineProfile) {
  const cache = await caches.open(engineCache)
  const urls = [profile.workerPath, deriveWasmPath(profile.workerPath)]
  return (await Promise.all(urls.map(url => cache.match(url)))).every(Boolean)
}
export async function removeEngine(profile: EngineProfile) {
  const cache = await caches.open(engineCache)
  await Promise.all([profile.workerPath, deriveWasmPath(profile.workerPath)].map(url => cache.delete(url)))
}

/** Publish the loader last so a partial install cannot be advertised as complete. */
export async function installEngine(profile: EngineProfile, signal: AbortSignal, progress: (percent: number) => void) {
  requireNetwork()
  if (profile.source !== 'cdn') throw new Error('Lite is already bundled.')
  const urls = [deriveWasmPath(profile.workerPath), profile.workerPath]
  const total = urls.reduce((sum, url) => sum + assetFor(url).size, 0)
  const quota = await navigator.storage?.estimate?.()
  if (quota?.quota && quota.quota - (quota.usage ?? 0) < total) throw new Error('Free at least 100 MB of site storage first.')
  const cache = await caches.open(engineCache)
  let received = 0
  try {
    for (const url of urls) {
      requireNetwork()
      const response = await fetch(url, { signal, credentials: 'omit', referrerPolicy: 'no-referrer' })
      if (!response.ok || !response.body) throw new Error('Engine download failed. Check the connection and retry.')
      const bytes = new Uint8Array(assetFor(url).size)
      const reader = response.body.getReader()
      let offset = 0
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        signal.throwIfAborted()
        bytes.set(value, offset)
        offset += value.length
        received += value.length
        progress(Math.floor(100 * received / total))
      }
      if (offset !== bytes.length) throw new Error('Incomplete engine download.')
      await verifyAsset(url, bytes.buffer)
      signal.throwIfAborted()
      await cache.put(url, new Response(bytes, { headers: { 'Content-Type': url.endsWith('.wasm') ? 'application/wasm' : 'text/javascript' } }))
      signal.throwIfAborted()
    }
  } catch (error) {
    await removeEngine(profile)
    throw error
  }
}

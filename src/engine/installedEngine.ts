import build from './localStockfishBuild.json'
import { engineFiles, NETWORK_SOURCE, NETWORK_URL, publishedFiles } from './engineFiles'
import { networkFromWasm } from './engineNetwork'
import { requireNetwork } from './enginePreferences'
import { engineProfiles, type EngineProfile } from './profiles'

export const engineCache = 'webchess-stockfish-' + build.version
type Asset = { size: number; sha256: string }

export function assetFor(url: string): Asset {
  const name = url.split('/').pop()!.split('?')[0]!
  const asset = (build.assets as Record<string, Asset | undefined>)[name]
  if (!asset) throw new Error('No Stockfish checksum for ' + name)
  return asset
}

async function verify(expected: Asset, data: ArrayBuffer) {
  const hash = await crypto.subtle.digest('SHA-256', data)
  const digest = Array.from(new Uint8Array(hash), n => n.toString(16).padStart(2, '0')).join('')
  if (data.byteLength !== expected.size || digest !== expected.sha256) throw new Error('Stockfish checksum mismatch. Download again.')
}

export function verifyAsset(url: string, data: ArrayBuffer) {
  return verify(assetFor(url), data)
}

const has = async (cache: Cache, urls: string[]) => (await Promise.all(urls.map(url => cache.match(url)))).every(Boolean)
const urlsOf = ({ script, wasm, network }: ReturnType<typeof engineFiles>) => [wasm, script, ...(network ? [network] : [])]

/** Installed as this browser would install it now, or whole from before the network was stored by itself. */
export async function installed(profile: EngineProfile) {
  const cache = await caches.open(engineCache)
  return await has(cache, urlsOf(engineFiles(profile))) || await has(cache, urlsOf(publishedFiles(profile)))
}

/** The bytes an installation still has to download: the network only when it is not here yet. */
export async function installSize(profile: EngineProfile): Promise<number> {
  const cache = await caches.open(engineCache)
  const files = engineFiles(profile)
  const code = assetFor(files.script).size + assetFor(files.wasm).size
  if (!files.network || await has(cache, [files.network]) || await has(cache, [NETWORK_SOURCE])) return code
  return code + assetFor(NETWORK_SOURCE).size
}

/** Remove a profile's files, and the network with the last profile that uses it. */
export async function removeEngine(profile: EngineProfile) {
  const cache = await caches.open(engineCache)
  const files = engineFiles(profile)
  await Promise.all([files, publishedFiles(profile)].flatMap(({ script, wasm }) => [script, wasm]).map(url => cache.delete(url)))
  if (!files.network) return
  const others = engineProfiles.filter(other => other.source === 'cdn' && other.id !== profile.id)
  const wanted = await Promise.all(others.map(other => has(cache, [engineFiles(other).script])))
  if (!wanted.some(Boolean)) await cache.delete(files.network)
}

/** Publish the loader last so a partial install cannot be advertised as complete. */
export async function installEngine(profile: EngineProfile, signal: AbortSignal, progress: (percent: number) => void) {
  requireNetwork()
  if (profile.source !== 'cdn') throw new Error('Lite is already bundled.')
  const cache = await caches.open(engineCache)
  const files = engineFiles(profile)
  const total = await installSize(profile)
  const quota = await navigator.storage?.estimate?.()
  if (quota?.quota && quota.quota - (quota.usage ?? 0) < total) throw new Error(`Free at least ${Math.ceil(total / 1e6)} MB of site storage first.`)
  let received = 0

  const download = async (url: string) => {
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
      if (offset + value.length > bytes.length) throw new Error('Stockfish checksum mismatch. Download again.')
      bytes.set(value, offset)
      offset += value.length
      received += value.length
      progress(Math.floor(100 * received / total))
    }
    if (offset !== bytes.length) throw new Error('Incomplete engine download.')
    return bytes
  }
  const store = async (url: string, data: BodyInit, type: string) => {
    signal.throwIfAborted()
    await cache.put(url, new Response(data, { headers: { 'Content-Type': type } }))
    signal.throwIfAborted()
  }

  try {
    if (files.network && !(await cache.match(files.network))) {
      const older = await cache.match(NETWORK_SOURCE)
      const engine = older ? new Uint8Array(await older.arrayBuffer()) : await download(NETWORK_SOURCE)
      const network = networkFromWasm(engine, build.fullNetwork.address, build.fullNetwork.size)
      await verify(build.fullNetwork, network)
      await store(NETWORK_URL, network, 'application/octet-stream')
    }
    for (const url of [files.wasm, files.script]) {
      const bytes = await download(url)
      await verifyAsset(url, bytes.buffer)
      await store(url, bytes, url === files.wasm ? 'application/wasm' : 'text/javascript')
    }
  } catch (error) {
    await removeEngine(profile)
    throw error
  }
}

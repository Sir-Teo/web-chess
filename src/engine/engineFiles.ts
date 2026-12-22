import build from './localStockfishBuild.json'
import { deriveWasmPath, engineBase, toAbsoluteAssetUrl, type EngineProfile } from './profiles'

/**
 * Which files a profile's engine is started from.
 *
 * `profile.workerPath` is the published Stockfish.js build. Where the browser
 * has relaxed SIMD (Chrome since 114, Safari since 27.3), our own build of
 * the same source runs instead: a quarter to a third faster, node for node the
 * same search (`tests/engine/ownEngines.test.ts`), so a reading does not say
 * which of the two made it. See `docs/stockfish.md`.
 */
export type EngineFiles = {
  script: string
  wasm: string
  /** Set on our Full builds, which are handed the network at start. */
  network?: string
}

/** A module with one relaxed instruction in it, from wasm-feature-detect. A browser has all of them or none. */
const RELAXED_SIMD = [0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 15, 1, 13, 0, 65, 1, 253, 15, 65, 2, 253, 15, 253, 128, 2, 11]

let relaxed: boolean | undefined
export function supportsRelaxedSimd(): boolean {
  try {
    return relaxed ??= WebAssembly.validate(new Uint8Array(RELAXED_SIMD))
  } catch {
    return false
  }
}

const OWN_BUILDS: Partial<Record<EngineProfile['id'], string>> = {
  'lite-single-local': 'lite-single-relaxed',
  'lite-multi-local': 'lite-relaxed',
  'full-single-cdn': 'single-relaxed',
  'full-multi-cdn': 'relaxed',
}

type Asset = { size: number; sha256: string }
const assets: Record<string, Asset | undefined> = build.assets

/** One of our own builds (`scripts/engine/builds.json`), addressed by its content. */
export function ownEngine(name: string): EngineFiles {
  const file = `stockfish-${build.version.split('.')[0]}-${name}`
  const mark = [assets[`${file}.js`], assets[`${file}.wasm`]].map(asset => asset!.sha256.slice(0, 6)).join('')
  const script = toAbsoluteAssetUrl(`${engineBase}${file}.js?v=${build.version}&b=${mark}`)
  return { script, wasm: deriveWasmPath(script) }
}

/** The published Full engine the network is taken from, and the name the network is stored under. */
export const NETWORK_SOURCE = `https://unpkg.com/stockfish@${build.version}/bin/${build.fullNetwork.from}`
export const NETWORK_URL = NETWORK_SOURCE.replace(build.fullNetwork.from, `${build.fullNet}.nnue`)

export function publishedFiles(profile: EngineProfile): EngineFiles {
  return { script: toAbsoluteAssetUrl(profile.workerPath), wasm: toAbsoluteAssetUrl(deriveWasmPath(profile.workerPath)) }
}

export function engineFiles(profile: EngineProfile, relaxedSimd = supportsRelaxedSimd()): EngineFiles {
  const own = OWN_BUILDS[profile.id]
  if (!relaxedSimd || !own) return publishedFiles(profile)
  return { ...ownEngine(own), ...(profile.strength === 'full' ? { network: NETWORK_URL } : {}) }
}

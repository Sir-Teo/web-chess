import { describe, expect, it } from 'vitest'
import stockfishPackage from 'stockfish/package.json'
import { APPLE_WEBKIT_USER_AGENT, canRunThreads, deriveWasmPath, engineProfiles, pickAutoProfile, profileById, recommendedHashMb, recommendedMultiPv, recommendedThreadCount, resolveProfile, toAbsoluteAssetUrl, type EngineCapabilities } from './profiles'

/** The Stockfish the local profiles are built from: sync:stockfish copies its bin/ into public/engine. */
const installedStockfishVersion: string = stockfishPackage.version

describe('engine profile worker URLs', () => {
  it('derives the matching wasm asset path from a Stockfish worker script', () => {
    expect(deriveWasmPath('/web-chess/engine/stockfish-18-lite-single.js')).toBe(
      '/web-chess/engine/stockfish-18-lite-single.wasm',
    )
    expect(deriveWasmPath('https://cdn.example/stockfish-18.js?v=18')).toBe(
      'https://cdn.example/stockfish-18.wasm?v=18',
    )
  })

  it('builds absolute asset URLs from the deployed app base', () => {
    expect(toAbsoluteAssetUrl('/web-chess/engine/stockfish-18-lite-single.js', 'https://example.test/web-chess/')).toBe(
      'https://example.test/web-chess/engine/stockfish-18-lite-single.js',
    )
  })

  it('keeps full CDN profiles on a host that serves the large Stockfish package', () => {
    const fullProfiles = engineProfiles.filter(profile => profile.source === 'cdn')

    expect(fullProfiles).toHaveLength(2)
    for (const profile of fullProfiles) {
      expect(profile.workerPath).toContain('https://unpkg.com/stockfish@')
      expect(profile.workerPath).not.toContain('cdn.jsdelivr.net')
    }
  })

  /**
   * The CDN profiles name a Stockfish version in a string literal; the local
   * profiles serve whatever `npm run sync:stockfish` copied out of the
   * installed package. Nothing tied the two together, and the dependency is a
   * caret range -- so one `npm update stockfish` would leave the app offering
   * "Lite (Local)" on one build and "Full (CDN)" on another, with no gate
   * noticing and no way for a reader to attribute a difference between them.
   *
   * This is the gate. If it fails after a dependency bump, the fix is to move
   * the URLs on and re-run `npm run sync:stockfish`, not to widen the check.
   */
  it('pins the CDN profiles to the Stockfish version the local assets are built from', () => {
    const cdnProfiles = engineProfiles.filter(profile => profile.source === 'cdn')

    expect(cdnProfiles.length).toBeGreaterThan(0)
    for (const profile of cdnProfiles) {
      expect(
        profile.workerPath,
        `${profile.id} should serve stockfish@${installedStockfishVersion}, the installed version`,
      ).toContain(`https://unpkg.com/stockfish@${installedStockfishVersion}/`)
    }
  })
})

/**
 * Which Stockfish build a reader actually gets.
 *
 * `pickAutoProfile` is the path almost everyone takes -- `auto` is the default
 * -- and `resolveProfile` is the safety net under it. Both were the only
 * uncovered logic left in this file, which is a poor place for a gap: getting
 * the first wrong silently hands a capable desktop the single-threaded engine,
 * which is the difference the review pool measured at five times the wall
 * clock, and getting the second wrong boots a threaded engine on a host that
 * cannot run one.
 */
describe('choosing an engine for the machine', () => {
  const capable: EngineCapabilities = {
    sharedArrayBuffer: true,
    crossOriginIsolated: true,
    hardwareConcurrency: 8,
    deviceMemoryGb: 8,
    isMobile: false,
  }
  const chosen = (overrides: Partial<EngineCapabilities> = {}) =>
    pickAutoProfile({ ...capable, ...overrides }).id

  it('gives a capable isolated desktop the threaded build', () => {
    expect(chosen()).toBe('lite-multi-local')
  })

  it.each([
    ['no SharedArrayBuffer', { sharedArrayBuffer: false }],
    ['not cross-origin isolated', { crossOriginIsolated: false }],
    ['a phone', { isMobile: true }],
    ['Safari, even isolated', { appleWebKit: true }],
  ])('refuses the threaded build with %s', (_label, overrides) => {
    expect(chosen(overrides)).toBe('lite-single-local')
  })

  // The same 4GB and 2-core lines `recommendedThreadCount` draws, and they have
  // to stay the same lines: a machine given the threaded build and then one
  // thread would pay the boot cost for nothing.
  it('draws its memory line where the thread count draws its own', () => {
    expect(chosen({ deviceMemoryGb: 4 })).toBe('lite-single-local')
    expect(chosen({ deviceMemoryGb: 5 })).toBe('lite-multi-local')
  })

  it('draws its core line where the thread count draws its own', () => {
    expect(chosen({ hardwareConcurrency: 2 })).toBe('lite-single-local')
    expect(chosen({ hardwareConcurrency: 3 })).toBe('lite-multi-local')
  })

  // An unreported figure is not a small one. `navigator.deviceMemory` is absent
  // in Safari and Firefox, and treating that as constrained would put every
  // reader on those browsers on the slow engine.
  it('treats unknown memory as roomy rather than as constrained', () => {
    expect(chosen({ deviceMemoryGb: undefined })).toBe('lite-multi-local')
  })

  it('never hands out a build the machine cannot run, however it was asked for', () => {
    const notIsolated = { ...capable, crossOriginIsolated: false }
    expect(resolveProfile('lite-multi-local', notIsolated).id).toBe('lite-single-local')
    expect(resolveProfile('auto', notIsolated).id).toBe('lite-single-local')
    // Half of the requirement is not the requirement.
    expect(resolveProfile('lite-multi-local', { ...capable, sharedArrayBuffer: false }).id)
      .toBe('lite-single-local')
  })

  // Safari is refused even where a host makes it isolated: the threaded
  // build crashes there, and asking for it explicitly does not change that.
  it('never runs a threaded build in Safari or on an iPhone or iPad', () => {
    const safari = { ...capable, appleWebKit: true }
    expect(canRunThreads(safari)).toBe(false)
    expect(resolveProfile('lite-multi-local', safari).id).toBe('lite-single-local')
    expect(resolveProfile('full-multi-cdn', safari).id).toBe('lite-single-local')
    expect(recommendedThreadCount(profileById('lite-multi-local'), safari)).toBe(1)
  })

  it('passes an explicit choice through when the machine can run it', () => {
    expect(resolveProfile('lite-multi-local', capable).id).toBe('lite-multi-local')
    expect(resolveProfile('lite-single-local', capable).id).toBe('lite-single-local')
    expect(resolveProfile('auto', capable).id).toBe('lite-multi-local')
  })
})

describe('how many lines an automatic analysis asks for', () => {
  const device = (over: Partial<EngineCapabilities> = {}): EngineCapabilities => ({
    sharedArrayBuffer: true, crossOriginIsolated: true, hardwareConcurrency: 8,
    deviceMemoryGb: 8, isMobile: false, ...over,
  })

  it('asks for one line on a phone, whatever it reports', () => {
    expect(recommendedMultiPv(device({ isMobile: true }))).toBe(1)
    expect(recommendedMultiPv(device({ isMobile: true, hardwareConcurrency: 8, deviceMemoryGb: 8 }))).toBe(1)
  })

  it('asks for one line where memory or cores are the constraint', () => {
    expect(recommendedMultiPv(device({ deviceMemoryGb: 4 }))).toBe(1)
    expect(recommendedMultiPv(device({ deviceMemoryGb: 2 }))).toBe(1)
    expect(recommendedMultiPv(device({ hardwareConcurrency: 2 }))).toBe(1)
  })

  it('asks for the second line on a machine that can afford it', () => {
    expect(recommendedMultiPv(device())).toBe(2)
    expect(recommendedMultiPv(device({ deviceMemoryGb: undefined }))).toBe(2)
  })

  /**
   * The same thresholds the hash and thread recommendations use, so one device
   * is not called capable by one of them and constrained by another.
   */
  it('agrees with the other two about which devices are constrained', () => {
    for (const constrained of [device({ isMobile: true }), device({ deviceMemoryGb: 4 }), device({ hardwareConcurrency: 2 })]) {
      expect(recommendedMultiPv(constrained)).toBe(1)
      expect(recommendedHashMb(constrained)).toBeLessThanOrEqual(32)
      expect(recommendedThreadCount(profileById('lite-single-local')!, constrained)).toBe(1)
    }
  })
})

/**
 * Which browsers count as Safari's engine. Every browser on iPhone and iPad
 * does, whatever it is called, and so does an iPad asking for the desktop
 * site, which says Macintosh. Nothing built on Chromium does, and neither
 * does Firefox outside iOS.
 */
describe('APPLE_WEBKIT_USER_AGENT', () => {
  it.each([
    ['Safari on a Mac', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.2 Safari/605.1.15'],
    ['Safari on an iPhone', 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.2 Mobile/15E148 Safari/604.1'],
    ['an iPad asking for the desktop site', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.2 Safari/605.1.15'],
    ['Chrome on an iPhone', 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/143.0.7499.92 Mobile/15E148 Safari/604.1'],
    ['Firefox on an iPad', 'Mozilla/5.0 (iPad; CPU OS 26_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/146.0 Mobile/15E148 Safari/605.1.15'],
    ['Edge on an iPhone', 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 EdgiOS/143.0.3650.75 Mobile/15E148 Safari/605.1.15'],
    ['Playwright WebKit on Linux', 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15'],
  ])('includes %s', (_label, userAgent) => {
    expect(APPLE_WEBKIT_USER_AGENT.test(userAgent)).toBe(true)
  })

  it.each([
    ['Chrome on a Mac', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36'],
    ['Chrome on Android', 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36'],
    ['an Android WebView', 'Mozilla/5.0 (Linux; Android 14; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/143.0.0.0 Mobile Safari/537.36'],
    ['Edge on Windows', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0'],
    ['Samsung Internet', 'Mozilla/5.0 (Linux; Android 14; SM-S921B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/28.0 Chrome/130.0.0.0 Mobile Safari/537.36'],
    ['headless Chrome', 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/143.0.0.0 Safari/537.36'],
    ['Chromium on Linux', 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chromium/143.0.0.0 Safari/537.36'],
    ['Firefox on a Mac', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 15.7; rv:146.0) Gecko/20100101 Firefox/146.0'],
    ['Firefox on Android', 'Mozilla/5.0 (Android 15; Mobile; rv:146.0) Gecko/146.0 Firefox/146.0'],
  ])('excludes %s', (_label, userAgent) => {
    expect(APPLE_WEBKIT_USER_AGENT.test(userAgent)).toBe(false)
  })
})

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { engineFiles, NETWORK_SOURCE, NETWORK_URL, publishedFiles } from './engineFiles'
import { installed, installSize, removeEngine } from './installedEngine'
import { profileById } from './profiles'

const single = profileById('full-single-cdn')
const multi = profileById('full-multi-cdn')
let stored: Set<string>

beforeEach(() => {
  stored = new Set()
  vi.stubGlobal('caches', { open: async () => ({
    match: async (url: string) => stored.has(url) ? new Response('') : undefined,
    delete: async (url: string) => stored.delete(url),
  }) })
})
afterEach(() => { vi.unstubAllGlobals() })

const install = (profile: typeof single) => {
  const { script, wasm, network } = engineFiles(profile)
  for (const url of [script, wasm, network!]) stored.add(url)
}

describe('installed Full engines', () => {
  it('counts the network once', async () => {
    expect(await installSize(single)).toBeGreaterThan(99e6)
    install(single)
    expect(await installed(single)).toBe(true)
    expect(await installed(multi)).toBe(false)
    expect(await installSize(multi)).toBeLessThan(1e6)
  })

  it('keeps the network until the last engine that uses it is removed', async () => {
    install(single)
    install(multi)
    await removeEngine(single)
    expect(await installed(multi)).toBe(true)
    await removeEngine(multi)
    expect([...stored]).toEqual([])
  })

  it('still knows an engine installed whole, takes the network from it, and removes it', async () => {
    const { script, wasm } = publishedFiles(single)
    stored.add(script).add(wasm)
    expect(await installed(single)).toBe(true)
    expect(wasm).toBe(NETWORK_SOURCE)
    expect(await installSize(multi)).toBeLessThan(1e6)
    await removeEngine(single)
    expect([...stored]).toEqual([])
  })

  it('is not installed without its network', async () => {
    install(single)
    stored.delete(NETWORK_URL)
    expect(await installed(single)).toBe(false)
  })
})

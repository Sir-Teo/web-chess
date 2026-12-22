import { describe, expect, it } from 'vitest'
import { engineFiles, NETWORK_SOURCE, NETWORK_URL } from './engineFiles'
import { networkFromWasm } from './engineNetwork'
import { engineProfiles, profileById } from './profiles'

describe('which files an engine is started from', () => {
  it('runs the published build in a browser without relaxed SIMD', () => {
    for (const profile of engineProfiles) {
      const files = engineFiles(profile, false)
      expect(files.script).toContain(profile.workerPath)
      expect(files.network).toBeUndefined()
    }
  })

  it('runs our own build where it can, self-hosted and addressed by its content', () => {
    const scripts = engineProfiles.map(profile => engineFiles(profile, true).script)
    expect(new Set(scripts).size).toBe(engineProfiles.length)
    for (const script of scripts) expect(script).toMatch(/\/engine\/stockfish-19-[a-z-]*relaxed\.js\?v=19\.0\.2&b=[0-9a-f]{12}$/)
  })

  it('gives both Full engines the same network, and Lite none', () => {
    const network = (id: Parameters<typeof profileById>[0]) => engineFiles(profileById(id), true).network
    expect(network('full-single-cdn')).toBe(NETWORK_URL)
    expect(network('full-multi-cdn')).toBe(NETWORK_URL)
    expect(network('lite-single-local')).toBeUndefined()
    expect(NETWORK_SOURCE).toMatch(/^https:\/\/unpkg\.com\/stockfish@[\d.]+\/bin\/stockfish-\d+-single\.wasm$/)
  })
})

describe('networkFromWasm', () => {
  // Two sections: one to skip, and data in three pieces with a gap of zeros.
  const wasm = new Uint8Array([
    0, 97, 115, 109, 1, 0, 0, 0,
    1, 2, 0xaa, 0xbb,
    11, 24, 3,
    0, 0x41, 8, 0x0b, 4, 1, 2, 3, 4,
    0, 0x41, 14, 0x0b, 2, 5, 6,
    0, 0x41, 16, 0x0b, 2, 7, 8,
  ])

  it('puts the pieces back at their addresses, zeros between them', () => {
    expect([...new Uint8Array(networkFromWasm(wasm, 10, 7))]).toEqual([3, 4, 0, 0, 5, 6, 7])
  })

  it('refuses a file cut short or without data', () => {
    expect(() => networkFromWasm(wasm.slice(0, 13), 10, 7)).toThrow(/damaged/)
    expect(() => networkFromWasm(wasm.slice(0, 12), 10, 7)).toThrow(/not one this app can read/)
  })
})

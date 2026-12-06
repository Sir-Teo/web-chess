import { describe, expect, it } from 'vitest'
import { formatDiagnostics, type DiagnosticsInput } from './diagnostics'

const input = (overrides: Partial<DiagnosticsInput> = {}): DiagnosticsInput => ({
  build: 'abc1234',
  page: { origin: 'https://teozeng.dev', pathname: '/web-chess/' },
  userAgent: 'Mozilla/5.0 Test',
  capabilities: { sharedArrayBuffer: true, crossOriginIsolated: true, hardwareConcurrency: 8, deviceMemoryGb: 8, isMobile: false },
  serviceWorker: 'controlling',
  engine: {
    chosenProfile: 'auto', loadedProfile: 'Lite Multi', status: 'ready', name: 'Stockfish 18 Lite',
    message: 'Threads available', threads: 4, hashMb: 64, reviewEngines: 4,
  },
  storage: { usageBytes: 3 * 1024 * 1024, quotaBytes: 1024 * 1024 * 1024, persisted: false },
  view: 'pro',
  now: new Date('2026-12-06T10:00:00Z'),
  ...overrides,
})

describe('formatDiagnostics', () => {
  it('reports the build, the browser and what the app chose, one fact per line', () => {
    const text = formatDiagnostics(input())
    expect(text.split('\n')).toEqual([
      'Web Chess diagnostics',
      'Time: 2026-12-06T10:00:00.000Z',
      'Build: abc1234',
      'Page: https://teozeng.dev/web-chess/',
      'Browser: Mozilla/5.0 Test',
      'Cross-origin isolated: yes · SharedArrayBuffer: yes',
      'Cores: 8 · Memory: 8 GB · Mobile: no',
      'Service worker: controlling',
      'Engine profile: chosen auto · loaded Lite Multi · status ready',
      'Engine: Stockfish 18 Lite · Threads available',
      'Threads: 4 · Hash: 64 MB · Review engines: up to 4',
      'Storage: 3.0 MB used of 1024.0 MB · persistent: no',
      'View: Pro',
    ])
  })

  it('says what the browser did not report instead of guessing', () => {
    const text = formatDiagnostics(input({
      userAgent: '',
      capabilities: { sharedArrayBuffer: false, crossOriginIsolated: false, hardwareConcurrency: 2, isMobile: true },
      storage: null,
      engine: { ...input().engine, threads: undefined, message: '' },
      view: 'beginner',
    }))
    expect(text).toContain('Browser: not reported')
    expect(text).toContain('Memory: not reported · Mobile: yes')
    expect(text).toContain('Storage: not reported by this browser')
    expect(text).toContain('Threads: not set')
    expect(text).toContain('Engine: Stockfish 18 Lite\n')
    expect(text).toContain('View: Coach')
  })

  it('keeps a partial storage estimate and an unknown persistence', () => {
    expect(formatDiagnostics(input({ storage: { usageBytes: 1024 * 1024 } }))).toContain('Storage: 1.0 MB used · persistent: unknown')
    expect(formatDiagnostics(input({ storage: {} }))).toContain('Storage: usage not reported · persistent: unknown')
  })

  it('never carries the address past its path', () => {
    // The caller passes origin and pathname only; the format adds nothing else.
    const text = formatDiagnostics(input())
    expect(text).not.toMatch(/[#?]/)
  })
})

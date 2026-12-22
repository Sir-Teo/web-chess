import { describe, expect, it } from 'vitest'
import { REQUIRED_FILES, checkLiveSite } from '../../scripts/check-live-site.ts'

type Served = { status?: number; type?: string; body?: string; location?: string }

const PAGE = `<!doctype html><html><head>
<script type="module" crossorigin src="/web-chess/assets/index-abc.js"></script>
<link rel="modulepreload" crossorigin href="/web-chess/assets/react-def.js">
<link rel="stylesheet" crossorigin href="/web-chess/assets/index-ghi.css" media="print" onload="this.media='all'">
<noscript><link rel="stylesheet" crossorigin href="/web-chess/assets/index-ghi.css"></noscript>
</head><body><div id="root"></div></body></html>`

const FILES = ['assets/index-abc.js', 'assets/index-ghi.css', 'assets/react-def.js', 'assets/reviewBackupWorker-jkl.js']

/** A whole build of `build`, at https://example.test/web-chess/. */
function site(build = 'abc1234'): Map<string, Served> {
  const served = new Map<string, Served>([
    ['', { type: 'text/html; charset=utf-8', body: PAGE }],
    ['build-files.json', { type: 'application/json', body: JSON.stringify({ build, files: FILES }) }],
    ['assets/index-abc.js', { type: 'application/javascript' }],
    ['assets/react-def.js', { type: 'application/javascript' }],
    ['assets/index-ghi.css', { type: 'text/css' }],
    ['assets/reviewBackupWorker-jkl.js', { type: 'text/javascript' }],
  ])
  for (const [path] of REQUIRED_FILES) {
    served.set(path, {
      type: path.endsWith('.wasm') ? 'application/wasm' : path.endsWith('.json') ? 'application/json'
        : path.endsWith('.html') ? 'text/html' : 'application/javascript',
    })
  }
  return served
}

function fetcherFor(served: Map<string, Served>, origin = 'https://example.test', requested: string[] = []) {
  return async (url: string, init?: RequestInit) => {
    requested.push(url)
    const parsed = new URL(url)
    if (parsed.origin !== origin) {
      if (parsed.protocol === 'http:') return new Response('', { status: 200, headers: { 'content-type': 'text/html' } })
      throw new TypeError('fetch failed')
    }
    const path = parsed.pathname.replace(/^\/web-chess\//, '')
    const file = served.get(path)
    if (!file) return new Response('Not found', { status: 404, headers: { 'content-type': 'text/html' } })
    const headers: Record<string, string> = { 'content-type': file.type ?? '' }
    if (file.location) headers.location = file.location
    return new Response(init?.method === 'HEAD' ? null : (file.body ?? ''), { status: file.status ?? 200, headers })
  }
}

describe('checkLiveSite', () => {
  it('passes a whole build of the expected commit, asking past the CDN cache each time', async () => {
    const requested: string[] = []
    const report = await checkLiveSite('https://example.test/web-chess/', {
      build: 'abc1234', fetcher: fetcherFor(site(), undefined, requested), nonce: 'n1',
    })
    expect(report).toEqual({ base: 'https://example.test/web-chess/', build: 'abc1234', problems: [], warnings: [] })
    expect(requested.every(url => new URL(url).searchParams.get('live-check') === 'n1')).toBe(true)
    // Every listed asset is asked for, not only the ones the page names.
    expect(requested.some(url => url.includes('reviewBackupWorker-jkl.js'))).toBe(true)
  })

  it('fails when the site serves another commit', async () => {
    const report = await checkLiveSite('https://example.test/web-chess', { build: 'fff0000', fetcher: fetcherFor(site()) })
    expect(report.problems).toEqual(['the site serves build abc1234, not fff0000'])
  })

  it('fails an old deploy: no build list and no engine', async () => {
    const served = site()
    served.delete('build-files.json')
    for (const [path] of REQUIRED_FILES) if (path.startsWith('engine/')) served.delete(path)
    const report = await checkLiveSite('https://example.test/web-chess/', { build: 'abc1234', fetcher: fetcherFor(served) })
    expect(report.problems).toContain('build-files.json answers 404')
    expect(report.problems).toContain('the site serves build (unknown), not abc1234')
    expect(report.problems.filter(problem => problem.startsWith('engine/')))
      .toHaveLength(REQUIRED_FILES.filter(([path]) => path.startsWith('engine/')).length)
  })

  it('fails an engine served as anything but WebAssembly, as a fallback page would be', async () => {
    const served = site()
    const wasm = REQUIRED_FILES.find(([path]) => path.endsWith('lite.wasm'))![0]
    served.set(wasm, { type: 'text/html' })
    const report = await checkLiveSite('https://example.test/web-chess/', { fetcher: fetcherFor(served) })
    expect(report.problems).toEqual([`${wasm} is served as "text/html"`])
  })

  it('fails a page that loads a file the build does not list, or a listed file that is gone', async () => {
    const served = site()
    served.set('build-files.json', { type: 'application/json', body: JSON.stringify({ build: 'abc1234', files: FILES.slice(1) }) })
    served.delete('assets/reviewBackupWorker-jkl.js')
    const report = await checkLiveSite('https://example.test/web-chess/', { fetcher: fetcherFor(served) })
    expect(report.problems).toEqual([
      'the page loads assets/index-abc.js, which build-files.json does not list',
      'assets/reviewBackupWorker-jkl.js answers 404',
    ])
  })

  it('stops at a page that does not answer', async () => {
    const report = await checkLiveSite('https://other.test/web-chess/', { fetcher: fetcherFor(site()) })
    expect(report.problems).toEqual(['the page could not be fetched: fetch failed'])
  })

  it('checks an http:// address over https://, and warns when http:// is not sent on', async () => {
    const report = await checkLiveSite('http://example.test/web-chess/', { fetcher: fetcherFor(site()) })
    expect(report.base).toBe('https://example.test/web-chess/')
    expect(report.problems).toEqual([])
    expect(report.warnings).toEqual([
      'http://example.test is not sent on to https:// (it answers 200). Turn on "Enforce HTTPS" in the Pages settings.',
    ])

    const enforced = fetcherFor(site())
    const redirecting = async (url: string, init?: RequestInit) => new URL(url).protocol === 'http:'
      ? new Response(null, { status: 301, headers: { location: url.replace('http:', 'https:') } })
      : enforced(url, init)
    expect((await checkLiveSite('http://example.test/web-chess/', { fetcher: redirecting })).warnings).toEqual([])
  })

  it('leaves a loopback address on http://, which a browser counts as secure', async () => {
    const report = await checkLiveSite('http://127.0.0.1:4173/web-chess/', { fetcher: fetcherFor(site(), 'http://127.0.0.1:4173') })
    expect(report).toMatchObject({ base: 'http://127.0.0.1:4173/web-chess/', problems: [], warnings: [] })
  })
})

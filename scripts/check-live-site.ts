/**
 * Is the live site serving a whole build, and the build it should?
 *
 * A failed deploy went unnoticed for six weeks: the site kept serving an
 * October build, the engine file it asked for answered 404, and nothing said
 * so. This runs after every deploy and once a day (`.github/workflows/live-site.yml`),
 * and fails loudly when the page, the files it loads, the engine or the
 * service worker are missing, served with the wrong type, or from another
 * commit than the one expected.
 *
 *   node scripts/check-live-site.ts https://teozeng.dev/web-chess/ [--build abc1234] [--attempts 6] [--interval 20]
 *
 * `--build` is the short commit the site should be serving, as the build
 * writes it into build-files.json. Every request carries a query string of its
 * own, so the CDN's ten-minute cache cannot answer for the origin; a check that
 * fails is still tried again `--attempts` times, `--interval` seconds apart,
 * because a deploy can take a minute to reach every edge.
 *
 * An http:// address is checked over https://, which the app needs for its
 * service worker and engine threads (except a loopback one, which a browser
 * already counts as secure). That http:// is not sent on to https://
 * is reported, but does not fail the check: it is a setting ("Enforce HTTPS")
 * rather than a broken deploy.
 */
import { createHash } from 'node:crypto'
import { appendFileSync, readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'

export type LiveSiteReport = {
  /** The address checked, after any change to https://. */
  base: string
  /** The commit the site says it is serving, when it says. */
  build: string | null
  /** Each makes the check fail. */
  problems: string[]
  /** Worth knowing, but not a broken site. */
  warnings: string[]
}

type Fetcher = (url: string, init?: RequestInit) => Promise<Response>

const STOCKFISH_BUILD = JSON.parse(readFileSync(new URL('../src/engine/localStockfishBuild.json', import.meta.url), 'utf8')) as {
  version: string
  assets: Record<string, { size: number; sha256: string }>
}
const STOCKFISH_MAJOR = STOCKFISH_BUILD.version.split('.')[0]

/** Built by scripts/engine and served from here; the other Full files stay on the CDN. */
const OWN_ENGINE = /-(?:relaxed|tables)\.(?:js|wasm)$/

/** Files outside assets/ the app cannot work without, and the type each must be served as. */
export const REQUIRED_FILES: ReadonlyArray<readonly [path: string, type: RegExp]> = [
  // The builds most browsers run, the Full engines' code, and the endgame prober.
  ...['lite-relaxed', 'lite-single-relaxed', 'relaxed', 'single-relaxed', 'tables'].flatMap(name => [
    [`engine/stockfish-${STOCKFISH_MAJOR}-${name}.js`, /javascript/],
    [`engine/stockfish-${STOCKFISH_MAJOR}-${name}.wasm`, /^application\/wasm/],
  ] as const),
  ['tables/syzygy-3-4.bin', /./],
  ...[1100, 1300, 1500, 1700, 1900].map(level => [`human/maia-${level}.bin`, /./] as const),
  [`engine/stockfish-${STOCKFISH_MAJOR}-lite.js`, /javascript/],
  [`engine/stockfish-${STOCKFISH_MAJOR}-lite.wasm`, /^application\/wasm/],
  [`engine/stockfish-${STOCKFISH_MAJOR}-lite-single.js`, /javascript/],
  [`engine/stockfish-${STOCKFISH_MAJOR}-lite-single.wasm`, /^application\/wasm/],
  ['sw.js', /javascript/],
  ['manifest.json', /json/],
  ['lichess-callback.html', /^text\/html/],
]

/** What an asset must be served as, by extension. Others are only fetched. */
const ASSET_TYPES: Record<string, RegExp> = {
  '.js': /javascript/,
  '.css': /^text\/css/,
  '.wasm': /^application\/wasm/,
}

const describeError = (error: unknown) => (error instanceof Error ? error.message : String(error))

export async function checkLiveSite(
  address: string,
  { build, fetcher = fetch, nonce = Date.now().toString(36), verifyEngines = false }: { build?: string; fetcher?: Fetcher; nonce?: string; verifyEngines?: boolean } = {},
): Promise<LiveSiteReport> {
  const problems: string[] = []
  const warnings: string[] = []
  const given = new URL(address)
  if (!given.pathname.endsWith('/')) given.pathname += '/'
  // A browser counts a loopback address as secure, so a local preview stays on http://.
  const upgrade = given.protocol === 'http:' && !['localhost', '127.0.0.1', '[::1]'].includes(given.hostname)
  const base = new URL(given)
  if (upgrade) base.protocol = 'https:'
  let served: string | null = null
  const report = (): LiveSiteReport => ({ base: base.href, build: served, problems, warnings })

  const at = (path: string, root = base) => {
    const url = new URL(path, root)
    url.searchParams.set('live-check', nonce)
    return url.href
  }
  const request = async (path: string, init: RequestInit = {}, root = base) => {
    try {
      return await fetcher(at(path, root), { cache: 'no-store', ...init })
    } catch (error) {
      problems.push(`${path || 'the page'} could not be fetched: ${describeError(error)}`)
      return null
    }
  }
  const expectOk = (path: string, response: Response | null, type?: RegExp) => {
    if (!response) return false
    if (!response.ok) {
      problems.push(`${path || 'the page'} answers ${response.status}`)
      return false
    }
    const contentType = response.headers.get('content-type') ?? ''
    if (type && !type.test(contentType)) {
      problems.push(`${path} is served as "${contentType || 'no type'}"`)
      return false
    }
    return true
  }

  if (upgrade) {
    const plain = await fetcher(at('', given), { cache: 'no-store', redirect: 'manual' }).catch(() => null)
    const location = plain?.headers.get('location') ?? ''
    if (plain && !(plain.status >= 300 && plain.status < 400 && location.startsWith('https:'))) {
      warnings.push(`${given.origin} is not sent on to https:// (it answers ${plain.status}). Turn on "Enforce HTTPS" in the Pages settings.`)
    }
  }

  const page = await request('')
  if (!expectOk('', page, /^text\/html/) || !page) return report()
  const html = await page.text()
  if (!html.includes('<div id="root">')) problems.push('the page is not the app: it has no <div id="root">')
  const pageAssets = [...new Set([...html.matchAll(/(?:src|href)="([^"]*\/assets\/[^"?#]+)"/g)]
    .map(match => new URL(match[1], base).pathname.slice(base.pathname.length)))]
  if (!pageAssets.some(path => path.endsWith('.js'))) problems.push('the page loads no script from assets/')

  const listResponse = await request('build-files.json')
  let files: string[] = []
  if (expectOk('build-files.json', listResponse, /json/) && listResponse) {
    try {
      const list = (await listResponse.json()) as { build?: unknown; files?: unknown }
      files = Array.isArray(list.files) ? list.files.filter((file): file is string => typeof file === 'string') : []
      served = typeof list.build === 'string' ? list.build : null
      if (!files.length) problems.push('build-files.json lists no files')
    } catch (error) {
      problems.push(`build-files.json is not JSON: ${describeError(error)}`)
    }
  }
  if (build && served !== build) {
    problems.push(`the site serves build ${served ?? '(unknown)'}, not ${build}`)
  }
  for (const path of pageAssets) {
    if (files.length && !files.includes(path)) problems.push(`the page loads ${path}, which build-files.json does not list`)
  }

  const assets = [...new Set([...pageAssets, ...files])]
  const checks = [
    ...assets.map(path => [path, ASSET_TYPES[path.slice(path.lastIndexOf('.'))]] as const),
    ...REQUIRED_FILES,
  ]
  // A HEAD is enough to see the status and type, without the 1.8 MB engine.
  const responses = await Promise.all(checks.map(([path]) => request(path, { method: 'HEAD' })))
  checks.forEach(([path, type], index) => expectOk(path, responses[index], type))
  if (verifyEngines) {
    for (const [name, asset] of Object.entries(STOCKFISH_BUILD.assets)) {
      if (!OWN_ENGINE.test(name) && !name.includes('-lite')) continue
      const response = await request('engine/' + name + '?v=' + STOCKFISH_BUILD.version)
      if (!response) continue
      try {
        const body = Buffer.from(await response.arrayBuffer())
        if (body.length !== asset.size || createHash('sha256').update(body).digest('hex') !== asset.sha256) {
          problems.push('Unexpected size or SHA-256 for ' + name)
        }
      } catch (error) {
        problems.push(name + ' could not be read: ' + describeError(error))
      }
    }
  }
  return report()
}

/** GitHub's workflow commands: https://docs.github.com/actions/reference/workflow-commands-for-github-actions */
const escapeData = (text: string) => text.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A')

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      build: { type: 'string' },
      attempts: { type: 'string', default: '6' },
      interval: { type: 'string', default: '20' },
    },
  })
  const address = positionals[0]
  const attempts = Number(values.attempts)
  const interval = Number(values.interval)
  if (!address || !(attempts >= 1) || !(interval >= 0)) {
    console.error('Usage: node scripts/check-live-site.ts <site address> [--build <short commit>] [--attempts 6] [--interval 20]')
    process.exit(2)
  }

  let result: LiveSiteReport | null = null
  for (let attempt = 1; attempt <= attempts; attempt++) {
    result = await checkLiveSite(address, { build: values.build, verifyEngines: true })
    if (!result.problems.length || attempt === attempts) break
    console.log(`Attempt ${attempt} of ${attempts}: ${result.problems.length} problem(s), trying again in ${interval}s.`)
    await new Promise(resolve => setTimeout(resolve, interval * 1000))
  }
  if (!result) return
  const { base, build, problems, warnings } = result
  const github = process.env.GITHUB_ACTIONS === 'true'
  for (const warning of warnings) console.log(github ? `::warning title=Live site::${escapeData(warning)}` : `warning: ${warning}`)
  if (problems.length) {
    console.error(`${base} is not serving a whole build${values.build ? ` of ${values.build}` : ''}:`)
    for (const problem of problems) console.error(github ? `::error title=Live site::${escapeData(problem)}` : `  - ${problem}`)
  } else {
    console.log(`${base} serves build ${build ?? '(unknown)'}, whole.`)
  }
  if (process.env.GITHUB_STEP_SUMMARY) {
    const lines = problems.length
      ? [`### Live site: ${problems.length} problem(s)`, '', ...problems.map(problem => `- ${problem}`)]
      : [`### Live site: build \`${build ?? 'unknown'}\` is served whole`]
    if (warnings.length) lines.push('', ...warnings.map(warning => `- Warning: ${warning}`))
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${lines.join('\n')}\n`)
  }
  process.exitCode = problems.length ? 1 : 0
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main()

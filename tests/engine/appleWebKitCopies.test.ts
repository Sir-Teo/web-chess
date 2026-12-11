import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { APPLE_WEBKIT_USER_AGENT } from '../../src/engine/appleWebKit'

/**
 * Which browsers stay single-threaded is decided in three places that cannot
 * share code: the engine picker, the page's isolation reload and the service
 * worker's headers. If they disagreed, Safari would reload for an isolation it
 * never gets, or be isolated for a threaded engine it is not allowed to run.
 * So each carries the same expression, written out.
 */
describe('the Safari test', () => {
  const literal = `/${APPLE_WEBKIT_USER_AGENT.source}/.test(`

  it.each([
    ['the page, before it reloads for isolation', 'index.html', 'navigator.userAgent'],
    ['the service worker, before it adds isolation headers', 'public/sw.js', 'self.navigator.userAgent'],
  ])('is the same in %s', (_label, file, userAgent) => {
    const source = readFileSync(join(process.cwd(), file), 'utf8')
    expect(source).toContain(`${literal}${userAgent})`)
  })
})

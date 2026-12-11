import { describe, expect, it } from 'vitest'
// The file the app ships, not a copy of its script kept in step by hand.
import HTML from '../../index.html?raw'
import { ANALYSIS_SETTINGS_STORAGE_KEY } from '../storageKeys'
import { THEME_COLORS, THEME_PREFERENCE_IDS, resolveTheme, type ThemePreference } from './appSettings'

/**
 * index.html picks the theme before the first paint, because the default
 * follows the system and React mounts long after the page first draws: a
 * reader whose system is light saw the dark page and skeleton, then a flash.
 *
 * It cannot import `resolveTheme`, so it carries its own copy, and this runs
 * that copy against the real one for every stored preference and both system
 * answers. Anything it writes that React then writes differently is a flash.
 */

const script = (() => {
  const match = HTML.match(/<script>\s*(\/\/ theme-bootstrap:[\s\S]*?)<\/script>/)
  if (!match) throw new Error('index.html has no theme-bootstrap script')
  return match[1]!
})()

type Outcome = { theme: string | undefined; scheme: string | undefined; color: string | undefined }

function run(stored: string | null | 'throws', systemLight: boolean | 'missing'): Outcome {
  const attributes = new Map<string, string>()
  const meta = (name: string) => ({ name, content: '', setAttribute(key: string, value: string) { if (key === 'content') this.content = value } })
  const scheme = meta('color-scheme')
  const color = meta('theme-color')
  const document = {
    documentElement: { setAttribute: (key: string, value: string) => attributes.set(key, value) },
    querySelector: (selector: string) => (selector.includes('color-scheme') ? scheme : selector.includes('theme-color') ? color : null),
  }
  const localStorage = {
    getItem: (key: string) => {
      if (stored === 'throws') throw new Error('SecurityError')
      return key === ANALYSIS_SETTINGS_STORAGE_KEY ? stored : null
    },
  }
  const window = systemLight === 'missing'
    ? {}
    : { matchMedia: (query: string) => ({ matches: query === '(prefers-color-scheme: light)' && systemLight }) }
  new Function('window', 'document', 'localStorage', script)(window, document, localStorage)
  return { theme: attributes.get('data-theme'), scheme: scheme.content, color: color.content }
}

const expected = (preference: ThemePreference, systemLight: boolean): Outcome => {
  const theme = resolveTheme(preference, systemLight)
  return { theme, scheme: theme, color: THEME_COLORS[theme] }
}

describe('the theme bootstrap in index.html', () => {
  it('reads the settings key the app writes', () => {
    expect(script).toContain(`'${ANALYSIS_SETTINGS_STORAGE_KEY}'`)
  })

  it('draws what resolveTheme draws, for every stored preference and both system answers', () => {
    for (const preference of THEME_PREFERENCE_IDS) {
      for (const systemLight of [true, false]) {
        expect(run(JSON.stringify({ theme: preference }), systemLight), `${preference}, system light ${systemLight}`)
          .toEqual(expected(preference, systemLight))
      }
    }
  })

  it('follows the system on a first visit, as the app does', () => {
    expect(run(null, true)).toEqual(expected('system', true))
    expect(run(null, false)).toEqual(expected('system', false))
  })

  it('follows the system when the stored value is unknown, unreadable or refused', () => {
    for (const stored of [JSON.stringify({ theme: 'sepia' }), '{not json', 'null', 'throws'] as const) {
      expect(run(stored, true), String(stored)).toEqual(expected('system', true))
    }
  })

  it('draws dark when the browser cannot say what the system wants', () => {
    expect(run(null, 'missing')).toEqual(expected('system', false))
  })

  it('runs before anything is drawn: in the head, after the metas it sets, before the skeleton styles', () => {
    const at = HTML.indexOf('// theme-bootstrap:')
    expect(at).toBeGreaterThan(HTML.indexOf('<meta name="theme-color"'))
    expect(at).toBeLessThan(HTML.indexOf('<style>'))
    expect(at).toBeLessThan(HTML.indexOf('</head>'))
  })
})

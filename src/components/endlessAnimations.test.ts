import { describe, expect, it } from 'vitest'

const sheets = import.meta.glob('../**/*.css', { query: '?raw', import: 'default', eager: true }) as Record<string, string>
const css = Object.values(sheets).join('\n').replace(/\/\*[\s\S]*?\*\//g, '')

/** The properties a named animation changes. */
function animatedProperties(name: string): string[] {
  const start = css.indexOf(`@keyframes ${name} {`)
  if (start < 0) return []
  let depth = 0
  let end = css.indexOf('{', start)
  do {
    if (css[end] === '{') depth += 1
    if (css[end] === '}') depth -= 1
    end += 1
  } while (depth > 0 && end < css.length)
  return [...css.slice(start, end).matchAll(/([\w-]+)\s*:/g)].map(match => match[1]!)
}

/**
 * An endless animation runs for as long as an engine searches. On `left` or a
 * shadow it costs the page a layout or a repaint on every frame of that: the
 * progress bar was most of what the main thread did during analysis, on the
 * CPU and battery the engine needs. Transform and opacity run without it.
 */
describe('animations that never end', () => {
  const endless = [...css.matchAll(/animation:\s*([\w-]+)[^;]*\binfinite\b/g)].map(match => match[1]!)

  it('finds them', () => {
    expect(endless).toContain('analyzing-slide')
  })

  it.each([...new Set(endless)])('%s changes only transform and opacity', name => {
    const properties = animatedProperties(name)
    expect(properties.length).toBeGreaterThan(0)
    expect(properties.filter(property => property !== 'transform' && property !== 'opacity')).toEqual([])
  })
})

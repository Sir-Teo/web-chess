// Fails when the built stylesheets keep a vendor-prefixed property without
// its standard form.
//
// Vite 8 minifies CSS with Lightning CSS, which treats `backdrop-filter` and
// `-webkit-backdrop-filter` as one property and keeps the *last* of the two.
// Written standard-first, as App.css had them, every panel kept only the
// `-webkit-` form -- which Chromium and Firefox ignore -- so every frosted
// panel lost its blur in those browsers and nothing failed. Written
// prefixed-first, both survive. This reads the build, not the source, because
// the source was right and the output was not.
//
// Usage: node scripts/check-built-css.ts [distDir]   (after `vite build`)

import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

/**
 * Properties a browser that is not Safari reads only in their standard form,
 * so a rule that sets the prefixed one alone does nothing there. Not every
 * `-webkit-` property: `-webkit-line-clamp` and `-webkit-font-smoothing` are
 * the forms browsers actually read.
 */
export const NEEDS_STANDARD_FORM = [
  'backdrop-filter',
  'mask',
  'mask-image',
  'mask-size',
  'mask-position',
  'mask-repeat',
  'clip-path',
  'user-select',
  'background-clip',
  'box-decoration-break',
  'text-decoration',
] as const

export type MissingStandard = { property: string; rule: string }

/** Every declaration block that sets `-webkit-<property>` without `<property>`. */
export function prefixedWithoutStandard(css: string): MissingStandard[] {
  const found: MissingStandard[] = []
  // Declaration blocks hold no braces of their own, so the innermost `{...}`
  // is a rule's declarations whatever at-rules wrap it.
  for (const block of css.matchAll(/([^{}]*)\{([^{}]*)\}/g)) {
    const selector = block[1]!.trim()
    const declarations = block[2]!
    for (const property of NEEDS_STANDARD_FORM) {
      const prefixed = new RegExp(`(^|[;\\s])-webkit-${property}\\s*:`).test(declarations)
      const standard = new RegExp(`(^|[;\\s])${property}\\s*:`).test(declarations)
      if (prefixed && !standard) found.push({ property, rule: selector.slice(-80) })
    }
  }
  return found
}

function main() {
  const dist = process.argv[2] ?? 'dist'
  const assets = join(dist, 'assets')
  const files = readdirSync(assets).filter(name => name.endsWith('.css'))
  if (files.length === 0) {
    console.error(`check-built-css: no stylesheets in ${assets}`)
    process.exit(1)
  }
  const problems = files.flatMap(file =>
    prefixedWithoutStandard(readFileSync(join(assets, file), 'utf8')).map(item => ({ file, ...item })))
  for (const problem of problems) {
    console.error(`MISSING ${problem.file}: "${problem.rule}" sets -webkit-${problem.property} without ${problem.property}`)
  }
  if (problems.length) {
    console.error('\nWrite the -webkit- form before the standard one in the source: the minifier keeps the last of the two.')
    process.exit(1)
  }
  console.log(`ok   ${files.length} stylesheets keep the standard form of every prefixed property`)
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main()

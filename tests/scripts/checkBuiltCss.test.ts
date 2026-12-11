import { describe, expect, it } from 'vitest'
import { prefixedWithoutStandard } from '../../scripts/check-built-css.ts'

describe('prefixedWithoutStandard', () => {
  it('finds a rule that kept only the -webkit- form, as Vite 8 built App.css', () => {
    const built = '.panel-inner{background:var(--bg-panel);-webkit-backdrop-filter:blur(18px);display:flex}'
      + '@media (max-width:640px){.bottom{-webkit-backdrop-filter:blur(24px)}}'
    expect(prefixedWithoutStandard(built)).toEqual([
      { property: 'backdrop-filter', rule: '.panel-inner' },
      { property: 'backdrop-filter', rule: '.bottom' },
    ])
  })

  it('passes a rule that keeps both forms, in either order', () => {
    expect(prefixedWithoutStandard('.a{-webkit-backdrop-filter:blur(4px);backdrop-filter:blur(4px)}')).toEqual([])
    expect(prefixedWithoutStandard('.a{backdrop-filter:none;-webkit-backdrop-filter:none}')).toEqual([])
  })

  it('does not read one property as another', () => {
    // `mask-image` is not `mask`, and `-webkit-line-clamp` is the form browsers read.
    expect(prefixedWithoutStandard('.a{-webkit-mask-image:none;mask-image:none}')).toEqual([])
    expect(prefixedWithoutStandard('.a{-webkit-line-clamp:2;-webkit-box-orient:vertical}')).toEqual([])
    expect(prefixedWithoutStandard('.a{-webkit-mask-image:none;mask-size:cover}')).toEqual([{ property: 'mask-image', rule: '.a' }])
  })
})

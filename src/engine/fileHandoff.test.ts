import { describe, expect, it, vi } from 'vitest'
import { canUseShareSheet, shareOrFallBack } from './fileHandoff'

describe('shareOrFallBack', () => {
  const data = { title: 't', text: 'x' }

  it('falls back where there is no share sheet, or it cannot take the data', async () => {
    const fallback = vi.fn(() => 'downloaded' as const)
    expect(await shareOrFallBack(data, fallback, {})).toBe('downloaded')
    expect(await shareOrFallBack(data, fallback, { share: vi.fn(), canShare: () => false })).toBe('downloaded')
    expect(fallback).toHaveBeenCalledTimes(2)
  })

  it('shares, and treats a closed sheet as the reader changing their mind', async () => {
    const fallback = vi.fn(() => 'downloaded' as const)
    const share = vi.fn(async () => undefined)
    expect(await shareOrFallBack(data, fallback, { share, canShare: () => true })).toBe('shared')
    expect(share).toHaveBeenCalledWith(data)
    const closed = vi.fn(async () => { throw new DOMException('closed', 'AbortError') })
    expect(await shareOrFallBack(data, fallback, { share: closed })).toBe('cancelled')
    expect(fallback).not.toHaveBeenCalled()
  })

  it('falls back when the browser refuses the share', async () => {
    const fallback = vi.fn(() => 'downloaded' as const)
    const refused = vi.fn(async () => { throw new DOMException('no activation', 'NotAllowedError') })
    expect(await shareOrFallBack(data, fallback, { share: refused })).toBe('downloaded')
    expect(fallback).toHaveBeenCalledOnce()
  })
})

describe('canUseShareSheet', () => {
  it('needs navigator.share', () => {
    expect(canUseShareSheet({})).toBe(false)
    expect(canUseShareSheet({ share: async () => undefined })).toBe(true)
  })
})

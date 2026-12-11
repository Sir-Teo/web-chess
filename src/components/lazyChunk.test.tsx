import { Suspense, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { lazyChunk } from './lazyChunk'

const parts = {
  First: () => <p>first part</p>,
  Second: () => <p>second part</p>,
}

const render = (node: ReactNode) =>
  renderToStaticMarkup(<Suspense fallback={<p>loading</p>}>{node}</Suspense>)

describe('lazyChunk', () => {
  it('shows a part without suspending once its chunk has loaded', async () => {
    const load = vi.fn(async () => parts)
    const chunk = lazyChunk(load)
    const First = chunk.part(module => module.First)
    const Second = chunk.part(module => module.Second)

    expect(render(<First />)).toBe('<p>loading</p>')
    await chunk.load()
    // A part that has never rendered appears at once: no frame of fallback.
    expect(render(<Second />)).toBe('<p>second part</p>')
    // The part that asked first settles through its own promise.
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(render(<First />)).toBe('<p>first part</p>')
    expect(load).toHaveBeenCalledTimes(1)
  })

  it('fetches the chunk once however many parts ask for it', async () => {
    const load = vi.fn(async () => parts)
    const chunk = lazyChunk(load)
    await Promise.all([chunk.load(), chunk.load()])
    await chunk.load()
    expect(load).toHaveBeenCalledTimes(1)
  })

  it('tries again after a failed fetch', async () => {
    const load = vi.fn()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(parts)
    const chunk = lazyChunk<typeof parts>(load)
    await expect(chunk.load()).rejects.toThrow('offline')
    await expect(chunk.load()).resolves.toBe(parts)
    const Second = chunk.part(module => module.Second)
    expect(render(<Second />)).toBe('<p>second part</p>')
  })
})

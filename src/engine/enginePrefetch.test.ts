import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  engineFileUrls,
  PREFETCH_IDLE_TIMEOUT_MS,
  resetEnginePrefetch,
  scheduleEnginePrefetch,
  shouldPrefetchEngine,
  type EnginePrefetchEnvironment,
  type PrefetchConnection,
} from './enginePrefetch'
import { profileById } from './profiles'

/** A window that can be pressed, an idle queue that runs when told, and a recorded fetch. */
function fakeEnvironment(options: { connection?: PrefetchConnection; online?: boolean; fail?: boolean } = {}) {
  const target = new EventTarget()
  const idle: Array<{ handle: number; callback: () => void; timeout: number }> = []
  let nextHandle = 1
  const requests: Array<{ url: string; init: RequestInit }> = []
  const environment: EnginePrefetchEnvironment = {
    target,
    idle: {
      request: (callback, timeout) => {
        const handle = nextHandle++
        idle.push({ handle, callback, timeout })
        return handle
      },
      cancel: handle => {
        const index = idle.findIndex(entry => entry.handle === handle)
        if (index >= 0) idle.splice(index, 1)
      },
    },
    fetch: async (url, init) => {
      requests.push({ url, init })
      if (options.fail) return new Response('missing', { status: 404 })
      return new Response(new Uint8Array(64 * 1024))
    },
    connection: () => options.connection,
    online: () => options.online ?? true,
  }
  const runIdle = () => idle.splice(0).forEach(entry => entry.callback())
  return { environment, target, idle, requests, runIdle }
}

const press = (target: EventTarget, type = 'pointerdown') => target.dispatchEvent(new Event(type))
const settled = () => new Promise<boolean>(resolve => setTimeout(() => resolve(true), 0))

describe('engine prefetch', () => {
  afterEach(() => resetEnginePrefetch())

  it('names the loader and the WebAssembly of a local profile, and nothing from a CDN', () => {
    const urls = engineFileUrls(profileById('lite-single-local'))
    expect(urls).toHaveLength(2)
    expect(urls[0]).toMatch(/\/engine\/stockfish-\d+-lite-single-relaxed\.js\?v=[\d.]+&b=\w+$/)
    expect(urls[1]).toMatch(/\/engine\/stockfish-\d+-lite-single-relaxed\.wasm\?v=[\d.]+&b=\w+$/)
    expect(engineFileUrls(profileById('full-single-cdn'))).toEqual([])
  })

  it('spares a connection that asked to save data, a 2G one, and an offline one', () => {
    expect(shouldPrefetchEngine(undefined)).toBe(true)
    expect(shouldPrefetchEngine({ effectiveType: '4g' })).toBe(true)
    expect(shouldPrefetchEngine({ effectiveType: '3g' })).toBe(true)
    expect(shouldPrefetchEngine({ saveData: true, effectiveType: '4g' })).toBe(false)
    expect(shouldPrefetchEngine({ effectiveType: '2g' })).toBe(false)
    expect(shouldPrefetchEngine({ effectiveType: 'slow-2g' })).toBe(false)
    expect(shouldPrefetchEngine({ effectiveType: '4g' }, false)).toBe(false)
  })

  it('waits for the first press, then for idle time, and asks for low priority', async () => {
    const { environment, target, idle, requests, runIdle } = fakeEnvironment()
    const onSettled = vi.fn()
    scheduleEnginePrefetch(['https://example.test/a.js', 'https://example.test/a.wasm'], environment, onSettled)
    expect(idle).toHaveLength(0)
    press(target)
    expect(idle).toHaveLength(1)
    expect(idle[0]!.timeout).toBe(PREFETCH_IDLE_TIMEOUT_MS)
    expect(requests).toHaveLength(0)
    runIdle()
    expect(requests.map(request => request.url)).toEqual(['https://example.test/a.js', 'https://example.test/a.wasm'])
    expect(requests.every(request => request.init.priority === 'low' && request.init.credentials === 'same-origin')).toBe(true)
    await settled()
    expect(onSettled).toHaveBeenCalledWith(true)
  })

  it('counts a key as a first interaction, and stops listening after one', () => {
    const { environment, target, idle, runIdle } = fakeEnvironment()
    scheduleEnginePrefetch(['https://example.test/b.wasm'], environment)
    press(target, 'keydown')
    press(target, 'keydown')
    press(target, 'pointerdown')
    expect(idle).toHaveLength(1)
    runIdle()
    press(target, 'pointerdown')
    expect(idle).toHaveLength(0)
  })

  it('does not count a scroll or a pointer passing over', () => {
    const { environment, target, idle } = fakeEnvironment()
    scheduleEnginePrefetch(['https://example.test/c.wasm'], environment)
    press(target, 'scroll')
    press(target, 'pointermove')
    press(target, 'wheel')
    expect(idle).toHaveLength(0)
  })

  it('asks for each file once per page, however often it is scheduled', () => {
    const first = fakeEnvironment()
    scheduleEnginePrefetch(['https://example.test/d.js', 'https://example.test/d.wasm'], first.environment)
    press(first.target)
    first.runIdle()
    const second = fakeEnvironment()
    const cancel = scheduleEnginePrefetch(['https://example.test/d.js', 'https://example.test/d.wasm', 'https://example.test/e.wasm'], second.environment)
    press(second.target)
    second.runIdle()
    expect(first.requests.map(request => request.url)).toEqual(['https://example.test/d.js', 'https://example.test/d.wasm'])
    expect(second.requests.map(request => request.url)).toEqual(['https://example.test/e.wasm'])
    cancel()
  })

  it('downloads nothing once cancelled, before the press or before idle time', () => {
    const early = fakeEnvironment()
    scheduleEnginePrefetch(['https://example.test/f.wasm'], early.environment)()
    press(early.target)
    early.runIdle()
    expect(early.idle).toHaveLength(0)
    expect(early.requests).toHaveLength(0)

    const late = fakeEnvironment()
    const cancel = scheduleEnginePrefetch(['https://example.test/g.wasm'], late.environment)
    press(late.target)
    expect(late.idle).toHaveLength(1)
    cancel()
    expect(late.idle).toHaveLength(0)
    expect(late.requests).toHaveLength(0)
  })

  it('reads the connection when it would download, not when it was scheduled', () => {
    const connection: PrefetchConnection = { effectiveType: '4g' }
    const { environment, target, requests, runIdle } = fakeEnvironment({ connection })
    scheduleEnginePrefetch(['https://example.test/h.wasm'], environment)
    connection.saveData = true
    press(target)
    runIdle()
    expect(requests).toHaveLength(0)
  })

  it('says when a file did not come down, and does not try again behind the engine', async () => {
    const { environment, target, requests, runIdle } = fakeEnvironment({ fail: true })
    const onSettled = vi.fn()
    scheduleEnginePrefetch(['https://example.test/i.wasm'], environment, onSettled)
    press(target)
    runIdle()
    await settled()
    expect(onSettled).toHaveBeenCalledWith(false)
    const again = fakeEnvironment()
    scheduleEnginePrefetch(['https://example.test/i.wasm'], again.environment)
    press(again.target)
    again.runIdle()
    expect(again.requests).toHaveLength(0)
    expect(requests).toHaveLength(1)
  })
})

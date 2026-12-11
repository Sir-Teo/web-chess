import { lazy, type ComponentType } from 'react'

type LazyModule<P> = { default: ComponentType<P> }

/**
 * One on-demand chunk that holds several components, each shown through its
 * own `React.lazy` wrapper.
 *
 * A plain `lazy(() => import(...))` suspends on its first render even when
 * the chunk is already in memory, because a promise never settles
 * synchronously. A Suspense boundary that is already showing content then
 * hides it for a frame and shows its fallback: a flash of "Loading…" when a
 * part first appears, although nothing had to load. Once `load` has
 * finished, the wrappers here hand React a thenable that settles at once,
 * which React reads without suspending, so preloading the chunk in idle time
 * makes every later first mount of its parts synchronous.
 */
export function lazyChunk<M>(load: () => Promise<M>) {
  let loaded: { module: M } | undefined
  let pending: Promise<M> | undefined
  const fetchChunk = (): Promise<M> => {
    if (loaded) return Promise.resolve(loaded.module)
    pending ??= load().then(
      module => {
        loaded = { module }
        return module
      },
      (error: unknown) => {
        // Let a later call try again, for example once the network is back.
        pending = undefined
        throw error
      },
    )
    return pending
  }
  function part<P>(pick: (module: M) => ComponentType<P>) {
    return lazy((): Promise<LazyModule<P>> => {
      if (!loaded) return fetchChunk().then(module => ({ default: pick(module) }))
      const ready: LazyModule<P> = { default: pick(loaded.module) }
      // React reads the result of `then` before it decides to suspend.
      return { then: (resolve: (value: LazyModule<P>) => void) => resolve(ready) } as Promise<LazyModule<P>>
    })
  }
  return { load: fetchChunk, part }
}

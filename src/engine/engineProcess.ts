import type { EngineProfile } from './profiles'
import { createStockfishWorker } from './stockfishWorker'

/**
 * A Stockfish worker driven by promises rather than React state: send a
 * command, await the line that answers it. The review pool runs one per
 * worker, and practice runs one to judge an attempt.
 */
export type EngineProcess = {
  worker: Worker
  blobUrl?: string
  send: (command: string) => void
  /** Resolves on the next line matching `predicate`, or rejects on timeout. */
  await: (predicate: (line: string) => boolean, timeoutMs: number, label: string) => Promise<void>
  /** Every line since the last reset, for the search currently in flight. */
  lines: string[]
  terminate: () => void
}

export function createEngineProcess(profile: EngineProfile): EngineProcess {
  const created = createStockfishWorker(profile)
  const worker = created.worker
  const lines: string[] = []
  const waiters: Array<{
    predicate: (line: string) => boolean
    resolve: () => void
    fail: (error: Error) => void
  }> = []
  let failure: Error | null = null

  /**
   * A dead engine has to reach the waiters, not just the next caller to ask.
   * Nothing matches a predicate after a failure, so an outstanding wait would
   * otherwise sit until its own timeout -- up to 60s -- before `App` could fall
   * back to the shared engine.
   */
  const failWaiters = (error: Error) => {
    for (const waiter of waiters.splice(0)) waiter.fail(error)
  }

  worker.onmessage = (event: MessageEvent<unknown>) => {
    if (typeof event.data !== 'string') return
    for (const raw of event.data.split(/\r?\n/g)) {
      const line = raw.trim()
      if (!line) continue
      lines.push(line)
      if (line.startsWith('__BOOT_ERROR__:') || line.startsWith('info string CRITICAL ERROR')) {
        failure = new Error(line.replace('__BOOT_ERROR__:', '').trim() || 'Engine bootstrap failed.')
        failWaiters(failure)
        continue
      }
      for (let index = waiters.length - 1; index >= 0; index -= 1) {
        if (waiters[index]!.predicate(line)) {
          waiters.splice(index, 1)[0]!.resolve()
        }
      }
    }
  }
  // What the worker died of, when it says: a WebAssembly trap reads
  // "memory access out of bounds", which is what tells a crash that wants
  // fewer engines from any other (`engineCrash.ts`).
  worker.onerror = (event: Event) => {
    const said = 'message' in event && typeof event.message === 'string' ? event.message.trim() : ''
    failure = new Error(said || 'Engine worker error.')
    failWaiters(failure)
  }

  let terminated = false
  return {
    worker,
    blobUrl: created.blobUrl,
    lines,
    send: (command: string) => {
      if (!terminated) worker.postMessage(command)
    },
    await: (predicate, timeoutMs, label) =>
      new Promise<void>((resolve, reject) => {
        if (failure) { reject(failure); return }
        // A line that already arrived counts: `readyok` can land before the
        // caller gets to ask for it.
        if (lines.some(predicate)) { resolve(); return }
        const timer = setTimeout(() => {
          const index = waiters.findIndex(item => item.resolve === settle)
          if (index >= 0) waiters.splice(index, 1)
          reject(failure ?? new Error(`Timed out waiting for ${label}.`))
        }, timeoutMs)
        const settle = () => {
          clearTimeout(timer)
          resolve()
        }
        const fail = (error: Error) => {
          clearTimeout(timer)
          reject(error)
        }
        waiters.push({ predicate, resolve: settle, fail })
      }),
    terminate: () => {
      if (terminated) return
      terminated = true
      // Same reason as `failWaiters`, for the deliberate case: a cancelled
      // review must not leave `done` pending on a search that can no longer
      // answer. Every `cancel()` site clears `reviewPoolRunRef` first, so the
      // rejection this produces is discarded by the staleness guard rather
      // than mistaken for an engine giving out.
      failWaiters(failure ?? new Error('Engine terminated.'))
      try { worker.postMessage('quit') } catch { /* already gone */ }
      try { worker.terminate() } catch { /* already gone */ }
      if (created.blobUrl) URL.revokeObjectURL(created.blobUrl)
    },
  }
}

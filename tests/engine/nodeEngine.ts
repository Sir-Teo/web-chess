import { spawn } from 'node:child_process'
import { join } from 'node:path'
import type { EngineProcess } from '../../src/engine/engineProcess'

/** A build the `stockfish` package ships, e.g. `stockfish-19-lite-single.js`. */
export function shippedEngine(file: string): string {
  return join(process.cwd(), 'node_modules/stockfish/bin', file)
}

/** The app's `EngineProcess`, over a Node child process of a shipped build instead of a Worker. */
export function nodeEngineProcess(engine: string): EngineProcess {
  const child = spawn(process.execPath, [engine], { stdio: ['pipe', 'pipe', 'ignore'] })
  const lines: string[] = []
  const waiters: Array<{ predicate: (line: string) => boolean; resolve: () => void }> = []
  let pending = ''
  child.stdout.on('data', (chunk: Buffer) => {
    pending += chunk.toString()
    const complete = pending.split('\n')
    pending = complete.pop() ?? ''
    for (const raw of complete) {
      const line = raw.trim()
      if (!line) continue
      lines.push(line)
      for (let index = waiters.length - 1; index >= 0; index -= 1) {
        if (waiters[index]!.predicate(line)) waiters.splice(index, 1)[0]!.resolve()
      }
    }
  })
  return {
    worker: undefined as unknown as Worker,
    lines,
    send: command => { child.stdin.write(`${command}\n`) },
    await: (predicate, timeoutMs, label) =>
      new Promise<void>((resolve, reject) => {
        if (lines.some(predicate)) { resolve(); return }
        const timer = setTimeout(() => reject(new Error(`Timed out waiting for ${label}.`)), timeoutMs)
        waiters.push({ predicate, resolve: () => { clearTimeout(timer); resolve() } })
      }),
    terminate: () => { child.kill() },
  }
}

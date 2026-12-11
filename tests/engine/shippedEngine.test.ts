import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { withSearchCap } from '../../src/engine/searchCaps'
import { buildGoCommand } from '../../src/engine/uci'

/**
 * Regression tests that drive the shipped engine build under Node, not a fake,
 * for behaviour of the real binary that the app's own code has to work around.
 *
 * Stockfish 19 lite never completes depth 16 on STUCK_FEN (stockfish.js issue
 * #124), which is what hung reviews. The `movetime` ceiling the review now
 * sends has to end that search.
 */
const ENGINE = join(process.cwd(), 'node_modules/stockfish/bin/stockfish-19-lite-single.js')
const STUCK_FEN = '3r3k/pbq1rpp1/1p2pNnp/2p1P2Q/2BP2R1/2P4R/P4PPP/6K1 b - - 3 24'

describe.skipIf(!existsSync(ENGINE))('the shipped Stockfish 19 lite build', () => {
  it('answers a capped depth-16 search on a position whose depth target never completes', async () => {
    const capMs = 1_500
    const go = buildGoCommand('review', withSearchCap({ depth: 16 }, capMs))
    const engine = spawn(process.execPath, [ENGINE], { stdio: ['pipe', 'pipe', 'ignore'] })
    try {
      const started = Date.now()
      const bestMove = await new Promise<string>((resolve, reject) => {
        let pending = ''
        const timer = setTimeout(() => reject(new Error(`no bestmove within ${capMs + 8_000} ms of "${go}"`)), capMs + 8_000)
        engine.stdout.on('data', (chunk: Buffer) => {
          pending += chunk.toString()
          const lines = pending.split('\n')
          pending = lines.pop() ?? ''
          const found = lines.find(line => line.startsWith('bestmove '))
          if (found) { clearTimeout(timer); resolve(found) }
        })
        engine.on('error', error => { clearTimeout(timer); reject(error) })
        engine.stdin.write(`uci\nisready\nposition fen ${STUCK_FEN}\n${go}\n`)
      })
      expect(bestMove).toMatch(/^bestmove [a-h][1-8][a-h][1-8][qrbn]?\b/)
      expect(Date.now() - started).toBeLessThan(capMs + 8_000)
    } finally {
      engine.kill()
    }
  }, 30_000)
})

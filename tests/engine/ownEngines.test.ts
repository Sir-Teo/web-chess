import { spawn } from 'node:child_process'
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import builds from '../../scripts/engine/builds.json'
import { networkFromWasm } from '../../src/engine/engineNetwork'
import manifest from '../../src/engine/localStockfishBuild.json'
import { shippedEngine } from './nodeEngine'

/**
 * Our own engine builds (`scripts/engine`) stand in for the published ones on
 * the promise that no reading changes. This holds them to it: the same nodes,
 * depth, score and move, position by position. One count off means a different
 * search, however close the score.
 */
const POSITIONS = [
  'startpos moves e2e4 e7e5 g1f3 b8c6 f1b5 a7a6',
  'fen r1bq1rk1/pp2bppp/2n1pn2/3p4/2PP4/2N2N2/PP2BPPP/R1BQ1RK1 w - - 0 9',
  'fen 8/5pk1/4p1p1/3pP2p/1p1P1P1P/1P2K1P1/8/8 w - - 0 40',
  'fen r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1',
]
let folder: string

beforeAll(() => { folder = mkdtempSync(join(tmpdir(), 'own-engines-')) })
afterAll(() => { rmSync(folder, { recursive: true, force: true }) })

/** The project's files are ES modules to Node, and an engine is not one, so it runs from outside. */
function ownEngine(name: string): string {
  for (const extension of ['js', 'wasm']) {
    copyFileSync(`public/engine/stockfish-19-${name}.${extension}`, join(folder, `${name}.${extension}`))
  }
  return join(folder, `${name}.js`)
}

function readings(script: string, nodes: number): Promise<string[]> {
  const engine = spawn(process.execPath, [script], { stdio: ['pipe', 'pipe', 'inherit'] })
  return new Promise<string[]>((resolve, reject) => {
    const found: string[] = []
    let last = ''
    let pending = ''
    const ask = () => engine.stdin.write(`ucinewgame\nposition ${POSITIONS[found.length]}\ngo nodes ${nodes}\n`)
    engine.on('error', reject)
    engine.on('exit', code => reject(new Error(`${script} exited with ${code} after ${found.length} positions`)))
    engine.stdout.on('data', (chunk: Buffer) => {
      pending += chunk.toString()
      const lines = pending.split('\n')
      pending = lines.pop() ?? ''
      for (const line of lines) {
        if (line.startsWith('uciok')) ask()
        if (/^info depth .* nodes /.test(line)) last = line
        if (!line.startsWith('bestmove')) continue
        found.push([/ depth \d+/, / nodes \d+/, / score \w+ -?\d+/].map(part => part.exec(last)?.[0]).join('') + ' ' + line.split(' ')[1])
        if (found.length === POSITIONS.length) resolve(found)
        else ask()
      }
    })
    engine.stdin.write('uci\n')
  }).finally(() => { engine.removeAllListeners('exit'); engine.kill() })
}

describe.concurrent('our own engine builds', () => {
  it('search exactly what the published Lite engine searches', async () => {
    const [published, relaxed] = await Promise.all([
      shippedEngine('stockfish-19-lite-single.js'), ownEngine('lite-single-relaxed'),
    ].map(script => readings(script, 150_000)))
    expect(relaxed).toEqual(published)
  }, 60_000)

  it('search exactly what the published Full engine searches, on the network taken out of it', async () => {
    const { from, address, size } = manifest.fullNetwork
    writeFileSync(join(folder, 'network.nnue'), new Uint8Array(networkFromWasm(readFileSync(shippedEngine(from)), address, size)))
    ownEngine('single-relaxed')
    const script = join(folder, 'full.cjs')
    writeFileSync(script, `
      const bytes = require('fs').readFileSync(${JSON.stringify(join(folder, 'network.nnue'))})
      globalThis.stockfishNetwork = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length)
      const engine = require(${JSON.stringify(join(folder, 'single-relaxed.js'))})()
      require('readline').createInterface({ input: process.stdin }).on('line', line => engine.processCommand(line))
    `)
    const [published, own] = await Promise.all([shippedEngine('stockfish-19-single.js'), script].map(file => readings(file, 40_000)))
    expect(own).toEqual(published)
  }, 90_000)

  it('are built for relaxed SIMD, except the one every browser must run', () => {
    expect(Object.entries(builds.variants).filter(([, variant]) => !variant.relaxed).map(([name]) => name)).toEqual(['tables'])
  })
})

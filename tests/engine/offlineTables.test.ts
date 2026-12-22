import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { categoryOf, parseTableLine, tableResult } from '../../src/engine/offlineTables'
import { exactTablebaseMove } from '../../src/engine/tablebase'
import pack from '../../src/engine/tablePack.json'
import lichess from './lichessTables.json'

/**
 * The offline tables against Lichess's: `lichessTables.json` is what its
 * tablebase answered for these positions in December 2026. The prober is the
 * shipped build reading the shipped pack.
 */
function probe(fens: string[]): string[] {
  const folder = mkdtempSync(join(tmpdir(), 'tables-'))
  try {
    // The project's files are ES modules to Node, and the engine is not one.
    for (const kind of ['js', 'wasm']) copyFileSync(`public/engine/stockfish-19-tables.${kind}`, join(folder, `tables.${kind}`))
    writeFileSync(join(folder, 'run.cjs'), `
      const pack = ${JSON.stringify(pack.tables)}
      const bytes = require('fs').readFileSync(${JSON.stringify(resolve('public/tables', pack.file))})
      globalThis.stockfishNetwork = new ArrayBuffer(0)
      const engine = require('./tables.js')()
      let started = false, left = ${fens.length}
      engine.listener = line => {
        console.log(line)
        if (line.startsWith('info string tables end') && --left === 0) process.exit()
        if (started) return
        started = true
        setTimeout(() => {
          let at = 0
          for (const [name, size] of pack) { engine.FS.writeFile('/' + name, bytes.subarray(at, at + size)); at += size }
          engine.processCommand('setoption name SyzygyPath value /')
          for (const fen of ${JSON.stringify(fens)}) { engine.processCommand('position fen ' + fen); engine.processCommand('tables') }
        }, 10)
      }
    `)
    return execFileSync(process.execPath, [join(folder, 'run.cjs')], { encoding: 'utf8', timeout: 30_000 }).split('\n')
  } finally {
    rmSync(folder, { recursive: true, force: true })
  }
}

/** Some tables store distances in moves, not plies: one short of what it may be, which is what Lichess says. */
function expectDistance(ours: number, theirs: number, where: string) {
  expect(Math.sign(ours), where).toBe(Math.sign(theirs))
  expect(Math.abs(theirs) - Math.abs(ours), where).toBeGreaterThanOrEqual(0)
  expect(Math.abs(theirs) - Math.abs(ours), where).toBeLessThanOrEqual(1)
}

describe('offline endgame tables', () => {
  it('are the pack the manifest names', () => {
    const bytes = readFileSync(join('public/tables', pack.file))
    expect(bytes.length).toBe(pack.size)
    expect(createHash('sha256').update(bytes).digest('hex')).toBe(pack.sha256)
    expect(pack.tables.reduce((sum, [, size]) => sum + Number(size), 0)).toBe(pack.size)
  })

  it('agree with Lichess on the result, the distance and every move', () => {
    const answers: string[][] = [[]]
    for (const line of probe(lichess.map(position => position.fen))) {
      if (line.startsWith('info string tables end')) answers.push([])
      else answers.at(-1)!.push(line)
    }
    for (const [index, expected] of lichess.entries()) {
      const result = tableResult(expected.fen, answers[index]!.flatMap(line => parseTableLine(line) ?? []))!
      expect(result.category, expected.fen).toBe(expected.category)
      expectDistance(result.dtz!, expected.dtz, expected.fen)
      expect(result.moves.map(move => move.uci).sort()).toEqual(expected.moves.map(([uci]) => uci).sort())
      for (const [uci, category, dtz] of expected.moves) {
        const move = result.moves.find(item => item.uci === uci)!
        expect(move.category, `${expected.fen} ${uci}`).toBe(category)
        expectDistance(move.dtz!, Number(dtz), `${expected.fen} ${uci}`)
      }
      // The first move is the one the app plays.
      expect(result.moves[0]?.category, expected.fen).toBe(expected.moves[0]?.[1])
      if (result.moves.length && !result.category.startsWith('maybe')) expect(exactTablebaseMove(result)).toBe(result.moves[0]!.uci)
    }
  }, 40_000)

  it('leaves a position to Lichess when a table is missing', () => {
    expect(tableResult('8/8/3k4/8/8/3K4/2BN4/8 w - - 0 1', [{ move: 'position', wdl: null, dtz: null }])).toBeNull()
    expect(tableResult('8/8/3k4/8/8/3K4/2BN4/8 w - - 0 1', [{ move: 'position', wdl: 2, dtz: 30 }])).toBeNull()
  })

  it('counts the moves already made towards the fifty', () => {
    expect(categoryOf(2, 40, 50)).toBe('win')
    expect(categoryOf(2, 40, 60)).toBe('maybe-win')
    expect(categoryOf(2, 40, 61)).toBe('cursed-win')
    expect(categoryOf(-2, -40, 61)).toBe('blessed-loss')
    expect(categoryOf(1, 120, 0)).toBe('cursed-win')
    expect(categoryOf(0, 0, 90)).toBe('draw')
  })
})

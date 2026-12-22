import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { createHash } from 'node:crypto'
import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { humanMoves, loadHumanNet, readHumanNet } from '../../src/human/humanNet'
import { humanFile } from '../../src/human/humanModel'
import { HUMAN_LEVELS } from '../../src/human/humanSettings'
import readings from './onnxReadings.json'

/**
 * `onnxReadings.json` is what ONNX Runtime gives for the same weights, as
 * converted by lc0, on positions from Lichess games: promotions, castling, en
 * passant, both colours, and games too short to fill the history.
 */
const file = (level: number) => readFileSync(`public/human/maia-${level}.bin`)
const legal = (fen: string) => new Chess(fen).moves({ verbose: true }).map(move => move.lan)

describe('the human model', () => {
  it('ships the files the app checks downloads against', () => {
    for (const level of HUMAN_LEVELS) {
      const { size, sha256 } = humanFile(level)
      expect(file(level).length).toBe(size)
      expect(createHash('sha256').update(file(level)).digest('hex')).toBe(sha256)
    }
  })

  it.each([1100, 1500, 1900])('reads the %i network as ONNX Runtime does', async level => {
    const net = await loadHumanNet(gunzipSync(file(level)))
    expect(net.kernel, 'the WebAssembly loop').toBeDefined()
    const expected = readings.filter(reading => reading.level === level)
    expect(expected).toHaveLength(8)
    for (const { fens, chances } of expected) {
      const moves = humanMoves(net, fens, legal(fens.at(-1)!))
      const known = chances as unknown as Record<string, number>
      expect(moves.map(move => move.uci).sort()).toEqual(Object.keys(known).sort())
      for (const { uci, chance } of moves) expect(Math.abs(chance - known[uci]!), `${fens.at(-1)} ${uci}`).toBeLessThan(0.0002)
      expect(moves.reduce((sum, move) => sum + move.chance, 0)).toBeCloseTo(1, 6)
    }
  })

  it('gives the same answers without WebAssembly', () => {
    const net = readHumanNet(gunzipSync(file(1500)))
    expect(net.kernel).toBeUndefined()
    const { fens, chances } = readings.find(reading => reading.level === 1500)!
    for (const { uci, chance } of humanMoves(net, fens, legal(fens.at(-1)!))) {
      expect(Math.abs(chance - (chances as unknown as Record<string, number>)[uci]!)).toBeLessThan(0.0002)
    }
  })

  it('refuses a file that is cut short', () => {
    const bytes = gunzipSync(file(1100))
    expect(() => readHumanNet(bytes.subarray(0, bytes.length - 1000))).toThrow()
  })
})

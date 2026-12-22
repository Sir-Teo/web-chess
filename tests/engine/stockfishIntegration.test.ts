import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { DEFAULT_POSITION } from 'chess.js'
import { describe, expect, it, vi } from 'vitest'
import { nativeClockCommand } from '../../src/hooks/useAiPlayer'
import { engineLabCommandBlockMessage, engineLabCommandSafetyMessage } from '../../src/engine/labCommands'
import { validateFenForAnalysis } from '../../src/engine/fen'
import { buildGoCommand } from '../../src/engine/uci'
import { exactTablebaseMove, type TablebaseResult } from '../../src/engine/tablebase'
import { profileById } from '../../src/engine/profiles'
import { planReviewPool } from '../../src/engine/reviewPool'
import { createReviewSession, recordReviewResult, snapshotReviewSession } from '../../src/engine/reviewSession'
import { requireNetwork } from '../../src/engine/enginePreferences'
import { verifyAsset } from '../../src/engine/installedEngine'
import { chess960Start, command960, move960, position960 } from '../../src/engine/chess960'
import { summarizeReviewSearch } from '../../src/engine/reviewSearchSummary'
import manifest from '../../src/engine/localStockfishBuild.json'
import ownBuilds from '../../scripts/engine/builds.json'
import cases from './perft19.json'

describe('Stockfish 19 input boundaries', () => {
  const root = '4k3/8/8/8/8/8/8/4K3 w - - '
  it('accepts the maximum counters and rejects engine-fatal positions in normal and Lab input', () => {
    expect(validateFenForAnalysis(root + '32767 100000').ok).toBe(true)
    for (const fen of [root + '32768 1', root + '0 100001',
      '4k3/8/8/8/8/P7/PPPPPPPP/4K3 w - - 0 1',
      '4k3/8/8/8/8/8/PPPPPPPP/QQ2K3 w - - 0 1',
      '4k3/pppppppp/pp6/8/8/8/8/4K3 b - - 0 1']) {
      expect(validateFenForAnalysis(fen).ok).toBe(false)
      expect(engineLabCommandBlockMessage('position fen ' + fen)).toBeTruthy()
    }
    expect(engineLabCommandBlockMessage('position startpos moves e2e4 e7e5 e4e6')).toMatch(/Illegal/)
    expect(engineLabCommandBlockMessage('position startpos moves e2e4 c7c5')).toBeNull()
    expect(engineLabCommandBlockMessage('setoption name evalfile value anything')).toMatch(/embedded/)
  })
  it('retains simultaneous search limits and requires both clocks for a time-only search', () => {
    expect(buildGoCommand('mate', { nodes: 500, depth: 8, movetime: 250 })).toBe('go mate 5 depth 8 movetime 250 nodes 500')
    expect(engineLabCommandSafetyMessage('go btime 3000')).toBeTruthy()
    expect(engineLabCommandSafetyMessage('go wtime 2000 btime 3000')).toBeNull()
    const clock = { remainingMs: 5000, whiteMs: 5000, blackMs: 7000, incrementMs: 2000 }
    expect(nativeClockCommand(DEFAULT_POSITION, clock, 50)).toBe('go wtime 4650 btime 7000 winc 2000 binc 2000')
    expect(nativeClockCommand(DEFAULT_POSITION, { ...clock, remainingMs: 500 }, 0)).toBeNull()
  })
  it('requires matching exact results for a legal tablebase move', () => {
    const hit: TablebaseResult = { fen: '4k3/8/8/8/8/8/8/3QK3 w - - 0 1', category: 'win',
      moves: [{ san: 'Qd4', uci: 'd1d4', category: 'loss' }], checkmate: false,
      stalemate: false, insufficientMaterial: false, fetchedAt: 0 }
    expect(exactTablebaseMove(hit)).toBe('d1d4')
    expect(exactTablebaseMove({ ...hit, category: 'draw' })).toBeNull()
    expect(exactTablebaseMove({ ...hit, category: 'maybe-win' })).toBeNull()
    hit.moves[0].uci = 'd1c7'
    expect(exactTablebaseMove(hit)).toBeNull()
  })
})

describe('engine integrity and reviews', () => {
  it('matches the installed package, manifest and each bundled Lite asset byte for byte', async () => {
    for (const [file, info] of Object.entries(manifest.assets)) {
      // Our own builds are not in the package: `scripts/engine/build.js` made them.
      const own = Object.values(ownBuilds.variants).some(variant => file in variant.files)
      const data = readFileSync((own ? 'public/engine/' : 'node_modules/stockfish/bin/') + file)
      expect(data.byteLength).toBe(info.size)
      expect(createHash('sha256').update(data).digest('hex')).toBe(info.sha256)
      if (own || file.includes('-lite')) {
        const bytes = new Uint8Array(readFileSync('public/engine/' + file))
        await verifyAsset(file, bytes.buffer)
        bytes[0] ^= 1
        await expect(verifyAsset(file, bytes.buffer)).rejects.toThrow(/checksum/)
      }
    }
  })
  it('prevents new external requests in local-only mode', () => {
    vi.stubGlobal('localStorage', { getItem: () => 'full,private' })
    try { expect(requireNetwork).toThrow(/Local-only/) } finally { vi.unstubAllGlobals() }
  })
  it('keeps Full to one review worker even on high-core devices', () => {
    expect(planReviewPool({ profile: profileById('full-multi-cdn'), queueLength: 100,
      capabilities: { isMobile: false, hardwareConcurrency: 32, sharedArrayBuffer: true, crossOriginIsolated: true },
      threadBudget: 16, maxWorkers: 6 }).workers).toBe(1)
  })
  it('records shallow readings separately and keeps the network for accepted results', () => {
    const engine = { name: 'Stockfish 19 WASM', version: manifest.version, profile: 'full-single-cdn' }
    const session = createReviewSession([{ id: 'root', fen: DEFAULT_POSITION, uci: '' }], DEFAULT_POSITION,
      { engine, depth: 14, showWdl: true, hashMb: 16 }, new Map(), null)
    const reading = { engine, network: manifest.fullNet, cp: 32, depth: 10, time: 10000 }
    expect(recordReviewResult(session, DEFAULT_POSITION, reading)).toBe(false)
    expect(snapshotReviewSession(session).incomplete).toEqual([{ fen: DEFAULT_POSITION, reading }])
    expect(session.evaluations.size).toBe(0)
    expect(recordReviewResult(session, DEFAULT_POSITION, { ...reading, depth: 14 })).toBe(true)
    expect(snapshotReviewSession(session).incomplete).toBeUndefined()
    expect(summarizeReviewSearch([...session.evaluations.values()])?.net).toBe(manifest.fullNet)
  })
})

describe('Chess960 board', () => {
  it('generates all numbered starting arrays exactly once', () => {
    const starts = Array.from({ length: 960 }, (_, i) => chess960Start(i))
    expect(new Set(starts).size).toBe(960)
    expect(starts[518]).toBe(DEFAULT_POSITION.replace('KQkq', 'HAha'))
    for (const fen of starts) {
      const row = fen.split(' ')[0].split('/')[7]
      expect(row).toMatch(/R.*K.*R/)
      expect((row.lastIndexOf('B') - row.indexOf('B')) % 2).toBe(1)
    }
  })
  it.each(cases.filter(item => item.chess960))('matches native perft $depth for $position', item => {
    expect(position960(item.position.slice(4)).perft(item.depth)).toBe(item.nodes)
  })
  it('round trips stationary-king castling through PGN and sends king-to-rook UCI', () => {
    const fen = '4k3/8/8/8/8/8/8/6KR w H - 0 1'
    const game = position960(fen)
    expect(move960(game.move('O-O'))).toBe('g1h1')
    const again = position960(game.pgn())
    expect(again.fen()).toContain('5RK1 b')
    expect(command960(again)).toBe('position fen ' + fen + ' moves g1h1')
    expect(() => position960(fen.replace(' H ', ' A '))).toThrow()
    expect(() => position960(fen + '\ngo infinite')).toThrow()
    expect(position960('4k3/8/8/8/8/8/8/4R1K1 b - - 1 1').inCheck()).toBe(true)
  })
})

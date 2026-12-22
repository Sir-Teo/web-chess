import { Chess } from 'chess.js'
import { createStorageError, readVerified, storeVerified } from './offlineStore'
import { ownEngine } from './engineFiles'
import { assetFor } from './installedEngine'
import pack from './tablePack.json'
import type { TablebaseCategory, TablebaseMove, TablebaseResult } from './tablebase'

/**
 * Exact endgames without a connection: every ending of up to four pieces, from
 * the Syzygy tables, in 4.3 MB.
 *
 * The tables are read by Stockfish's own prober, in a build that has nothing
 * else to do (`scripts/engine`, "tables"): it is handed the files, and its
 * `tables` command says for the position and after each legal move who wins
 * (WDL) and how far off the next capture or pawn move is (DTZ). Everything
 * else here is turning that into the answer Lichess's tablebase gives, so
 * that the rest of the app cannot tell the two apart.
 */
export const TABLE_CACHE = 'webchess-tables-v1'
export const TABLE_PACK_URL = `${import.meta.env.BASE_URL}tables/${pack.file}?v=${pack.sha256.slice(0, 12)}`
/** The prober is let go after a minute without a question. */
const IDLE_MS = 60_000
const ANSWER_MS = 10_000

function files() {
  const { script, wasm } = ownEngine('tables')
  return [
    { url: wasm, ...assetFor(wasm) },
    { url: script, ...assetFor(script) },
    { url: TABLE_PACK_URL, size: pack.size, sha256: pack.sha256 },
  ]
}
export const OFFLINE_TABLES_BYTES = files().reduce((sum, file) => sum + file.size, 0)

export async function tablesInstalled(): Promise<boolean> {
  if (typeof caches === 'undefined') return false
  const cache = await caches.open(TABLE_CACHE)
  return (await Promise.all(files().map(file => cache.match(file.url)))).every(Boolean)
}

export async function installTables(signal: AbortSignal, progress: (percent: number) => void): Promise<void> {
  let done = 0
  try {
    for (const file of files()) {
      await storeVerified(TABLE_CACHE, file, signal, bytes => progress(Math.floor(100 * (done + bytes) / OFFLINE_TABLES_BYTES)))
      done += file.size
    }
  } catch (error) {
    await removeTables()
    throw createStorageError(error)
  }
}

export async function removeTables(): Promise<void> {
  stopProber()
  await caches.delete(TABLE_CACHE)
}

export type TableProbe = { move: string; wdl: number | null; dtz: number | null }

/** One of the prober's `info string tables` lines, or null for any other line. */
export function parseTableLine(line: string): TableProbe | null {
  const match = /^info string tables (position|[a-h][1-8][a-h][1-8][qrbn]?) (-?\d+|\?) (-?\d+|\?)$/.exec(line.trim())
  if (!match) return null
  const number = (text: string) => text === '?' ? null : Number(text)
  return { move: match[1]!, wdl: number(match[2]!), dtz: number(match[3]!) }
}

/**
 * The table's verdict with the fifty-move count so far. The tables answer for
 * a fresh count: a win further off than what is left of the fifty moves is a
 * draw if the other side claims it. DTZ may be one short, so a win that comes
 * out exactly on the limit is only "maybe".
 */
export function categoryOf(wdl: number, dtz: number, halfmoves: number): TablebaseCategory {
  if (wdl === 0) return 'draw'
  const needed = Math.abs(dtz) + halfmoves
  if (Math.abs(wdl) === 1 || needed > 100) return wdl > 0 ? 'cursed-win' : 'blessed-loss'
  if (needed === 100 && halfmoves > 0) return wdl > 0 ? 'maybe-win' : 'maybe-loss'
  return wdl > 0 ? 'win' : 'loss'
}

/** Best for the player first: a move is judged by what it leaves the opponent. */
const ORDER: TablebaseCategory[] = ['loss', 'maybe-loss', 'blessed-loss', 'draw', 'cursed-win', 'maybe-win', 'win']

/** The prober's lines as the answer Lichess would give, or null when a table was missing. */
export function tableResult(fen: string, probes: readonly TableProbe[]): TablebaseResult | null {
  const chess = new Chess(fen)
  const root = probes.find(probe => probe.move === 'position')
  if (!root || root.wdl === null || root.dtz === null) return null
  const halfmoves = Number(fen.split(' ')[4]) || 0
  const byMove = new Map(probes.map(probe => [probe.move, probe]))
  const moves: TablebaseMove[] = []
  for (const move of chess.moves({ verbose: true })) {
    const probe = byMove.get(move.lan)
    if (!probe || probe.wdl === null || probe.dtz === null) return null
    const zeroing = move.piece === 'p' || Boolean(move.captured)
    const after = new Chess(move.after)
    const checkmate = after.isCheckmate()
    moves.push({
      uci: move.lan, san: move.san, zeroing, checkmate, stalemate: after.isStalemate(),
      category: checkmate ? 'loss' : categoryOf(probe.wdl, probe.dtz, zeroing ? 0 : halfmoves + 1),
      dtz: checkmate ? -1 : probe.dtz,
    })
  }
  moves.sort((a, b) => {
    const rank = ORDER.indexOf(a.category) - ORDER.indexOf(b.category)
    if (rank) return rank
    if (a.checkmate !== b.checkmate) return a.checkmate ? -1 : 1
    if (a.category === 'draw') return 0
    // Winning, the next capture or pawn move as soon as possible; losing, as late.
    const winning = ORDER.indexOf(a.category) < 3 ? 1 : -1
    if (a.zeroing !== b.zeroing) return a.zeroing ? -winning : winning
    return (Math.abs(a.dtz!) - Math.abs(b.dtz!)) * winning
  })
  const checkmate = chess.isCheckmate()
  return {
    fen, category: checkmate ? 'loss' : categoryOf(root.wdl, root.dtz, halfmoves), dtz: checkmate ? -1 : root.dtz,
    checkmate, stalemate: chess.isStalemate(), insufficientMaterial: chess.isInsufficientMaterial(),
    moves, fetchedAt: Date.now(),
  }
}

type Prober = { ask: (fen: string) => Promise<TableProbe[]>; stop: () => void }
let prober: Promise<Prober> | null = null
let idle: ReturnType<typeof setTimeout> | undefined

function stopProber() {
  clearTimeout(idle)
  void prober?.then(({ stop }) => stop(), () => {})
  prober = null
}

const BOOTSTRAP = (script: string) => `
self.window = self;
self.stockfishNetwork = new ArrayBuffer(0);
const wasm = new Promise(resolve => self.addEventListener('message', event => {
  event.stopImmediatePropagation();
  resolve(new Response(event.data, {headers: {'Content-Type': 'application/wasm'}}));
}, {once: true}));
self.fetch = () => wasm;
importScripts(${JSON.stringify(script)});
`

async function startProber(): Promise<Prober> {
  const [wasm, script, tables] = await Promise.all(files().map(file => readVerified(TABLE_CACHE, file)))
  const scriptUrl = URL.createObjectURL(new Blob([script!], { type: 'text/javascript' }))
  const bootUrl = URL.createObjectURL(new Blob([BOOTSTRAP(scriptUrl)], { type: 'text/javascript' }))
  const worker = new Worker(bootUrl)
  const stop = () => {
    worker.terminate()
    URL.revokeObjectURL(scriptUrl)
    URL.revokeObjectURL(bootUrl)
  }
  let heard: (line: string) => void = () => {}
  let failed: (error: Error) => void = () => {}
  worker.onmessage = event => { if (typeof event.data === 'string') for (const line of event.data.split('\n')) heard(line) }
  worker.onerror = event => { failed(new Error(event.message || 'The endgame tables could not be read.')) }
  /** Send, and gather lines until one ends the answer. */
  const exchange = (send: () => void, ends: (line: string) => boolean) => new Promise<string[]>((resolve, reject) => {
    const lines: string[] = []
    const timer = setTimeout(() => reject(new Error('The endgame tables did not answer.')), ANSWER_MS)
    failed = error => { clearTimeout(timer); reject(error) }
    heard = line => {
      lines.push(line)
      if (ends(line)) { clearTimeout(timer); resolve(lines) }
    }
    send()
  })
  try {
    // The engine introduces itself once its file system is there to be written to.
    await exchange(() => worker.postMessage(wasm, [wasm!]), line => line.startsWith('Stockfish'))
    await exchange(() => {
      let at = 0
      for (const [name, size] of pack.tables as Array<[string, number]>) {
        worker.postMessage({ tableFile: name, bytes: tables!.slice(at, at + size) })
        at += size
      }
      worker.postMessage('setoption name SyzygyPath value /')
    }, line => /Found 35 WDL and 35 DTZ/.test(line))
  } catch (error) {
    stop()
    throw error
  }
  let queue: Promise<unknown> = Promise.resolve()
  return {
    stop,
    ask: fen => {
      const answer = queue.then(() => exchange(() => {
        worker.postMessage(`position fen ${fen}`)
        worker.postMessage('tables')
      }, line => line.startsWith('info string tables end')))
      queue = answer.catch(() => {})
      return answer.then(lines => lines.flatMap(line => parseTableLine(line) ?? []))
    },
  }
}

/** The exact answer for a position of up to four pieces, or null when the tables are not installed. */
export async function probeTables(fen: string): Promise<TablebaseResult | null> {
  if (!prober && !(await tablesInstalled())) return null
  prober ??= startProber()
  clearTimeout(idle)
  idle = setTimeout(stopProber, IDLE_MS)
  try {
    return tableResult(fen, await (await prober).ask(fen))
  } catch (error) {
    stopProber()
    throw error
  }
}

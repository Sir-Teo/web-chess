import { createStorageError, readVerified, storeVerified, type StoredFile } from '../engine/offlineStore'
import { HUMAN_HISTORY, type HumanMove } from './humanNet'
import { HUMAN_LEVELS, readHumanSettings, setHumanSettings, type HumanLevel } from './humanSettings'
import type { HumanAnswer, HumanRequest } from './humanWorker'

/**
 * The optional human model: which move a person of a given rating would play.
 *
 * Stockfish says what is best and has no idea what is hard. Maia was trained
 * on millions of Lichess games to predict the move that was played, so it can
 * say how many players at a level would go wrong where you did. The app uses
 * it for that and nothing else: grades, accuracy and best moves stay the
 * engine's.
 *
 * It is downloaded only when asked for, kept in Cache Storage, checked each
 * time it is read, and run in a worker that is let go when idle.
 */
const CACHE = 'webchess-human-v1'
const IDLE_MS = 60_000
const ANSWER_MS = 15_000

const FILES: Record<HumanLevel, { size: number; sha256: string }> = {
  1100: { size: 1313193, sha256: 'e1cf1cd0c96b8a4fa6a275f4b9fd54ed1ffebf9fe44641b9fceded310e9619c4' },
  1300: { size: 1244431, sha256: '36195f87bf4761834baa0bf87472b18509a7261a9d7d6f1a8443261369a733f2' },
  1500: { size: 1258199, sha256: '35ab6f20421d59e1df3b17c5a5016947af4c6761368ef84044a9a9c7619a9a00' },
  1700: { size: 1313415, sha256: 'd277eacd792d340a30abb464dc65127254e65cac57abca17facc469889b96478' },
  1900: { size: 1262607, sha256: 'e2f565f42d7cd9f122557e6dc4eb84e5bbaedceda1d404dc485d3611c7c97a12' },
}

/** The authors' gzip files under another name: a server tells the browser to unpack a `.gz`. */
export function humanFile(level: HumanLevel): StoredFile {
  const { size, sha256 } = FILES[level]
  return { url: `${import.meta.env.BASE_URL}human/maia-${level}.bin?v=${sha256.slice(0, 12)}`, size, sha256 }
}

export const HUMAN_MODEL_BYTES = HUMAN_LEVELS.reduce((sum, level) => sum + FILES[level].size, 0)

export async function humanInstalled(): Promise<boolean> {
  if (typeof caches === 'undefined' || typeof Worker === 'undefined') return false
  const cache = await caches.open(CACHE)
  return (await Promise.all(HUMAN_LEVELS.map(level => cache.match(humanFile(level).url)))).every(Boolean)
}

export async function installHuman(signal: AbortSignal, progress: (percent: number) => void): Promise<void> {
  let done = 0
  try {
    for (const level of HUMAN_LEVELS) {
      const file = humanFile(level)
      await storeVerified(CACHE, file, signal, bytes => progress(Math.floor(100 * (done + bytes) / HUMAN_MODEL_BYTES)))
      done += file.size
    }
  } catch (error) {
    await removeHuman()
    throw createStorageError(error)
  }
}

export async function removeHuman(): Promise<void> {
  stop(new Error('The human model was removed.'))
  answers.clear()
  setHumanSettings({ ...readHumanSettings(), opponent: false })
  await caches.delete(CACHE)
}

type Waiting = { resolve: (moves: HumanMove[]) => void; reject: (error: Error) => void; timer: ReturnType<typeof setTimeout> }
let worker: Worker | null = null
let idle: ReturnType<typeof setTimeout> | undefined
let nextId = 0
const waiting = new Map<number, Waiting>()
const nets = new Map<HumanLevel, Promise<void>>()
/** What was asked already: stepping back and forth through a review asks the same positions. */
const answers = new Map<string, Promise<HumanMove[]>>()
const ANSWERS_KEPT = 2000

function stop(error: Error) {
  clearTimeout(idle)
  worker?.terminate()
  worker = null
  nets.clear()
  for (const { reject, timer } of waiting.values()) { clearTimeout(timer); reject(error) }
  waiting.clear()
}

function start(): Worker {
  if (worker) return worker
  const created = new Worker(new URL('./humanWorker.ts', import.meta.url), { type: 'module' })
  worker = created
  created.addEventListener('message', (event: MessageEvent<HumanAnswer>) => {
    const { id, moves, error } = event.data
    const request = waiting.get(id)
    if (!request) return
    waiting.delete(id)
    clearTimeout(request.timer)
    if (moves) request.resolve(moves)
    else request.reject(new Error(error))
    if (!waiting.size) idle = setTimeout(() => stop(new Error('Idle.')), IDLE_MS)
  })
  created.addEventListener('error', () => { if (worker === created) stop(new Error('The human model could not start.')) })
  return created
}

async function ask(level: HumanLevel, fens: string[]): Promise<HumanMove[]> {
  clearTimeout(idle)
  const target = start()
  let net = nets.get(level)
  if (!net) {
    net = readVerified(CACHE, humanFile(level)).then(file => {
      target.postMessage({ type: 'net', level, file } satisfies HumanRequest, [file])
    })
    nets.set(level, net)
  }
  try { await net } catch (error) { nets.delete(level); throw error }
  if (worker !== target) throw new Error('The human model was stopped.')
  return new Promise((resolve, reject) => {
    const id = nextId++
    const timer = setTimeout(() => stop(new Error('The human model did not answer.')), ANSWER_MS)
    waiting.set(id, { resolve, reject, timer })
    target.postMessage({ type: 'ask', id, level, fens } satisfies HumanRequest)
  })
}

/**
 * How likely each legal move is at a rating, most likely first. `fens` is the
 * game up to and including the position; the model reads the last eight.
 */
export function predictHuman(level: HumanLevel, fens: readonly string[]): Promise<HumanMove[]> {
  const history = fens.slice(-HUMAN_HISTORY)
  const key = `${level}|${history.join('|')}`
  const known = answers.get(key)
  if (known) return known
  const answer = ask(level, history)
  answers.set(key, answer)
  answer.catch(() => { if (answers.get(key) === answer) answers.delete(key) })
  if (answers.size > ANSWERS_KEPT) answers.delete(answers.keys().next().value!)
  return answer
}

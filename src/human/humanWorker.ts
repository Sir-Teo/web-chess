import { Chess } from 'chess.js'
import { humanMoves, loadHumanNet, type HumanMove, type HumanNet } from './humanNet'

/** Evaluates the human model off the page's thread. See `humanModel.ts`. */

export type HumanRequest =
  | { type: 'net'; level: number; file: ArrayBuffer }
  /** `fens` is the game up to the position, oldest first. */
  | { type: 'ask'; id: number; level: number; fens: string[] }
export type HumanAnswer = { id: number; moves?: HumanMove[]; error?: string }

const nets = new Map<number, Promise<HumanNet>>()

async function unpack(file: ArrayBuffer): Promise<HumanNet> {
  const stream = new Response(file).body!.pipeThrough(new DecompressionStream('gzip'))
  return loadHumanNet(new Uint8Array(await new Response(stream).arrayBuffer()))
}

async function answer(level: number, fens: string[]): Promise<HumanMove[]> {
  const net = await nets.get(level)
  if (!net) throw new Error('The human model for this rating is not loaded.')
  return humanMoves(net, fens, new Chess(fens.at(-1)!).moves({ verbose: true }).map(move => move.lan))
}

self.addEventListener('message', (event: MessageEvent<HumanRequest>) => {
  const request = event.data
  if (request.type === 'net') {
    const net = unpack(request.file)
    // Reported by the question that needs it, not as an unhandled rejection.
    net.catch(() => {})
    nets.set(request.level, net)
    return
  }
  answer(request.level, request.fens).then(
    moves => self.postMessage({ id: request.id, moves } satisfies HumanAnswer),
    (error: unknown) => self.postMessage({
      id: request.id, error: error instanceof Error ? error.message : 'The human model failed.',
    } satisfies HumanAnswer),
  )
})

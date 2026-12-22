/**
 * Maia, the network that predicts what a person of a given rating plays.
 *
 * The weights are CSSLab's own files, unmodified (`public/human/source.txt`),
 * one per rating, about 1.3 MB each. The network is small -- six residual
 * blocks of 64 channels -- so it is evaluated here in plain TypeScript: an
 * ONNX runtime would be ten times the size of the weights. Its one hot loop
 * has a WebAssembly version (`convolve.c`, under a kilobyte) that takes a
 * position from about 80 ms to under 10; the TypeScript one gives the same
 * answers where that will not start.
 *
 * `tests/human/humanNet.test.ts` holds the output to ONNX Runtime's reading
 * of the same weights.
 */

import { CONVOLVE_KERNEL } from './convolveKernel'

const SQUARES = 64
const CHANNELS = 64
const INPUT_PLANES = 112
const POLICY_PLANES = 80
/** Planes per remembered position: twelve piece kinds and "seen before". */
const BOARD_PLANES = 13
/** The network looks at the position and up to seven before it. */
export const HUMAN_HISTORY = 8
const START_BOARD = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR'

/** `weightsAt` and `biasAt` are where a net with a kernel keeps them in its memory. */
type Conv = { weights: Float32Array; bias: Float32Array; inputs: number; outputs: number; weightsAt?: number; biasAt?: number }
type Block = { first: Conv; second: Conv; squeeze: [Float32Array, Float32Array, Float32Array, Float32Array] }
type Kernel = {
  floats: Float32Array
  integers: Int32Array
  boardAt: number
  liveAt: number
  outputAt: number
  convolve: (...args: number[]) => void
}
export type HumanNet = { input: Conv; blocks: Block[]; policyHidden: Conv; policy: Conv; kernel?: Kernel }

type Field = { id: number; wire: number; value: number | Uint8Array }

/** The fields of one protobuf message. Throws on a file that is cut short. */
function fields(bytes: Uint8Array): Field[] {
  const found: Field[] = []
  let at = 0
  const varint = () => {
    let result = 0
    let scale = 1
    for (;;) {
      if (at >= bytes.length) throw new Error('The human model file is damaged.')
      const byte = bytes[at++]!
      result += (byte & 127) * scale
      if (byte < 128) return result
      scale *= 128
    }
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  while (at < bytes.length) {
    const tag = varint()
    const id = Math.floor(tag / 8)
    const wire = tag % 8
    if (wire === 0) found.push({ id, wire, value: varint() })
    else if (wire === 5) { found.push({ id, wire, value: view.getFloat32(at, true) }); at += 4 }
    else if (wire === 1) at += 8
    else if (wire === 2) {
      const length = varint()
      if (at + length > bytes.length) throw new Error('The human model file is damaged.')
      found.push({ id, wire, value: bytes.subarray(at, at + length) })
      at += length
    } else throw new Error('The human model file is damaged.')
  }
  return found
}

const all = (message: Field[], id: number) =>
  message.filter(field => field.id === id && field.value instanceof Uint8Array).map(field => fields(field.value as Uint8Array))
function one(message: Field[], id: number): Field[] {
  const found = all(message, id)[0]
  if (!found) throw new Error('The human model file is not one this app can read.')
  return found
}

/** A tensor is stored as 16-bit steps between its smallest and largest value. */
function tensor(parent: Field[], id: number, length: number): Float32Array {
  const layer = one(parent, id)
  const number = (field: number) => (layer.find(item => item.id === field)?.value as number | undefined) ?? 0
  const low = number(1)
  const range = number(2) - low
  const raw = layer.find(item => item.id === 3)?.value
  if (!(raw instanceof Uint8Array) || raw.length !== length * 2) throw new Error('The human model file is not one this app can read.')
  const values = new Float32Array(length)
  for (let index = 0; index < length; index += 1) {
    values[index] = low + ((raw[index * 2]! | (raw[index * 2 + 1]! << 8)) / 65535) * range
  }
  return values
}

/**
 * A convolution with its batch normalisation folded in. The file keeps the
 * two apart; at a fixed set of weights they are one affine step.
 */
function normalisedConv(parent: Field[], id: number, inputs: number, outputs: number): Conv {
  const block = one(parent, id)
  const weights = tensor(block, 1, inputs * outputs * 9)
  const means = tensor(block, 3, outputs)
  const variances = tensor(block, 4, outputs)
  const gammas = tensor(block, 5, outputs)
  const betas = tensor(block, 6, outputs)
  const bias = new Float32Array(outputs)
  for (let out = 0; out < outputs; out += 1) {
    const scale = gammas[out]! / Math.sqrt(variances[out]! + 1e-5)
    bias[out] = betas[out]! - means[out]! * scale
    for (let index = out * inputs * 9; index < (out + 1) * inputs * 9; index += 1) weights[index]! *= scale
  }
  return { weights, bias, inputs, outputs }
}

/**
 * Give the net the compiled loop. The weights move into its memory once. A
 * browser that will not take it keeps the TypeScript loop.
 */
async function withKernel(net: HumanNet): Promise<HumanNet> {
  const convs = [net.input, ...net.blocks.flatMap(block => [block.first, block.second]), net.policyHidden, net.policy]
  const scratch = INPUT_PLANES * PADDED + INPUT_PLANES + POLICY_PLANES * SQUARES
  const floatsNeeded = scratch + convs.reduce((sum, conv) => sum + conv.weights.length + conv.bias.length, 0)
  try {
    // The first page and a bit are the module's own stack.
    const base = 32_768
    const memory = new WebAssembly.Memory({ initial: Math.ceil((base + floatsNeeded) * 4 / 65_536) })
    const bytes = Uint8Array.from(atob(CONVOLVE_KERNEL), char => char.charCodeAt(0))
    const { instance } = await WebAssembly.instantiate(bytes, { env: { memory } })
    const floats = new Float32Array(memory.buffer)
    let at = base
    const place = (values: Float32Array) => { const start = at; floats.set(values, at); at += values.length; return start }
    for (const conv of convs) {
      conv.weightsAt = place(conv.weights)
      conv.biasAt = place(conv.bias)
      conv.weights = floats.subarray(conv.weightsAt, conv.biasAt)
      conv.bias = floats.subarray(conv.biasAt, at)
    }
    net.kernel = {
      floats, integers: new Int32Array(memory.buffer),
      boardAt: at, liveAt: at + INPUT_PLANES * PADDED, outputAt: at + INPUT_PLANES * PADDED + INPUT_PLANES,
      convolve: instance.exports.convolve as Kernel['convolve'],
    }
  } catch { /* the TypeScript loop */ }
  return net
}

/** Read an unpacked `maia-*.pb` file, and compile the fast loop where the browser can. */
export function loadHumanNet(bytes: Uint8Array): Promise<HumanNet> {
  return withKernel(readHumanNet(bytes))
}

/** Read an unpacked `maia-*.pb` file. */
export function readHumanNet(bytes: Uint8Array): HumanNet {
  const weights = one(fields(bytes), 10)
  const blocks = all(weights, 2).map((block): Block => {
    const squeeze = one(block, 3)
    return {
      first: normalisedConv(block, 1, CHANNELS, CHANNELS),
      second: normalisedConv(block, 2, CHANNELS, CHANNELS),
      squeeze: [tensor(squeeze, 1, CHANNELS * 8), tensor(squeeze, 2, 8), tensor(squeeze, 3, 8 * CHANNELS * 2), tensor(squeeze, 4, CHANNELS * 2)],
    }
  })
  const policy = one(weights, 3)
  return {
    input: normalisedConv(weights, 1, INPUT_PLANES, CHANNELS),
    blocks,
    policyHidden: normalisedConv(weights, 11, CHANNELS, CHANNELS),
    policy: {
      weights: tensor(policy, 1, CHANNELS * POLICY_PLANES * 9), bias: tensor(policy, 2, POLICY_PLANES),
      inputs: CHANNELS, outputs: POLICY_PLANES,
    },
  }
}

/** The board with a border of zeros, so that a 3x3 window never leaves the array. */
const WIDTH = 10
const PADDED = WIDTH * WIDTH

function convolve(input: Float32Array, conv: Conv, kernel?: Kernel): Float32Array {
  const { inputs, outputs, weights, bias } = conv
  const padded = kernel ? kernel.floats.subarray(kernel.boardAt, kernel.boardAt + inputs * PADDED).fill(0) : new Float32Array(inputs * PADDED)
  const live: number[] = []
  for (let channel = 0; channel < inputs; channel += 1) {
    let any = false
    for (let square = 0; square < SQUARES; square += 1) {
      const value = input[channel * SQUARES + square]!
      if (value === 0) continue
      any = true
      padded[channel * PADDED + ((square >> 3) + 1) * WIDTH + (square & 7) + 1] = value
    }
    // Most planes of the first layer are empty; a silent channel adds nothing.
    if (any) live.push(channel)
  }
  if (kernel) {
    kernel.integers.set(live, kernel.liveAt)
    const [board, at, biases, lives, out] = [kernel.boardAt, conv.weightsAt!, conv.biasAt!, kernel.liveAt, kernel.outputAt].map(index => index * 4)
    kernel.convolve(board!, at!, biases!, lives!, live.length, inputs, outputs, out!)
    return kernel.floats.slice(kernel.outputAt, kernel.outputAt + outputs * SQUARES)
  }
  const output = new Float32Array(outputs * SQUARES)
  for (let out = 0; out < outputs; out += 1) {
    const base = out * SQUARES
    for (let square = 0; square < SQUARES; square += 1) output[base + square] = bias[out]!
    for (const channel of live) {
      const at = (out * inputs + channel) * 9
      const a = weights[at]!, b = weights[at + 1]!, c = weights[at + 2]!
      const d = weights[at + 3]!, e = weights[at + 4]!, f = weights[at + 5]!
      const g = weights[at + 6]!, h = weights[at + 7]!, i = weights[at + 8]!
      let from = channel * PADDED
      let to = base
      for (let row = 0; row < 8; row += 1) {
        for (let column = 0; column < 8; column += 1) {
          output[to]! += a * padded[from]! + b * padded[from + 1]! + c * padded[from + 2]!
            + d * padded[from + 10]! + e * padded[from + 11]! + f * padded[from + 12]!
            + g * padded[from + 20]! + h * padded[from + 21]! + i * padded[from + 22]!
          to += 1
          from += 1
        }
        from += 2
      }
    }
  }
  return output
}

function relu(values: Float32Array): Float32Array {
  for (let index = 0; index < values.length; index += 1) if (values[index]! < 0) values[index] = 0
  return values
}

/** Squeeze-and-excitation: each channel is scaled and shifted by what the whole board says. */
function excite(values: Float32Array, [w1, b1, w2, b2]: Block['squeeze']): void {
  const hidden = new Float32Array(b1)
  for (let channel = 0; channel < CHANNELS; channel += 1) {
    let sum = 0
    for (let square = 0; square < SQUARES; square += 1) sum += values[channel * SQUARES + square]!
    const mean = sum / SQUARES
    for (let index = 0; index < 8; index += 1) hidden[index]! += mean * w1[index * CHANNELS + channel]!
  }
  relu(hidden)
  for (let channel = 0; channel < CHANNELS; channel += 1) {
    let gate = b2[channel]!
    let shift = b2[CHANNELS + channel]!
    for (let index = 0; index < 8; index += 1) {
      gate += hidden[index]! * w2[channel * 8 + index]!
      shift += hidden[index]! * w2[(CHANNELS + channel) * 8 + index]!
    }
    const scale = 1 / (1 + Math.exp(-gate))
    for (let square = 0; square < SQUARES; square += 1) {
      values[channel * SQUARES + square] = values[channel * SQUARES + square]! * scale + shift
    }
  }
}

/** The raw policy: one number per kind of move and square it leaves. */
function evaluate(net: HumanNet, planes: Float32Array): Float32Array {
  let flow = relu(convolve(planes, net.input, net.kernel))
  for (const block of net.blocks) {
    const next = convolve(relu(convolve(flow, block.first, net.kernel)), block.second, net.kernel)
    excite(next, block.squeeze)
    for (let index = 0; index < next.length; index += 1) next[index]! += flow[index]!
    flow = relu(next)
  }
  return convolve(relu(convolve(flow, net.policyHidden, net.kernel)), net.policy, net.kernel)
}

/**
 * The position as the network sees it: from the mover's side, with the
 * positions before it.
 *
 * `fens` ends with the position itself. A game that started there or a few
 * moves ago is filled up with its first position, as lc0 does, except from the
 * usual start, where the missing ones stay empty.
 */
export function humanPlanes(fens: readonly string[]): Float32Array {
  const planes = new Float32Array(INPUT_PLANES * SQUARES)
  const current = fens.at(-1)!
  const [, turn, castling = '-', , fifty = '0'] = current.trim().split(/\s+/)
  const black = turn === 'b'
  const keys = fens.map(fen => fen.trim().split(/\s+/).slice(0, 4).join(' '))
  const fill = (plane: number, value: number) => planes.fill(value, plane * SQUARES, (plane + 1) * SQUARES)

  for (let step = 0; step < HUMAN_HISTORY; step += 1) {
    const index = fens.length - 1 - step
    const board = fens[Math.max(0, index)]!.trim().split(/\s+/)[0]!
    if (index < 0 && board === START_BOARD) break
    let rank = 7
    let file = 0
    for (const symbol of board) {
      if (symbol === '/') { rank -= 1; file = 0; continue }
      if (symbol >= '1' && symbol <= '8') { file += Number(symbol); continue }
      const white = symbol < 'a'
      const plane = step * BOARD_PLANES + 'pnbrqk'.indexOf(symbol.toLowerCase()) + (white === black ? 6 : 0)
      planes[plane * SQUARES + (black ? 7 - rank : rank) * 8 + file] = 1
      file += 1
    }
    if (index > 0 && keys.slice(0, index).includes(keys[index]!)) fill(step * BOARD_PLANES + 12, 1)
  }
  const [queen, king, theirQueen, theirKing] = black ? 'qkQK' : 'QKqk'
  if (castling.includes(queen!)) fill(104, 1)
  if (castling.includes(king!)) fill(105, 1)
  if (castling.includes(theirQueen!)) fill(106, 1)
  if (castling.includes(theirKing!)) fill(107, 1)
  if (black) fill(108, 1)
  fill(109, Number(fifty) || 0)
  fill(111, 1)
  return planes
}

/** Kinds of move, in the network's order: eight directions clockwise from straight ahead. */
const DIRECTIONS: ReadonlyArray<readonly [number, number]> = [[0, 1], [1, 1], [1, 0], [1, -1], [0, -1], [-1, -1], [-1, 0], [-1, 1]]
const KNIGHT_JUMPS: ReadonlyArray<readonly [number, number]> = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]]

/** Where a move sits in the policy, or -1. A promotion to a knight is the plain pawn move. */
export function policyIndex(uci: string, black: boolean): number {
  const file = uci.charCodeAt(0) - 97
  const rank = uci.charCodeAt(1) - 49
  const across = uci.charCodeAt(2) - 97 - file
  const up = (uci.charCodeAt(3) - 49 - rank) * (black ? -1 : 1)
  const from = (black ? 7 - rank : rank) * 8 + file
  const promotion = uci[4]
  if (promotion && promotion !== 'n') {
    const piece = 'rbq'.indexOf(promotion)
    return piece < 0 || Math.abs(across) > 1 || up !== 1 ? -1 : (64 + (across + 1) * 3 + piece) * SQUARES + from
  }
  const jump = KNIGHT_JUMPS.findIndex(([x, y]) => x === across && y === up)
  if (jump >= 0) return (56 + jump) * SQUARES + from
  const distance = Math.max(Math.abs(across), Math.abs(up))
  const direction = DIRECTIONS.findIndex(([x, y]) => x * distance === across && y * distance === up)
  return direction < 0 || distance === 0 ? -1 : (direction * 7 + distance - 1) * SQUARES + from
}

export type HumanMove = { uci: string; chance: number }

/**
 * How likely each legal move is to be played by a person of the network's
 * rating, most likely first. The chances add up to 1.
 */
export function humanMoves(net: HumanNet, fens: readonly string[], legal: readonly string[]): HumanMove[] {
  if (legal.length === 0) return []
  const black = fens.at(-1)!.trim().split(/\s+/)[1] === 'b'
  const policy = evaluate(net, humanPlanes(fens))
  const logits = legal.map(uci => policy[policyIndex(uci, black)] ?? -Infinity)
  const top = Math.max(...logits)
  const weights = logits.map(logit => Math.exp(logit - top))
  const sum = weights.reduce((total, weight) => total + weight, 0)
  return legal.map((uci, index) => ({ uci, chance: weights[index]! / sum })).sort((a, b) => b.chance - a.chance)
}

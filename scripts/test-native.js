// Positions from official-stockfish/Stockfish, sf_19 tests/perft.sh.
// Expected counts at the reduced depths were measured with that release.
import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import assert from 'node:assert/strict'
import positions from '../tests/engine/perft19.json' with { type: 'json' }
import build from '../src/engine/localStockfishBuild.json' with { type: 'json' }

async function check(label, command, args, network) {
  const engine = spawn(command, args, { stdio: ['pipe', 'pipe', 'inherit'] })
  const lines = createInterface({ input: engine.stdout })[Symbol.asyncIterator]()
  const send = input => engine.stdin.write(input + '\n')
  const timer = setTimeout(() => engine.kill(), 120_000)
  async function until(prefix) {
    const output = []
    for (;;) {
      const { value, done } = await lines.next()
      assert(!done, label + ' exited waiting for ' + prefix)
      assert(!value.includes('CRITICAL ERROR'), value)
      output.push(value)
      if (value.startsWith(prefix)) return output
    }
  }
  try {
    send('uci')
    const options = await until('uciok')
    assert(options.some(line => line.startsWith('id name Stockfish 19')))
    assert(options.includes('option name EvalFile type string default ' + network + '.nnue'))
    for (const [key, value] of Object.entries({ Threads: 1, Hash: 16, MultiPV: 1, UCI_ShowWDL: true })) {
      send('setoption name ' + key + ' value ' + value)
    }
    const searches = []
    for (const [index, { position, depth, chess960, nodes }] of positions.entries()) {
      send('setoption name UCI_Chess960 value ' + chess960)
      send('ucinewgame\nisready')
      await until('readyok')
      send('position ' + position + '\ngo perft ' + depth)
      const count = (await until('Nodes searched:')).at(-1)
      assert.equal(count.trim(), 'Nodes searched: ' + nodes, label + ' perft ' + position)
      if (index > 9) continue
      send('position ' + position + '\ngo depth 12')
      const output = await until('bestmove')
      const info = output.findLast(line => line.startsWith('info depth 12 ') && line.includes(' pv '))
      assert(info && !info.includes('bound'), label + ' incomplete search ' + position)
      const data = info.match(/ score (cp|mate) (-?\d+) wdl (\d+ \d+ \d+) nodes (\d+) .* pv (.*)/)
      assert(data, info)
      searches.push([position, output.at(-1).split(' ')[1], ...data.slice(1)])
    }
    console.log(label, positions.length, 'perft checks and', searches.length, 'depth-12 searches passed')
    return searches
  } finally {
    clearTimeout(timer)
    engine.kill()
  }
}

assert(process.env.STOCKFISH_NATIVE, 'Set STOCKFISH_NATIVE to the official Stockfish 19 executable')
const native = await check('Native', process.env.STOCKFISH_NATIVE, [], build.fullNet)
const full = await check('Full', process.execPath, ['node_modules/stockfish/bin/stockfish-19-single.js'], build.fullNet)
assert.deepEqual(full, native)
console.log('Native and Full agree on best move, score, WDL, node count and PV.')
await check('Lite', process.execPath, ['node_modules/stockfish/bin/stockfish-19-lite-single.js'], build.liteNet)

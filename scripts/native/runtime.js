import { createHash } from 'node:crypto'
import { availableParallelism, totalmem } from 'node:os'
import { existsSync, readFileSync, readdirSync, realpathSync, statSync } from 'node:fs'
import { basename, delimiter, join, resolve } from 'node:path'
import { spawnSync } from 'node:child_process'
import builds from './builds.json' with { type: 'json' }
import tables from './tables.json' with { type: 'json' }

export const base = resolve('.native')
export const sha = data => createHash('sha256').update(data).digest('hex')
export const buildName = process.argv.includes('--dev') ? 'dev' : 'release'
export const executable = process.platform === 'win32' ? 'stockfish.exe' : 'stockfish'
export function checkNetwork(image, build) {
  // Search all slices. Universal builds may embed the network multiple times.
  const marker = Buffer.from('Network trained with the https://github.com/official-stockfish/')
  let found
  for (let offset = image.indexOf(marker); offset >= 0; offset = image.indexOf(marker, offset + 1)) {
    const start = offset - 12
    if (start < 0 || image.readUInt32LE(start + 8) !== 84) continue
    if (sha(image.subarray(start, start + build.bytes)) !== build.network) throw Error('Embedded NNUE digest mismatch')
    found = image.subarray(start, start + build.bytes)
  }
  if (!found) throw Error('Missing pinned Stockfish network. Select the correct release or development build.')
  return found
}
function safePath(file) {
  const path = realpathSync(file)
  if (/[\r\n\0]/.test(path)) throw Error('Invalid path')
  return path
}
function bounded(input, fallback, max) {
  const n = Number(input ?? fallback)
  if (!Number.isInteger(n) || n < 1 || n > max) throw Error(`Expected a positive integer up to ${max}`)
  return n
}
function limits() {
  let cores = availableParallelism(), memory = totalmem()
  try {
    const [quota, period] = readFileSync('/sys/fs/cgroup/cpu.max', 'utf8').trim().split(' ').map(Number)
    if (quota > 0) cores = Math.min(cores, Math.max(1, Math.floor(quota / period)))
    const bytes = Number(readFileSync('/sys/fs/cgroup/memory.max', 'utf8'))
    if (bytes > 0) memory = Math.min(memory, bytes)
  } catch { /* Non-cgroup systems use the operating system totals. */ }
  const threads = bounded(process.env.STOCKFISH_THREADS, Math.max(1, Math.min(1024, Math.floor(cores * .75))), Math.min(1024, cores))
  const hash = bounded(process.env.STOCKFISH_HASH, Math.max(16, Math.min(256, Math.floor(memory / (64 * 1048576)))), Math.max(16, Math.floor(memory / (8 * 1048576))))
  if (hash < 16) throw Error('Set STOCKFISH_HASH to at least 16 MB for review compatibility.')
  if (process.argv.includes('--eco')) return { threads: Math.min(threads, 2), hash: Math.min(hash, 64) }
  return { threads, hash }
}

export function configuration(kind = buildName) {
  const build = builds[kind]
  const dir = join(base, process.argv.includes('--source') ? kind + '-source' : kind)
  const file = process.env.STOCKFISH_NATIVE || join(dir, executable)
  if (!existsSync(file)) throw Error(`Install Stockfish with npm run native:install${kind === 'dev' ? ' -- --dev' : ''} first.`)
  const bin = safePath(file)
  const image = readFileSync(bin)
  const binary = sha(image)
  const expected = process.env.STOCKFISH_NATIVE
    ? process.env.STOCKFISH_SHA256
    : readFileSync(join(dir, 'sha256'), 'utf8').trim()
  if (!expected || expected !== binary) throw Error('Native binary digest mismatch. Custom paths require STOCKFISH_SHA256.')
  checkNetwork(image, build)

  const setup = []
  let network = build.network
  if (process.env.STOCKFISH_NNUE) {
    const path = safePath(process.env.STOCKFISH_NNUE)
    network = sha(readFileSync(path))
    if (network !== process.env.STOCKFISH_NNUE_SHA256) throw Error('Set STOCKFISH_NNUE_SHA256 to the trusted external network digest.')
    setup.push('setoption name EvalFile value ' + path)
  }

  const installed = join(base, 'syzygy')
  const extra = resolve(process.env.STOCKFISH_TABLE_DIR || join(base,'extra'))
  const dirs = [installed,extra].filter(dir => existsSync(dir) && readdirSync(dir).some(f => f.endsWith('.rtbw')))
  const path = process.env.STOCKFISH_SYZYGY ?? dirs.join(delimiter)
  const inventory = []
  if (path) {
    const paths = path.split(delimiter).map(safePath)
    for (const directory of paths) {
      const names = readdirSync(directory).filter(name => /\.rtb[wz]$/i.test(name)).sort()
      if (!names.length) throw Error('Empty Syzygy directory ' + directory)
      if (directory === installed) {
        for (const [name, digest] of Object.entries(tables.files)) {
          if (sha(readFileSync(join(directory, name))) !== digest) throw Error('Syzygy checksum failed for ' + name)
        }
      }
      for (const name of names) {
        const stat = statSync(join(directory, name))
        inventory.push([name,stat.size,directory === installed ? tables.files[name] : stat.mtimeMs])
      }
    }
    setup.push('setoption name SyzygyPath value ' + paths.join(delimiter))
  }
  const probe = spawnSync(bin, [], {
    input: ['uci', ...setup, 'isready', 'position startpos', 'eval', 'quit', ''].join('\n'),
    encoding: 'utf8', timeout: 30000,
  })
  const output = probe.stdout ?? ''
  const name = output.match(/^id name (.+)$/m)?.[1]
  if (probe.status !== 0 || !name || !output.includes('readyok') || !output.includes('Final evaluation')
      || !output.includes('default nn-' + build.network.slice(0,12) + '.nnue')
      || !name.includes(kind === 'dev' ? build.commit.slice(0,8) : 'Stockfish 19')
      || /CRITICAL ERROR|No such option/i.test(output)) {
    throw Error('Stockfish failed its startup test. Check the network architecture and engine version. ' + (probe.error?.message ?? probe.stderr ?? ''))
  }
  const summary = output.match(/Found (\d+) WDL and (\d+) DTZ tablebase files[^\r\n]*/)?.[0]
  if (path && (!summary || summary.startsWith('Found 0 WDL'))) throw Error('No usable Syzygy tables were detected.')
  const version = build.commit.slice(0,8) + '-' + sha(JSON.stringify([binary,network,inventory])).slice(0,24)
  const meta = { name, eco: process.argv.includes('--eco'), binary, version, commit: build.commit, network, tables: summary || 'No local tablebases', ...limits() }
  return { bin, setup, meta, external: process.env.STOCKFISH_NNUE ? basename(process.env.STOCKFISH_NNUE) : '' }
}
